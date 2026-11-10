/**
 * Mappers between Supabase DB row types and the existing frontend types
 * defined in src/types/academic.ts.
 *
 * The frontend was built against rich mock objects (with college names,
 * department strings, attendance totals, etc.) that do not exist in the
 * lean Supabase schema. These mappers bridge the gap by:
 *
 *  1. Converting DB rows to frontend shapes (providing sensible defaults
 *     for computed / joined fields that must be fetched separately).
 *  2. Making the mismatch explicit and easy to fix as integration deepens.
 *
 * IMPORTANT: These are "best-effort" adapters. Where the DB has no
 * equivalent field (e.g. `usn`, `branch`, `alertsCount`) the value
 * defaults to '' / 0. UI components that show those fields should
 * eventually fall back gracefully or be extended via additional queries.
 */

import type {
  ProfileRow,
  ClassroomRow,
  SubjectRow,
  JoinRequestRow,
  AttendanceRecordRow,
  IAMarkRow,
  AssignmentMarkRow,
  AuditLogRow,
  CorrectionRequestRow,
  AcademicConfigRow,
  UserRole as DbRole,
} from './supabase/types';

import type {
  UserRole as FrontendRole,
  UserAccount,
  ClassSection,
  Subject,
  Student,
  ClassTeacher,
  SubjectTeacher,
  StudentJoinRequest,
  AuditLogItem,
  CorrectionRequest,
  AcademicConfig,
} from '../types/academic';

// ─── Role mapping ─────────────────────────────────────────────────────────────

/**
 * The DB role 'subject_teacher' maps to the frontend's 'teacher'.
 * The DB role 'class_teacher' maps to 'class_teacher' (identical).
 */
export function dbRoleToFrontend(dbRole: DbRole): FrontendRole {
  if (dbRole === 'subject_teacher') return 'teacher';
  return dbRole as FrontendRole;
}

export function frontendRoleToDb(role: FrontendRole): DbRole {
  if (role === 'teacher') return 'subject_teacher';
  return role as DbRole;
}

// ─── Profile → UserAccount ────────────────────────────────────────────────────

export function profileToUserAccount(profile: ProfileRow): UserAccount {
  const statusVal = profile.status || 'active';
  return {
    id: profile.id,
    name: profile.display_name,
    email: '',              // Not stored in profiles; comes from auth.users
    identifier: profile.usn || profile.id.slice(0, 8).toUpperCase(), // Official USN or friendly ID
    role: dbRoleToFrontend(profile.role),
    department: profile.department || '',
    status: statusVal === 'suspended' ? 'suspended' : statusVal === 'inactive' ? 'inactive' : 'active',
    lastLogin: profile.updated_at ? new Date(profile.updated_at).toLocaleString('en-IN') : 'Recent',
    createdAt: profile.created_at.split('T')[0],
    avatar: profile.avatar_url ?? undefined,
    phone: profile.phone || undefined,
  };
}

// ─── Classroom → ClassSection ─────────────────────────────────────────────────

export function classroomToClassSection(
  classroom: ClassroomRow,
  classTeacherName = 'Unassigned',
  classTeacherId = ''
): ClassSection {
  return {
    id: classroom.id,
    collegeId: 'col-1',
    collegeName: 'RV College of Engineering',
    name: classroom.name,
    semester: Number(classroom.semester) || 0,
    department: 'Computer Science & Engineering',
    section: classroom.section,
    totalStudents: 0,       // Computed separately via student_enrollments count
    classTeacherId,
    classTeacherName,
    roomNumber: `Room-${classroom.section}`,
    academicYear: classroom.academic_year,
  };
}

// ─── Subject → Subject (frontend) ────────────────────────────────────────────

export function subjectRowToSubject(row: SubjectRow): Subject {
  return {
    id: row.id,
    collegeId: 'col-1',
    code: row.code,
    name: row.name,
    department: 'Computer Science & Engineering',
    semester: 5,            // Default semester; will be enriched via classroom query
    credits: 3,
    type: row.name.toLowerCase().includes('lab') ? 'Lab' : 'Theory',
    syllabusHours: 40,
  };
}

// ─── Profile → Student ────────────────────────────────────────────────────────

/**
 * Build a minimal Student record from a profile.
 * Attendance stats are computed separately via attendance_records queries.
 */
