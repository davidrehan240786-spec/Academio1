import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IconArrowLeft as ArrowLeft,
  IconAward as Award,
  IconChartBar as BarChart3,
  IconBook as BookOpen,
  IconCalendar as Calendar,
  IconCalendarCheck as CalendarCheck,
  IconCircleCheck as CheckCircle2,
  IconChevronRight as ChevronRight,
  IconClock as Clock,
  IconDownload as Download,
  IconFileText as FileText,
  IconLoader2 as Loader2,
  IconPlus as Plus,
  IconDeviceFloppy as Save,
  IconUsers as Users,
  IconCircleX as XCircle,
} from '@tabler/icons-react';
import {
  AttendanceRecordInsert,
  AttendanceRecordRow,
  AttendanceSessionRow,
  AssignmentMarkInsert,
  AssignmentMarkRow,
  IAMarkInsert,
  IAMarkRow,
  PersistentAssignmentRow,
  isSupabaseConfigured,
  listAttendanceSessions,
  listAssignmentMarks,
  listAssignmentSubmissions,
  listIAMarks,
  listPersistentAssignments,
  listSubjectAttendance,
  saveSessionAndAttendanceRecords,
  upsertAssignmentMarks,
  upsertIAMarks,
  AssignmentSubmissionRow,
} from '../../lib/supabase';
import {
  formatSlotTimeRange,
  getTimetableSlotsForDate,
  getWeekdayFromIsoDate,
} from '../../lib/attendance-sessions';
import {
  buildSubjectPerformanceLedger,
  exportSubjectLedgerToExcel,
  filterSubjectPerformanceLedger,
  LedgerFilterType,
} from '../../lib/performance-ledger';
import { Assignment, Student, SubjectAssessmentConfig, TeacherCourse, TimetableEntry } from '../../types/academic';
import { UserAvatar } from '../ui/UserAvatar';
import { MarkClassAttendanceModal } from './MarkClassAttendanceModal';

interface SubjectTeachingWorkspaceProps {
  courses: TeacherCourse[];
  students: Student[];
  timetables?: TimetableEntry[];
  currentUserId: string;
  getSubjectConfig: (subjectCode: string, classroomId?: string, subjectId?: string) => SubjectAssessmentConfig;
  demoAssignments?: Assignment[];
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataSaved?: () => Promise<void> | void;
  onOpenCreateAssignment?: (course: TeacherCourse) => void;
  initialSelection?: {
    courseId: string;
    tab: 'overview' | 'attendance' | 'ia' | 'assignments' | 'reports';
    nonce: number;
  } | null;
}

