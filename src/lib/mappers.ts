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

import { inferDepartmentFromClassroomName, normalizeDepartment, normalizeSemester } from '../constants/departments.ts';
import type {
  ProfileRow,
  ClassroomRow,
  SubjectRow,
  JoinRequestRow,
  AttendanceRecordRow,
  IAMarkRow,
  AssignmentMarkRow,
  AuditLogRow,
  AcademicConfigRow,
  AnnouncementRow,
  NotificationRow,
  PersistentAssignmentRow,
  AssignmentSubmissionRow,
  TimetableRow,
  TimetableInsert,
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
  TimetableEntry,
  AuditLogItem,
  AcademicConfig,
  Announcement,
  InAppNotification,
  Assignment,
  AssignmentSubmissionItem,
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
    department: (profile.department && normalizeDepartment(profile.department).canonical) || profile.department || '',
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
    collegeId: classroom.college_id || 'col-1',
    collegeName: 'Institution',
    name: classroom.name,
    semester: normalizeSemester(classroom.semester) ?? (Number(classroom.semester) || 0),
    department: inferDepartmentFromClassroomName(classroom.name) || 'Computer Science & Engineering (CSE)',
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
    collegeId: row.college_id || 'col-1',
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
  const finalUsn = profile.usn?.trim() || '';
  const normalizedProfileSem = normalizeSemester(profile.semester);
  const parsedClassSem = normalizeSemester(classSemester) ?? (classSemester ? Number(classSemester) : 0);
  const resolvedSemester = (normalizedProfileSem && normalizedProfileSem > 0)
    ? normalizedProfileSem
    : (parsedClassSem > 0 ? parsedClassSem : 0);

  return {
    id: profile.id,
    usn: finalUsn,
    name: profile.display_name.trim(),
    email: '',              // From auth.users, not profiles
    phone: profile.phone || '',
    collegeId: 'col-1',
    collegeName: profile.college || '',
    classId: classroomId,
    className: classroomName,
    semester: resolvedSemester,
    branch: (profile.department && normalizeDepartment(profile.department).canonical) || profile.department || '',
    section: profile.section || undefined,
    overallAttendance: stats?.overallAttendance ?? 0,
    totalClassesAttended: stats?.totalClassesAttended ?? 0,
    totalClassesHeld: stats?.totalClassesHeld ?? 0,
    avgIA: stats?.avgIA ?? 0,
    totalIATestsTaken: stats?.totalIATestsTaken,
    alertsCount: 0,
    status: (profile.status === 'suspended' || profile.status === 'inactive') ? 'inactive' : 'active',
    avatar: profile.avatar_url ?? undefined,
    guardianName: profile.guardian_name || undefined,
    guardianPhone: profile.guardian_phone || undefined,
    guardianEmail: profile.guardian_email || undefined,
    guardianRelation: profile.guardian_relation || undefined,
    preferredContactMethod: (profile.preferred_contact_method as any) || 'in_app',
    guardianAlertThreshold: profile.guardian_alert_threshold ?? 75,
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
    department: (profile.department && normalizeDepartment(profile.department).canonical) || profile.department || '',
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
    department: (profile.department && normalizeDepartment(profile.department).canonical) || profile.department || '',
    assignedSubjects,
    status: (profile.status === 'suspended' || profile.status === 'inactive') ? 'inactive' : 'active',
    avatar: profile.avatar_url ?? undefined,
  };
}

// ─── JoinRequest → StudentJoinRequest ────────────────────────────────────────

