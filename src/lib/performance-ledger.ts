import * as XLSX from 'xlsx';
import type {
  AssignmentMarkRow,
  AttendanceRecordRow,
  IAMarkRow,
} from './supabase/types';
import type {
  ClassroomSubjectAllocation,
  Student,
  Subject,
  SubjectAssessmentConfig,
} from '../types/academic';

export type LedgerFilterType = 'all' | 'shortage' | 'low_ia';
export type StudentLedgerStatus = 'Eligible' | 'Shortage' | 'At Risk';

export interface SubjectLedgerConfig {
  attendanceCutoffPct: number;
  iaMaxMarks: number;
  iaTestCount: number;
  assignmentMaxMarks: number;
  minPassPct: number;
}

export interface StudentPerformanceLedgerRow {
  studentId: string;
  usn: string;
  studentName: string;
  attended: number;
  totalSessions: number;
  attendancePct: number | null;
  ia1: number | null;
  ia2: number | null;
  iaMaxMarks: number;
  iaAvgPct: number | null;
  assignmentObtained: number | null;
  assignmentMax: number;
  hasShortage: boolean;
  hasLowIa: boolean;
  status: StudentLedgerStatus;
}

export interface ClassroomSubjectMatrixRow {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  attendanceCutoffPct: number;
  iaMaxMarks: number;
  minPassPct: number;
  classAttendanceAvg: number | null;
  iaAvg: number | null;
  shortageCount: number;
  evaluatedStudentsCount: number;
}

export function buildSubjectPerformanceLedger(params: {
  students: Student[];
  attendanceRows: AttendanceRecordRow[];
  iaRows: IAMarkRow[];
  assignmentRows: AssignmentMarkRow[];
  config: SubjectLedgerConfig;
}): StudentPerformanceLedgerRow[] {
  const { students, attendanceRows, iaRows, assignmentRows, config } = params;
  const activeIaCount = Math.max(1, config.iaTestCount || 2);

  return students.map((student) => {
    const stuAtt = attendanceRows.filter((r) => r.student_id === student.id);
    const totalSessions = stuAtt.length;
    const attended = stuAtt.filter((r) => r.present).length;
    const attendancePct =
      totalSessions > 0 ? Math.round((attended / totalSessions) * 1000) / 10 : null;

    const stuIa = iaRows.filter((r) => r.student_id === student.id);
    const ia1Row = stuIa.find((r) => r.ia_number === 1);
    const ia2Row = stuIa.find((r) => r.ia_number === 2);
    const ia1 =
      ia1Row && ia1Row.marks_obtained !== null && ia1Row.marks_obtained !== undefined
        ? Number(ia1Row.marks_obtained)
        : null;
    const ia2 =
      ia2Row && ia2Row.marks_obtained !== null && ia2Row.marks_obtained !== undefined
        ? Number(ia2Row.marks_obtained)
        : null;

    const evaluatedIa = stuIa.filter(
      (r) =>
        r.ia_number <= activeIaCount &&
        r.marks_obtained !== null &&
        r.marks_obtained !== undefined &&
        config.iaMaxMarks > 0
    );
    const iaObtained = evaluatedIa.reduce((sum, r) => sum + Number(r.marks_obtained), 0);
    const iaPossible = evaluatedIa.length * config.iaMaxMarks;
    const iaAvgPct =
      iaPossible > 0 ? Math.round((iaObtained / iaPossible) * 1000) / 10 : null;

    const stuAsg = assignmentRows.filter(
      (r) =>
        r.student_id === student.id &&
        r.marks_obtained !== null &&
        r.marks_obtained !== undefined
    );
    const assignmentObtained =
      stuAsg.length > 0
        ? stuAsg.reduce((sum, r) => sum + Number(r.marks_obtained), 0)
        : null;
    const assignmentMax =
      stuAsg.length > 0
        ? stuAsg.length * config.assignmentMaxMarks
        : config.assignmentMaxMarks;

    const hasShortage =
      attendancePct !== null && attendancePct < config.attendanceCutoffPct;
    const hasLowIa = iaAvgPct !== null && iaAvgPct < config.minPassPct;

    let status: StudentLedgerStatus = 'Eligible';
    if (hasLowIa) {
      status = 'At Risk';
    } else if (hasShortage) {
      status = 'Shortage';
    }

    return {
      studentId: student.id,
      usn: student.usn || '—',
      studentName: student.name,
      attended,
      totalSessions,
      attendancePct,
      ia1,
      ia2,
      iaMaxMarks: config.iaMaxMarks,
      iaAvgPct,
      assignmentObtained,
      assignmentMax,
      hasShortage,
      hasLowIa,
      status,
    };
  });
}

export function filterSubjectPerformanceLedger(
  rows: StudentPerformanceLedgerRow[],
  filter: LedgerFilterType
): StudentPerformanceLedgerRow[] {
  if (filter === 'shortage') return rows.filter((r) => r.hasShortage);
  if (filter === 'low_ia') return rows.filter((r) => r.hasLowIa);
  return rows;
}