export const SubjectTeachingWorkspace: React.FC<SubjectTeachingWorkspaceProps> = ({
  courses,
  students,
  timetables = [],
  currentUserId,
  getSubjectConfig,
  demoAssignments = [],
  showToast,
  onDataSaved,
  onOpenCreateAssignment,
  initialSelection,
}) => {
  const [selectedCourse, setSelectedCourse] = useState<TeacherCourse | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'overview' | 'attendance' | 'ia' | 'assignments' | 'reports'>('overview');

  const deduplicatedCourses = useMemo(() => {
    const seen = new Set<string>();
    return courses.filter((course) => {
      const normalizedCode = (course.code || course.subjectId || '').trim().toUpperCase();
      const key = `${course.classId}::${normalizedCode}::${currentUserId || ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [courses, currentUserId]);

  useEffect(() => {
    if (!initialSelection) return;
    const match = deduplicatedCourses.find(
      (c) => c.id === initialSelection.courseId || c.subjectId === initialSelection.courseId
    );
    if (match) {
      setSelectedCourse(match);
      setWorkspaceTab(initialSelection.tab);
    }
  }, [initialSelection, deduplicatedCourses]);

  // Attendance State
  const [attDate, setAttDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [attPeriod, setAttPeriod] = useState<number>(1);
  const [attSlotId, setAttSlotId] = useState<string>('');
  const [attMap, setAttMap] = useState<Record<string, boolean>>({});
  const [isLoadingAtt, setIsLoadingAtt] = useState(false);
  const [isSavingAtt, setIsSavingAtt] = useState(false);
  const [isAttWizardOpen, setIsAttWizardOpen] = useState(false);
  const [subjectAttRows, setSubjectAttRows] = useState<AttendanceRecordRow[]>([]);
  const [subjectAttSessions, setSubjectAttSessions] = useState<AttendanceSessionRow[]>([]);
  const [isLoadingAttHistory, setIsLoadingAttHistory] = useState(false);
  const [demoAttSessions, setDemoAttSessions] = useState<Record<string, { period: number; slotId?: string; timeRange?: string; map: Record<string, boolean> }>>({});

  // IA Marks State
  const [iaRows, setIaRows] = useState<IAMarkRow[]>([]);
  const [iaDraft, setIaDraft] = useState<Record<string, Record<number, string>>>({});
  const [isLoadingIA, setIsLoadingIA] = useState(false);
  const [isSavingIA, setIsSavingIA] = useState(false);

  // Assignments State
  const [persistentAssignments, setPersistentAssignments] = useState<PersistentAssignmentRow[]>([]);
  const [assignmentMarks, setAssignmentMarks] = useState<AssignmentMarkRow[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmissionRow[]>([]);
  const [selectedAssignmentNo, setSelectedAssignmentNo] = useState<number>(1);
  const [assignDraft, setAssignDraft] = useState<Record<string, string>>({});
  const [isLoadingAssign, setIsLoadingAssign] = useState(false);
  const [isSavingAssign, setIsSavingAssign] = useState(false);
  const [reportFilter, setReportFilter] = useState<LedgerFilterType>('all');

  const courseStudents = useMemo(() => {
    if (!selectedCourse) return [];
    return students
      .filter((s) => s.classId === selectedCourse.classId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, selectedCourse]);

  const subjectCfg = useMemo(
    () => (selectedCourse ? getSubjectConfig(selectedCourse.code, selectedCourse.classId, selectedCourse.subjectId) : null),
    [selectedCourse, getSubjectConfig]
  );

  const attWeekday = useMemo(() => getWeekdayFromIsoDate(attDate), [attDate]);

  const attDaySlots = useMemo(
    () => (selectedCourse ? getTimetableSlotsForDate(timetables, selectedCourse.classId, attDate) : []),
    [timetables, selectedCourse, attDate]
  );

  const matchingAttSlots = useMemo(
    () =>
      selectedCourse
        ? attDaySlots.filter(
            (s) => s.subjectId === selectedCourse.subjectId || s.subjectCode === selectedCourse.code
          )
        : [],
    [attDaySlots, selectedCourse]
  );

  const activeAttSlot = useMemo(
    () => matchingAttSlots.find((s) => s.id === attSlotId) || null,
    [matchingAttSlots, attSlotId]
  );

  useEffect(() => {
    if (!selectedCourse) return;
    const stillValid = attSlotId && matchingAttSlots.some((s) => s.id === attSlotId);
    if (!stillValid) {
      const first = matchingAttSlots[0] || null;
      setAttSlotId(first ? first.id : '');
      setAttPeriod(first ? first.periodNumber : 1);
    }
  }, [selectedCourse?.id, attDate, matchingAttSlots]);

  // Load Attendance History for selectedCourse (strictly scoped to classroom_id + subject_id)
  const loadSubjectAttendanceHistory = useCallback(async () => {
    if (!selectedCourse) {
      setSubjectAttRows([]);
      setSubjectAttSessions([]);
      return;
    }
    if (!isSupabaseConfigured) {
      setSubjectAttRows([]);
      setSubjectAttSessions([]);
      return;
    }
    setIsLoadingAttHistory(true);
    try {
      const [sessRes, recRes] = await Promise.all([
        listAttendanceSessions({
          classroomId: selectedCourse.classId,
          subjectId: selectedCourse.subjectId,
        }),
        listSubjectAttendance({
          classroomId: selectedCourse.classId,
          subjectId: selectedCourse.subjectId,
        }),
      ]);
      if (!sessRes.error) {
        setSubjectAttSessions((sessRes.data ?? []) as AttendanceSessionRow[]);
      }
      if (!recRes.error) {
        setSubjectAttRows((recRes.data ?? []) as AttendanceRecordRow[]);
      }
    } finally {
      setIsLoadingAttHistory(false);
    }
  }, [selectedCourse?.classId, selectedCourse?.subjectId]);

  useEffect(() => {
    setSubjectAttRows([]);
    setSubjectAttSessions([]);
    if (selectedCourse && (workspaceTab === 'attendance' || workspaceTab === 'reports')) {
      loadSubjectAttendanceHistory();
    }
  }, [selectedCourse?.classId, selectedCourse?.subjectId, workspaceTab, loadSubjectAttendanceHistory]);

  const pastSessions = useMemo(() => {
    if (!selectedCourse) return [];
    if (!isSupabaseConfigured) {
      const prefix = `${selectedCourse.classId}::${selectedCourse.subjectId}::`;
      type DemoAttSessionEntry = { period: number; slotId?: string; timeRange?: string; map: Record<string, boolean> };
      return (Object.entries(demoAttSessions) as [string, DemoAttSessionEntry][])
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, entry]) => {
          const rest = key.slice(prefix.length);
          const date = rest.split('::')[0];
          const values = Object.values(entry.map);
          const presentCount = values.filter(Boolean).length;
          return {
            sessionKey: key,
            sessionId: undefined as string | undefined,
            timetableSlotId: entry.slotId,
            periodNumber: entry.period,
            timeRange: entry.timeRange,
            date,
            presentCount,
            totalCount: values.length,
            records: entry.map,
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.periodNumber - a.periodNumber);
    }

    const sessionById = new Map<string, AttendanceSessionRow>();
    subjectAttSessions.forEach((s) => sessionById.set(s.id, s));

    const grouped = new Map<
      string,
      {
        sessionId?: string;
        timetableSlotId?: string | null;
        date: string;
        periodNumber: number;
        timeRange?: string;
        rows: AttendanceRecordRow[];
      }
    >();

    for (const r of subjectAttRows) {
      if (r.classroom_id !== selectedCourse.classId || r.subject_id !== selectedCourse.subjectId) {
        continue;
      }
      const sess = r.session_id ? sessionById.get(r.session_id) : undefined;
      const periodNumber = sess?.period_number ?? r.period_number ?? 1;
      const key = r.session_id ? `session:${r.session_id}` : `legacy:${r.date_attended}:p${periodNumber}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          sessionId: r.session_id || undefined,
          timetableSlotId: sess?.timetable_slot_id,
          date: sess?.session_date || r.date_attended,
          periodNumber,
          timeRange:
            sess?.start_time || sess?.end_time
              ? formatSlotTimeRange(sess.start_time, sess.end_time)
              : undefined,
          rows: [],
        };
        grouped.set(key, entry);
      }
      entry.rows.push(r);
    }

    return Array.from(grouped.entries())
      .map(([sessionKey, entry]) => {
        const presentCount = entry.rows.filter((r) => r.present).length;
        const records: Record<string, boolean> = {};
        for (const r of entry.rows) {
          records[r.student_id] = r.present;
        }
        return {
          sessionKey,
          sessionId: entry.sessionId,
          timetableSlotId: entry.timetableSlotId || undefined,
          periodNumber: entry.periodNumber,
          timeRange: entry.timeRange,
          date: entry.date,
          presentCount,
          totalCount: entry.rows.length,
          records,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.periodNumber - a.periodNumber);
  }, [selectedCourse, subjectAttRows, subjectAttSessions, demoAttSessions]);

  const savedSessionForAttDate = useMemo(() => {
    if (attSlotId) {
      return (
        pastSessions.find(
          (s) => s.date === attDate && s.timetableSlotId === attSlotId
        ) ?? null
      );
    }
    return (
      pastSessions.find(
        (s) => s.date === attDate && !s.timetableSlotId && s.periodNumber === attPeriod
      ) ?? null
    );
  }, [pastSessions, attDate, attSlotId, attPeriod]);

  const isAttDirty = useMemo(() => {
    if (!savedSessionForAttDate) return true;
    return courseStudents.some((stu) => {
      const current = attMap[stu.id] ?? true;
      const saved = savedSessionForAttDate.records[stu.id];
      return saved === undefined ? true : current !== saved;
    });
  }, [savedSessionForAttDate, courseStudents, attMap]);

  // Sync Attendance roster toggles for selectedCourse + attDate + period/slot
  useEffect(() => {
    if (!selectedCourse || workspaceTab !== 'attendance') return;

    const defaults: Record<string, boolean> = {};
    courseStudents.forEach((s) => {
      defaults[s.id] = true;
    });

    if (savedSessionForAttDate) {
      setAttMap({ ...defaults, ...savedSessionForAttDate.records });
    } else {
      setAttMap(defaults);
    }
  }, [selectedCourse?.id, attDate, attPeriod, attSlotId, workspaceTab, courseStudents.length, savedSessionForAttDate]);

  // Load IA Marks for selectedCourse
  useEffect(() => {
    let cancelled = false;
    if (!selectedCourse || (workspaceTab !== 'ia' && workspaceTab !== 'reports')) return;

    if (!isSupabaseConfigured) {
      setIaRows([]);
      setIaDraft({});
      return;
    }

    const loadIA = async () => {
      setIsLoadingIA(true);
      try {
        const res = await listIAMarks({
          classroomId: selectedCourse.classId,
          subjectId: selectedCourse.subjectId,
        });
        if (cancelled) return;
        const rows = (res.data ?? []) as IAMarkRow[];
        setIaRows(rows);
        const draft: Record<string, Record<number, string>> = {};
        rows.forEach((r) => {
          if (!draft[r.student_id]) draft[r.student_id] = {};
          draft[r.student_id][r.ia_number] = String(r.marks_obtained);
        });
        setIaDraft(draft);
      } finally {
        if (!cancelled) setIsLoadingIA(false);
      }
    };

    loadIA();
    return () => {
      cancelled = true;
    };
  }, [selectedCourse?.id, workspaceTab]);

  // Load Assignments & Assignment Marks for selectedCourse
  useEffect(() => {
    let cancelled = false;
    if (!selectedCourse || (workspaceTab !== 'assignments' && workspaceTab !== 'reports')) return;

    if (!isSupabaseConfigured) {
      setPersistentAssignments([]);
      setAssignmentMarks([]);
      setSubmissions([]);
      return;
    }

    const loadAssignments = async () => {
      setIsLoadingAssign(true);
      try {
        const [aRes, mRes] = await Promise.all([
          listPersistentAssignments({
            classroomId: selectedCourse.classId,
            subjectId: selectedCourse.subjectId,
          }),
          listAssignmentMarks({
            classroomId: selectedCourse.classId,
            subjectId: selectedCourse.subjectId,
          }),
        ]);
        if (cancelled) return;
        const aRows = aRes.data ?? [];
        setPersistentAssignments(aRows);
        const mRows = mRes.data ?? [];
        setAssignmentMarks(mRows);

        const draft: Record<string, string> = {};
        mRows
          .filter((m) => m.assignment_no === selectedAssignmentNo)
          .forEach((m) => {
            draft[m.student_id] = String(m.marks_obtained);
          });
        setAssignDraft(draft);

        if (aRows.length > 0) {
          const subResults = await Promise.all(
            aRows.map((a) => listAssignmentSubmissions(a.id))
          );
          if (!cancelled) {
            setSubmissions(subResults.flatMap((r) => r.data ?? []));
          }
        } else {
          setSubmissions([]);
        }
      } finally {
        if (!cancelled) setIsLoadingAssign(false);
      }
    };

    loadAssignments();
    return () => {
      cancelled = true;
    };
  }, [selectedCourse?.id, workspaceTab, selectedAssignmentNo]);

  const handleSaveAttendance = async () => {
    if (!selectedCourse) return;
    if (courseStudents.length === 0) {
      showToast('No students enrolled in this section.', 'warning');
      return;
    }

    setIsSavingAtt(true);
    try {
      if (isSupabaseConfigured) {
        const payload = courseStudents.map((s) => ({
          classroom_id: selectedCourse.classId,
          subject_id: selectedCourse.subjectId,
          date_attended: attDate,
          student_id: s.id,
          present: attMap[s.id] ?? true,
          recorded_by: currentUserId || null,
        }));
        const { error } = await saveSessionAndAttendanceRecords({
          classroomId: selectedCourse.classId,
          subjectId: selectedCourse.subjectId,
          sessionDate: attDate,
          periodNumber: attPeriod,
          timetableSlotId: activeAttSlot?.id || null,
          startTime: activeAttSlot?.startTime || null,
          endTime: activeAttSlot?.endTime || null,
          records: payload,
        });
        if (error) {
          showToast(`Failed to save attendance: ${error}`, 'error');
          return;
        }
        await loadSubjectAttendanceHistory();
        await onDataSaved?.();
      } else {
        const key = `${selectedCourse.classId}::${selectedCourse.subjectId}::${attDate}::${attSlotId || `p${attPeriod}`}`;
        const snapshot: Record<string, boolean> = {};
        courseStudents.forEach((s) => {
          snapshot[s.id] = attMap[s.id] ?? true;
        });
        setDemoAttSessions((prev) => ({
          ...prev,
          [key]: {
            period: attPeriod,
            slotId: attSlotId || undefined,
            timeRange: activeAttSlot
              ? formatSlotTimeRange(activeAttSlot.startTime, activeAttSlot.endTime)
              : undefined,
            map: snapshot,
          },
        }));
      }
      showToast(`Attendance saved for ${selectedCourse.code} (${attDate} · Period ${attPeriod})`, 'success');
    } finally {
      setIsSavingAtt(false);
    }
  };

  const handleSaveIA = async () => {
    if (!selectedCourse || !subjectCfg) return;
    if (subjectCfg.isMarksLocked) {
      showToast(`Marks ledger for ${selectedCourse.code} is locked by your Class Teacher.`, 'error');
      return;
    }
    const maxMarks = subjectCfg.iaMaxMarks || 30;
    const testCount = Math.min(3, Math.max(1, subjectCfg.iaTestCount || 2));
    const records: IAMarkInsert[] = [];

    for (const stu of courseStudents) {
      for (let iaNo = 1; iaNo <= testCount; iaNo++) {
        const raw = iaDraft[stu.id]?.[iaNo];
        if (raw === undefined || raw.trim() === '') continue;
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0 || val > maxMarks) {
          showToast(`Invalid IA-${iaNo} mark for ${stu.name}. Must be 0 to ${maxMarks}.`, 'error');
          return;
        }
        records.push({
          classroom_id: selectedCourse.classId,
          subject_id: selectedCourse.subjectId,
          ia_number: iaNo,
          max_marks: maxMarks,
          student_id: stu.id,
          marks_obtained: val,
          entered_by: currentUserId || null,
        });
      }
    }

    if (records.length === 0) {
      showToast('Enter at least one IA mark before saving.', 'warning');
      return;
    }

    setIsSavingIA(true);
    try {
      if (isSupabaseConfigured) {
        const { error } = await upsertIAMarks(records);
        if (error) {
          showToast(`Failed to save IA marks: ${error}`, 'error');
          return;
        }
        await onDataSaved?.();
      }
      showToast(`Saved ${records.length} IA mark record(s) for ${selectedCourse.code}`, 'success');
    } finally {
      setIsSavingIA(false);
    }
  };

  const handleSaveAssignmentMarks = async () => {
    if (!selectedCourse || !subjectCfg) return;
    if (subjectCfg.isMarksLocked) {
      showToast(`Marks ledger for ${selectedCourse.code} is locked by your Class Teacher.`, 'error');
      return;
    }
    const maxMarks = subjectCfg.assignmentMaxMarks || 20;
    const records: AssignmentMarkInsert[] = [];

    for (const stu of courseStudents) {
      const raw = assignDraft[stu.id];
      if (raw === undefined || raw.trim() === '') continue;
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0 || val > maxMarks) {
        showToast(`Invalid assignment mark for ${stu.name}. Must be 0 to ${maxMarks}.`, 'error');
        return;
      }
      records.push({
        classroom_id: selectedCourse.classId,
        subject_id: selectedCourse.subjectId,
        assignment_no: selectedAssignmentNo,
        max_marks: maxMarks,
        student_id: stu.id,
        marks_obtained: val,
        entered_by: currentUserId || null,
      });
    }

    if (records.length === 0) {
      showToast('Enter at least one assignment mark before saving.', 'warning');
      return;
    }

    setIsSavingAssign(true);
    try {
      if (isSupabaseConfigured) {
        const { error } = await upsertAssignmentMarks(records);
        if (error) {
          showToast(`Failed to save assignment marks: ${error}`, 'error');
          return;
        }
        await onDataSaved?.();
      }
      showToast(`Saved Assignment #${selectedAssignmentNo} marks for ${selectedCourse.code}`, 'success');
    } finally {
      setIsSavingAssign(false);
    }
  };

  // Course List View
  if (!selectedCourse) {
    if (deduplicatedCourses.length === 0) {
      return (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-10 text-center space-y-2 shadow-xs">
          <BookOpen size={28} className="mx-auto text-gray-300" />
          <h3 className="text-sm font-bold text-gray-900">No Accepted Teaching Subjects</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            You do not have any accepted subject teaching allocations yet. Pending teaching requests must be accepted before subject workspaces unlock.
          </p>
        </div>
      );
    }

    const openCourseTab = (
      course: TeacherCourse,
      tab: 'overview' | 'attendance' | 'ia' | 'reports'
    ) => {
      setSelectedCourse(course);
      setWorkspaceTab(tab);
    };

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {deduplicatedCourses.map((course) => {
          const enrolledCount = students.filter((s) => s.classId === course.classId).length;
          return (
            <div
              key={course.id}
              role="button"
              tabIndex={0}
              onClick={() => openCourseTab(course, 'overview')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openCourseTab(course, 'overview');
                }
              }}
              className="bg-white rounded-2xl border border-gray-200/80 hover:border-black p-5 shadow-xs text-left transition-all flex flex-col justify-between gap-4 group cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-black text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                    {course.code}
                  </span>
                  <ChevronRight size={15} className="text-gray-400 group-hover:text-black transition-colors" />
                </div>
                <h3 className="text-base font-black text-gray-900 mt-2 leading-snug">
                  {course.name}
                </h3>
                <p className="text-xs text-gray-500 font-medium mt-1">
                  {course.className} · {enrolledCount} Students
                </p>
              </div>

              <div className="pt-3 border-t border-gray-100 space-y-2.5">
                <span className="text-[11px] font-bold text-gray-500 block">Open Subject Workspace</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCourseTab(course, 'overview');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-gray-100 hover:bg-gray-900 hover:text-white text-gray-800 transition-colors cursor-pointer"
                  >
                    Roster
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCourseTab(course, 'attendance');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-600 hover:text-white text-blue-700 transition-colors cursor-pointer"
                  >
                    Attendance
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCourseTab(course, 'ia');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 transition-colors cursor-pointer"
                  >
                    IA
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCourseTab(course, 'reports');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 transition-colors cursor-pointer"
                  >
                    Reports
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Selected Subject Workspace
  const iaTestCount = Math.min(3, Math.max(1, subjectCfg?.iaTestCount || 2));
  const iaMaxMarks = subjectCfg?.iaMaxMarks || 30;
  const assignMaxMarks = subjectCfg?.assignmentMaxMarks || 20;
  const visibleAssignments = isSupabaseConfigured
    ? persistentAssignments
    : demoAssignments.filter(
        (a) =>
          a.classId === selectedCourse.classId &&
          (a.subjectId === selectedCourse.subjectId ||
            a.subjectCode.toUpperCase() === selectedCourse.code.toUpperCase())
      );

  return (
    <div className="space-y-4">
      {/* Workspace Header & 5 Subject-Centric Tabs */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setSelectedCourse(null)}
              className="mt-0.5 p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700"
              title="Back to My Teaching Subjects"
            >
              <ArrowLeft size={14} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10.5px] font-black text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                  {selectedCourse.code}
                </span>
                <span className="text-xs font-bold text-gray-500">{selectedCourse.className}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Accepted
                </span>
              </div>
              <h3 className="text-lg font-black text-gray-900 mt-1">{selectedCourse.name}</h3>
            </div>
          </div>

          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap w-full lg:w-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setWorkspaceTab('overview')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                workspaceTab === 'overview'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Users size={13} />
              <span>Overview & Roster</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('attendance')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                workspaceTab === 'attendance'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <CalendarCheck size={13} />
              <span>Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('ia')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                workspaceTab === 'ia'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Award size={13} />
              <span>IA Marks</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('assignments')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                workspaceTab === 'assignments'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <FileText size={13} />
              <span>Assignments</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('reports')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                workspaceTab === 'reports'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <BarChart3 size={13} />
              <span>Reports</span>
            </button>
          </div>
        </div>
      </div>

      {/* SUB-TAB 0: OVERVIEW & STUDENT ROSTER */}
      {workspaceTab === 'overview' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[10px] font-bold text-gray-400 uppercase">Subject</span>
              <p className="font-black text-gray-900 mt-0.5">{selectedCourse.code} · {selectedCourse.type}</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[10px] font-bold text-gray-400 uppercase">Enrolled Students</span>
              <p className="font-black text-blue-700 mt-0.5">{courseStudents.length} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[10px] font-bold text-gray-400 uppercase">IA Configuration</span>
              <p className="font-black text-gray-900 mt-0.5">{iaTestCount} Tests · {iaMaxMarks} Max</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[10px] font-bold text-gray-400 uppercase">Assignment Max</span>
              <p className="font-black text-gray-900 mt-0.5">{assignMaxMarks} Marks</p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">
              Enrolled Student Roster ({courseStudents.length})
            </h4>
            {onOpenCreateAssignment && (
              <button
                type="button"
                onClick={() => onOpenCreateAssignment(selectedCourse)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={13} /> New Assignment
              </button>
            )}
          </div>

          {courseStudents.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No enrolled students found in {selectedCourse.className}.</p>
          ) : (
            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-extrabold">
                  <tr>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">USN</th>
                    <th className="py-2.5 px-3 text-right">Overall Attendance</th>
                    <th className="py-2.5 px-3 text-right">Avg IA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {courseStudents.map((stu) => (
                    <tr key={stu.id} className="hover:bg-gray-50/70">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <UserAvatar name={stu.name} size="xs" variant="blue" />
                          <div>
                            <p className="font-bold text-gray-900">{stu.name}</p>
                            <p className="text-[10px] text-gray-400">{stu.email || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-gray-700">{stu.usn || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {stu.totalClassesHeld > 0 ? `${stu.overallAttendance}%` : 'No sessions'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-gray-800">
                        {stu.totalIATestsTaken ? stu.avgIA : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 1: ATTENDANCE */}
      {workspaceTab === 'attendance' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar size={15} className="text-blue-600" />
                <label className="text-xs font-bold text-gray-700">Session Date:</label>
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold bg-gray-50"
                />
                <select
                  value={attSlotId ? `slot:${attSlotId}` : `period:${attPeriod}`}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('slot:')) {
                      const slot = matchingAttSlots.find((s) => s.id === val.slice(5));
                      if (slot) {
                        setAttSlotId(slot.id);
                        setAttPeriod(slot.periodNumber);
                      }
                    } else if (val.startsWith('period:')) {
                      setAttSlotId('');
                      setAttPeriod(Number(val.slice(7)) || 1);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold bg-gray-50"
                >
                  {attDaySlots.length > 0 && (
                    <optgroup label={`${attWeekday || 'Day'} Timetable`}>
                      {attDaySlots.map((slot) => {
                        const isOwn =
                          slot.subjectId === selectedCourse.subjectId ||
                          slot.subjectCode === selectedCourse.code;
                        return (
                          <option key={slot.id} value={`slot:${slot.id}`} disabled={!isOwn}>
                            Period {slot.periodNumber} · {slot.subjectCode} ({formatSlotTimeRange(slot.startTime, slot.endTime)})
                            {isOwn ? '' : ' — Other Subject'}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {matchingAttSlots.length === 0 && (
                    <optgroup label={attDaySlots.length > 0 ? 'Extra / Substitution' : `No Slots (${attWeekday || 'Date'})`}>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                        <option key={p} value={`period:${p}`}>
                          Period {p}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {savedSessionForAttDate ? (
                  isAttDirty ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                      Saved Session · Unsaved Changes
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Saved Session ({savedSessionForAttDate.presentCount}/{savedSessionForAttDate.totalCount} Present)
                    </span>
                  )
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-gray-100 text-gray-600 border border-gray-200">
                    Unsaved Draft
                  </span>
                )}
              </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setIsAttWizardOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CalendarCheck size={13} />
                <span>Mark Class Attendance</span>
              </button>
              <button
                type="button"
                disabled={isSavingAtt || isLoadingAtt}
                onClick={handleSaveAttendance}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSavingAtt ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                <span>{isSavingAtt ? 'Saving...' : 'Save Attendance'}</span>
              </button>
            </div>
          </div>

          {isLoadingAtt ? (
            <div className="py-10 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin text-blue-600" />
              <span>Loading session roster...</span>
            </div>
          ) : courseStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">No students enrolled in {selectedCourse.className}.</div>
          ) : (
            <div className="divide-y divide-gray-100">
              {courseStudents.map((stu) => {
                const isPresent = attMap[stu.id] ?? true;
                return (
                  <div key={stu.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar name={stu.name} size="sm" variant="blue" />
                      <div className="min-w-0">
                        <div className="font-bold text-gray-900 truncate">{stu.name}</div>
                        <div className="font-mono text-[10.5px] text-gray-500">{stu.usn || 'No USN'}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAttMap((prev) => ({ ...prev, [stu.id]: true }))}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          isPresent
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        <CheckCircle2 size={12} /> Present
                      </button>
                      <button
                        type="button"
                        onClick={() => setAttMap((prev) => ({ ...prev, [stu.id]: false }))}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          !isPresent
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        <XCircle size={12} /> Absent
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>

          {/* Past Sessions History */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Clock size={15} className="text-gray-700" />
                <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">
                  Past Sessions ({pastSessions.length})
                </h4>
              </div>
              <span className="text-[11px] text-gray-500 font-medium">
                {selectedCourse.className} · {selectedCourse.code}
              </span>
            </div>

            {isLoadingAttHistory ? (
              <div className="py-6 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-blue-600" />
                <span>Loading past sessions...</span>
              </div>
            ) : pastSessions.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-400">
                No saved attendance sessions yet for {selectedCourse.code}.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {pastSessions.map((session) => {
                  const isActiveSession = savedSessionForAttDate?.sessionKey === session.sessionKey;
                  return (
                    <button
                      key={session.sessionKey}
                      type="button"
                      onClick={() => {
                        setAttDate(session.date);
                        setAttPeriod(session.periodNumber);
                        setAttSlotId(session.timetableSlotId || '');
                        const nextMap: Record<string, boolean> = {};
                        courseStudents.forEach((s) => {
                          nextMap[s.id] = session.records[s.id] ?? true;
                        });
                        setAttMap(nextMap);
                      }}
                      className={`w-full py-2.5 px-3 rounded-xl flex items-center justify-between gap-3 text-xs text-left transition-colors cursor-pointer ${
                        isActiveSession
                          ? 'bg-blue-50/70 border border-blue-200'
                          : 'hover:bg-gray-50 border border-transparent'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <Calendar size={14} className={isActiveSession ? 'text-blue-600 shrink-0' : 'text-gray-400 shrink-0'} />
                        <span className="font-mono font-bold text-gray-900">{session.date}</span>
                        <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-bold">
                          Period {session.periodNumber}{session.timeRange ? ` (${session.timeRange})` : ''}
                        </span>
                        {isActiveSession && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold">
                            Loaded
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {session.presentCount} / {session.totalCount} Present
                        </span>
                        <ChevronRight size={14} className="text-gray-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: IA MARKS */}
      {workspaceTab === 'ia' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div>
              <h4 className="text-sm font-black text-gray-900">Internal Assessment Marks</h4>
              <p className="text-[11px] text-gray-500">
                Configured Max Marks: <strong>{iaMaxMarks}</strong> per test · <strong>{iaTestCount}</strong> IA test{iaTestCount === 1 ? '' : 's'}
                {subjectCfg?.isMarksLocked && (
                  <span className="ml-2 text-rose-600 font-bold">· Ledger Locked</span>
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={isSavingIA || isLoadingIA || Boolean(subjectCfg?.isMarksLocked)}
              onClick={handleSaveIA}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 self-start sm:self-auto cursor-pointer"
            >
              {isSavingIA ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>{isSavingIA ? 'Saving...' : 'Save IA Marks'}</span>
            </button>
          </div>

          {isLoadingIA ? (
            <div className="py-10 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin text-blue-600" />
              <span>Loading IA marks...</span>
            </div>
          ) : courseStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">No students enrolled in {selectedCourse.className}.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                    <th className="py-2.5 px-3">USN</th>
                    <th className="py-2.5 px-3">Student</th>
                    {Array.from({ length: iaTestCount }, (_, idx) => idx + 1).map((iaNo) => (
                      <th key={iaNo} className="py-2.5 px-3 text-center">
                        IA-{iaNo} (/{iaMaxMarks})
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right">Total / Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {courseStudents.map((stu) => {
                    const enteredVals = Array.from({ length: iaTestCount }, (_, idx) => {
                      const raw = iaDraft[stu.id]?.[idx + 1];
                      return raw !== undefined && raw.trim() !== '' ? Number(raw) : null;
                    }).filter((v): v is number => v !== null && Number.isFinite(v));

                    const total = enteredVals.reduce((acc, v) => acc + v, 0);
                    const avg = enteredVals.length > 0 ? (total / enteredVals.length).toFixed(1) : '—';

                    return (
                      <tr key={stu.id} className="hover:bg-gray-50/60">
                        <td className="py-2.5 px-3 font-mono font-semibold text-gray-700">{stu.usn || '—'}</td>
                        <td className="py-2.5 px-3 font-bold text-gray-900">{stu.name}</td>
                        {Array.from({ length: iaTestCount }, (_, idx) => idx + 1).map((iaNo) => (
                          <td key={iaNo} className="py-2.5 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              max={iaMaxMarks}
                              disabled={Boolean(subjectCfg?.isMarksLocked)}
                              value={iaDraft[stu.id]?.[iaNo] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setIaDraft((prev) => ({
                                  ...prev,
                                  [stu.id]: {
                                    ...(prev[stu.id] || {}),
                                    [iaNo]: val,
                                  },
                                }));
                              }}
                              placeholder="—"
                              className="w-16 px-2 py-1 text-center rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:border-black font-bold text-xs"
                            />
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-800">
                          {enteredVals.length > 0 ? `${total} (${avg})` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: ASSIGNMENTS */}
      {workspaceTab === 'assignments' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-700">Assignment Slot:</span>
              <select
                value={selectedAssignmentNo}
                onChange={(e) => setSelectedAssignmentNo(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold"
              >
                {[1, 2, 3, 4].map((no) => (
                  <option key={no} value={no}>
                    Assignment #{no} (Max {assignMaxMarks})
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-gray-500">
                {visibleAssignments.length} published assignment{visibleAssignments.length === 1 ? '' : 's'}
              </span>
            </div>

            <button
              type="button"
              disabled={isSavingAssign || isLoadingAssign}
              onClick={handleSaveAssignmentMarks}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 self-start sm:self-auto cursor-pointer"
            >
              {isSavingAssign ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>{isSavingAssign ? 'Saving...' : 'Save Marks'}</span>
            </button>
          </div>

          {isLoadingAssign ? (
            <div className="py-10 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin text-emerald-600" />
              <span>Loading assignments & submissions...</span>
            </div>
          ) : courseStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">No students enrolled in {selectedCourse.className}.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                    <th className="py-2.5 px-3">USN</th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">Submission Status</th>
                    <th className="py-2.5 px-3 text-right">Marks (/{assignMaxMarks})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {courseStudents.map((stu) => {
                    const stuSub = submissions.find((s) => s.student_id === stu.id);
                    const status = stuSub ? stuSub.status : 'pending';
                    return (
                      <tr key={stu.id} className="hover:bg-gray-50/60">
                        <td className="py-2.5 px-3 font-mono font-semibold text-gray-700">{stu.usn || '—'}</td>
                        <td className="py-2.5 px-3 font-bold text-gray-900">{stu.name}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              status === 'submitted' || status === 'graded'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            max={assignMaxMarks}
                            value={assignDraft[stu.id] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAssignDraft((prev) => ({ ...prev, [stu.id]: val }));
                            }}
                            placeholder="—"
                            className="w-20 px-2 py-1 text-right rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:border-black font-bold text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: CONSOLIDATED STUDENT PERFORMANCE & SHORTAGE LEDGER */}
      {workspaceTab === 'reports' && (() => {
        const ledgerConfig = {
          attendanceCutoffPct: subjectCfg?.attendanceShortageThreshold ?? 75,
          iaMaxMarks: subjectCfg?.iaMaxMarks ?? 25,
          iaTestCount: subjectCfg?.iaTestCount ?? 2,
          assignmentMaxMarks: subjectCfg?.assignmentMaxMarks ?? 10,
          minPassPct: subjectCfg?.passingMarksPercent ?? 40,
        };

        const ledgerRows = buildSubjectPerformanceLedger({
          students: courseStudents,
          attendanceRows: subjectAttRows,
          iaRows,
          assignmentRows: assignmentMarks,
          config: ledgerConfig,
        });

        const filteredRows = filterSubjectPerformanceLedger(ledgerRows, reportFilter);
        const conductedRows = ledgerRows.filter((r) => r.totalSessions > 0 && r.attendancePct !== null);
        const avgAtt = conductedRows.length > 0
          ? Number((conductedRows.reduce((acc, r) => acc + (r.attendancePct ?? 0), 0) / conductedRows.length).toFixed(1))
          : null;
        const shortageCount = ledgerRows.filter((r) => r.hasShortage).length;
        const lowIaCount = ledgerRows.filter((r) => r.hasLowIa).length;
        const isLoadingReport = isLoadingAttHistory || isLoadingIA || isLoadingAssign;

        const filterLabels: Record<LedgerFilterType, string> = {
          all: 'All Students',
          shortage: 'Attendance Shortage',
          low_ia: 'Low IA',
        };

        return (
          <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h4 className="text-sm font-black text-gray-900">
                  Consolidated Performance & Shortage Ledger — {selectedCourse.code}
                </h4>
                <p className="text-xs text-gray-500">
                  {selectedCourse.name} · {selectedCourse.className} · Thresholds enforced from subject configuration
                </p>
              </div>
              <button
                type="button"
                disabled={filteredRows.length === 0}
                onClick={() => {
                  exportSubjectLedgerToExcel({
                    rows: filteredRows,
                    subjectCode: selectedCourse.code,
                    subjectName: selectedCourse.name,
                    classroomName: selectedCourse.className,
                    filterLabel: filterLabels[reportFilter],
                    config: ledgerConfig,
                  });
                  showToast(`Exported ${selectedCourse.code} ledger (.xlsx)`, 'success');
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
              >
                <Download size={13} /> Export Filtered Excel (.xlsx)
              </button>
            </div>

            {/* Active Subject Configuration Strip */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-gray-600">
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700">
                Att Cutoff: {ledgerConfig.attendanceCutoffPct}%
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700">
                IA Max: {ledgerConfig.iaMaxMarks}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700">
                Asg Max: {ledgerConfig.assignmentMaxMarks}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700">
                Min Pass: {ledgerConfig.minPassPct}%
              </span>
            </div>

            {/* Dynamic Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70">
                <p className="text-[11px] font-bold uppercase text-gray-500">Enrolled Students</p>
                <p className="text-2xl font-black text-gray-900 mt-1">{ledgerRows.length}</p>
              </div>
              <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70">
                <p className="text-[11px] font-bold uppercase text-gray-500">Subject Attendance Avg</p>
                <p className="text-2xl font-black text-gray-900 mt-1">{avgAtt !== null ? `${avgAtt}%` : '—'}</p>
              </div>
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70">
                <p className="text-[11px] font-bold uppercase text-amber-700">
                  Attendance Shortage (&lt;{ledgerConfig.attendanceCutoffPct}%)
                </p>
                <p className="text-2xl font-black text-amber-900 mt-1">{shortageCount}</p>
              </div>
              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/70">
                <p className="text-[11px] font-bold uppercase text-rose-700">
                  Low IA (&lt;{ledgerConfig.minPassPct}%)
                </p>
                <p className="text-2xl font-black text-rose-900 mt-1">{lowIaCount}</p>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {([
                { id: 'all', label: `All Students (${ledgerRows.length})` },
                { id: 'shortage', label: `Attendance Shortage (${shortageCount})` },
                { id: 'low_ia', label: `Low IA (${lowIaCount})` },
              ] as const).map((pill) => {
                const active = reportFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setReportFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-black text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Student Performance & Shortage Table */}
            {isLoadingReport ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-gray-500">
                <Loader2 size={15} className="animate-spin" /> Loading attendance, IA, and assignment records...
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="py-10 text-center text-xs font-semibold text-gray-500 border border-dashed border-gray-200 rounded-xl">
                No students match the selected filter ({filterLabels[reportFilter]}).
              </div>
            ) : (
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold uppercase text-gray-500">
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Attendance</th>
                      <th className="py-2.5 px-3 text-center">IA-1 ({ledgerConfig.iaMaxMarks})</th>
                      <th className="py-2.5 px-3 text-center">IA-2 ({ledgerConfig.iaMaxMarks})</th>
                      <th className="py-2.5 px-3 text-center">IA Avg</th>
                      <th className="py-2.5 px-3 text-center">Assignment ({ledgerConfig.assignmentMaxMarks})</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {filteredRows.map((row) => (
                      <tr key={row.studentId} className="hover:bg-gray-50/60">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-gray-900">{row.studentName}</div>
                          <div className="text-[11px] font-mono text-gray-500">{row.usn}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          {row.totalSessions > 0 && row.attendancePct !== null ? (
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-800">
                                {row.attended}/{row.totalSessions}
                              </span>
                              <span
                                className={`font-bold ${
                                  row.hasShortage ? 'text-amber-700' : 'text-emerald-700'
                                }`}
                              >
                                ({row.attendancePct}%)
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">No sessions</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold">
                          {row.ia1 !== null ? (
                            <span className="text-gray-900">{row.ia1}/{ledgerConfig.iaMaxMarks}</span>
                          ) : (
                            <span className="text-gray-400 italic">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold">
                          {row.ia2 !== null ? (
                            <span className="text-gray-900">{row.ia2}/{ledgerConfig.iaMaxMarks}</span>
                          ) : (
                            <span className="text-gray-400 italic">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">
                          {row.iaAvgPct !== null ? (
                            <span className={row.hasLowIa ? 'text-rose-700' : 'text-gray-900'}>
                              {row.iaAvgPct}%
                            </span>
                          ) : (
                            <span className="text-gray-400 italic font-normal">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold">
                          {row.assignmentObtained !== null ? (
                            <span className="text-gray-900">
                              {row.assignmentObtained}/{ledgerConfig.assignmentMaxMarks}
                            </span>
                          ) : (
                            <span className="text-gray-400 italic font-normal">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              row.status === 'Eligible'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : row.status === 'Shortage'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {selectedCourse && (
        <MarkClassAttendanceModal
          isOpen={isAttWizardOpen}
          onClose={() => setIsAttWizardOpen(false)}
          courses={deduplicatedCourses}
          selectedCourse={selectedCourse}
          onSelectCourse={(course) => setSelectedCourse(course)}
          students={students}
          timetables={timetables}
          isSupabaseConfigured={isSupabaseConfigured}
          currentUserId={currentUserId}
          showToast={showToast}
          initialDate={attDate}
          initialPeriod={attPeriod}
          initialTimetableSlotId={attSlotId || null}
          onSaved={async (records, meta) => {
            setAttDate(meta.date);
            setAttPeriod(meta.period);
            setAttSlotId(meta.timetableSlotId || '');
            if (records.length > 0) {
              const nextMap: Record<string, boolean> = {};
              for (const r of records) nextMap[r.student_id] = r.present;
              setAttMap(nextMap);
              if (!isSupabaseConfigured) {
                const key = `${selectedCourse.classId}::${selectedCourse.subjectId}::${meta.date}::${meta.timetableSlotId || `p${meta.period}`}`;
                setDemoAttSessions((prev) => ({
                  ...prev,
                  [key]: {
                    period: meta.period,
                    slotId: meta.timetableSlotId || undefined,
                    timeRange:
                      meta.startTime || meta.endTime
                        ? formatSlotTimeRange(meta.startTime, meta.endTime)
                        : undefined,
                    map: nextMap,
                  },
                }));
              }
            }
            await loadSubjectAttendanceHistory();
            if (onDataSaved) await onDataSaved();
          }}
        />
      )}
    </div>
  );
};
