import React, { useEffect, useMemo, useState } from 'react';
import {
  IconArrowLeft as ArrowLeft,
  IconAward as Award,
  IconBook as BookOpen,
  IconCalendar as Calendar,
  IconCircleCheck as CheckCircle2,
  IconChevronRight as ChevronRight,
  IconClock as Clock,
  IconFileText as FileText,
  IconFolders as FolderTree,
  IconSchool as GraduationCap,
  IconLoader2 as Loader2,
  IconMail as Mail,
  IconPencil as Pencil,
  IconAdjustments as Sliders,
  IconUserCheck as UserCheck,
  IconUsers as Users,
  IconCircleX as XCircle,
} from '@tabler/icons-react';
import {
  AssignmentSubmissionRow,
  AttendanceRecordRow,
  AssignmentMarkRow,
  IAMarkRow,
  PersistentAssignmentRow,
  isSupabaseConfigured,
  listAssignmentSubmissions,
  listClassroomAssignmentMarks,
  listClassroomAttendance,
  listClassroomIAMarks,
  listPersistentAssignments,
} from '../../../lib/supabase';
import {
  Assignment,
  ClassSection,
  ClassroomSubjectAllocation,
  Student,
  TimetableEntry,
  UserAccount,
} from '../../../types/academic';
import { UserAvatar } from '../../ui/UserAvatar';

interface AdminClassroomDetailReportProps {
  classroom: ClassSection;
  students: Student[];
  allocations: ClassroomSubjectAllocation[];
  timetables: TimetableEntry[];
  userAccounts: UserAccount[];
  demoAssignments: Assignment[];
  onBackToClasses: () => void;
  onOpenInspectAllot: (classroom: ClassSection) => void;
  onOpenEditClassroom: (classroom: ClassSection) => void;
}

