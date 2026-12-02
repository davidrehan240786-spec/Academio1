import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Plus,
  Save,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AttendanceRecordInsert,
  AttendanceRecordRow,
  AssignmentMarkInsert,
  AssignmentMarkRow,
  IAMarkInsert,
  IAMarkRow,
  PersistentAssignmentRow,
  isSupabaseConfigured,
  listAssignmentMarks,
  listAssignmentSubmissions,
  listAttendanceByDate,
  listIAMarks,
  listPersistentAssignments,
  upsertAssignmentMarks,
  upsertAttendanceRecords,
  upsertIAMarks,
  AssignmentSubmissionRow,
} from '../../lib/supabase';
import { Assignment, Student, SubjectAssessmentConfig, TeacherCourse } from '../../types/academic';
import { UserAvatar } from '../ui/UserAvatar';

interface SubjectTeachingWorkspaceProps {
  courses: TeacherCourse[];
  students: Student[];
  currentUserId: string;
  getSubjectConfig: (subjectCode: string) => SubjectAssessmentConfig;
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
  const [attMap, setAttMap] = useState<Record<string, boolean>>({});
  const [isLoadingAtt, setIsLoadingAtt] = useState(false);
  const [isSavingAtt, setIsSavingAtt] = useState(false);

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

  const courseStudents = useMemo(() => {
    if (!selectedCourse) return [];
    return students
      .filter((s) => s.classId === selectedCourse.classId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, selectedCourse]);

  const subjectCfg = useMemo(
    () => (selectedCourse ? getSubjectConfig(selectedCourse.code) : null),
    [selectedCourse, getSubjectConfig]
  );

  // Load Attendance for selectedCourse + attDate
  useEffect(() => {
    let cancelled = false;
    if (!selectedCourse || workspaceTab !== 'attendance') return;

    const defaults: Record<string, boolean> = {};
    courseStudents.forEach((s) => {
      defaults[s.id] = true;
    });

    if (!isSupabaseConfigured) {
      setAttMap(defaults);
      return;
    }

    const loadAtt = async () => {
      setIsLoadingAtt(true);
      try {
        const res = await listAttendanceByDate({
          classroomId: selectedCourse.classId,
          subjectId: selectedCourse.subjectId,
          date: attDate,
        });
        if (cancelled) return;
        const rows = (res.data ?? []) as AttendanceRecordRow[];
        if (rows.length > 0) {
          const loaded: Record<string, boolean> = { ...defaults };
          rows.forEach((r) => {
            loaded[r.student_id] = r.present;
          });
          setAttMap(loaded);
        } else {
          setAttMap(defaults);
        }
      } finally {
        if (!cancelled) setIsLoadingAtt(false);
      }
    };

    loadAtt();
    return () => {
      cancelled = true;
    };
  }, [selectedCourse?.id, attDate, workspaceTab, courseStudents.length]);

  // Load IA Marks for selectedCourse
  useEffect(() => {
    let cancelled = false;
    if (!selectedCourse || workspaceTab !== 'ia') return;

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
    if (!selectedCourse || workspaceTab !== 'assignments') return;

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
        const payload: AttendanceRecordInsert[] = courseStudents.map((s) => ({
          classroom_id: selectedCourse.classId,
          subject_id: selectedCourse.subjectId,
          date_attended: attDate,
          student_id: s.id,
          present: attMap[s.id] ?? true,
          recorded_by: currentUserId || null,
        }));
        const { error } = await upsertAttendanceRecords(payload);
        if (error) {
          showToast(`Failed to save attendance: ${error}`, 'error');
          return;
        }
        await onDataSaved?.();
      }
      showToast(`Attendance saved for ${selectedCourse.code} (${attDate})`, 'success');
    } finally {
      setIsSavingAtt(false);
    }
  };

