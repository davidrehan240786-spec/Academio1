import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IconAlertTriangle as AlertTriangle,
  IconArrowLeft as ArrowLeft,
  IconArrowRight as ArrowRight,
  IconCheck as Check,
  IconCircleCheck as CheckCircle2,
  IconClock as Clock,
  IconLoader2 as Loader2,
  IconRotateClockwise as RotateCcw,
  IconX as X,
} from '@tabler/icons-react';
import { Student, TeacherCourse, TimetableEntry } from '../../types/academic';
import {
  AttendanceRecordInsert,
  AttendanceRecordRow,
  AttendanceSessionRow,
  listAttendanceSessions,
  listSubjectAttendance,
  saveSessionAndAttendanceRecords,
} from '../../lib/supabase';
import {
  formatSlotTimeRange,
  getTimetableSlotsForDate,
  getWeekdayFromIsoDate,
} from '../../lib/attendance-sessions';

interface MarkClassAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  courses: TeacherCourse[];
  selectedCourse: TeacherCourse;
  onSelectCourse: (course: TeacherCourse) => void;
  students: Student[];
  isSupabaseConfigured: boolean;
  currentUserId?: string;
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  timetables?: TimetableEntry[];
  onSaved?: (
    records: AttendanceRecordInsert[],
    meta: {
      course: TeacherCourse;
      date: string;
      period: number;
      timetableSlotId?: string | null;
      startTime?: string | null;
      endTime?: string | null;
      sessionId?: string;
      topic: string;
      presentCount: number;
      absentCount: number;
      totalCount: number;
    }
  ) => Promise<void> | void;
  initialDate?: string;
  initialPeriod?: number;
  initialTimetableSlotId?: string | null;
  initialTopic?: string;
}

type WizardStep = 1 | 2 | 3;