export const AdminClassroomDetailReport: React.FC<AdminClassroomDetailReportProps> = ({
  classroom,
  students,
  allocations,
  timetables,
  userAccounts,
  demoAssignments,
  onBackToClasses,
  onOpenInspectAllot,
  onOpenEditClassroom,
}) => {
  const [activeTab, setActiveTab] = useState<'students' | 'subjects'>('students');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [selectedAllocation, setSelectedAllocation] = useState<ClassroomSubjectAllocation | null>(null);

  // Classroom-scoped Live Supabase records
  const [isLoadingClassroomRecords, setIsLoadingClassroomRecords] = useState(false);
  const [classroomAttendance, setClassroomAttendance] = useState<AttendanceRecordRow[]>([]);
  const [classroomIAMarks, setClassroomIAMarks] = useState<IAMarkRow[]>([]);
  const [classroomAssignmentMarks, setClassroomAssignmentMarks] = useState<AssignmentMarkRow[]>([]);
  const [classroomAssignments, setClassroomAssignments] = useState<PersistentAssignmentRow[]>([]);

  // Student-scoped assignment submissions
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);
  const [studentSubmissions, setStudentSubmissions] = useState<AssignmentSubmissionRow[]>([]);

  const enrolledStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === classroom.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [students, classroom.id]
  );

  const classroomAllocations = useMemo(
    () =>
      allocations
        .filter((a) => a.classroomId === classroom.id)
        .sort((a, b) => a.subjectCode.localeCompare(b.subjectCode)),
    [allocations, classroom.id]
  );

  const classroomTimetable = useMemo(
    () => timetables.filter((t) => t.classId === classroom.id),
    [timetables, classroom.id]
  );

  // Reset drilldown when classroom changes
  useEffect(() => {
    setSelectedStudent(null);
    setSelectedAllocation(null);
  }, [classroom.id]);

  // Fetch genuine classroom-scoped records in Live Mode
  useEffect(() => {
    let cancelled = false;
    if (!isSupabaseConfigured) {
      setClassroomAttendance([]);
      setClassroomIAMarks([]);
      setClassroomAssignmentMarks([]);
      setClassroomAssignments([]);
      return;
    }

    const loadClassroomRecords = async () => {
      setIsLoadingClassroomRecords(true);
      try {
        const [attRes, iaRes, amRes, assignRes] = await Promise.all([
          listClassroomAttendance(classroom.id),
          listClassroomIAMarks(classroom.id),
          listClassroomAssignmentMarks(classroom.id),
          listPersistentAssignments({ classroomId: classroom.id }),
        ]);
        if (cancelled) return;
        setClassroomAttendance(attRes.data ?? []);
        setClassroomIAMarks(iaRes.data ?? []);
        setClassroomAssignmentMarks(amRes.data ?? []);
        setClassroomAssignments(assignRes.data ?? []);
      } finally {
        if (!cancelled) setIsLoadingClassroomRecords(false);
      }
    };

    loadClassroomRecords();
    return () => {
      cancelled = true;
    };
  }, [classroom.id]);

  // Fetch student-scoped submissions when Level 2/3 student is selected
  useEffect(() => {
    let cancelled = false;
    if (!isSupabaseConfigured || !selectedStudent) {
      setStudentSubmissions([]);
      return;
    }

    const loadSubmissions = async () => {
      setIsLoadingSubmissions(true);
      try {
        const res = await listAssignmentSubmissions(undefined, selectedStudent.id);
        if (!cancelled) {
          setStudentSubmissions(res.data ?? []);
        }
      } finally {
        if (!cancelled) setIsLoadingSubmissions(false);
      }
    };

    loadSubmissions();
    return () => {
      cancelled = true;
    };
  }, [selectedStudent?.id]);

  // Helper: compute student's subject attendance summary
  const getStudentSubjectAttendance = (studentId: string, subjectId: string) => {
    const rows = classroomAttendance.filter(
      (r) => r.student_id === studentId && r.subject_id === subjectId
    );
    if (rows.length === 0) {
      return { conducted: 0, attended: 0, pct: null as number | null, rows: [] as AttendanceRecordRow[] };
    }
    const attended = rows.filter((r) => r.present).length;
    const pct = Number(((attended / rows.length) * 100).toFixed(1));
    return { conducted: rows.length, attended, pct, rows };
  };

  // Helper: compute student's subject IA summary
  const getStudentSubjectIA = (studentId: string, subjectId: string) => {
    const rows = classroomIAMarks.filter(
      (r) => r.student_id === studentId && r.subject_id === subjectId
    );
    if (rows.length === 0) {
      return { rows: [] as IAMarkRow[], obtained: 0, max: 0, pct: null as number | null };
    }
    const obtained = rows.reduce((acc, r) => acc + Number(r.marks_obtained ?? 0), 0);
    const max = rows.reduce((acc, r) => acc + Number(r.max_marks ?? 0), 0);
    const pct = max > 0 ? Number(((obtained / max) * 100).toFixed(1)) : null;
    return { rows, obtained, max, pct };
  };

  // Resolve teacher contact email from userAccounts
  const getTeacherEmail = (teacherId?: string) => {
    if (!teacherId) return '';
    return userAccounts.find((u) => u.id === teacherId)?.email || '';
  };

  // Level 3: Subject Academic Report data
  const level3Data = useMemo(() => {
    if (!selectedStudent || !selectedAllocation) return null;
    const att = getStudentSubjectAttendance(selectedStudent.id, selectedAllocation.subjectId);
    const ia = getStudentSubjectIA(selectedStudent.id, selectedAllocation.subjectId);
    const assignMarks = classroomAssignmentMarks.filter(
      (m) =>
        m.student_id === selectedStudent.id &&
        m.subject_id === selectedAllocation.subjectId
    );

    const persistentForSubject = isSupabaseConfigured
      ? classroomAssignments.filter((a) => a.subject_id === selectedAllocation.subjectId)
      : demoAssignments
          .filter(
            (a) =>
              a.classId === classroom.id &&
              (a.subjectId === selectedAllocation.subjectId ||
                a.subjectCode.toUpperCase() === selectedAllocation.subjectCode.toUpperCase())
          )
          .map((a) => ({
            id: a.id,
            title: a.title,
            due_date: a.dueDate,
            max_marks: a.maxMarks,
            subject_id: a.subjectId || selectedAllocation.subjectId,
            classroom_id: a.classId,
          }));

    const assignmentItems = persistentForSubject.map((a) => {
      const sub = studentSubmissions.find((s) => s.assignment_id === a.id);
      return {
        id: a.id,
        title: a.title,
        dueDate: a.due_date,
        maxMarks: a.max_marks,
        status: sub ? sub.status : 'pending',
        marksObtained: sub?.marks_obtained ?? null,
        feedback: sub?.feedback ?? null,
        submittedAt: sub?.submitted_at ?? null,
      };
    });

    const totalIAObtained = ia.obtained;
    const totalIAMax = ia.max;
    const totalAssignObtained = assignMarks.reduce((acc, m) => acc + Number(m.marks_obtained ?? 0), 0);
    const totalAssignMax = assignMarks.reduce((acc, m) => acc + Number(m.max_marks ?? 0), 0);
    const combinedObtained = totalIAObtained + totalAssignObtained;
    const combinedMax = totalIAMax + totalAssignMax;

    return {
      att,
      ia,
      assignMarks,
      assignmentItems,
      combinedObtained,
      combinedMax,
      teacherEmail: getTeacherEmail(selectedAllocation.teacherId),
    };
  }, [
    selectedStudent,
    selectedAllocation,
    classroomAttendance,
    classroomIAMarks,
    classroomAssignmentMarks,
    classroomAssignments,
    demoAssignments,
    studentSubmissions,
    userAccounts,
    classroom.id,
  ]);

  return (
    <div className="space-y-5">
      {/* Breadcrumb Navigation */}
      <div className="bg-white rounded-2xl border border-gray-200/80 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <button
            type="button"
            onClick={onBackToClasses}
            className="text-gray-500 hover:text-black flex items-center gap-1 transition-colors"
          >
            <ArrowLeft size={13} />
            <span>Classes</span>
          </button>

          <ChevronRight size={13} className="text-gray-300" />

          <button
            type="button"
            onClick={() => {
              setSelectedStudent(null);
              setSelectedAllocation(null);
            }}
            className={`transition-colors ${
              !selectedStudent ? 'text-black font-black' : 'text-gray-500 hover:text-black'
            }`}
          >
            {classroom.name}
          </button>

          {selectedStudent && (
            <>
              <ChevronRight size={13} className="text-gray-300" />
              <button
                type="button"
                onClick={() => setSelectedAllocation(null)}
                className={`transition-colors ${
                  !selectedAllocation ? 'text-black font-black' : 'text-gray-500 hover:text-black'
                }`}
              >
                {selectedStudent.name} ({selectedStudent.usn || 'No USN'})
              </button>
            </>
          )}

          {selectedAllocation && (
            <>
              <ChevronRight size={13} className="text-gray-300" />
              <span className="text-blue-700 font-black">
                {selectedAllocation.subjectCode} Report
              </span>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {selectedAllocation ? (
            <button
              type="button"
              onClick={() => setSelectedAllocation(null)}
              className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-800 flex items-center gap-1.5"
            >
              <ArrowLeft size={12} />
              <span>Back to Student</span>
            </button>
          ) : selectedStudent ? (
            <button
              type="button"
              onClick={() => setSelectedStudent(null)}
              className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-800 flex items-center gap-1.5"
            >
              <ArrowLeft size={12} />
              <span>Back to {classroom.name}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenEditClassroom(classroom)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-800 flex items-center gap-1.5"
              >
                <Pencil size={12} />
                <span>Edit Section</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInspectAllot(classroom)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sliders size={12} />
                <span>Inspect & Allot</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* LEVEL 3: SUBJECT ACADEMIC REPORT                                    */}
      {/* =================================================================== */}
      {selectedStudent && selectedAllocation && level3Data && (
        <div className="space-y-5">
          {/* Header & Subject Teacher Card */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <UserAvatar name={selectedStudent.name} size="lg" variant="blue" />
              <div>
                <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                  {selectedAllocation.subjectCode} • {classroom.name}
                </span>
                <h3 className="text-lg font-black text-gray-900 leading-tight">
                  {selectedAllocation.subjectName}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Student: <strong className="text-gray-800">{selectedStudent.name}</strong> ({selectedStudent.usn || 'USN Not Available'})
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 min-w-[230px]">
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                Assigned Subject Teacher
              </div>
              <div className="font-bold text-xs text-gray-900 flex items-center gap-1.5">
                <UserCheck size={13} className="text-emerald-600 shrink-0" />
                <span>{selectedAllocation.teacherName || 'Unassigned'}</span>
              </div>
              <div className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-1">
                <Mail size={11} className="text-gray-400 shrink-0" />
                <span>{level3Data.teacherEmail || 'Email not available'}</span>
              </div>
            </div>
          </div>

          {(isLoadingClassroomRecords || isLoadingSubmissions) && (
            <div className="flex items-center gap-2 text-xs text-gray-500 px-1">
              <Loader2 size={14} className="animate-spin text-blue-600" />
              <span>Loading academic records...</span>
            </div>
          )}

          {/* Attendance & IA Summary Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Date-wise Attendance */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h4 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                    <Calendar size={15} className="text-blue-600" />
                    <span>Subject Attendance</span>
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {level3Data.att.conducted > 0
                      ? `${level3Data.att.attended} attended / ${level3Data.att.conducted} conducted`
                      : 'No records yet'}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-black border ${
                    level3Data.att.pct === null
                      ? 'bg-gray-100 text-gray-500 border-gray-200'
                      : level3Data.att.pct >= 75
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {level3Data.att.pct !== null ? `${level3Data.att.pct}%` : 'No records yet'}
                </span>
              </div>

              {level3Data.att.rows.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400 font-medium">
                  No records yet
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 pr-1">
                  {level3Data.att.rows.map((row) => (
                    <div key={row.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-gray-700">{row.date_attended}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          row.present
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {row.present ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                        <span>{row.present ? 'Present' : 'Absent'}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* IA-1, IA-2, IA-3, Quizzes / Labs & Total Marks */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Award size={15} className="text-blue-600" />
                    <span>Internal Assessments & Marks</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    IA-1, IA-2, IA-3 and evaluated assessments
                  </p>
                </div>
                <span className="px-3 py-1 rounded-lg text-xs font-semibold font-mono tabular-nums bg-blue-50 text-blue-700 border border-blue-200">
                  {level3Data.combinedMax > 0
                    ? `Total: ${level3Data.combinedObtained} / ${level3Data.combinedMax}`
                    : 'No records yet'}
                </span>
              </div>

              {level3Data.ia.rows.length === 0 && level3Data.assignMarks.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400 font-medium">
                  No records yet
                </div>
              ) : (
                <div className="space-y-3">
                  {/* IA-1, IA-2, IA-3 Grid */}
                  <div className="grid grid-cols-3 gap-2.5">
                    {[1, 2, 3].map((iaNum) => {
                      const record = level3Data.ia.rows.find((r) => r.ia_number === iaNum);
                      return (
                        <div
                          key={iaNum}
                          className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-center"
                        >
                          <div className="text-[10px] font-bold text-gray-400 uppercase">IA-{iaNum}</div>
                          {record ? (
                            <div className="text-sm font-black text-gray-900 mt-1">
                              {record.marks_obtained}
                              <span className="text-[11px] text-gray-400 font-semibold">
                                /{record.max_marks}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-gray-400 font-medium mt-1">No records yet</div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Additional evaluated assignment / quiz / lab marks */}
                  {level3Data.assignMarks.length > 0 && (
                    <div className="pt-2 border-t border-gray-100 space-y-1.5">
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Quizzes / Labs / Assignment Marks
                      </div>
                      <div className="divide-y divide-gray-100">
                        {level3Data.assignMarks.map((am) => (
                          <div key={am.id} className="py-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-gray-700">
                              Assessment #{am.assignment_no}
                            </span>
                            <span className="font-black text-gray-900">
                              {am.marks_obtained} / {am.max_marks}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Assignments List */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h4 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                <FileText size={15} className="text-emerald-600" />
                <span>Assignments & Submissions</span>
              </h4>
              <span className="text-[11px] font-semibold text-gray-500">
                {level3Data.assignmentItems.length} assignment{level3Data.assignmentItems.length === 1 ? '' : 's'}
              </span>
            </div>

            {level3Data.assignmentItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400 font-medium">
                No records yet
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {level3Data.assignmentItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-gray-900">{item.title}</div>
                      <div className="text-[11px] text-gray-500 flex items-center gap-2 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Clock size={11} />
                          Due: {item.dueDate}
                        </span>
                        {item.feedback && (
                          <span className="text-gray-600">• Feedback: {item.feedback}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          item.status === 'graded' || item.status === 'submitted'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="font-mono font-bold text-gray-800">
                        {item.marksObtained !== null
                          ? `${item.marksObtained}/${item.maxMarks}`
                          : `—/${item.maxMarks}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LEVEL 2: STUDENT DETAIL                                             */}
      {/* =================================================================== */}
      {selectedStudent && !selectedAllocation && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <UserAvatar name={selectedStudent.name} size="lg" variant="amber" />
              <div>
                <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                  {classroom.name} • {classroom.department}
                </span>
                <h3 className="text-lg font-semibold text-slate-900">{selectedStudent.name}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {selectedStudent.usn || 'USN Not Available'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200">
                <div className="text-[11px] font-medium text-slate-500">Class Teacher</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {classroom.classTeacherName || 'Unassigned'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200">
                <div className="text-[11px] font-medium text-slate-500">Overall Attendance</div>
                <div className="font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {selectedStudent.totalClassesHeld > 0
                    ? `${selectedStudent.overallAttendance}%`
                    : 'No records yet'}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">Allocated Subjects</h4>
                <p className="text-xs text-slate-500">
                  Select a subject to inspect date-wise attendance, IA marks, and assignments.
                </p>
              </div>
              {isLoadingClassroomRecords && (
                <Loader2 size={15} className="animate-spin text-blue-600" />
              )}
            </div>

            {classroomAllocations.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 font-medium">
                No records yet
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {classroomAllocations.map((alloc) => {
                  const att = getStudentSubjectAttendance(selectedStudent.id, alloc.subjectId);
                  const ia = getStudentSubjectIA(selectedStudent.id, alloc.subjectId);

                  return (
                    <button
                      key={alloc.id}
                      type="button"
                      onClick={() => setSelectedAllocation(alloc)}
                      className="w-full px-5 py-4 text-left hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                            {alloc.subjectCode}
                          </span>
                          <span className="font-semibold text-sm text-slate-900">{alloc.subjectName}</span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Faculty: <span className="font-medium text-slate-700">{alloc.teacherName || 'Unassigned'}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-4 text-xs shrink-0">
                        <div className="text-right">
                          <div className="text-[11px] font-medium text-slate-500">Attendance</div>
                          <div className="font-semibold font-mono tabular-nums text-slate-900">
                            {att.pct !== null ? `${att.pct}%` : 'No records yet'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] font-bold text-gray-400 uppercase">IA Score</div>
                          <div className="font-black text-gray-900">
                            {ia.max > 0 ? `${ia.obtained}/${ia.max}` : 'No records yet'}
                          </div>
                        </div>
                        <ChevronRight size={16} className="text-gray-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LEVEL 1: CLASSROOM DETAIL                                           */}
      {/* =================================================================== */}
      {!selectedStudent && (
        <div className="space-y-5">
          {/* Classroom Summary Banner */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                Semester {classroom.semester} • Section {classroom.section} • {classroom.department}
              </span>
              <h3 className="text-xl font-black text-gray-900 mt-0.5">{classroom.name}</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Class Teacher: <strong className="text-gray-800">{classroom.classTeacherName || 'Unassigned'}</strong> • Room: {classroom.roomNumber || 'TBD'} • AY {classroom.academicYear}
              </p>
            </div>

            <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap w-full sm:w-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  activeTab === 'students'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Users size={13} />
                <span>Students ({enrolledStudents.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('subjects')}
                className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  activeTab === 'subjects'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <BookOpen size={13} />
                <span>Subjects & Timetable</span>
              </button>
            </div>
          </div>

          {/* TAB 1: STUDENTS */}
          {activeTab === 'students' && (
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
              {enrolledStudents.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <GraduationCap size={28} className="mx-auto text-gray-300" />
                  <p className="text-sm font-bold text-gray-800">No records yet</p>
                  <p className="text-xs text-gray-500">No students are currently enrolled in {classroom.name}.</p>
                </div>
              ) : (
                <>
                  {/* Mobile Student Cards */}
                  <div className="md:hidden divide-y divide-gray-100">
                    {enrolledStudents.map((stu) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => setSelectedStudent(stu)}
                        className="w-full p-4 text-left hover:bg-gray-50 transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar name={stu.name} size="md" variant="amber" />
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-gray-900 truncate">{stu.name}</div>
                            <div className="font-mono text-[10.5px] text-gray-500">{stu.usn || 'No USN'}</div>
                            <div className="text-[10.5px] text-gray-500 mt-0.5">
                              Att: <strong>{stu.totalClassesHeld > 0 ? `${stu.overallAttendance}%` : 'No records yet'}</strong> • IA: <strong>{stu.avgIA > 0 ? `${stu.avgIA}%` : 'No records yet'}</strong>
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={15} className="text-gray-400 shrink-0" />
                      </button>
                    ))}
                  </div>

                  {/* Desktop Students Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-gray-50/80 border-b border-gray-200/80 text-gray-500 uppercase tracking-wider text-[10px] font-bold">
                          <th className="py-3 px-4">Student</th>
                          <th className="py-3 px-4">USN</th>
                          <th className="py-3 px-4">Overall Attendance</th>
                          <th className="py-3 px-4">Average IA</th>
                          <th className="py-3 px-4 text-right">Report</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {enrolledStudents.map((stu) => (
                          <tr
                            key={stu.id}
                            onClick={() => setSelectedStudent(stu)}
                            className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <UserAvatar name={stu.name} size="sm" variant="amber" />
                                <span className="font-bold text-gray-900">{stu.name}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono font-semibold text-gray-700">
                              {stu.usn || 'No USN'}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-gray-800">
                              {stu.totalClassesHeld > 0 ? `${stu.overallAttendance}%` : 'No records yet'}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-gray-800">
                              {stu.avgIA > 0 ? `${stu.avgIA}%` : 'No records yet'}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <span className="inline-flex items-center gap-1 text-blue-600 font-bold">
                                <span>View</span>
                                <ChevronRight size={13} />
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: SUBJECTS & TIMETABLE */}
          {activeTab === 'subjects' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Allocated Subjects */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                  <h4 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                    <FolderTree size={15} className="text-blue-600" />
                    <span>Allocated Subjects ({classroomAllocations.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => onOpenInspectAllot(classroom)}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    Manage Allotments
                  </button>
                </div>

                {classroomAllocations.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 font-medium">
                    No records yet
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {classroomAllocations.map((alloc) => (
                      <div key={alloc.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono text-[10.5px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded mr-2">
                            {alloc.subjectCode}
                          </span>
                          <span className="font-bold text-gray-900">{alloc.subjectName}</span>
                        </div>
                        <span className="text-[11px] font-semibold text-gray-600">
                          {alloc.teacherName || 'Unassigned'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Timetable */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                  <h4 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                    <Calendar size={15} className="text-indigo-600" />
                    <span>Class Timetable ({classroomTimetable.length})</span>
                  </h4>
                </div>

                {classroomTimetable.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 font-medium">
                    No records yet
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 pr-1">
                    {classroomTimetable.map((slot) => (
                      <div key={slot.id} className="py-2 flex items-center justify-between text-xs gap-2">
                        <div>
                          <span className="font-bold text-gray-900">{slot.day}</span>
                          <span className="text-gray-400 mx-1.5">•</span>
                          <span className="font-mono text-[11px] text-gray-600">{slot.time}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-blue-700">{slot.subjectCode}</span>
                          <span className="text-gray-500 text-[11px] ml-1.5">({slot.teacherName})</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