export function joinRequestToStudentJoinRequest(
  row: JoinRequestRow & {
    student_name?: string | null;
    student_email?: string | null;
    student_usn?: string | null;
    student_phone?: string | null;
    student_department?: string | null;
    student_semester?: number | null;
    student_section?: string | null;
  },
  studentName = 'Student',
  _classroomName = 'Classroom',
  studentUsn = '',
  profile?: ProfileRow,
  studentEmail = ''
): StudentJoinRequest {
  return {
    id: row.id,
    studentName: profile?.display_name || row.student_name || studentName,
    usn: profile?.usn || row.student_usn || studentUsn,
    email: studentEmail || row.student_email || '',
    phone: profile?.phone || row.student_phone || '',
    branch: profile?.department || row.student_department || 'Department Unassigned',
    semester: profile?.semester ?? row.student_semester ?? 0,
    section: profile?.section || row.student_section || '',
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
    collegeName: row.college_name || undefined,
    collegeCode: row.college_code || undefined,
    affiliation: row.affiliation || undefined,
    programLabel: row.program_label || undefined,
    logoUrl: row.logo_url || undefined,
    address: row.address || undefined,
    contactEmail: row.contact_email || undefined,
    contactPhone: row.contact_phone || undefined,
    departments: row.departments,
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
  if (config.collegeName !== undefined) row.college_name = config.collegeName;
  if (config.collegeCode !== undefined) row.college_code = config.collegeCode;
  if (config.affiliation !== undefined) row.affiliation = config.affiliation || null;
  if (config.programLabel !== undefined) row.program_label = config.programLabel || null;
  if (config.logoUrl !== undefined) row.logo_url = config.logoUrl || null;
  if (config.address !== undefined) row.address = config.address || null;
  if (config.contactEmail !== undefined) row.contact_email = config.contactEmail || null;
  if (config.contactPhone !== undefined) row.contact_phone = config.contactPhone || null;
  if (config.departments !== undefined) row.departments = config.departments;
  return row;
}

// ─── Announcement Mappers ───────────────────────────────────────────────────

export function announcementRowToAnnouncement(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    collegeId: row.college_id || 'all',
    title: row.title,
    content: row.content,
    targetRole: row.target_role,
    priority: row.priority,
    authorName: row.author_name,
    authorRole: row.author_role,
    date: row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : '',
    category: row.category,
    classroomId: row.classroom_id || undefined,
    subjectId: row.subject_id || undefined,
    authorId: row.author_id || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function announcementToDbRow(ann: Partial<Announcement>): Partial<AnnouncementRow> {
  const row: Partial<AnnouncementRow> = {};
  if (ann.title !== undefined) row.title = ann.title;
  if (ann.content !== undefined) row.content = ann.content;
  if (ann.category !== undefined) row.category = ann.category;
  if (ann.priority !== undefined) row.priority = ann.priority;
  if (ann.targetRole !== undefined) row.target_role = ann.targetRole;
  if (ann.collegeId !== undefined) row.college_id = ann.collegeId;
  if (ann.classroomId !== undefined) row.classroom_id = ann.classroomId;
  if (ann.subjectId !== undefined) row.subject_id = ann.subjectId;
  if (ann.authorId !== undefined) row.author_id = ann.authorId;
  if (ann.authorName !== undefined) row.author_name = ann.authorName;
  if (ann.authorRole !== undefined) row.author_role = ann.authorRole;
  return row;
}

// ─── In-App Notifications & Alerts (Phase 2.2) ──────────────────────────────

export function notificationRowToNotification(
  row: NotificationRow,
  classroomName?: string,
  subjectName?: string
): InAppNotification {
  return {
    id: row.id,
    recipientId: row.recipient_id,
    title: row.title,
    message: row.message,
    type: row.type,
    severity: row.severity,
    relatedRecordType: row.related_record_type,
    relatedRecordId: row.related_record_id,
    classroomId: row.classroom_id || undefined,
    classroomName,
    subjectId: row.subject_id || undefined,
    subjectName,
    collegeId: row.college_id || undefined,
    isRead: row.is_read,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export function notificationToDbRow(
  notif: Partial<InAppNotification>
): Partial<NotificationRow> {
  const row: Partial<NotificationRow> = {};
  if (notif.id !== undefined) row.id = notif.id;
  if (notif.recipientId !== undefined) row.recipient_id = notif.recipientId;
  if (notif.title !== undefined) row.title = notif.title;
  if (notif.message !== undefined) row.message = notif.message;
  if (notif.type !== undefined) row.type = notif.type;
  if (notif.severity !== undefined) row.severity = notif.severity;
  if (notif.relatedRecordType !== undefined) row.related_record_type = notif.relatedRecordType;
  if (notif.relatedRecordId !== undefined) row.related_record_id = notif.relatedRecordId;
  if (notif.classroomId !== undefined) row.classroom_id = notif.classroomId;
  if (notif.subjectId !== undefined) row.subject_id = notif.subjectId;
  if (notif.collegeId !== undefined) row.college_id = notif.collegeId;
  if (notif.isRead !== undefined) row.is_read = notif.isRead;
  if (notif.readAt !== undefined) row.read_at = notif.readAt;
  if (notif.createdAt !== undefined) row.created_at = notif.createdAt;
  return row;
}

// ─── Assignments & Submissions (Phase 2.3) ───────────────────────────────────

export function persistentAssignmentToAssignment(
  row: PersistentAssignmentRow,
  options?: {
    className?: string;
    subjectCode?: string;
    subjectName?: string;
    teacherName?: string;
    submissionsCount?: number;
    totalStudents?: number;
    studentSubmission?: AssignmentSubmissionRow | null;
  }
): Assignment {
  const sub = options?.studentSubmission;
  let submissionStatus: Assignment['studentSubmissionStatus'] = 'pending';
  let studentScore: number | undefined = undefined;

  if (sub) {
    if (sub.marks_obtained !== null && sub.marks_obtained !== undefined) {
      submissionStatus = 'graded';
      studentScore = Number(sub.marks_obtained);
    } else {
      submissionStatus = 'submitted';
    }
  } else if (new Date(row.due_date) < new Date()) {
    submissionStatus = 'overdue';
  }

  return {
    id: row.id,
    collegeId: row.college_id || 'col-1',
    classId: row.classroom_id,
    className: options?.className || 'Classroom',
    subjectId: row.subject_id,
    subjectCode: options?.subjectCode || 'SUB',
    subjectName: options?.subjectName || 'Course Subject',
    teacherId: row.created_by || undefined,
    teacherName: options?.teacherName || 'Faculty Instructor',
    title: row.title,
    description: row.instructions || '',
    assignedDate: row.created_at ? row.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
    dueDate: row.due_date ? row.due_date.split('T')[0] : '',
    maxMarks: row.max_marks,
    attachmentPath: row.attachment_path,
    submissionsCount: options?.submissionsCount || 0,
    totalStudents: options?.totalStudents || 0,
    status: row.status,
    studentSubmissionStatus: submissionStatus,
    studentScore,
    studentSubmission: sub ? submissionRowToSubmissionItem(sub) : undefined,
  };
}

export function submissionRowToSubmissionItem(
  row: AssignmentSubmissionRow,
  options?: {
    studentName?: string;
    studentUsn?: string;
  }
): AssignmentSubmissionItem {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    studentId: row.student_id,
    studentName: options?.studentName,
    studentUsn: options?.studentUsn,
    filePath: row.file_path,
    fileName: row.file_name,
    fileSize: row.file_size,
    notes: row.notes,
    submittedAt: row.submitted_at,
    isLate: row.is_late,
    marksObtained: row.marks_obtained !== null ? Number(row.marks_obtained) : null,
    feedback: row.feedback,
    gradedBy: row.graded_by,
    gradedAt: row.graded_at,
  };
}

// ─── Timetable Mappers ────────────────────────────────────────────────────────

export function timetableRowToEntry(
  row: TimetableRow,
  options?: {
    classroomName?: string;
    subjectCode?: string;
    subjectName?: string;
    teacherName?: string;
  }
): TimetableEntry {
  return {
    id: row.id,
    classroomId: row.classroom_id,
    classroomName: options?.classroomName,
    subjectId: row.subject_id,
    subjectCode: options?.subjectCode || 'SUB',
    subjectName: options?.subjectName || 'Course Subject',
    teacherId: row.teacher_id || undefined,
    teacherName: options?.teacherName,
    dayOfWeek: row.day_of_week,
    periodNumber: row.period_number,
    startTime: row.start_time,
    endTime: row.end_time,
    roomNumber: row.room_number || undefined,
    collegeId: row.college_id || undefined,
  };
}

export function entryToTimetableRow(entry: Omit<TimetableEntry, 'id'> & { id?: string }): TimetableInsert {
  return {
    id: entry.id,
    classroom_id: entry.classroomId,
    subject_id: entry.subjectId,
    teacher_id: entry.teacherId || null,
    day_of_week: entry.dayOfWeek,
    period_number: entry.periodNumber,
    start_time: entry.startTime,
    end_time: entry.endTime,
    room_number: entry.roomNumber || null,
    college_id: entry.collegeId || null,
  };
}