  const handleSaveIA = async () => {
    if (!selectedCourse || !subjectCfg) return;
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
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-purple-50 hover:bg-purple-600 hover:text-white text-purple-700 transition-colors cursor-pointer"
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

          <div className="flex flex-wrap items-center gap-1 bg-gray-100/80 p-1 rounded-xl self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setWorkspaceTab('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                workspaceTab === 'overview' ? 'bg-white text-black shadow-2xs' : 'text-gray-600 hover:text-black'
              }`}
            >
              <Users size={13} />
              <span>Overview & Roster</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('attendance')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                workspaceTab === 'attendance' ? 'bg-white text-black shadow-2xs' : 'text-gray-600 hover:text-black'
              }`}
            >
              <CalendarCheck size={13} />
              <span>Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('ia')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                workspaceTab === 'ia' ? 'bg-white text-black shadow-2xs' : 'text-gray-600 hover:text-black'
              }`}
            >
              <Award size={13} />
              <span>IA Marks</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('assignments')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                workspaceTab === 'assignments' ? 'bg-white text-black shadow-2xs' : 'text-gray-600 hover:text-black'
              }`}
            >
              <FileText size={13} />
              <span>Assignments</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('reports')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                workspaceTab === 'reports' ? 'bg-white text-black shadow-2xs' : 'text-gray-600 hover:text-black'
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
                className="px-3 py-1.5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <Calendar size={15} className="text-blue-600" />
              <label className="text-xs font-bold text-gray-700">Session Date:</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold bg-gray-50"
              />
            </div>

            <button
              type="button"
              disabled={isSavingAtt || isLoadingAtt}
              onClick={handleSaveAttendance}
              className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 self-start sm:self-auto"
            >
              {isSavingAtt ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>{isSavingAtt ? 'Saving...' : 'Save Attendance'}</span>
            </button>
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
      )}

      {/* SUB-TAB 2: IA MARKS */}
      {workspaceTab === 'ia' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div>
              <h4 className="text-sm font-black text-gray-900">Internal Assessment Marks</h4>
              <p className="text-[11px] text-gray-500">
                Configured Max Marks: <strong>{iaMaxMarks}</strong> per test · <strong>{iaTestCount}</strong> IA test{iaTestCount === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              disabled={isSavingIA || isLoadingIA}
              onClick={handleSaveIA}
              className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 self-start sm:self-auto"
            >
              {isSavingIA ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>{isSavingIA ? 'Saving...' : 'Save IA Marks'}</span>
            </button>
          </div>

          {isLoadingIA ? (
            <div className="py-10 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin text-indigo-600" />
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
              className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 self-start sm:self-auto"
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

      {/* SUB-TAB 4: SUBJECT PERFORMANCE & REPORTS */}
      {workspaceTab === 'reports' && (() => {
        const conducted = courseStudents.filter((s) => (s.totalClassesHeld ?? 0) > 0);
        const avgAtt = conducted.length > 0
          ? Number((conducted.reduce((acc, s) => acc + s.overallAttendance, 0) / conducted.length).toFixed(1))
          : null;
        const threshold = subjectCfg?.attendanceShortageThreshold ?? 75;
        const shortageCount = conducted.filter((s) => s.overallAttendance < threshold).length;

        const handleExportSubjectCSV = () => {
          const header = ['USN', 'Student Name', 'Class', 'Overall Attendance %', 'Avg IA'];
          const rows = courseStudents.map((s) => [
            s.usn || '',
            `"${(s.name || '').replace(/"/g, '""')}"`,
            `"${(selectedCourse.className || '').replace(/"/g, '""')}"`,
            s.totalClassesHeld > 0 ? String(s.overallAttendance) : '0',
            s.totalIATestsTaken ? String(s.avgIA) : '0',
          ]);
          const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${selectedCourse.code}_${selectedCourse.className.replace(/\s+/g, '_')}_Report.csv`;
          a.click();
          URL.revokeObjectURL(url);
          showToast(`Exported ${selectedCourse.code} subject report CSV`, 'success');
        };

        return (
          <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h4 className="text-sm font-black text-gray-900">Subject Performance & Reports — {selectedCourse.code}</h4>
                <p className="text-xs text-gray-500">Live summary derived from enrolled roster and saved marks.</p>
              </div>
              <button
                type="button"
                onClick={handleExportSubjectCSV}
                className="px-3.5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
              >
                <Download size={13} /> Export Subject CSV
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Enrolled Students</span>
                <p className="text-lg font-black text-gray-900 mt-0.5">{courseStudents.length}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Average Attendance</span>
                <p className="text-lg font-black text-blue-700 mt-0.5">{avgAtt !== null ? `${avgAtt}%` : 'No sessions yet'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Below {threshold}% Threshold</span>
                <p className={`text-lg font-black mt-0.5 ${shortageCount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {conducted.length > 0 ? shortageCount : 0}
                </p>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