export function buildClassroomSubjectMatrix(params: {
  classroomId: string;
  subjects: Subject[];
  students: Student[];
  allocations: ClassroomSubjectAllocation[];
  attendanceRows: AttendanceRecordRow[];
  iaRows: IAMarkRow[];
  getSubjectConfig: (
    subjectCode: string,
    classroomId?: string,
    subjectId?: string
  ) => SubjectAssessmentConfig;
}): ClassroomSubjectMatrixRow[] {
  const {
    classroomId,
    subjects,
    students,
    allocations,
    attendanceRows,
    iaRows,
    getSubjectConfig,
  } = params;

  return subjects.map((sub) => {
    const cfg = getSubjectConfig(sub.code, classroomId, sub.id);
    const alloc = allocations.find(
      (a) =>
        a.classroomId === classroomId &&
        a.subjectId === sub.id &&
        a.status === 'accepted'
    );
    const subAtt = attendanceRows.filter(
      (r) => r.classroom_id === classroomId && r.subject_id === sub.id
    );
    const subIa = iaRows.filter(
      (r) => r.classroom_id === classroomId && r.subject_id === sub.id
    );

    const ledger = buildSubjectPerformanceLedger({
      students,
      attendanceRows: subAtt,
      iaRows: subIa,
      assignmentRows: [],
      config: {
        attendanceCutoffPct: cfg.attendanceShortageThreshold,
        iaMaxMarks: cfg.iaMaxMarks,
        iaTestCount: cfg.iaTestCount,
        assignmentMaxMarks: cfg.assignmentMaxMarks,
        minPassPct: cfg.passingMarksPercent,
      },
    });

    const attSamples = ledger
      .map((r) => r.attendancePct)
      .filter((v): v is number => v !== null);
    const iaSamples = ledger
      .map((r) => r.iaAvgPct)
      .filter((v): v is number => v !== null);

    const classAttendanceAvg =
      attSamples.length > 0
        ? Math.round((attSamples.reduce((a, b) => a + b, 0) / attSamples.length) * 10) / 10
        : null;
    const iaAvg =
      iaSamples.length > 0
        ? Math.round((iaSamples.reduce((a, b) => a + b, 0) / iaSamples.length) * 10) / 10
        : null;
    const shortageCount = ledger.filter((r) => r.hasShortage).length;

    return {
      subjectId: sub.id,
      subjectCode: sub.code,
      subjectName: sub.name,
      facultyName: alloc?.teacherName || 'Unassigned',
      attendanceCutoffPct: cfg.attendanceShortageThreshold,
      iaMaxMarks: cfg.iaMaxMarks,
      minPassPct: cfg.passingMarksPercent,
      classAttendanceAvg,
      iaAvg,
      shortageCount,
      evaluatedStudentsCount: attSamples.length,
    };
  });
}

export function exportSubjectLedgerToExcel(params: {
  rows: StudentPerformanceLedgerRow[];
  subjectCode: string;
  subjectName: string;
  classroomName: string;
  config: SubjectLedgerConfig;
  filterLabel: string;
}): void {
  const { rows, subjectCode, subjectName, classroomName, config, filterLabel } = params;
  const exportData = rows.map((r) => ({
    USN: r.usn,
    'Student Name': r.studentName,
    Classroom: classroomName,
    Subject: `${subjectCode} — ${subjectName}`,
    'Attendance (Classes)':
      r.totalSessions > 0 ? `${r.attended}/${r.totalSessions}` : 'No sessions',
    'Attendance %': r.attendancePct !== null ? `${r.attendancePct}%` : 'Pending',
    [`IA-1 (/${config.iaMaxMarks})`]: r.ia1 !== null ? r.ia1 : 'Pending',
    [`IA-2 (/${config.iaMaxMarks})`]: r.ia2 !== null ? r.ia2 : 'Pending',
    'IA Average %': r.iaAvgPct !== null ? `${r.iaAvgPct}%` : 'Pending',
    Assignment:
      r.assignmentObtained !== null
        ? `${r.assignmentObtained}/${r.assignmentMax}`
        : 'Pending',
    'Attendance Cutoff %': `${config.attendanceCutoffPct}%`,
    'Min Passing %': `${config.minPassPct}%`,
    Status: r.status,
    Filter: filterLabel,
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Performance Ledger');
  const safeCode = subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeClass = classroomName.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(workbook, `${safeCode}_${safeClass}_Performance_Ledger.xlsx`);
}

export function exportClassroomSubjectMatrixToExcel(params: {
  rows: ClassroomSubjectMatrixRow[];
  classroomName: string;
}): void {
  const { rows, classroomName } = params;
  const exportData = rows.map((r) => ({
    'Subject Code': r.subjectCode,
    'Subject Name': r.subjectName,
    'Assigned Faculty': r.facultyName,
    Classroom: classroomName,
    'Class Attendance Avg %':
      r.classAttendanceAvg !== null ? `${r.classAttendanceAvg}%` : 'Pending',
    'IA Average %': r.iaAvg !== null ? `${r.iaAvg}%` : 'Pending',
    'Attendance Shortage Count': r.shortageCount,
    'Attendance Cutoff %': `${r.attendanceCutoffPct}%`,
    'IA Max Marks': r.iaMaxMarks,
    'Min Passing %': `${r.minPassPct}%`,
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Subject Matrix');
  const safeClass = classroomName.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(workbook, `${safeClass}_Subject_Performance_Matrix.xlsx`);
}