export function profileToStudent(
  profile: ProfileRow,
  classroomId = '',
  classroomName = 'Unassigned',
  classSemester?: number | string,
  stats?: {
    overallAttendance?: number;
    totalClassesAttended?: number;
    totalClassesHeld?: number;
    avgIA?: number;
    totalIATestsTaken?: number;
  }
): Student {
  const match = profile.display_name.match(/^(.*?)(?:\s*\((.*?)\))?$/);
  const parsedName = match?.[1]?.trim() || profile.display_name;
  const finalUsn = profile.usn?.trim() || match?.[2]?.trim() || '';
  const parsedClassSem = classSemester ? Number(classSemester) : 0;
  const resolvedSemester = (profile.semester && profile.semester > 0)
    ? profile.semester
    : (parsedClassSem > 0 ? parsedClassSem : 0);

  return {
    id: profile.id,
    usn: finalUsn,
    name: parsedName,
    email: '',              // From auth.users, not profiles
    phone: profile.phone || '',
    collegeId: 'col-1',
    collegeName: profile.college || '',
    classId: classroomId,
    className: classroomName,
    semester: resolvedSemester,
    branch: profile.department || '',
    section: profile.section || undefined,
    overallAttendance: stats?.overallAttendance ?? 0,
    totalClassesAttended: stats?.totalClassesAttended ?? 0,
    totalClassesHeld: stats?.totalClassesHeld ?? 0,
    avgIA: stats?.avgIA ?? 0,
    totalIATestsTaken: stats?.totalIATestsTaken,
    alertsCount: 0,
    status: (profile.status === 'suspended' || profile.status === 'inactive') ? 'inactive' : 'active',
    avatar: profile.avatar_url ?? undefined,
  };
}

// ─── Profile → ClassTeacher ──────────────────────────────────────────────────

export function profileToClassTeacher(
  profile: ProfileRow,
  assignedClass = 'Unassigned',
  assignedClassId = ''
): ClassTeacher {
  return {
    id: profile.id,
    name: profile.display_name,
    email: '',
    phone: '',
    collegeId: 'col-1',
    collegeName: profile.college || '',
    department: profile.department || '',
    assignedClass,
    assignedClassId,
    totalStudents: 0,
    status: (profile.status === 'suspended' || profile.status === 'inactive') ? 'inactive' : 'active',
    avatar: profile.avatar_url ?? undefined,
  };
}

// ─── Profile → SubjectTeacher ────────────────────────────────────────────────

export function profileToSubjectTeacher(
  profile: ProfileRow,
  assignedSubjects: { code: string; name: string; classId: string; className: string }[] = []
): SubjectTeacher {
  return {
    id: profile.id,
    name: profile.display_name,
    email: '',
    phone: '',
    collegeId: 'col-1',
    collegeName: profile.college || '',
    department: profile.department || '',
    assignedSubjects,
    status: (profile.status === 'suspended' || profile.status === 'inactive') ? 'inactive' : 'active',
    avatar: profile.avatar_url ?? undefined,
  };
}

// ─── JoinRequest → StudentJoinRequest ────────────────────────────────────────

export function joinRequestToStudentJoinRequest(
  row: JoinRequestRow,
  studentName = 'Student',
  classroomName = 'Classroom',
  studentUsn = '',
  profile?: ProfileRow
): StudentJoinRequest {
  return {
    id: row.id,
    studentName: profile?.display_name || studentName,
    usn: profile?.usn || studentUsn,
    email: '',
    phone: profile?.phone || '',
    branch: profile?.department || 'Department Unassigned',
    semester: profile?.semester || 0,
    section: profile?.section || '',
    classId: row.classroom_id,
    requestDate: row.requested_at.split('T')[0],
    status: row.status,
  };
}

// ─── Attendance summary from raw records ─────────────────────────────────────

export interface AttendanceSummary {
  subjectId: string;
  attended: number;
  total: number;
  percentage: number;
}

export function computeAttendanceSummaries(
  records: AttendanceRecordRow[]
): AttendanceSummary[] {
  const bySubject = new Map<string, { attended: number; total: number }>();

  for (const rec of records) {
    const entry = bySubject.get(rec.subject_id) ?? { attended: 0, total: 0 };
    entry.total += 1;
    if (rec.present) entry.attended += 1;
    bySubject.set(rec.subject_id, entry);
  }

  return Array.from(bySubject.entries()).map(([subjectId, { attended, total }]) => ({
    subjectId,
    attended,
    total,
    percentage: total === 0 ? 0 : Math.round((attended / total) * 1000) / 10,
  }));
}

// ─── IA marks aggregation ─────────────────────────────────────────────────────