export const MarkClassAttendanceModal: React.FC<MarkClassAttendanceModalProps> = ({
  isOpen,
  onClose,
  courses,
  selectedCourse,
  onSelectCourse,
  students,
  isSupabaseConfigured,
  currentUserId,
  showToast,
  timetables = [],
  onSaved,
  initialDate,
  initialPeriod = 1,
  initialTimetableSlotId = null,
  initialTopic = '',
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [attendanceDate, setAttendanceDate] = useState<string>(
    initialDate || new Date().toISOString().split('T')[0]
  );
  const [attendancePeriod, setAttendancePeriod] = useState<number>(initialPeriod);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(initialTimetableSlotId || '');
  const [attendanceTopic, setAttendanceTopic] = useState<string>(initialTopic);
  // undefined = Unmarked, true = Present, false = Absent (local session state only until Final Submit)
  const [studentAttendanceMap, setStudentAttendanceMap] = useState<Record<string, boolean | undefined>>({});
  const [subjectRecords, setSubjectRecords] = useState<AttendanceRecordRow[]>([]);
  const [subjectSessions, setSubjectSessions] = useState<AttendanceSessionRow[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [submittedSummary, setSubmittedSummary] = useState<{
    presentCount: number;
    absentCount: number;
    totalCount: number;
    date: string;
    period: number;
    timeRange?: string;
    course: TeacherCourse;
  } | null>(null);

  const isSelectedCourseAuthorized = useMemo(
    () =>
      courses.some(
        (c) =>
          c.classId === selectedCourse.classId &&
          c.subjectId === selectedCourse.subjectId
      ),
    [courses, selectedCourse.classId, selectedCourse.subjectId]
  );

  const courseStudents = useMemo(() => {
    if (isSupabaseConfigured) {
      return students.filter((s) => s.classId === selectedCourse.classId);
    }
    return students.filter(
      (s) => s.classId === selectedCourse.classId || s.classId === 'cls-1'
    );
  }, [isSupabaseConfigured, students, selectedCourse.classId]);

  const sessionWeekday = useMemo(
    () => getWeekdayFromIsoDate(attendanceDate),
    [attendanceDate]
  );

  const dayTimetableSlots = useMemo(
    () => getTimetableSlotsForDate(timetables, selectedCourse.classId, attendanceDate),
    [timetables, selectedCourse.classId, attendanceDate]
  );

  const matchingSubjectSlots = useMemo(
    () =>
      dayTimetableSlots.filter(
        (slot) =>
          slot.subjectId === selectedCourse.subjectId ||
          slot.subjectCode === selectedCourse.code
      ),
    [dayTimetableSlots, selectedCourse.subjectId, selectedCourse.code]
  );

  const activeTimetableSlot = useMemo(
    () => matchingSubjectSlots.find((s) => s.id === selectedSlotId) || null,
    [matchingSubjectSlots, selectedSlotId]
  );

  const matchedExistingSession = useMemo(() => {
    if (!isSupabaseConfigured || !attendanceDate) return null;
    if (selectedSlotId) {
      return (
        subjectSessions.find(
          (s) => s.session_date === attendanceDate && s.timetable_slot_id === selectedSlotId
        ) || null
      );
    }
    return (
      subjectSessions.find(
        (s) =>
          s.session_date === attendanceDate &&
          !s.timetable_slot_id &&
          s.period_number === attendancePeriod
      ) || null
    );
  }, [isSupabaseConfigured, subjectSessions, attendanceDate, selectedSlotId, attendancePeriod]);

  const syncTogglesForSession = useCallback(
    (
      date: string,
      period: number,
      slotId: string,
      sessions: AttendanceSessionRow[],
      records: AttendanceRecordRow[]
    ) => {
      if (!isSupabaseConfigured) {
        setStudentAttendanceMap({});
        setCurrentIndex(0);
        return;
      }

      const targetSession = slotId
        ? sessions.find((s) => s.session_date === date && s.timetable_slot_id === slotId)
        : sessions.find(
            (s) => s.session_date === date && !s.timetable_slot_id && s.period_number === period
          );

      const matchingRecords = targetSession
        ? records.filter((r) => r.session_id === targetSession.id)
        : records.filter(
            (r) =>
              !r.session_id &&
              r.date_attended === date &&
              (r.period_number || 1) === period
          );

      if (matchingRecords.length > 0) {
        const next: Record<string, boolean | undefined> = {};
        for (const rec of matchingRecords) {
          next[rec.student_id] = rec.present;
        }
        setStudentAttendanceMap(next);
        if (targetSession?.topic) {
          setAttendanceTopic(targetSession.topic);
        }
      } else {
        setStudentAttendanceMap({});
      }
      setCurrentIndex(0);
    },
    [isSupabaseConfigured]
  );

  // Reset wizard when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const initDate = initialDate || new Date().toISOString().split('T')[0];
    const initSlots = getTimetableSlotsForDate(timetables, selectedCourse.classId, initDate).filter(
      (s) => s.subjectId === selectedCourse.subjectId || s.subjectCode === selectedCourse.code
    );
    const preferredSlot =
      (initialTimetableSlotId && initSlots.find((s) => s.id === initialTimetableSlotId)) ||
      initSlots.find((s) => s.periodNumber === initialPeriod) ||
      initSlots[0] ||
      null;

    setStep(1);
    setCurrentIndex(0);
    setSubmittedSummary(null);
    setIsSaving(false);
    setAttendanceDate(initDate);
    setSelectedSlotId(preferredSlot ? preferredSlot.id : '');
    setAttendancePeriod(preferredSlot ? preferredSlot.periodNumber : initialPeriod);
    setAttendanceTopic(initialTopic);
  }, [
    isOpen,
    initialDate,
    initialPeriod,
    initialTimetableSlotId,
    initialTopic,
    timetables,
    selectedCourse.classId,
    selectedCourse.subjectId,
    selectedCourse.code,
  ]);

  // Fetch existing sessions & records for selected accepted allocation
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadRecords = async () => {
      if (
        !isSupabaseConfigured ||
        !isSelectedCourseAuthorized ||
        !selectedCourse.classId ||
        !selectedCourse.subjectId
      ) {
        setSubjectRecords([]);
        setSubjectSessions([]);
        syncTogglesForSession(attendanceDate, attendancePeriod, selectedSlotId, [], []);
        return;
      }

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
      if (cancelled) return;

      const sessions = !sessRes.error && sessRes.data ? sessRes.data : [];
      const rows = !recRes.error && recRes.data ? recRes.data : [];
      setSubjectSessions(sessions);
      setSubjectRecords(rows);
      syncTogglesForSession(attendanceDate, attendancePeriod, selectedSlotId, sessions, rows);
    };

    loadRecords();
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    isSupabaseConfigured,
    isSelectedCourseAuthorized,
    selectedCourse.classId,
    selectedCourse.subjectId,
    attendanceDate,
    attendancePeriod,
    selectedSlotId,
    syncTogglesForSession,
  ]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unmarked = 0;
    for (const s of courseStudents) {
      const val = studentAttendanceMap[s.id];
      if (val === true) present += 1;
      else if (val === false) absent += 1;
      else unmarked += 1;
    }
    return { present, absent, unmarked, total: courseStudents.length };
  }, [courseStudents, studentAttendanceMap]);

  if (!isOpen) return null;

  const handleDateChange = (newDate: string) => {
    setAttendanceDate(newDate);
    const nextSlots = getTimetableSlotsForDate(timetables, selectedCourse.classId, newDate).filter(
      (s) => s.subjectId === selectedCourse.subjectId || s.subjectCode === selectedCourse.code
    );
    const nextSlot = nextSlots[0] || null;
    const nextSlotId = nextSlot ? nextSlot.id : '';
    const nextPeriod = nextSlot ? nextSlot.periodNumber : 1;
    setSelectedSlotId(nextSlotId);
    setAttendancePeriod(nextPeriod);
    syncTogglesForSession(newDate, nextPeriod, nextSlotId, subjectSessions, subjectRecords);
  };

  const handlePeriodSelection = (rawValue: string) => {
    if (rawValue.startsWith('slot:')) {
      const slotId = rawValue.slice(5);
      const slot = matchingSubjectSlots.find((s) => s.id === slotId);
      if (slot) {
        setSelectedSlotId(slot.id);
        setAttendancePeriod(slot.periodNumber);
        syncTogglesForSession(attendanceDate, slot.periodNumber, slot.id, subjectSessions, subjectRecords);
      }
    } else if (rawValue.startsWith('period:')) {
      const periodNum = Number(rawValue.slice(7)) || 1;
      setSelectedSlotId('');
      setAttendancePeriod(periodNum);
      syncTogglesForSession(attendanceDate, periodNum, '', subjectSessions, subjectRecords);
    }
  };

  const handleCourseSwitch = (courseId: string) => {
    const found = courses.find((s) => s.id === courseId);
    if (found) {
      onSelectCourse(found);
      const nextSlots = getTimetableSlotsForDate(timetables, found.classId, attendanceDate).filter(
        (s) => s.subjectId === found.subjectId || s.subjectCode === found.code
      );
      const nextSlot = nextSlots[0] || null;
      setSelectedSlotId(nextSlot ? nextSlot.id : '');
      setAttendancePeriod(nextSlot ? nextSlot.periodNumber : 1);
      setCurrentIndex(0);
    }
  };

  const handleStartMarking = () => {
    if (!attendanceDate) {
      showToast('Please select a valid session date.', 'error');
      return;
    }
    if (courseStudents.length === 0) {
      showToast('No students enrolled in this classroom section.', 'error');
      return;
    }
    if (isSupabaseConfigured && !isSelectedCourseAuthorized) {
      showToast('Unauthorized: You are not assigned to this classroom and subject.', 'error');
      return;
    }
    const firstUnmarkedIdx = courseStudents.findIndex((s) => studentAttendanceMap[s.id] === undefined);
    setCurrentIndex(firstUnmarkedIdx >= 0 ? firstUnmarkedIdx : 0);
    setStep(2);
  };

  const handleMarkCurrent = (present: boolean) => {
    const stu = courseStudents[currentIndex];
    if (!stu) return;
    setStudentAttendanceMap((prev) => ({
      ...prev,
      [stu.id]: present,
    }));
    if (currentIndex < courseStudents.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setStep(3);
    }
  };

  const handleRetrieve = () => {
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      const prevStu = courseStudents[prevIdx];
      if (prevStu) {
        setStudentAttendanceMap((prev) => {
          const next = { ...prev };
          delete next[prevStu.id];
          return next;
        });
      }
      setCurrentIndex(prevIdx);
    } else {
      const firstStu = courseStudents[0];
      if (firstStu && studentAttendanceMap[firstStu.id] !== undefined) {
        setStudentAttendanceMap((prev) => {
          const next = { ...prev };
          delete next[firstStu.id];
          return next;
        });
      }
    }
  };

  const handlePrevStudent = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleFinalSubmit = async () => {
    if (isSaving) return;
    if (!attendanceDate) {
      showToast('Please select a valid session date.', 'error');
      return;
    }
    if (courseStudents.length === 0) {
      showToast('Cannot record attendance: No students enrolled in this classroom.', 'error');
      return;
    }
    if (counts.unmarked > 0) {
      showToast(`Please mark all ${counts.unmarked} remaining student(s) before final submission.`, 'warning');
      return;
    }

    const activeTimeRange = activeTimetableSlot
      ? formatSlotTimeRange(activeTimetableSlot.startTime, activeTimetableSlot.endTime)
      : undefined;

    if (isSupabaseConfigured) {
      if (!isSelectedCourseAuthorized) {
        showToast('Unauthorized: You are not assigned to this classroom and subject.', 'error');
        return;
      }

      setIsSaving(true);
      try {
        const recordsPayload = courseStudents.map((student) => ({
          classroom_id: selectedCourse.classId,
          subject_id: selectedCourse.subjectId,
          date_attended: attendanceDate,
          student_id: student.id,
          present: studentAttendanceMap[student.id] === true,
          recorded_by: currentUserId || null,
        }));

        const res = await saveSessionAndAttendanceRecords({
          classroomId: selectedCourse.classId,
          subjectId: selectedCourse.subjectId,
          sessionDate: attendanceDate,
          periodNumber: attendancePeriod,
          timetableSlotId: activeTimetableSlot?.id || null,
          startTime: activeTimetableSlot?.startTime || null,
          endTime: activeTimetableSlot?.endTime || null,
          topic: attendanceTopic.trim() || null,
          records: recordsPayload,
        });
        if (res.error || !res.data) {
          showToast(`Failed to save attendance: ${res.error || 'Unknown error'}`, 'error');
          return;
        }

        setSubmittedSummary({
          presentCount: counts.present,
          absentCount: counts.absent,
          totalCount: counts.total,
          date: attendanceDate,
          period: attendancePeriod,
          timeRange: activeTimeRange,
          course: selectedCourse,
        });
        showToast(
          `Saved attendance for ${selectedCourse.name} (${attendanceDate} · Period ${attendancePeriod}): ${counts.present} Present, ${counts.absent} Absent`,
          'success'
        );
        if (onSaved) {
          await onSaved(res.data.records, {
            course: selectedCourse,
            date: attendanceDate,
            period: attendancePeriod,
            timetableSlotId: activeTimetableSlot?.id || null,
            startTime: activeTimetableSlot?.startTime || null,
            endTime: activeTimetableSlot?.endTime || null,
            sessionId: res.data.session.id,
            topic: attendanceTopic.trim(),
            presentCount: counts.present,
            absentCount: counts.absent,
            totalCount: counts.total,
          });
        }
      } finally {
        setIsSaving(false);
      }
    } else {
      setSubmittedSummary({
        presentCount: counts.present,
        absentCount: counts.absent,
        totalCount: counts.total,
        date: attendanceDate,
        period: attendancePeriod,
        timeRange: activeTimeRange,
        course: selectedCourse,
      });
      showToast(
        `Recorded attendance for ${selectedCourse.name} (${attendanceDate}, Period ${attendancePeriod}): ${counts.present}/${counts.total} Present`,
        'success'
      );
      if (onSaved) {
        await onSaved([], {
          course: selectedCourse,
          date: attendanceDate,
          period: attendancePeriod,
          timetableSlotId: activeTimetableSlot?.id || null,
          startTime: activeTimetableSlot?.startTime || null,
          endTime: activeTimetableSlot?.endTime || null,
          topic: attendanceTopic.trim(),
          presentCount: counts.present,
          absentCount: counts.absent,
          totalCount: counts.total,
        });
      }
    }
  };

  const hasExistingSession = isSupabaseConfigured && Boolean(matchedExistingSession);
  const currentStudent = courseStudents[currentIndex];
  const currentStudentStatus = currentStudent ? studentAttendanceMap[currentStudent.id] : undefined;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-5 shadow-xl border border-slate-200 max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="min-w-0 pr-2">
            <h3 className="font-bold text-base text-slate-900 truncate">Mark Class Attendance</h3>
            <p className="text-xs text-slate-500 truncate">
              {selectedCourse.code} · {selectedCourse.name} · {selectedCourse.className}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-800 shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* 3-Step Wizard Indicator */}
        {!submittedSummary && (
          <div className="grid grid-cols-3 gap-2 py-2.5 border-b border-slate-100 text-[11px] font-bold">
            {[
              { num: 1 as const, label: '1. Session Details' },
              { num: 2 as const, label: '2. Mark Students' },
              { num: 3 as const, label: '3. Attendance Report' },
            ].map((item) => {
              const isActive = step === item.num;
              const isCompleted = step > item.num;
              return (
                <div
                  key={item.num}
                  className={`px-2.5 py-1.5 rounded-lg text-center border transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900'
                      : isCompleted
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-50 text-slate-400 border-slate-200'
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
        )}

        {/* Modal Body */}
        <div className="py-3 sm:py-4 space-y-3.5 flex-1 overflow-y-auto custom-scrollbar">
          {submittedSummary ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 size={26} />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-black text-slate-900">Attendance Submitted Successfully</h4>
                <p className="text-xs text-slate-500">
                  {submittedSummary.course.code} · {submittedSummary.course.name} ({submittedSummary.course.className})
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  {submittedSummary.date} · Period {submittedSummary.period}
                  {submittedSummary.timeRange ? ` (${submittedSummary.timeRange})` : ''}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2.5 max-w-sm mx-auto text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-700 uppercase">Present</div>
                  <div className="text-lg font-black text-emerald-800">{submittedSummary.presentCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700 uppercase">Absent</div>
                  <div className="text-lg font-black text-rose-800">{submittedSummary.absentCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Total</div>
                  <div className="text-lg font-black text-slate-900">{submittedSummary.totalCount}</div>
                </div>
              </div>
            </div>
          ) : step === 1 ? (
            <>
              {hasExistingSession && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-xs font-medium flex items-center gap-2">
                  <Clock size={14} className="shrink-0 text-blue-600" />
                  <span>
                    Existing attendance records found for {attendanceDate} (Period {attendancePeriod}). Final submission will update this period session without affecting other periods.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-500 font-semibold mb-1 text-[11px]">Session Date</label>
                  <input
                    type="date"
                    value={attendanceDate}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-semibold mb-1 text-[11px]">
                    Timetable Period {sessionWeekday ? `(${sessionWeekday})` : ''}
                  </label>
                  <select
                    value={selectedSlotId ? `slot:${selectedSlotId}` : `period:${attendancePeriod}`}
                    onChange={(e) => handlePeriodSelection(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                  >
                    {dayTimetableSlots.length > 0 && (
                      <optgroup label={`${sessionWeekday || 'Day'} Timetable (${selectedCourse.className})`}>
                        {dayTimetableSlots.map((slot) => {
                          const isOwnSubject =
                            slot.subjectId === selectedCourse.subjectId ||
                            slot.subjectCode === selectedCourse.code;
                          return (
                            <option
                              key={slot.id}
                              value={`slot:${slot.id}`}
                              disabled={!isOwnSubject}
                            >
                              Period {slot.periodNumber} · {slot.subjectCode} ({formatSlotTimeRange(slot.startTime, slot.endTime)})
                              {isOwnSubject ? '' : ' — Other Subject'}
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
                    {matchingSubjectSlots.length === 0 && (
                      <optgroup
                        label={
                          dayTimetableSlots.length > 0
                            ? 'Extra / Substitution Period'
                            : `No Timetable Slots (${sessionWeekday || 'Date'})`
                        }
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                          <option key={p} value={`period:${p}`}>
                            Period {p} (Unscheduled / Extra)
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-semibold mb-1 text-[11px]">Selected Batch</label>
                  <select
                    value={selectedCourse.id}
                    onChange={(e) => handleCourseSwitch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                  >
                    {courses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.className}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 font-semibold mb-1 text-[11px]">Lecture Topic Covered</label>
                <input
                  type="text"
                  placeholder="Topic (optional)"
                  value={attendanceTopic}
                  onChange={(e) => setAttendanceTopic(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Enrolled Students</span>
                <span className="font-black text-slate-900">{courseStudents.length} Students</span>
              </div>
            </>
          ) : step === 2 ? (
            <>
              {/* Progress & Live Counts */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-slate-900">
                    Student {courseStudents.length > 0 ? currentIndex + 1 : 0} of {courseStudents.length}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Present: {counts.present}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                      Absent: {counts.absent}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      Unmarked: {counts.unmarked}
                    </span>
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-900 transition-all duration-200"
                    style={{
                      width: `${
                        courseStudents.length > 0
                          ? Math.round(((counts.present + counts.absent) / courseStudents.length) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Single Student Card */}
              {currentStudent ? (
                <div className="p-5 sm:p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Roll Call Card
                      </div>
                      <h4 className="text-lg font-black text-slate-900 mt-1 truncate">
                        {currentStudent.name}
                      </h4>
                      <p className="text-xs font-mono font-bold text-slate-600 mt-0.5">
                        {currentStudent.usn || 'No USN'}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
                        currentStudentStatus === true
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : currentStudentStatus === false
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-white text-slate-500 border-slate-200'
                      }`}
                    >
                      {currentStudentStatus === true
                        ? 'Present'
                        : currentStudentStatus === false
                          ? 'Absent'
                          : 'Unmarked'}
                    </span>
                  </div>

                  {/* Three Primary Actions: Absent, Retrieve, Present */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleMarkCurrent(false)}
                      className="py-3 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <X size={16} />
                      <span>Absent</span>
                    </button>
                    <button
                      type="button"
                      disabled={currentIndex === 0 && currentStudentStatus === undefined}
                      onClick={handleRetrieve}
                      className="py-3 px-3 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-800 border border-slate-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw size={15} />
                      <span>Retrieve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkCurrent(true)}
                      className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <Check size={16} />
                      <span>Present</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  No students enrolled in this classroom section.
                </div>
              )}
            </>
          ) : (
            /* Step 3: Attendance Report */
            <>
              {hasExistingSession && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-xs font-medium flex items-center gap-2">
                  <Clock size={14} className="shrink-0 text-blue-600" />
                  <span>Existing records exist for {attendanceDate}. Final Submit will update them via upsert.</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <div className="text-[10px] font-bold text-emerald-700 uppercase">Present</div>
                  <div className="text-base font-black text-emerald-800">{counts.present}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-center">
                  <div className="text-[10px] font-bold text-rose-700 uppercase">Absent</div>
                  <div className="text-base font-black text-rose-800">{counts.absent}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Unmarked</div>
                  <div className={`text-base font-black ${counts.unmarked > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                    {counts.unmarked}
                  </div>
                </div>
              </div>

              {counts.unmarked > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0 text-amber-600" />
                    <span className="font-semibold">
                      {counts.unmarked} unmarked student(s). Every student must be marked before submission.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = courseStudents.findIndex((s) => studentAttendanceMap[s.id] === undefined);
                      setCurrentIndex(idx >= 0 ? idx : 0);
                      setStep(2);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Mark Remaining
                  </button>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {courseStudents.map((stu, idx) => {
                  const status = studentAttendanceMap[stu.id];
                  return (
                    <div
                      key={stu.id}
                      className={`p-2.5 flex items-center justify-between gap-2 text-xs ${
                        status === false ? 'bg-rose-50/40' : status === undefined ? 'bg-amber-50/30' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {idx + 1}. {stu.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{stu.usn || 'No USN'}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setStudentAttendanceMap((prev) => ({ ...prev, [stu.id]: true }))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            status === true
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50'
                          }`}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setStudentAttendanceMap((prev) => ({ ...prev, [stu.id]: false }))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            status === false
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
                          }`}
                        >
                          Absent
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          {submittedSummary ? (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !attendanceDate ||
                  courseStudents.length === 0 ||
                  (isSupabaseConfigured && !isSelectedCourseAuthorized)
                }
                onClick={handleStartMarking}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Next: Mark Students</span>
                <ArrowRight size={14} />
              </button>
            </>
          ) : step === 2 ? (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft size={13} />
                  <span>Session Details</span>
                </button>
                {currentIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrevStudent}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Prev Student
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Review Report</span>
                <ArrowRight size={14} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={
                  isSaving ||
                  counts.unmarked > 0 ||
                  courseStudents.length === 0 ||
                  (isSupabaseConfigured && !isSelectedCourseAuthorized)
                }
                onClick={handleFinalSubmit}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Final Submit</span>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