export interface IAMarksSummary {
  subjectId: string;
  iaNumber: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
}

export function flattenIAMarks(rows: IAMarkRow[]): IAMarksSummary[] {
  return rows.map((r) => ({
    subjectId: r.subject_id,
    iaNumber: r.ia_number,
    marksObtained: r.marks_obtained,
    maxMarks: r.max_marks,
    percentage: r.max_marks === 0 ? 0 : Math.round((r.marks_obtained / r.max_marks) * 1000) / 10,
  }));
}

// ─── Assignment marks aggregation ─────────────────────────────────────────────

export interface AssignmentMarkSummary {
  subjectId: string;
  assignmentNo: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
}

export function flattenAssignmentMarks(rows: AssignmentMarkRow[]): AssignmentMarkSummary[] {
  return rows.map((r) => ({
    subjectId: r.subject_id,
    assignmentNo: r.assignment_no,
    marksObtained: r.marks_obtained,
    maxMarks: r.max_marks,
    percentage: r.max_marks === 0 ? 0 : Math.round((r.marks_obtained / r.max_marks) * 1000) / 10,
  }));
}

// ─── Audit Log Mapping ────────────────────────────────────────────────────────

export function auditLogRowToItem(row: AuditLogRow): AuditLogItem {
  return {
    id: row.id,
    timestamp: new Date(row.created_at).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    performedBy: row.performer_name || 'System',
    performerRole: (row.performer_role || 'system').toUpperCase(),
    action: row.action,
    targetResource: row.target_resource,
    status: row.status || 'info',
    details: row.details,
  };
}

// ─── Correction Request Mapping ───────────────────────────────────────────────

export function dbCorrectionRequestToFrontend(
  row: CorrectionRequestRow & {
    subjects?: { id?: string; code?: string; name?: string } | null;
    classrooms?: { id?: string; name?: string } | null;
    profiles?: { id?: string; display_name?: string; usn?: string } | null;
  }
): CorrectionRequest {
  return {
    id: row.id,
    studentId: row.student_id,
    studentUsn: row.profiles?.usn || '',
    studentName: row.profiles?.display_name || 'Student',
    classId: row.classroom_id,
    className: row.classrooms?.name || 'Classroom',
    subjectId: row.subject_id,
    subjectCode: row.subjects?.code || '',
    subjectName: row.subjects?.name || '',
    type: row.request_type,
    itemReference: row.item_reference || undefined,
    details: row.reason,
    requestedValue: row.requested_value,
    originalValue: row.original_value,
    status: row.status,
    date: row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : '',
    resolutionNote: row.resolution_note || undefined,
    reviewedBy: row.reviewed_by || undefined,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString().split('T')[0] : undefined,
  };
}

// ─── AcademicConfig Mappers ───────────────────────────────────────────────────

export function dbAcademicConfigToFrontend(row: AcademicConfigRow): AcademicConfig {
  return {
    minAttendancePercent: Number(row.min_attendance_percent),
    attendanceWarningPercent: Number(row.attendance_warning_percent),
    attendanceCriticalPercent: Number(row.attendance_critical_percent),
    iaWarningThresholdPercent: Number(row.ia_warning_threshold_percent),
    academicYear: row.academic_year,
    semesterType: row.semester_type,
    alertEvaluationFrequency: row.alert_evaluation_frequency,
    autoNotifyMentors: row.auto_notify_mentors,
  };
}

export function frontendAcademicConfigToDb(config: Partial<AcademicConfig>): Partial<AcademicConfigRow> {
  const row: Partial<AcademicConfigRow> = {};
  if (config.minAttendancePercent !== undefined) row.min_attendance_percent = config.minAttendancePercent;
  if (config.attendanceWarningPercent !== undefined) row.attendance_warning_percent = config.attendanceWarningPercent;
  if (config.attendanceCriticalPercent !== undefined) row.attendance_critical_percent = config.attendanceCriticalPercent;
  if (config.iaWarningThresholdPercent !== undefined) row.ia_warning_threshold_percent = config.iaWarningThresholdPercent;
  if (config.academicYear !== undefined) row.academic_year = config.academicYear;
  if (config.semesterType !== undefined) row.semester_type = config.semesterType;
  if (config.alertEvaluationFrequency !== undefined) row.alert_evaluation_frequency = config.alertEvaluationFrequency;
  if (config.autoNotifyMentors !== undefined) row.auto_notify_mentors = config.autoNotifyMentors;
  return row;
}
