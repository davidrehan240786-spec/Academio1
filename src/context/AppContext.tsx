import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { inferDepartmentFromClassroomName } from '../constants/departments';
import {
  UserRole,
  College,
  ClassTeacher,
  SubjectTeacher,
  TeacherCourse,
  Student,
  ClassSection,
  Department,
  Subject,
  AcademicAlert,
  Assignment,
  Announcement,
  InAppNotification,
  ActivityLog,
  AcademicConfig,
  UserAccount,
  AuditLogItem,
  StudentJoinRequest,
  SubjectAssessmentConfig,
  AssessmentHistoryRecord,
  ClassroomSubjectAllocation,
  TeachingAssignmentRequest,
  TimetableEntry,
} from '../types/academic';
import {
  initialColleges,
  initialDepartments,
  initialClasses,
  initialSubjects,
  initialClassTeachers,
  initialSubjectTeachers,
  initialTeacherCourses,
  initialStudents,
  initialAlerts,
  initialAssignments,
  initialAnnouncements,
  initialActivityLogs,
  initialAcademicConfig,
  initialUserAccounts,
  initialAuditLogs,
  initialStudentJoinRequests,
  initialSubjectAssessmentConfigs,
  initialAssessmentHistory,
  initialNotifications,
  initialTimetables,
} from '../data/mockData';
import {
  supabase,
  isSupabaseConfigured,
  signIn as supabaseSignIn,
  signUp as supabaseSignUp,
  signOut as supabaseSignOut,
  resetPasswordForEmail as supabaseResetPasswordForEmail,
  updatePassword as supabaseUpdatePassword,
  verifyAuthTokenHash,
  getCurrentUser,
  fetchProfile,
  onAuthStateChange,
  getMyRole,
  AuthUser,
  AuthErrorDetails,
  resendVerificationEmail,
  listActiveClassrooms,
  listSubjects,
  listProfiles,
  listClassTeacherAssignments,
  listAllSubjectTeacherAssignments,
  listTeachingRequests,
  listAllEnrollments,
  listAuditLogs,
  ListAuditLogsOptions,
  insertAuditLog,
  updateProfile as supabaseUpdateProfile,
  adminUpdateUserRole,
  adminUpdateProfile,
  coordinatorUpdateStudentProfile,
  coordinatorUpdateFacultyProfile,
  coordinatorToggleFacultyStatus,
  adminToggleUserStatus,
  adminProvisionUser,
  listJoinRequests,
  respondToJoinRequest,
  assignClassTeacher as supabaseAssignClassTeacher,
  removeClassTeacherAssignment as supabaseRemoveClassTeacherAssignment,
  listClassroomAttendance,
  listClassroomIAMarks,
  listClassroomAssignmentMarks,
  addEnrollment as supabaseAddEnrollment,
  removeEnrollment as supabaseRemoveEnrollment,
  enrollStudentInClassroom as supabaseEnrollStudentInClassroom,
  assignSubjectTeacher as supabaseAssignSubjectTeacher,
  removeSubjectTeacherAssignment as supabaseRemoveSubjectTeacherAssignment,
  adminCreateClassroom,
  updateClassroom as supabaseUpdateClassroom,
  adminCreateSubject,
  adminListUserEmails,
  updateSubject as supabaseUpdateSubject,
  deleteSubject as supabaseDeleteSubject,
  adminAssignSubjectTeacher as supabaseAdminAssignSubjectTeacher,
  adminRemoveSubjectTeacher as supabaseAdminRemoveSubjectTeacher,
  requestSubjectTeacherAssignment as supabaseRequestSubjectTeacher,
  respondToTeachingRequest as supabaseRespondToTeachingRequest,
  cancelTeachingRequest as supabaseCancelTeachingRequest,
  fetchAcademicConfig,
  adminUpdateAcademicConfig,
  listSubjectAssessmentConfigs,
  upsertSubjectAssessmentConfig,
  deleteSubjectAssessmentConfig,
  listAnnouncements,
  insertAnnouncement,
  deleteAnnouncement as supabaseDeleteAnnouncement,
  listNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  insertNotification,
  deleteNotification as supabaseDeleteNotification,
  NotificationInsert,
  listPersistentAssignments,
  insertPersistentAssignment,
  updatePersistentAssignment,
  deletePersistentAssignment as supabaseDeletePersistentAssignment,
  listAssignmentSubmissions,
  submitStudentAssignment,
  gradeAssignmentSubmission,
  uploadAssignmentAttachment,
  uploadSubmissionFile,
  getAssignmentFileUrl,
  listTimetables,
  listClassroomTimetable,
  upsertTimetableRecord as supabaseUpsertTimetable,
  deleteTimetableRecord as supabaseDeleteTimetable,
  transferStudentClassroom as supabaseTransferStudentClassroom,
  adminPromoteClassroomStudents as supabasePromoteClassroomStudents,
  updateStudentProfileExtended as supabaseUpdateStudentProfileExtended,
} from '../lib/supabase';
import { generateStrongTempPassword, validateStrongPassword } from '../lib/supabase/auth';
import { isValidUsn, normalizeDepartment, normalizeSemester } from '../constants/departments';
import type { CreatedStudentCredential, FailedImportRowReport } from '../lib/excelStudentImport';
import {
  normalizeFacultyRole,
  type CreatedFacultyCredential,
  type FailedFacultyImportRowReport,
} from '../lib/excelFacultyImport';
import {
  dbRoleToFrontend,
  frontendRoleToDb,
  classroomToClassSection,
  subjectRowToSubject,
  profileToUserAccount,
  profileToStudent,
  profileToClassTeacher,
  profileToSubjectTeacher,
  joinRequestToStudentJoinRequest,
  auditLogRowToItem,
  dbAcademicConfigToFrontend,
  frontendAcademicConfigToDb,
  announcementRowToAnnouncement,
  announcementToDbRow,
  notificationRowToNotification,
  notificationToDbRow,
  persistentAssignmentToAssignment,
  submissionRowToSubmissionItem,
  timetableRowToEntry,
  entryToTimetableRow,
} from '../lib/mappers';
import {
  computeClassroomAttendanceMetrics,
  detectIAPerformanceDeclines,
} from '../lib/attendance-intelligence';
import { AttendanceRecordRow, IAMarkRow } from '../lib/supabase/types';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

interface AppContextType {
  // Navigation & Role
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  selectedCollegeId: string;
  setSelectedCollegeId: (id: string) => void;
  currentPage: string;
  setCurrentPage: (page: string) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;

  // Supabase Auth & Cloud Status
  currentUser: AuthUser | null;
  isSupabaseConfigured: boolean;
  isAuthLoading: boolean;
  profileError: string | null;
  isLoadingData: boolean;
  dataError: string | null;
  login: (email: string, password: string) => Promise<{
    success: boolean;
    error?: string;
    errorDetails?: AuthErrorDetails | null;
  }>;
  register: (
    email: string,
    password: string,
    displayName: string,
    department?: string,
    identifier?: string,
    extra?: {
      phone?: string;
      semester?: number;
      section?: string;
      college?: string;
    }
  ) => Promise<{
    success: boolean;
    error?: string;
    errorDetails?: AuthErrorDetails | null;
    requiresEmailConfirmation?: boolean;
  }>;
  logout: () => Promise<void>;
  refreshData: () => Promise<void>;
  refreshCurrentUserProfile: () => Promise<void>;
  resendVerification: (email: string) => Promise<{ success: boolean; error?: string }>;

  // Academic Entities
  colleges: College[];
  departments: Department[];
  classes: ClassSection[];
  subjects: Subject[];
  classTeachers: ClassTeacher[];
  subjectTeachers: SubjectTeacher[];
  teacherCourses: TeacherCourse[];
  teacherClassrooms: ClassSection[];
  teacherStudents: Student[];
  students: Student[];
  userAccounts: UserAccount[];
  auditLogs: AuditLogItem[];
  auditLogsTotalCount: number;
  isAuditLoading: boolean;
  fetchAuditLogs: (options?: ListAuditLogsOptions) => Promise<{ success: boolean; data?: { rows: AuditLogItem[]; totalCount: number }; error?: string }>;
  alerts: AcademicAlert[];
  assignments: Assignment[];
  assignmentsLoading: boolean;
  assignmentsError: string | null;
  fetchAssignments: () => Promise<void>;
  announcements: Announcement[];
  announcementsLoading: boolean;
  announcementsError: string | null;
  fetchAnnouncements: () => Promise<void>;
  notifications: InAppNotification[];
  notificationsLoading: boolean;
  notificationsError: string | null;
  unreadNotificationsCount: number;
  fetchNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<boolean>;
  markAllNotificationsRead: () => Promise<boolean>;
  createNotification: (notif: NotificationInsert) => Promise<boolean>;
  deleteNotificationItem: (id: string) => Promise<boolean>;
  evaluateAttendanceAndIAIntelligence: (params: {
    classroomId: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    students: Student[];
    attendanceRecords?: AttendanceRecordRow[];
    iaMarks?: IAMarkRow[];
  }) => Promise<number>;
  activityLogs: ActivityLog[];
  academicConfig: AcademicConfig;
  studentJoinRequests: StudentJoinRequest[];
  subjectConfigs: SubjectAssessmentConfig[];
  assessmentHistory: AssessmentHistoryRecord[];
  getSubjectConfig: (subjectCode: string, classroomId?: string, subjectId?: string) => SubjectAssessmentConfig;
  updateSubjectConfig: (
    config: SubjectAssessmentConfig,
    scope?: { classroomId?: string; subjectId?: string }
  ) => Promise<{ success: boolean; error?: string }>;
  resetSubjectConfig: (
    subjectCode: string,
    scope?: { classroomId?: string; subjectId?: string }
  ) => Promise<{ success: boolean; error?: string }>;
  toasts: ToastItem[];

  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  dismissToast: (id: string) => void;

  // Academic Actions
  addCollege: (c: Omit<College, 'id'>) => void;
  updateCollege: (c: College) => void;
  toggleCollegeStatus: (id: string) => void;
  addStudent: (s: Omit<Student, 'id'> & { password?: string }) => Promise<boolean> | boolean | void;
  enrollExistingStudent: (classroomId: string, studentId: string) => Promise<boolean>;
  updateStudent: (s: Student) => Promise<boolean>;
  deleteStudent: (id: string) => Promise<boolean>;
  addClassTeacher: (t: Omit<ClassTeacher, 'id'> & { password?: string; subjectIds?: string[] }) => Promise<boolean> | boolean | void;
  addSubjectTeacher: (t: Omit<SubjectTeacher, 'id'> & { password?: string; assignedClassId?: string }) => Promise<boolean> | boolean | void;
  assignTeacherToSubject: (subjectCode: string, classId: string, teacherName: string) => void;
  updateAcademicConfig: (cfg: AcademicConfig) => Promise<{ success: boolean; error?: string }>;
  createAssignment: (a: Omit<Assignment, 'id'>, attachmentFile?: File) => Promise<boolean | void>;
  updateAssignment: (id: string, updates: Partial<Assignment>) => Promise<boolean>;
  deleteAssignment: (id: string) => Promise<boolean>;
  submitAssignmentSolution: (assignmentId: string, file: File, notes?: string) => Promise<boolean>;
  gradeSubmission: (submissionId: string, marksObtained: number, feedback?: string) => Promise<boolean>;
  downloadAssignmentFile: (path: string) => Promise<string | null>;
  resolveAlert: (alertId: string) => void;
  createAnnouncement: (ann: Omit<Announcement, 'id'>) => Promise<boolean> | void;
  deleteAnnouncement: (id: string) => Promise<boolean> | void;
  logActivity: (action: string, performedBy: string, role: string, details: string) => void;
  approveStudentJoinRequest: (id: string) => void;
  rejectStudentJoinRequest: (id: string, reason?: string) => void;

  // Admin Account & Role Actions
  addUserAccount: (user: Omit<UserAccount, 'id' | 'createdAt' | 'lastLogin'> & { password?: string }) => Promise<{ success: boolean; error?: string }> | void;
  updateUserAccount: (user: UserAccount) => Promise<boolean>;
  toggleUserStatus: (id: string, explicitStatus?: 'active' | 'suspended' | 'inactive') => Promise<boolean>;
  changeUserRole: (id: string, newRole: UserRole) => Promise<boolean>;
  createClassTeacherAccount: (data: {
    name: string;
    email: string;
    identifier: string;
    phone?: string;
    department: string;
    status: 'active' | 'inactive';
    assignedClassId?: string;
    password?: string;
  }) => Promise<boolean> | boolean;
  promoteTeacherToClassTeacher: (teacherId: string, assignedClassId?: string) => Promise<boolean>;
  assignClassTeacherToClass: (classTeacherId: string, classId: string) => Promise<void> | void;
  removeClassTeacherAssignment: (classTeacherId: string, classroomId?: string) => Promise<void> | void;
  toggleClassTeacherStatus: (classTeacherId: string) => void;
  addAuditLog: (action: string, targetResource: string, details: string, status?: 'success' | 'warning' | 'info') => void;

  // Class & Subject Management (Admin Phase 4)
  allSubjectAllocations: ClassroomSubjectAllocation[];
  teachingRequests: TeachingAssignmentRequest[];
  createClassroom: (params: {
    name: string;
    semester: string;
    section: string;
    academicYear?: string;
    joinCode?: string;
    classTeacherId?: string;
    department?: string;
    roomNumber?: string;
  }) => Promise<{ success: boolean; data?: any; error?: string }>;
  updateClassroom: (
    classroomId: string,
    params: {
      name: string;
      semester: string;
      section: string;
      academicYear?: string;
      joinCode?: string;
      classTeacherId?: string;
      department?: string;
      roomNumber?: string;
    }
  ) => Promise<{ success: boolean; data?: any; error?: string }>;
  createSubject: (params: {
    name: string;
    code: string;
    department?: string;
    semester?: number;
    credits?: number;
  }) => Promise<{ success: boolean; data?: any; error?: string }>;
  updateSubject: (
    subjectId: string,
    params: { name: string; code: string }
  ) => Promise<{ success: boolean; data?: any; error?: string }>;
  deleteSubject: (subjectId: string) => Promise<{ success: boolean; error?: string }>;
  adminAssignSubjectTeacher: (
    classroomId: string,
    subjectId: string,
    teacherId: string
  ) => Promise<{ success: boolean; error?: string }>;
  adminRemoveSubjectTeacher: (
    classroomId: string,
    subjectId: string,
    teacherId: string
  ) => Promise<{ success: boolean; error?: string }>;
  pendingTeachingRequests: TeachingAssignmentRequest[];
  respondToTeachingRequest: (
    classroomId: string,
    subjectId: string,
    decision: 'accepted' | 'rejected',
    note?: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Password Recovery & First-Login Password Change Actions
  isPasswordRecovery: boolean;
  setIsPasswordRecovery: (val: boolean) => void;
  mustChangePassword: boolean;
  passwordSetupMode: 'invite' | 'recovery' | null;
  setPasswordSetupMode: (mode: 'invite' | 'recovery' | null) => void;
  authCallbackError: string | null;
  clearAuthCallbackError: () => void;
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string; errorDetails?: AuthErrorDetails | null }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string; errorDetails?: AuthErrorDetails | null }>;

  // Phase 6: College Management Workflows
  timetables: TimetableEntry[];
  upsertTimetableEntry: (entry: Omit<TimetableEntry, 'id'> & { id?: string }) => Promise<{ success: boolean; error?: string }>;
  deleteTimetableEntry: (id: string) => Promise<{ success: boolean; error?: string }>;
  bulkImportStudents: (studentsList: {
    rowNumber?: number;
    fullName: string;
    usn: string;
    email: string;
    department: string;
    semester: number;
    section: string;
    classroomId: string;
    classroomName?: string;
    temporaryPassword?: string;
  }[]) => Promise<{
    created: number;
    skipped: number;
    failed: number;
    imported: number;
    errors: string[];
    failedRows: FailedImportRowReport[];
    createdCredentials: CreatedStudentCredential[];
  }>;
  bulkImportFaculty: (facultyList: {
    rowNumber?: number;
    name: string;
    email: string;
    identifier: string;
    department: string;
    role: string;
    phone?: string;
  }[]) => Promise<{
    created: number;
    skipped: number;
    failed: number;
    imported: number;
    errors: string[];
    failedRows: FailedFacultyImportRowReport[];
    createdCredentials: CreatedFacultyCredential[];
  }>;
  transferStudentClassroom: (studentId: string, targetClassroomId: string) => Promise<{ success: boolean; error?: string }>;
  promoteClassroomStudents: (sourceClassroomId: string, targetSemester: number, targetClassroomId?: string) => Promise<{ success: boolean; promotedCount: number; error?: string }>;
  rolloverAcademicYear: (newAcademicYear: string, semesterType: 'ODD' | 'EVEN') => Promise<{ success: boolean; error?: string }>;
  updateStudentGuardian: (studentId: string, guardianData: {
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
    guardianRelation?: string;
    preferredContactMethod?: 'in_app' | 'email' | 'sms' | 'whatsapp';
    guardianAlertThreshold?: number;
  }) => Promise<{ success: boolean; error?: string }>;
}

/**
 * Clear only Academio's legacy role and user cache keys from localStorage.
 * Does not perform global localStorage.clear() to avoid invalidating unrelated storage.
 */
export function clearAcademioLegacyStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const legacyKeys = ['userRole', 'userData', 'academio_role', 'academio_user'];
  for (const key of legacyKeys) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access restrictions
    }
  }
}

function buildDemoSubjectAllocations(): ClassroomSubjectAllocation[] {
  return [
    {
      id: 'cls-1_sub-1_t-4',
      classroomId: 'cls-1',
      classroomName: '5th Sem CSE - Section A',
      subjectId: 'sub-1',
      subjectCode: '21CS51',
      subjectName: 'Management & Entrepreneurship',
      teacherId: 't-4',
      teacherName: 'Prof. Mohan K.',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
    {
      id: 'cls-1_sub-2_t-1',
      classroomId: 'cls-1',
      classroomName: '5th Sem CSE - Section A',
      subjectId: 'sub-2',
      subjectCode: '21CS52',
      subjectName: 'Computer Networks',
      teacherId: 't-1',
      teacherName: 'Prof. Ananya Sharma',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
    {
      id: 'cls-2_sub-2_t-1',
      classroomId: 'cls-2',
      classroomName: '5th Sem CSE - Section B',
      subjectId: 'sub-2',
      subjectCode: '21CS52',
      subjectName: 'Computer Networks',
      teacherId: 't-1',
      teacherName: 'Prof. Ananya Sharma',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
    {
      id: 'cls-1_sub-3_ct-1',
      classroomId: 'cls-1',
      classroomName: '5th Sem CSE - Section A',
      subjectId: 'sub-3',
      subjectCode: '21CS53',
      subjectName: 'Database Management Systems',
      teacherId: 'ct-1',
      teacherName: 'Dr. K. Srinivas',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
    {
      id: 'cls-1_sub-4_t-3',
      classroomId: 'cls-1',
      classroomName: '5th Sem CSE - Section A',
      subjectId: 'sub-4',
      subjectCode: '21CS54',
      subjectName: 'Theory of Computation',
      teacherId: 't-3',
      teacherName: 'Prof. Prakash Rao',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
    {
      id: 'cls-1_sub-5_t-1',
      classroomId: 'cls-1',
      classroomName: '5th Sem CSE - Section A',
      subjectId: 'sub-5',
      subjectCode: '21CSL57',
      subjectName: 'Computer Networks Laboratory',
      teacherId: 't-1',
      teacherName: 'Prof. Ananya Sharma',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
    {
      id: 'cls-1_sub-6_ct-1',
      classroomId: 'cls-1',
      classroomName: '5th Sem CSE - Section A',
      subjectId: 'sub-6',
      subjectCode: '21CSL58',
      subjectName: 'DBMS Laboratory with Mini Project',
      teacherId: 'ct-1',
      teacherName: 'Dr. K. Srinivas',
      teacherDepartment: 'Computer Science & Engineering',
      status: 'accepted',
    },
  ];
}

const globalForAppContext = globalThis as typeof globalThis & {
  __academioAppContext?: React.Context<AppContextType | undefined>;
};

const AppContext =
  globalForAppContext.__academioAppContext ??
  createContext<AppContextType | undefined>(undefined);

if (import.meta.env.DEV) {
  globalForAppContext.__academioAppContext = AppContext;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation & Role State — strictly default to 'student' in all modes
  const [currentRole, setCurrentRoleState] = useState<UserRole>('student');
  const [selectedCollegeId, setSelectedCollegeId] = useState<string>('col-1');
  const [currentPage, setCurrentPage] = useState<string>('dashboard');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Supabase Auth & Cloud Sync State
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const [passwordSetupMode, setPasswordSetupMode] = useState<'invite' | 'recovery' | null>(null);
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);
  const clearAuthCallbackError = () => setAuthCallbackError(null);
  const mustChangePassword = Boolean(isSupabaseConfigured && currentUser?.profile?.must_change_password);

  // Entities State: Master reference datasets (colleges, departments, config) remain
  // institutional baselines. Dynamic entities (classes, subjects, students, teachers, etc.)
  // start empty in Live Mode and hydrate from Supabase to prevent mock data leakage.
  const [colleges, setColleges] = useState<College[]>(initialColleges);
  const [departments] = useState<Department[]>(initialDepartments);
  const [classes, setClasses] = useState<ClassSection[]>(isSupabaseConfigured ? [] : initialClasses);
  const [subjects, setSubjects] = useState<Subject[]>(isSupabaseConfigured ? [] : initialSubjects);
  const [classTeachers, setClassTeachers] = useState<ClassTeacher[]>(isSupabaseConfigured ? [] : initialClassTeachers);
  const [subjectTeachers, setSubjectTeachers] = useState<SubjectTeacher[]>(isSupabaseConfigured ? [] : initialSubjectTeachers);
  const [teacherCourses, setTeacherCourses] = useState<TeacherCourse[]>(isSupabaseConfigured ? [] : initialTeacherCourses);
  const [allSubjectAllocations, setAllSubjectAllocations] = useState<ClassroomSubjectAllocation[]>(
    isSupabaseConfigured ? [] : buildDemoSubjectAllocations()
  );
  const [teachingRequests, setTeachingRequests] = useState<TeachingAssignmentRequest[]>([]);
  const [students, setStudents] = useState<Student[]>(isSupabaseConfigured ? [] : initialStudents);
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>(isSupabaseConfigured ? [] : initialUserAccounts);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(isSupabaseConfigured ? [] : initialAuditLogs);
  const auditLogsRef = React.useRef<AuditLogItem[]>(auditLogs);
  auditLogsRef.current = auditLogs;
  const auditFetchSeqRef = React.useRef<number>(0);
  const [auditLogsTotalCount, setAuditLogsTotalCount] = useState<number>(
    isSupabaseConfigured ? 0 : initialAuditLogs.length
  );
  const [isAuditLoading, setIsAuditLoading] = useState<boolean>(false);
  const [alerts, setAlerts] = useState<AcademicAlert[]>(isSupabaseConfigured ? [] : initialAlerts);
  const [assignments, setAssignments] = useState<Assignment[]>(isSupabaseConfigured ? [] : initialAssignments);
  const [assignmentsLoading, setAssignmentsLoading] = useState<boolean>(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>(isSupabaseConfigured ? [] : initialAnnouncements);
  const [announcementsLoading, setAnnouncementsLoading] = useState<boolean>(false);
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<InAppNotification[]>(
    isSupabaseConfigured ? [] : initialNotifications
  );
  const [notificationsLoading, setNotificationsLoading] = useState<boolean>(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(isSupabaseConfigured ? [] : initialActivityLogs);
  const [academicConfig, setAcademicConfig] = useState<AcademicConfig>(initialAcademicConfig);
  const [studentJoinRequests, setStudentJoinRequests] = useState<StudentJoinRequest[]>(isSupabaseConfigured ? [] : initialStudentJoinRequests);
  const [subjectConfigs, setSubjectConfigs] = useState<SubjectAssessmentConfig[]>(isSupabaseConfigured ? [] : initialSubjectAssessmentConfigs);
  const [assessmentHistory, setAssessmentHistory] = useState<AssessmentHistoryRecord[]>(isSupabaseConfigured ? [] : initialAssessmentHistory);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [timetables, setTimetables] = useState<TimetableEntry[]>(isSupabaseConfigured ? [] : initialTimetables);
  const classroomOverridesRef = React.useRef<Map<string, { roomNumber?: string; department?: string }>>(new Map());

  // Sanitize any stale or legacy Academio client storage on provider mount
  useEffect(() => {
    clearAcademioLegacyStorage();
  }, []);

  // Keep teacherCourses strictly synchronized with accepted allocations in both Live & Demo modes
  useEffect(() => {
    const activeTeacherId = isSupabaseConfigured
      ? (currentRole === 'teacher' || currentRole === 'class_teacher' ? currentUser?.id : null)
      : (currentRole === 'class_teacher' ? 'ct-1' : currentRole === 'teacher' ? 't-1' : null);

    if (!activeTeacherId) {
      setTeacherCourses([]);
      return;
    }

    const nextCourses: TeacherCourse[] = allSubjectAllocations
      .filter((a) => a.teacherId === activeTeacherId && a.status === 'accepted')
      .map((a) => {
        const cls = classes.find((c) => c.id === a.classroomId);
        const sub = subjects.find((s) => s.id === a.subjectId);
        const isLab =
          sub?.type === 'Lab' ||
          a.subjectCode.toUpperCase().includes('L') ||
          a.subjectName.toLowerCase().includes('lab');
        const count = students.filter((s) => s.classId === a.classroomId).length || cls?.totalStudents || 0;
        return {
          id: `${a.classroomId}_${a.subjectId}`,
          subjectId: a.subjectId,
          code: a.subjectCode,
          name: a.subjectName,
          classId: a.classroomId,
          className: cls?.name || a.classroomName || 'Class Section',
          semester: cls?.semester,
          section: cls?.section,
          credits: sub?.credits ?? (isLab ? 2 : 4),
          studentsCount: count,
          type: isLab ? 'Lab' : 'Theory',
        };
      });
    setTeacherCourses(nextCourses);
  }, [isSupabaseConfigured, currentRole, currentUser?.id, allSubjectAllocations, classes, subjects, students]);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Dynamically resolve scoped classrooms and enrolled students for the Subject Teacher
  const teacherClassrooms = useMemo(() => {
    if (!isSupabaseConfigured) {
      return classes.filter((c) => c.id === 'cls-1' || c.id === 'cls-2');
    }
    const assignedClassIds = new Set(teacherCourses.map((c) => c.classId));
    return classes.filter((c) => assignedClassIds.has(c.id));
  }, [isSupabaseConfigured, classes, teacherCourses]);

  const teacherStudents = useMemo(() => {
    if (!isSupabaseConfigured) {
      return students.filter((s) => s.classId === 'cls-1' || s.classId === 'cls-2');
    }
    const assignedClassIds = new Set(teacherCourses.map((c) => c.classId));
    return students.filter((s) => assignedClassIds.has(s.classId));
  }, [isSupabaseConfigured, students, teacherCourses]);

  const setCurrentRole = useCallback((role: UserRole) => {
    // When Supabase is configured or a real user is signed in, the role is strictly fixed
    // by the database profiles.role / current_app_role() and cannot be overridden by client switching.
    if (isSupabaseConfigured || currentUser) {
      console.warn('[Academio Security] Role switching is prohibited. Role is strictly determined by profiles.role in Supabase.');
      showToast('Role switching is disabled in live mode. Role is enforced by account permissions.', 'warning');
      return;
    }
    setCurrentRoleState(role);
    setCurrentPage('dashboard');
  }, [currentUser, showToast]);

  // Sync state from Supabase Cloud
  const refreshData = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    // Do NOT make protected database requests without an authenticated session
    let sessionUserId: string | undefined;
    let sessionUserEmail: string | undefined;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        return;
      }
      sessionUserId = session.user.id;
      sessionUserEmail = session.user.email;
    } catch {
      return;
    }

    setIsLoadingData(true);
    setDataError(null);

    try {
      // 1. Fetch Classrooms from classrooms_public view
      const { data: dbClasses, error: classError } = await listActiveClassrooms();
      if (classError) console.warn('[Academio] Classrooms fetch notice:', classError);

      // 2. Fetch Subjects
      const { data: dbSubjects, error: subError } = await listSubjects();
      if (subError) console.warn('[Academio] Subjects fetch notice:', subError);

      // 3. Fetch Profiles (admin sees all profiles per RLS)
      const { data: dbProfiles, error: profError } = await listProfiles();
      if (profError) console.warn('[Academio] Profiles fetch notice:', profError);

      // 4. Fetch Class Teacher Assignments
      const { data: dbCTAs, error: ctaError } = await listClassTeacherAssignments();
      if (ctaError) console.warn('[Academio] Class teacher assignments notice:', ctaError);

      // 5. Fetch Subject Teacher Assignments (accepted allocations only) & Teaching Requests (history)
      const [{ data: dbSTAs, error: staError }, { data: dbTeachingRequests, error: trError }] = await Promise.all([
        listAllSubjectTeacherAssignments(),
        listTeachingRequests(),
      ]);
      if (staError) console.warn('[Academio] Subject teacher assignments notice:', staError);
      if (trError) console.warn('[Academio] Teaching assignment requests notice:', trError);

      // 6. Fetch Student Enrollments
      const { data: dbEnrollments, error: enrError } = await listAllEnrollments();
      if (enrError) console.warn('[Academio] Student enrollments notice:', enrError);

      // 7. Fetch Join Requests
      const { data: dbRequests, error: jrError } = await listJoinRequests();
      if (jrError) console.warn('[Academio] Join requests notice:', jrError);

      // 8. Fetch Genuine Audit Logs
      const { data: dbAuditResult, error: auditError } = await listAuditLogs({ page: 1, pageSize: 50 });
      if (auditError) console.warn('[Academio] Audit logs notice:', auditError);

      // 9. Fetch Institutional Academic Configuration & Per-Subject Configs
      const { data: dbConfig, error: configError } = await fetchAcademicConfig();
      if (configError) {
        console.warn('[Academio] Academic config fetch notice:', configError);
      } else if (dbConfig) {
        setAcademicConfig(dbAcademicConfigToFrontend(dbConfig));
      }

      const { data: dbSubjectConfigs } = await listSubjectAssessmentConfigs();

      // 10. Fetch Announcements & Circulars
      setAnnouncementsLoading(true);
      const { data: dbAnnouncements, error: annError } = await listAnnouncements();
      if (annError) {
        console.warn('[Academio] Announcements fetch notice:', annError);
        setAnnouncementsError(annError);
      } else if (dbAnnouncements) {
        setAnnouncements(dbAnnouncements.map(announcementRowToAnnouncement));
        setAnnouncementsError(null);
      }
      setAnnouncementsLoading(false);

      // 11. Fetch Persistent Assignments & Submissions
      setAssignmentsLoading(true);
      const { data: dbAsgs, error: asgLoadErr } = await listPersistentAssignments();
      if (asgLoadErr) {
        console.warn('[Academio] Persistent assignments fetch notice:', asgLoadErr);
        setAssignmentsError(asgLoadErr);
      } else if (dbAsgs) {
        setAssignmentsError(null);
      }
      setAssignmentsLoading(false);

      // 12. Fetch Authorized Weekly Timetables (RLS-scoped per role & classroom)
      const { data: dbTimetables, error: ttError } = await listTimetables();
      if (ttError) console.warn('[Academio] Timetables fetch notice:', ttError);

      const rawClasses = dbClasses || [];
      const rawSubjects = dbSubjects || [];
      const rawProfiles = dbProfiles || [];
      const rawCTAs = dbCTAs || [];
      const rawSTAs = dbSTAs || [];
      const rawTeachingRequests = dbTeachingRequests || [];
      const rawEnrollments = dbEnrollments || [];

      // Build relational lookup maps
      const ctaMap = new Map<string, string>(); // classroom_id -> teacher_id
      const teacherCtaMap = new Map<string, string>(); // teacher_id -> classroom_id
      rawCTAs.forEach((cta) => {
        ctaMap.set(cta.classroom_id, cta.teacher_id);
        teacherCtaMap.set(cta.teacher_id, cta.classroom_id);
      });

      const enrollmentCountMap = new Map<string, number>(); // classroom_id -> student count
      const studentEnrollmentMap = new Map<string, string>(); // student_id -> classroom_id
      rawEnrollments.forEach((e) => {
        enrollmentCountMap.set(e.classroom_id, (enrollmentCountMap.get(e.classroom_id) || 0) + 1);
        studentEnrollmentMap.set(e.student_id, e.classroom_id);
      });

      const profileMap = new Map<string, (typeof rawProfiles)[0]>();
      rawProfiles.forEach((p) => profileMap.set(p.id, p));

      const classMap = new Map<string, (typeof rawClasses)[0]>();
      rawClasses.forEach((c) => classMap.set(c.id, c));

      const subjectMap = new Map<string, (typeof rawSubjects)[0]>();
      rawSubjects.forEach((s) => subjectMap.set(s.id, s));

      if (dbSubjectConfigs) {
        const baselineTemplate = initialSubjectAssessmentConfigs[0];
        const mappedSubjectConfigs: SubjectAssessmentConfig[] = dbSubjectConfigs.map((row) => {
          const sub = subjectMap.get(row.subject_id);
          const cls = classMap.get(row.classroom_id);
          return {
            ...baselineTemplate,
            id: row.id,
            subjectId: row.subject_id,
            subjectCode: row.subject_code || sub?.code || '',
            subjectName: sub?.name || row.subject_code,
            classId: row.classroom_id,
            className: cls?.name || '',
            department: baselineTemplate.department,
            iaTestCount: row.ia_test_count,
            iaMaxMarks: row.ia_max_marks,
            assignmentCount: row.assignment_count,
            assignmentMaxMarks: row.assignment_max_marks,
            passingMarksPercent: row.passing_marks_percent,
            attendanceShortageThreshold: row.attendance_shortage_threshold,
            isMarksLocked: row.is_marks_locked,
            lastUpdated: row.updated_at ? row.updated_at.slice(0, 16).replace('T', ' ') : undefined,
          };
        });
        setSubjectConfigs(mappedSubjectConfigs);
      }

      const activeUserId = currentUser?.id || sessionUserId;
      const activeUserEmail = currentUser?.email || sessionUserEmail;
      const activeProfile = currentUser?.profile || (activeUserId ? profileMap.get(activeUserId) : undefined);

      // 1. Classes with real teacher names and student enrollment counts
      const mappedClasses: ClassSection[] = rawClasses.map((c) => {
        const teacherId = ctaMap.get(c.id) || '';
        const teacherProfile = teacherId ? profileMap.get(teacherId) : undefined;
        const totalStudents = enrollmentCountMap.get(c.id) || 0;
        const override = classroomOverridesRef.current.get(c.id);
        const resolvedDepartment =
          override?.department ||
          (teacherProfile?.department && teacherProfile.department !== 'Department Unassigned'
            ? teacherProfile.department
            : inferDepartmentFromClassroomName(c.name)) ||
          'Department Unassigned';
        return {
          id: c.id,
          collegeId: c.college_id || activeProfile?.college || 'col-1',
          collegeName: activeProfile?.college || 'Institutional Campus',
          name: c.name,
          semester: Number(c.semester) || 0,
          department: resolvedDepartment,
          section: c.section,
          totalStudents,
          classTeacherId: teacherId,
          classTeacherName: teacherProfile ? teacherProfile.display_name : 'Unassigned',
          roomNumber: override?.roomNumber || `Room-${c.section}`,
          academicYear: c.academic_year,
        };
      });
      setClasses(mappedClasses);

      // Determine assigned classroom for current user (if Class Teacher)
      const userAssignedClassId = activeUserId ? teacherCtaMap.get(activeUserId) : undefined;
      const targetClassId = userAssignedClassId || (rawClasses[0] ? rawClasses[0].id : undefined);
      const callerRole = currentUser?.role || (activeUserId ? profileMap.get(activeUserId)?.role : undefined);
      const isAdmin = callerRole === 'admin';

      // Fetch Attendance Records, IA Marks, and Admin User Emails
      let rawAttendance: any[] = [];
      let rawIAMarks: any[] = [];
      const emailMap = new Map<string, string>();
      if (isAdmin) {
        // Admin view: fetch metrics across ALL classrooms + auth emails
        try {
          const [attRes, iaRes, emailRes] = await Promise.all([
            listClassroomAttendance(),
            listClassroomIAMarks(),
            adminListUserEmails().catch(() => ({ data: null, error: 'rpc_unavailable' }))
          ]);
          if (attRes.data) rawAttendance = attRes.data;
          if (iaRes.data) rawIAMarks = iaRes.data;
          if (emailRes.data) {
            emailRes.data.forEach((row) => {
              if (row.id && row.email) emailMap.set(row.id, row.email);
            });
          }
        } catch (err) {
          console.warn('[Academio] Global admin metrics notice:', err);
        }
      } else if (callerRole === 'subject_teacher' || callerRole === 'class_teacher') {
        // Faculty: fetch RLS-scoped attendance & IA marks across all assigned classrooms/subjects
        try {
          const [attRes, iaRes] = await Promise.all([
            listClassroomAttendance(),
            listClassroomIAMarks()
          ]);
          if (attRes.data) rawAttendance = attRes.data;
          if (iaRes.data) rawIAMarks = iaRes.data;
        } catch (err) {
          console.warn('[Academio] Faculty classroom metrics notice:', err);
        }
      } else if (targetClassId) {
        try {
          const [attRes, iaRes] = await Promise.all([
            listClassroomAttendance(targetClassId),
            listClassroomIAMarks(targetClassId)
          ]);
          if (attRes.data) rawAttendance = attRes.data;
          if (iaRes.data) rawIAMarks = iaRes.data;
        } catch (err) {
          console.warn('[Academio] Classroom metrics notice:', err);
        }
      }

      // Build teaching assignment request history from subject_teacher_assignment_requests
      const mappedRequests: TeachingAssignmentRequest[] = rawTeachingRequests.map((req) => {
        const sub = subjectMap.get(req.subject_id);
        const cls = classMap.get(req.classroom_id);
        const teacher = profileMap.get(req.teacher_id);
        return {
          id: req.id,
          classroomId: req.classroom_id,
          classroomName: cls?.name || 'Class Section',
          subjectId: req.subject_id,
          subjectCode: sub?.code || 'COURSE',
          subjectName: sub?.name || 'Subject',
          teacherId: req.teacher_id,
          teacherName: teacher?.display_name || 'Assigned Teacher',
          teacherDepartment: teacher?.department || undefined,
          status: req.status,
          requestedBy: req.requested_by || undefined,
          requestedAt: req.requested_at,
          respondedAt: req.responded_at || undefined,
          responseNote: req.response_note || undefined,
        };
      });
      setTeachingRequests(mappedRequests);

      // Helper: determine if a (classroom_id, subject_id, teacher_id) pair has a non-accepted latest request
      const hasOverridingNonAcceptedRequest = (classroomId: string, subjectId: string, teacherId: string) => {
        const matching = mappedRequests
          .filter(
            (r) =>
              r.classroomId === classroomId &&
              r.subjectId === subjectId &&
              r.teacherId === teacherId
          )
          .sort((a, b) => {
            const ta = new Date(a.respondedAt || a.requestedAt || 0).getTime();
            const tb = new Date(b.respondedAt || b.requestedAt || 0).getTime();
            return tb - ta;
          });
        if (matching.length === 0) return false;
        return matching[0].status !== 'accepted';
      };

      // Build active accepted institutional subject allocations from subject_teacher_assignments
      const verifiedSTAs = rawSTAs.filter(
        (sta) => !hasOverridingNonAcceptedRequest(sta.classroom_id, sta.subject_id, sta.teacher_id)
      );

      // 2. Subjects mapped with real course teacher allocations (verified accepted only)
      const activeSTAs = verifiedSTAs;
      const classSubjectTeacherMap = new Map<string, string>(); // `${classroom_id}_${subject_id}` -> teacher_id
      activeSTAs.forEach((sta) => {
        classSubjectTeacherMap.set(`${sta.classroom_id}_${sta.subject_id}`, sta.teacher_id);
      });

      const mappedSubjects: Subject[] = rawSubjects.map((s) => {
        const sub = subjectRowToSubject(s);
        let assignedTeacherId: string | undefined;
        if (targetClassId) {
          assignedTeacherId = classSubjectTeacherMap.get(`${targetClassId}_${s.id}`);
        }
        if (!assignedTeacherId) {
          const sta = activeSTAs.find((a) => a.subject_id === s.id);
          if (sta) assignedTeacherId = sta.teacher_id;
        }
        if (assignedTeacherId) {
          const tProfile = profileMap.get(assignedTeacherId);
          if (tProfile) {
            sub.assignedTeacherName = tProfile.display_name;
            sub.assignedTeacherId = tProfile.id;
          }
        }
        return sub;
      });
      setSubjects(mappedSubjects);

      if (!ttError && dbTimetables) {
        const mappedTimetables: TimetableEntry[] = dbTimetables.map((row) => {
          const cls = classMap.get(row.classroom_id);
          const sub = subjectMap.get(row.subject_id);
          const acceptedForSlot = verifiedSTAs.filter(
            (sta) => sta.classroom_id === row.classroom_id && sta.subject_id === row.subject_id
          );
          let resolvedTeacherId: string | undefined;
          let resolvedTeacherName = 'Unassigned';
          if (acceptedForSlot.length === 1) {
            resolvedTeacherId = acceptedForSlot[0].teacher_id;
            const tch = profileMap.get(resolvedTeacherId);
            resolvedTeacherName = tch?.display_name || 'Unassigned';
          } else if (acceptedForSlot.length > 1) {
            resolvedTeacherId = undefined;
            resolvedTeacherName = `Conflict (${acceptedForSlot
              .map((s) => profileMap.get(s.teacher_id)?.display_name || 'Faculty')
              .join(', ')})`;
          }
          const mappedRow = timetableRowToEntry(row, {
            classroomName: cls?.name,
            subjectCode: sub?.code,
            subjectName: sub?.name,
            teacherName: resolvedTeacherName,
          });
          return {
            ...mappedRow,
            teacherId: resolvedTeacherId,
            teacherName: resolvedTeacherName,
          };
        });
        setTimetables(mappedTimetables);
      }
      const mappedAllocations: ClassroomSubjectAllocation[] = verifiedSTAs.map((sta) => {
        const sub = subjectMap.get(sta.subject_id);
        const cls = classMap.get(sta.classroom_id);
        const teacher = profileMap.get(sta.teacher_id);
        const acceptedReq = mappedRequests.find(
          (r) =>
            r.classroomId === sta.classroom_id &&
            r.subjectId === sta.subject_id &&
            r.teacherId === sta.teacher_id &&
            r.status === 'accepted'
        );
        return {
          id: `${sta.classroom_id}_${sta.subject_id}_${sta.teacher_id}`,
          classroomId: sta.classroom_id,
          classroomName: cls?.name || 'Class Section',
          subjectId: sta.subject_id,
          subjectCode: sub?.code || 'COURSE',
          subjectName: sub?.name || 'Subject',
          teacherId: sta.teacher_id,
          teacherName: teacher?.display_name || 'Unassigned',
          teacherDepartment: teacher?.department || undefined,
          assignedAt: sta.assigned_at,
          status: 'accepted',
          requestedBy: acceptedReq?.requestedBy,
          requestedAt: acceptedReq?.requestedAt,
          respondedAt: acceptedReq?.respondedAt,
          responseNote: acceptedReq?.responseNote,
        };
      });
      setAllSubjectAllocations(mappedAllocations);

      // 3. User Accounts (1:1 with Supabase public.profiles)
      const mappedUserAccounts: UserAccount[] = rawProfiles.map((p) => {
        const acc = profileToUserAccount(p);
        const mappedEmail = emailMap.get(p.id);
        if (mappedEmail) {
          acc.email = mappedEmail;
        }
        if (activeUserId === p.id && activeUserEmail) {
          acc.email = activeUserEmail;
        }
        const assignedClassId = teacherCtaMap.get(p.id);
        if (assignedClassId) {
          const cls = classMap.get(assignedClassId);
          if (cls) {
            acc.assignedClass = cls.name;
            acc.assignedClassId = cls.id;
          }
        }
        return acc;
      });
      setUserAccounts(mappedUserAccounts);

      // 4. Students (filtered from profiles where role === 'student')
      const studentProfiles = rawProfiles.filter((p) => p.role === 'student');
      const mappedStudents: Student[] = studentProfiles.map((p) => {
        const classId = studentEnrollmentMap.get(p.id) || '';
        const assignedClassObj = classId ? classMap.get(classId) : undefined;

        // Compute genuine attendance and IA metrics for this student
        const stuAtt = rawAttendance.filter((a) => a.student_id === p.id);
        const stuHeld = stuAtt.length;
        const stuAttended = stuAtt.filter((a) => a.present).length;
        const stuOverallAtt = stuHeld > 0 ? Number(((stuAttended / stuHeld) * 100).toFixed(1)) : 0;

        const stuMarks = rawIAMarks.filter((m) => m.student_id === p.id);
        const stuTestsTaken = stuMarks.length;
        const stuAvgIA = stuTestsTaken > 0
          ? Number((stuMarks.reduce((acc: number, m: any) => acc + Number(m.marks_obtained), 0) / stuTestsTaken).toFixed(1))
          : 0;

        const student = profileToStudent(
          p,
          classId,
          assignedClassObj ? assignedClassObj.name : 'Unassigned',
          assignedClassObj ? assignedClassObj.semester : undefined,
          {
            overallAttendance: stuOverallAtt,
            totalClassesAttended: stuAttended,
            totalClassesHeld: stuHeld,
            avgIA: stuAvgIA,
            totalIATestsTaken: stuTestsTaken,
          }
        );
        const resolvedEmail = emailMap.get(p.id) || (activeUserId === p.id ? activeUserEmail : '') || '';
        if (resolvedEmail) {
          student.email = resolvedEmail;
        }
        return student;
      });
      setStudents(mappedStudents);

      // 5. Class Teachers (filtered from profiles where role === 'class_teacher')
      const ctProfiles = rawProfiles.filter((p) => p.role === 'class_teacher');
      const mappedClassTeachers: ClassTeacher[] = ctProfiles.map((p) => {
        const assignedClassId = teacherCtaMap.get(p.id) || '';
        const assignedClassObj = assignedClassId ? classMap.get(assignedClassId) : undefined;
        const totalStudents = assignedClassId ? (enrollmentCountMap.get(assignedClassId) || 0) : 0;
        return {
          id: p.id,
          name: p.display_name,
          email: activeUserId === p.id ? activeUserEmail || '' : '',
          phone: p.phone || '',
          collegeId: 'col-1',
          collegeName: p.college || 'Institutional Campus',
          department: p.department || 'Department Unassigned',
          assignedClass: assignedClassObj ? assignedClassObj.name : 'Unassigned',
          assignedClassId,
          totalStudents,
          status: 'active',
          avatar: p.avatar_url ?? undefined,
        };
      });
      setClassTeachers(mappedClassTeachers);

      // 6. Subject Teachers (filtered from profiles where role === 'subject_teacher')
      const stProfiles = rawProfiles.filter((p) => p.role === 'subject_teacher');
      const teacherStaMap = new Map<string, { code: string; name: string; classId: string; className: string }[]>();
      activeSTAs.forEach((sta) => {
        const sub = subjectMap.get(sta.subject_id);
        const cls = classMap.get(sta.classroom_id);
        if (sub) {
          const arr = teacherStaMap.get(sta.teacher_id) || [];
          arr.push({
            code: sub.code,
            name: sub.name,
            classId: sta.classroom_id,
            className: cls ? cls.name : 'Class Section',
          });
          teacherStaMap.set(sta.teacher_id, arr);
        }
      });
      const mappedSubjectTeachers: SubjectTeacher[] = stProfiles.map((p) => ({
        id: p.id,
        name: p.display_name,
        email: currentUser?.id === p.id ? currentUser.email || '' : '',
        phone: p.phone || '',
        collegeId: 'col-1',
        collegeName: p.college || 'Institutional Campus',
        department: p.department || 'Department Unassigned',
        assignedSubjects: teacherStaMap.get(p.id) || [],
        status: 'active',
        avatar: p.avatar_url ?? undefined,
      }));
      setSubjectTeachers(mappedSubjectTeachers);

      // Scoped courses for logged-in Subject Teacher / dual-role Class Teacher (accepted assignments ONLY)
      if (activeUserId) {
        const mySTAs = verifiedSTAs.filter((sta) => sta.teacher_id === activeUserId);
        const resolvedCourses: TeacherCourse[] = mySTAs.map((sta) => {
          const sub = subjectMap.get(sta.subject_id);
          const cls = classMap.get(sta.classroom_id);
          const count = rawEnrollments.filter((e) => e.classroom_id === sta.classroom_id).length;
          const isLab = (sub?.code || '').toUpperCase().includes('L') || (sub?.name || '').toLowerCase().includes('lab');
          return {
            id: `${sta.classroom_id}_${sta.subject_id}`,
            subjectId: sta.subject_id,
            code: sub?.code || 'COURSE',
            name: sub?.name || 'Subject Course',
            classId: sta.classroom_id,
            className: cls ? cls.name : 'Class Section',
            semester: cls ? Number(cls.semester) || undefined : undefined,
            section: cls?.section,
            credits: isLab ? 2 : 4,
            studentsCount: count,
            type: isLab ? 'Lab' : 'Theory',
          };
        });
        setTeacherCourses(resolvedCourses);
      } else {
        setTeacherCourses([]);
      }

      // 7. Join Requests with real profile, email, and classroom data
      if (dbRequests && dbRequests.length > 0) {
        setStudentJoinRequests(
          dbRequests.map((r) => {
            const studentProfile = profileMap.get(r.student_id);
            const classObj = classMap.get(r.classroom_id);
            const resolvedEmail = r.student_email || emailMap.get(r.student_id) || '';
            return joinRequestToStudentJoinRequest(
              r,
              studentProfile?.display_name || r.student_name || 'Student',
              classObj?.name || r.classroom_name || 'Classroom',
              studentProfile?.usn || r.student_usn || '',
              studentProfile,
              resolvedEmail
            );
          })
        );
      } else {
        setStudentJoinRequests([]);
      }

      // 8. Genuine Audit Logs
      if (dbAuditResult && dbAuditResult.rows.length > 0) {
        setAuditLogs(dbAuditResult.rows.map(auditLogRowToItem));
        setAuditLogsTotalCount(dbAuditResult.totalCount);
      } else {
        setAuditLogs([]);
        setAuditLogsTotalCount(0);
      }

      // 9. Fetch In-App Notifications & Persistent Alerts (Phase 2.2)
      setNotificationsLoading(true);
      const { data: dbNotifications, error: notifError } = await listNotifications();
      if (notifError) {
        console.warn('[Academio] Notifications fetch notice:', notifError);
        setNotificationsError(notifError);
      } else if (dbNotifications) {
        const mappedNotifs = dbNotifications.map((row) =>
          notificationRowToNotification(
            row,
            row.classroom_id ? classMap.get(row.classroom_id)?.name : undefined,
            row.subject_id ? subjectMap.get(row.subject_id)?.name : undefined
          )
        );
        setNotifications(mappedNotifs);
        setNotificationsError(null);

        // Derive persistent academic alerts from notifications table
        const alertTypes = new Set([
          'attendance_warning',
          'attendance_critical',
          'ia_warning',
          'ia_decline',
          'assignment_overdue',
        ]);
        const mappedAlerts: AcademicAlert[] = dbNotifications
          .filter((row) => alertTypes.has(row.type))
          .map((row) => {
            const cls = row.classroom_id ? classMap.get(row.classroom_id) : undefined;
            const sub = row.subject_id ? subjectMap.get(row.subject_id) : undefined;
            const stu = row.related_record_id ? profileMap.get(row.related_record_id) : undefined;
            const mappedType: AcademicAlert['type'] =
              row.type === 'attendance_critical'
                ? 'attendance_critical'
                : row.type === 'attendance_warning'
                  ? 'attendance_warning'
                  : row.type === 'assignment_overdue'
                    ? 'overdue_assignment'
                    : 'ia_decline';
            const mappedSeverity: AcademicAlert['severity'] =
              row.severity === 'critical'
                ? 'critical'
                : row.severity === 'high'
                  ? 'high'
                  : row.severity === 'low'
                    ? 'low'
                    : 'medium';
            return {
              id: row.id,
              studentId: row.related_record_id || row.recipient_id,
              studentUsn: stu?.usn || '',
              studentName: stu?.display_name || 'Student',
              collegeId: row.college_id || 'col-1',
              classId: row.classroom_id || '',
              className: cls?.name || 'Classroom',
              subjectCode: sub?.code,
              subjectName: sub?.name,
              type: mappedType,
              severity: mappedSeverity,
              title: row.title,
              reason: row.message,
              thresholdValue: 75,
              currentValue: 0,
              recommendedAction: 'Review student record and follow up',
              status: row.is_read ? 'resolved' : 'open',
              date: row.created_at ? row.created_at.slice(0, 10) : '',
            };
          });
        setAlerts(mappedAlerts);
      }
      setNotificationsLoading(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error syncing academic data';
      console.warn('[Academio] Supabase sync failure:', msg);
      setDataError(msg);
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  const refreshCurrentUserProfile = useCallback(async () => {
    if (!currentUser?.id || !isSupabaseConfigured) return;
    try {
      const refreshed = await fetchProfile(currentUser.id);
      if (refreshed) {
        setCurrentUser((prev) => (prev ? { ...prev, profile: refreshed } : null));
        if (refreshed.status === 'active') {
          await refreshData();
        }
      }
    } catch (err) {
      console.warn('[Academio] Failed to refresh current user profile:', err);
    }
  }, [currentUser?.id, refreshData]);

  // Initialize Supabase auth session & state listener on mount
  useEffect(() => {
    let isMounted = true;

    if (!isSupabaseConfigured) {
      setIsAuthLoading(false);
      return;
    }

    async function initAuth() {
      setIsAuthLoading(true);
      setProfileError(null);

      try {
        // 1. Check for auth callback parameters in URL (PKCE code, token_hash, implicit hash tokens, or error)
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          const code = url.searchParams.get('code');
          const tokenHash = url.searchParams.get('token_hash');
          const type = url.searchParams.get('type');
          const searchErrorCode = url.searchParams.get('error_code') || url.searchParams.get('error');
          const searchErrorDesc = url.searchParams.get('error_description');

          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          const hashType = hashParams.get('type');
          const hashAccessToken = hashParams.get('access_token');
          const hashRefreshToken = hashParams.get('refresh_token');
          const hashErrorCode = hashParams.get('error_code') || hashParams.get('error');
          const hashErrorDesc = hashParams.get('error_description');

          const callbackType = type || hashType;
          const errorCode = searchErrorCode || hashErrorCode;
          const errorDesc = searchErrorDesc || hashErrorDesc;

          if (errorCode) {
            console.warn('[Academio Auth] Callback error detected:', { errorCode });
            const isExpiredOrUsed =
              errorCode === 'otp_expired' ||
              errorCode === 'access_denied' ||
              errorDesc?.toLowerCase().includes('expired') ||
              errorDesc?.toLowerCase().includes('invalid') ||
              errorDesc?.toLowerCase().includes('already');
            const friendlyErr = isExpiredOrUsed
              ? 'This invitation or password reset link has expired, is invalid, or has already been used. Please request a new link.'
              : `Authentication link error: ${errorDesc || errorCode}`;
            if (isMounted) {
              setAuthCallbackError(friendlyErr);
            }
            showToast(friendlyErr, 'error');
            window.history.replaceState({}, document.title, '/');
          } else if (
            tokenHash &&
            (callbackType === 'invite' ||
              callbackType === 'recovery' ||
              callbackType === 'signup' ||
              callbackType === 'magiclink' ||
              callbackType === 'email')
          ) {
            const verifyRes = await verifyAuthTokenHash(tokenHash, callbackType);
            window.history.replaceState({}, document.title, '/');
            if (verifyRes.error) {
              if (isMounted) setAuthCallbackError(verifyRes.error);
              showToast(verifyRes.error, 'error');
            } else if (callbackType === 'invite' || callbackType === 'recovery') {
              if (isMounted) {
                setAuthCallbackError(null);
                setIsPasswordRecovery(true);
                setPasswordSetupMode(callbackType);
              }
              showToast(
                callbackType === 'invite'
                  ? 'Invitation verified! Please set your password to activate your faculty account.'
                  : 'Password recovery session initiated. Please set a new password.',
                'info'
              );
            }
          } else if (code) {
            try {
              console.info('[Academio Auth] Exchanging authorization code for session...');
              const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
              window.history.replaceState({}, document.title, '/');
              if (exchangeError) {
                console.warn('[Academio Auth] Code exchange notice:', exchangeError.message);
                const msg =
                  'This invitation or password reset link could not be verified. It may have expired or already been used.';
                if (isMounted) setAuthCallbackError(msg);
                showToast(msg, 'error');
              } else if (callbackType === 'invite' || callbackType === 'recovery') {
                if (isMounted) {
                  setAuthCallbackError(null);
                  setIsPasswordRecovery(true);
                  setPasswordSetupMode(callbackType);
                }
                showToast(
                  callbackType === 'invite'
                    ? 'Invitation verified! Please set your password to activate your faculty account.'
                    : 'Password recovery session verified. Please set your new password.',
                  'info'
                );
              } else {
                showToast('Session verified successfully! Welcome to Academio.', 'success');
              }
            } catch (e) {
              console.warn('[Academio Auth] Exception during code exchange:', e);
              window.history.replaceState({}, document.title, '/');
            }
          } else if (hashAccessToken && hashRefreshToken) {
            // Implicit hash callback (e.g. inviteUserByEmail or resetPasswordForEmail)
            const { data: currentSessData } = await supabase.auth.getSession();
            if (!currentSessData.session) {
              const { error: setSessErr } = await supabase.auth.setSession({
                access_token: hashAccessToken,
                refresh_token: hashRefreshToken,
              });
              if (setSessErr) {
                const msg =
                  'This invitation or password reset link has expired or is invalid. Please request a new link.';
                if (isMounted) setAuthCallbackError(msg);
                showToast(msg, 'error');
              }
            }
            window.history.replaceState({}, document.title, '/');
            if (callbackType === 'invite' || callbackType === 'recovery') {
              if (isMounted) {
                setAuthCallbackError(null);
                setIsPasswordRecovery(true);
                setPasswordSetupMode(callbackType);
              }
              showToast(
                callbackType === 'invite'
                  ? 'Invitation accepted! Please set a password for your Academio account.'
                  : 'Password recovery session initiated. Please set a new password.',
                'info'
              );
            }
          } else if (callbackType === 'invite' || callbackType === 'recovery') {
            if (isMounted) {
              setIsPasswordRecovery(true);
              setPasswordSetupMode(callbackType);
            }
          }
        }

        // 2. Retrieve active session
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          console.warn('[Academio] Session retrieval notice:', sessionError.message);
          if (isMounted) {
            setCurrentUser(null);
            setIsAuthLoading(false);
          }
          return;
        }

        if (!session?.user) {
          if (isMounted) {
            setCurrentUser(null);
            setIsAuthLoading(false);
          }
          return;
        }

        const profile = await fetchProfile(session.user.id);
        if (!isMounted) return;

        if (!profile) {
          console.error('[Academio] Authenticated user has no profile row in Supabase:', session.user.id);
          setCurrentUser({ id: session.user.id, email: session.user.email, profile: null });
          setProfileError(
            'Authenticated successfully, but your profile could not be loaded. ' +
            'Please refresh or contact your institution administrator.'
          );
          setIsAuthLoading(false);
          return;
        }

        const authUser: AuthUser = {
          id: session.user.id,
          email: session.user.email,
          profile,
        };
        setCurrentUser(authUser);
        setProfileError(null);

        // Strictly set the role state from the authenticated DB profile
        const resolvedRole = dbRoleToFrontend(profile.role);
        setCurrentRoleState(resolvedRole);

        if (profile.status === 'active' && !profile.must_change_password) {
          await refreshData();
        }
      } catch (err) {
        console.error('[Academio] Auth initialization error:', err);
        if (isMounted) {
          setProfileError(err instanceof Error ? err.message : 'Authentication initialization error');
        }
      } finally {
        if (isMounted) {
          setIsAuthLoading(false);
        }
      }
    }

    initAuth();

    const unsubscribe = onAuthStateChange(async (user, event) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setPasswordSetupMode((prev) => prev || 'recovery');
        showToast('Password recovery session verified. Please enter your new password.', 'info');
      }

      if (!user) {
        setCurrentUser(null);
        setProfileError(null);
        setCurrentRoleState('student');
        setIsAuthLoading(false);
        return;
      }

      if (user.profile) {
        setCurrentUser(user);
        setProfileError(null);
        const resolvedRole = dbRoleToFrontend(user.profile.role);
        setCurrentRoleState(resolvedRole);
        if (user.profile.status === 'active' && !user.profile.must_change_password) {
          await refreshData();
        }
      } else {
        const profile = await fetchProfile(user.id);
        if (profile) {
          user.profile = profile;
          setCurrentUser(user);
          setProfileError(null);
          setCurrentRoleState(dbRoleToFrontend(profile.role));
          if (profile.status === 'active' && !profile.must_change_password) {
            await refreshData();
          }
        } else {
          setCurrentUser(user);
          setProfileError(
            'Authenticated successfully, but your profile could not be loaded. Please refresh or contact your institution administrator.'
          );
        }
      }
      setIsAuthLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [refreshData]);

  // Auth Operations
  const login = async (email: string, password: string): Promise<{
    success: boolean;
    error?: string;
    errorDetails?: AuthErrorDetails | null;
  }> => {
    const cleanEmail = email.trim();

    if (!isSupabaseConfigured) {
      // In demo mode without Supabase env vars, allow explicit demo login based on email/identifier
      const lower = cleanEmail.toLowerCase();
      let role: UserRole = 'student';
      // Safe, explicit role matching without loose substring auto-promotion
      if (lower === 'admin@academio.edu' || lower === 'admin@jcet.edu.in' || lower === 'rehan@academio.edu') {
        role = 'admin';
      } else if (lower.startsWith('class.') || lower.includes('classteacher') || lower === 'srinivas.k@jcet.edu.in') {
        role = 'class_teacher';
      } else if (lower.startsWith('teacher.') || lower === 'ananya.sharma@jcet.edu.in' || lower === 'teacher@academio.edu') {
        role = 'teacher';
      } else {
        role = 'student';
      }

      setCurrentRoleState(role);
      setCurrentPage('dashboard');
      showToast(`Signed in as ${role.replace('_', ' ').toUpperCase()} (Demo Mode)`, 'info');
      return { success: true };
    }

    setIsAuthLoading(true);
    setProfileError(null);

    try {
      const { data, error, errorDetails } = await supabaseSignIn(cleanEmail, password);
      if (error || !data) {
        showToast(error || 'Failed to sign in', 'error');
        setIsAuthLoading(false);
        return { success: false, error: error || 'Failed to sign in', errorDetails };
      }

      if (!data.profile) {
        const fetched = await fetchProfile(data.id);
        if (fetched) {
          data.profile = fetched;
        }
      }

      if (!data.profile) {
        const role = await getMyRole();
        if (role) {
          data.profile = {
            id: data.id,
            display_name: data.email?.split('@')[0] || 'User',
            avatar_url: null,
            role: role,
            department: null,
            usn: null,
            phone: null,
            college: null,
            semester: null,
            section: null,
            status: 'active',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
        }
      }

      if (!data.profile) {
        const msg = 'Account authenticated, but profile could not be retrieved from public.profiles.';
        setProfileError(msg);
        showToast(msg, 'error');
        setCurrentUser(data);
        setIsAuthLoading(false);
        return { success: false, error: msg };
      }

      clearAcademioLegacyStorage();
      setCurrentUser(data);
      setProfileError(null);
      const mappedRole = dbRoleToFrontend(data.profile.role);
      setCurrentRoleState(mappedRole);
      setCurrentPage('dashboard');

      if (data.profile.must_change_password === true) {
        setIsAuthLoading(false);
        return { success: true };
      }

      showToast(`Welcome back, ${data.profile.display_name || cleanEmail}!`, 'success');
      if (data.profile.status === 'active') {
        await refreshData();
      }
      setIsAuthLoading(false);
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      showToast(msg, 'error');
      setIsAuthLoading(false);
      return { success: false, error: msg };
    }
  };

  const register = async (
    email: string,
    password: string,
    displayName: string,
    department: string = '',
    identifier: string = '',
    extra?: {
      phone?: string;
      semester?: number;
      section?: string;
      college?: string;
    }
  ): Promise<{
    success: boolean;
    error?: string;
    errorDetails?: AuthErrorDetails | null;
    requiresEmailConfirmation?: boolean;
  }> => {
    // Public registration ALWAYS creates a Student account.
    // Client input can never select, submit, or escalate to admin or teacher roles.
    const cleanEmail = email.trim();
    const studentRole: UserRole = 'student';

    // Clear only Academio legacy role storage to eliminate stale admin/userData cache
    clearAcademioLegacyStorage();

    // Use local-scope signOut before registration to ensure clean local session state
    // without invalidating active sessions on other devices
    if (isSupabaseConfigured) {
      try {
        await supabaseSignOut({ scope: 'local' });
      } catch {
        // Ignore local signOut error during pre-registration cleanup
      }
    }
    setCurrentUser(null);
    setCurrentRoleState(studentRole);

    if (!isSupabaseConfigured) {
      setCurrentRoleState(studentRole);
      setCurrentPage('dashboard');

      const generatedUsn = identifier.trim() || `2JH22CS${Math.floor(100 + Math.random() * 900)}`;

      const newUser: UserAccount = {
        id: `usr-${Date.now()}`,
        name: displayName,
        email: cleanEmail,
        identifier: generatedUsn,
        role: studentRole,
        department: department || 'Computer Science and Engineering (CSE)',
        phone: extra?.phone?.trim() || undefined,
        status: 'active',
        lastLogin: 'Just now',
        createdAt: new Date().toISOString().split('T')[0]
      };
      setUserAccounts((prev) => [newUser, ...prev]);

      const newStudent: Student = {
        id: newUser.id,
        usn: generatedUsn,
        name: displayName,
        email: cleanEmail,
        phone: extra?.phone?.trim() || '',
        collegeId: selectedCollegeId || 'col-1',
        collegeName: extra?.college?.trim() || colleges.find((c) => c.id === selectedCollegeId)?.name || academicConfig?.collegeName || 'Institution',
        classId: 'cls-1',
        className: extra?.section ? `CSE-5${extra.section}` : 'CSE-5A',
        semester: extra?.semester || 5,
        branch: department || 'Computer Science and Engineering (CSE)',
        overallAttendance: 0,
        totalClassesAttended: 0,
        totalClassesHeld: 0,
        avgIA: 0,
        alertsCount: 0,
        status: 'active',
      };
      setStudents((prev) => [newStudent, ...prev]);

      showToast(`Student account created for ${displayName} (Demo Mode)`, 'success');
      return { success: true };
    }

    try {
      // Supabase Auth sign-up. The database trigger handle_new_auth_user()
      // strictly hardcodes role = 'student', ensuring zero privilege escalation.
      const { data, error, errorDetails, requiresEmailConfirmation } = await supabaseSignUp(
        cleanEmail,
        password,
        displayName,
        department,
        identifier,
        extra
      );
      if (error || !data) {
        showToast(error || 'Registration failed', 'error');
        return { success: false, error: error || 'Registration failed', errorDetails };
      }

      if (requiresEmailConfirmation) {
        setCurrentUser(null);
        setCurrentRoleState(studentRole);
        showToast('Registration successful! Please check your email to confirm your account before signing in.', 'info');
        return {
          success: true,
          requiresEmailConfirmation: true,
        };
      }

      if (!data.profile) {
        const fetched = await fetchProfile(data.id);
        if (fetched) {
          data.profile = fetched;
        }
      }

      clearAcademioLegacyStorage();
      setCurrentUser(data);
      setProfileError(null);
      // Strictly assign role derived from verified DB profile, defaulting to Student
      const resolvedRole = data.profile ? dbRoleToFrontend(data.profile.role) : studentRole;
      setCurrentRoleState(resolvedRole);
      setCurrentPage('dashboard');

      showToast(`Student account created successfully! Welcome, ${displayName}.`, 'success');
      await refreshData();
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    clearAcademioLegacyStorage();
    setIsPasswordRecovery(false);
    setPasswordSetupMode(null);
    setAuthCallbackError(null);
    if (isSupabaseConfigured) {
      await supabaseSignOut({ scope: 'local' });
      setCurrentRoleState('student');
      setTeacherCourses([]);
      setAllSubjectAllocations([]);
      setTeachingRequests([]);
    } else {
      setCurrentRoleState('student');
      setTeacherCourses([]);
      setTeachingRequests([]);
      setAllSubjectAllocations(buildDemoSubjectAllocations());
    }
    setAcademicConfig(initialAcademicConfig);
    setCurrentUser(null);
    setProfileError(null);
    setCurrentPage('dashboard');
    showToast('Signed out successfully.', 'info');
  };

  const requestPasswordReset = async (
    email: string
  ): Promise<{
    success: boolean;
    error?: string;
    errorDetails?: AuthErrorDetails | null;
  }> => {
    const cleanEmail = email.trim();
    if (!isSupabaseConfigured) {
      showToast('Offline Demo Mode is active. Reset link simulated.', 'info');
      return { success: true };
    }
    const { error, errorDetails } = await supabaseResetPasswordForEmail(cleanEmail);
    if (error) {
      showToast(error, 'error');
      return { success: false, error, errorDetails };
    }
    showToast(`Password recovery link sent to ${cleanEmail}. Please check your inbox.`, 'success');
    return { success: true };
  };

  const updatePassword = async (
    newPassword: string
  ): Promise<{
    success: boolean;
    error?: string;
    errorDetails?: AuthErrorDetails | null;
  }> => {
    if (!isSupabaseConfigured) {
      showToast('Offline Demo Mode is active. Password update simulated.', 'info');
      setIsPasswordRecovery(false);
      return { success: true };
    }
    const { data, error, errorDetails } = await supabaseUpdatePassword(newPassword);
    if (error || !data) {
      showToast(error || 'Failed to update password.', 'error');
      return { success: false, error: error || 'Failed to update password.', errorDetails };
    }
    setIsPasswordRecovery(false);
    setPasswordSetupMode(null);
    setAuthCallbackError(null);
    setCurrentUser(data);
    if (data.profile) {
      setCurrentRoleState(dbRoleToFrontend(data.profile.role));
    }
    showToast('Password updated successfully! Welcome back to Academio.', 'success');
    return { success: true };
  };

  const resendVerification = async (email: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) {
      showToast('Offline Demo Mode is active.', 'info');
      return { success: true };
    }
    const result = await resendVerificationEmail(email);
    if (result.error) {
      showToast(result.error, 'error');
      return { success: false, error: result.error };
    }
    showToast('Verification email resent! Please check your inbox and spam folder.', 'success');
    return { success: true };
  };

  const logActivity = (action: string, performedBy: string, role: string, details: string) => {
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      collegeId: selectedCollegeId,
      action,
      performedBy,
      role,
      timestamp: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
      details
    };
    setActivityLogs((prev) => [newLog, ...prev]);
  };

  const addCollege = (c: Omit<College, 'id'>) => {
    const newCollege: College = { ...c, id: `col-${Date.now()}` };
    setColleges((prev) => [...prev, newCollege]);
    showToast(`College "${c.name}" created successfully`, 'success');
    logActivity('College Added', 'Admin', 'Admin', `Added new college ${c.name} (${c.code})`);
  };

  const updateCollege = (c: College) => {
    setColleges((prev) => prev.map((item) => (item.id === c.id ? c : item)));
    showToast(`College "${c.name}" updated`, 'success');
    logActivity('College Updated', 'Admin', 'Admin', `Updated details for ${c.name}`);
  };

  const toggleCollegeStatus = (id: string) => {
    setColleges((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const nextStatus = c.status === 'active' ? 'suspended' : 'active';
          showToast(`College status changed to ${nextStatus}`, 'info');
          logActivity('College Status Changed', 'Admin', 'Admin', `${c.name} status set to ${nextStatus}`);
          return { ...c, status: nextStatus };
        }
        return c;
      })
    );
  };

  const addStudent = async (s: Omit<Student, 'id'> & { password?: string }): Promise<boolean> => {
    const cleanEmail = s.email.trim();
    const cleanName = s.name.trim();
    const cleanUsn = s.usn.trim().toUpperCase();
    const cleanPhone = s.phone?.trim() || null;
    const normalizedDept = normalizeDepartment(s.branch, academicConfig.departments);
    const cleanBranch = normalizedDept.canonical || s.branch?.trim() || 'Computer Science & Engineering (CSE)';

    if (isSupabaseConfigured) {
      if (s.password) {
        const res = await adminProvisionUser({
          email: cleanEmail,
          name: cleanName,
          role: 'student',
          department: cleanBranch,
          phone: cleanPhone,
          identifier: cleanUsn || null,
          assignedClassId: s.classId || null,
          password: s.password,
        });
        if (res.error) {
          showToast(res.error, 'error');
          return false;
        }
        await refreshData();
        showToast(`Student ${cleanName} (${cleanUsn}) created and enrolled in Supabase`, 'success');
        addAuditLog('Student Account Created', `${cleanName} (${cleanUsn})`, `Created & enrolled in ${s.className}`, 'success');
        return true;
      }

      const matched = userAccounts.find(
        (u) =>
          (cleanUsn && u.identifier && u.identifier.toLowerCase() === cleanUsn.toLowerCase()) ||
          (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail.toLowerCase())
      );
      if (matched && s.classId) {
        const { error } = await supabaseEnrollStudentInClassroom(s.classId, matched.id);
        if (error) {
          showToast(`Failed to enroll student in Supabase: ${error}`, 'error');
          return false;
        }
        await refreshData();
        showToast(`Enrolled student ${cleanName} (${cleanUsn}) in Supabase`, 'success');
        return true;
      } else if (!matched) {
        showToast('Please provide a temporary password to create a new student account, or enroll an existing self-registered student.', 'warning');
        return false;
      }
    }

    const { password: _ignoredStudentPw, ...studentRecord } = s;
    const matchedClass = classes.find((c) => c.id === s.classId);
    const derivedMentor =
      matchedClass?.classTeacherName && matchedClass.classTeacherName !== 'Unassigned'
        ? matchedClass.classTeacherName
        : s.mentorName || '';
    const newStuId = `stu-${Date.now()}`;
    const newStu: Student = {
      ...studentRecord,
      id: newStuId,
      name: cleanName,
      email: cleanEmail,
      usn: cleanUsn,
      phone: cleanPhone || '',
      branch: cleanBranch,
      status: 'active',
      mentorName: derivedMentor,
    };
    setStudents((prev) => [newStu, ...prev]);
    const newUser: UserAccount = {
      id: `usr-${newStuId}`,
      name: cleanName,
      email: cleanEmail,
      identifier: cleanUsn,
      role: 'student',
      department: cleanBranch,
      status: 'active',
      assignedClass: s.className,
      assignedClassId: s.classId,
      phone: cleanPhone || '',
      lastLogin: 'Never logged in',
      createdAt: new Date().toISOString().split('T')[0]
    };
    setUserAccounts((prev) => [newUser, ...prev]);
    showToast(`Student ${cleanName} (${cleanUsn}) enrolled`, 'success');
    addAuditLog('Student Account Created', `${cleanName} (${cleanUsn})`, `Enrolled student in ${s.className}`, 'success');
    return true;
  };

  const enrollExistingStudent = async (classroomId: string, studentId: string): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { error } = await supabaseEnrollStudentInClassroom(classroomId, studentId);
      if (error) {
        showToast(error, 'error');
        return false;
      }
      await refreshData();
      showToast('Existing student enrolled into classroom successfully', 'success');
      addAuditLog('Student Enrolled', `Student ID: ${studentId.slice(0, 8)}`, `Enrolled into classroom ${classroomId.slice(0, 8)}`, 'success');
      return true;
    }
    showToast('Student enrolled into classroom (Demo Mode)', 'success');
    return true;
  };

  const updateStudent = async (s: Student): Promise<boolean> => {
    if (isSupabaseConfigured) {
      if (currentRole === 'admin') {
        // 1. Admin path: Full institutional profile update
        const previousStudent = students.find((item) => item.id === s.id);
        const prevClassId = previousStudent?.classId;

        const { error: profileErr } = await adminUpdateProfile(s.id, {
          display_name: s.name,
          phone: s.phone || null,
          department: s.branch || null,
          semester: s.semester > 0 ? s.semester : null,
          usn: s.usn || null,
          section: s.section || null,
        });

        if (profileErr) {
          showToast(`Failed to update student profile in Supabase: ${profileErr}`, 'error');
          return false;
        }

        if (s.phone) {
          await supabaseUpdateProfile(s.id, { phone: s.phone });
        }

        // Handle classroom reassignment if classId changed
        if (s.classId !== prevClassId) {
          if (prevClassId) {
            const { error: rmErr } = await supabaseRemoveEnrollment(prevClassId, s.id);
            if (rmErr) {
              console.warn('[Academio] Classroom unenroll notice:', rmErr);
            }
          }
          if (s.classId) {
            const { error: addErr } = await supabaseAddEnrollment(s.classId, s.id);
            if (addErr) {
              showToast(`Profile updated, but classroom enrollment failed: ${addErr}`, 'warning');
            }
          }
        }

        // Update account status if changed
        if (previousStudent && previousStudent.status !== s.status) {
          await adminToggleUserStatus(s.id, s.status === 'active' ? 'active' : 'inactive');
        }

        await refreshData();
        showToast(`Student profile for ${s.name} updated successfully`, 'success');
        addAuditLog('Student Profile Updated', `${s.name} (${s.usn})`, `Updated academic and personal details`, 'info');
        return true;
      } else {
        // 2. Class Teacher / Coordinator path:
        // Strictly uses coordinator_update_student_profile RPC.
        // Updates only contact fields (phone) and display name.
        // Institutional fields (USN, role, status, department, semester, classroom) cannot be modified.
        const { error: coordErr } = await coordinatorUpdateStudentProfile(s.id, {
          display_name: s.name,
          phone: s.phone || null,
        });

        if (coordErr) {
          showToast(`Failed to update student profile: ${coordErr}`, 'error');
          return false;
        }

        await refreshData();
        showToast(`Student details for ${s.name} updated successfully`, 'success');
        addAuditLog('Student Contact Updated', `${s.name} (${s.usn})`, `Class Teacher updated student contact information`, 'info');
        return true;
      }
    }

    // Demo Mode: match Live Mode role boundaries (Class Teacher updates only name & phone)
    const isCoordinator = currentRole === 'class_teacher';
    setStudents((prev) =>
      prev.map((item) =>
        item.id === s.id
          ? isCoordinator
            ? { ...item, name: s.name.trim(), phone: s.phone }
            : s
          : item
      )
    );
    setUserAccounts((prev) =>
      prev.map((u) => {
        if (u.identifier === s.usn || u.email === s.email || u.id === `usr-${s.id}`) {
          return isCoordinator
            ? { ...u, name: s.name.trim(), phone: s.phone }
            : {
                ...u,
                name: s.name,
                email: s.email,
                identifier: s.usn,
                department: s.branch || u.department,
                status: s.status,
                assignedClass: s.className,
                assignedClassId: s.classId,
                phone: s.phone
              };
        }
        return u;
      })
    );
    showToast(
      isCoordinator ? `Student contact details for ${s.name} updated` : `Student profile for ${s.name} updated`,
      'success'
    );
    addAuditLog(
      isCoordinator ? 'Student Contact Updated' : 'Student Profile Updated',
      `${s.name} (${s.usn})`,
      isCoordinator ? 'Class Teacher updated student contact information' : 'Updated academic and personal details',
      'info'
    );
    return true;
  };

  const deleteStudent = async (id: string): Promise<boolean> => {
    const stu = students.find((s) => s.id === id);
    if (isSupabaseConfigured) {
      if (stu?.classId) {
        const { error } = await supabaseRemoveEnrollment(stu.classId, id);
        if (error) {
          showToast(`Failed to unenroll student from classroom: ${error}`, 'error');
          return false;
        }
      }

      // Security check: Only administrators can toggle account status.
      // Class Teacher removal must strictly unenroll the student from the classroom roster.
      if (currentRole === 'admin') {
        await adminToggleUserStatus(id, 'inactive');
        showToast(`Student ${stu?.name || 'record'} removed from classroom and deactivated`, 'warning');
        addAuditLog(
          'Student Removed',
          `${stu?.name || 'Student'} (${stu?.usn || id.slice(0, 8)})`,
          `Unenrolled from classroom and set status to inactive`,
          'warning'
        );
      } else {
        showToast(`Student ${stu?.name || 'record'} removed from classroom roster`, 'info');
        addAuditLog(
          'Student Unenrolled',
          `${stu?.name || 'Student'} (${stu?.usn || id.slice(0, 8)})`,
          `Unenrolled from classroom roster by Class Teacher`,
          'info'
        );
      }

      await refreshData();
      return true;
    }

    setStudents((prev) => prev.filter((s) => s.id !== id));
    if (stu) {
      setUserAccounts((prev) => prev.filter((u) => u.identifier !== stu.usn && u.email !== stu.email));
      showToast(`Student record removed: ${stu.name}`, 'warning');
      addAuditLog('Student Record Removed', `${stu.name} (${stu.usn})`, `Removed from ${stu.className}`, 'warning');
    }
    return true;
  };

  const addClassTeacher = async (
    t: Omit<ClassTeacher, 'id'> & { password?: string; subjectIds?: string[] }
  ): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const res = await adminProvisionUser({
        email: t.email,
        name: t.name,
        role: 'class_teacher',
        department: t.department || 'Computer Science & Engineering',
        phone: t.phone || null,
        identifier: t.identifier || null,
        assignedClassId: t.assignedClassId || null,
        password: t.password || null,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return false;
      }

      const newTeacherId = res.data?.id;
      const targetClassId = t.assignedClassId || classes[0]?.id;
      if (newTeacherId && targetClassId && t.subjectIds && t.subjectIds.length > 0) {
        for (const subId of t.subjectIds) {
          const assignRes = await supabaseAdminAssignSubjectTeacher(targetClassId, subId, newTeacherId);
          if (assignRes.error) {
            const fallback = await supabaseAssignSubjectTeacher(targetClassId, subId, newTeacherId);
            if (fallback.error) {
              console.warn('[Academio] Subject assignment notice for new Class Teacher:', fallback.error);
            }
          }
        }
      }

      await refreshData();
      showToast(`Class teacher ${t.name} account created successfully`, 'success');
      addAuditLog('Class Teacher Appointed', `${t.name}`, `Assigned to ${t.assignedClass}`, 'success');
      return true;
    }

    const { password: _ignoredPassword, subjectIds: demoSubjectIds, ...teacherRecord } = t;
    const newTeacherId = `ct-${Date.now()}`;
    const newTeacher: ClassTeacher = { ...teacherRecord, id: newTeacherId };
    setClassTeachers((prev) => [...prev, newTeacher]);
    const newUser: UserAccount = {
      id: `usr-${newTeacherId}`,
      name: t.name,
      email: t.email,
      identifier: t.identifier || `EMP-CT-${Date.now().toString().slice(-4)}`,
      role: 'class_teacher',
      department: t.department || 'Computer Science & Engineering',
      status: t.status,
      assignedClass: t.assignedClass,
      assignedClassId: t.assignedClassId,
      phone: t.phone,
      lastLogin: 'Never logged in',
      createdAt: new Date().toISOString().split('T')[0]
    };
    setUserAccounts((prev) => [newUser, ...prev]);

    const demoClassId = t.assignedClassId || classes[0]?.id;
    const demoClassObj = classes.find((c) => c.id === demoClassId);
    if (demoClassId && demoSubjectIds && demoSubjectIds.length > 0) {
      const newAllocs: ClassroomSubjectAllocation[] = demoSubjectIds
        .map((subId): ClassroomSubjectAllocation | null => {
          const sub = subjects.find((s) => s.id === subId);
          if (!sub) return null;
          return {
            id: `${demoClassId}_${sub.id}`,
            classroomId: demoClassId,
            classroomName: demoClassObj?.name || t.assignedClass || 'Class Section',
            subjectId: sub.id,
            subjectCode: sub.code,
            subjectName: sub.name,
            teacherId: newUser.id,
            teacherName: t.name,
            teacherDepartment: t.department,
            assignedAt: new Date().toISOString(),
            status: 'pending' as const,
          };
        })
        .filter((x): x is ClassroomSubjectAllocation => Boolean(x));
      if (newAllocs.length > 0) {
        setAllSubjectAllocations((prev) => [...newAllocs, ...prev]);
      }
    }

    showToast(`Class teacher ${t.name} appointed`, 'success');
    addAuditLog('Class Teacher Appointed', `${t.name}`, `Assigned to ${t.assignedClass}`, 'success');
    return true;
  };

  const addSubjectTeacher = async (t: Omit<SubjectTeacher, 'id'> & { password?: string; assignedClassId?: string }): Promise<boolean> => {
    try {
      if (isSupabaseConfigured) {
        const res = await adminProvisionUser({
          email: t.email,
          name: t.name,
          role: 'subject_teacher',
          department: t.department || 'Computer Science & Engineering',
          phone: t.phone || null,
          identifier: t.identifier || null,
          assignedClassId: t.assignedClassId || null,
          password: t.password || null,
        });

        if (res.error) {
          showToast(res.error, 'error');
          return false;
        }

        await refreshData();
        showToast(`Subject teacher ${t.name} account created successfully`, 'success');
        addAuditLog('Teacher Account Created', `${t.name}`, `Registered Subject Teacher in ${t.department}`, 'success');
        return true;
      }

      const { password: _ignoredPassword, ...subjectTeacherRecord } = t;
      const newTeacherId = `t-${Date.now()}`;
      const newTeacher: SubjectTeacher = { ...subjectTeacherRecord, id: newTeacherId };
      setSubjectTeachers((prev) => [...prev, newTeacher]);
      const newUser: UserAccount = {
        id: `usr-${newTeacherId}`,
        name: t.name,
        email: t.email,
        identifier: `EMP-T-${Date.now().toString().slice(-4)}`,
        role: 'teacher',
        department: t.department || 'Computer Science & Engineering',
        status: t.status,
        phone: t.phone,
        lastLogin: 'Never logged in',
        createdAt: new Date().toISOString().split('T')[0]
      };
      setUserAccounts((prev) => [newUser, ...prev]);
      showToast(`Subject teacher ${t.name} registered`, 'success');
      addAuditLog('Teacher Account Created', `${t.name}`, `Registered Subject Teacher in ${t.department}`, 'success');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create Subject Teacher account';
      showToast(msg, 'error');
      return false;
    }
  };

  const assignTeacherToSubject = async (subjectCode: string, classId: string, teacherName: string) => {
    const normalizedCode = subjectCode.trim().toUpperCase();
    const sub = subjects.find((s) => s.code.toUpperCase() === normalizedCode);
    const teacher =
      subjectTeachers.find((t) => t.name === teacherName) ||
      classTeachers.find((t) => t.name === teacherName) ||
      userAccounts.find((u) => u.name === teacherName);
    if (!sub || !teacher) {
      showToast(`Could not find subject (${subjectCode}) or teacher (${teacherName})`, 'error');
      return;
    }
    await handleAdminAssignSubjectTeacher(classId, sub.id, teacher.id);
  };

  const createClassroom = async (params: {
    name: string;
    semester: string;
    section: string;
    academicYear?: string;
    joinCode?: string;
    classTeacherId?: string;
    department?: string;
    roomNumber?: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> => {
    const trimmedName = params.name.trim();
    const trimmedSemester = params.semester.trim();
    const trimmedSection = params.section.toUpperCase().trim();
    const effectiveAY = (params.academicYear || academicConfig.academicYear || '2025-26').trim();

    if (!trimmedName || !trimmedSemester || !trimmedSection) {
      const err = 'Classroom name, semester, and section are required.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (isSupabaseConfigured) {
      const res = await adminCreateClassroom({
        name: trimmedName,
        semester: trimmedSemester,
        section: trimmedSection,
        academicYear: effectiveAY,
        joinCode: params.joinCode ? params.joinCode.toUpperCase().trim() : undefined,
        classTeacherId: params.classTeacherId || undefined,
      });

      if (res.error) {
        showToast(`Failed to create classroom: ${res.error}`, 'error');
        return { success: false, error: res.error };
      }

      if (res.data?.id && (params.roomNumber || params.department)) {
        classroomOverridesRef.current.set(res.data.id, {
          roomNumber: params.roomNumber,
          department: params.department,
        });
      }
      addAuditLog(
        'Classroom Created',
        trimmedName,
        `Created section ${trimmedSection} for Semester ${trimmedSemester} (Join Code: ${res.data?.join_code || 'Auto'})`,
        'success'
      );
      await refreshData();
      showToast(`Classroom "${trimmedName}" created successfully! (Code: ${res.data?.join_code})`, 'success');
      return { success: true, data: res.data };
    }

    // Demo Mode
    const newId = `cls-${Date.now()}`;
    const generatedCode = params.joinCode?.toUpperCase().trim() || Math.random().toString(36).substring(2, 8).toUpperCase();
    const ct = params.classTeacherId ? userAccounts.find((u) => u.id === params.classTeacherId) : undefined;

    const newClass: ClassSection = {
      id: newId,
      collegeId: 'col-1',
      collegeName: academicConfig?.collegeName || 'Institution',
      name: trimmedName,
      semester: parseInt(trimmedSemester, 10) || 1,
      department: params.department || ct?.department || 'Computer Science & Engineering',
      section: trimmedSection,
      totalStudents: 0,
      classTeacherId: params.classTeacherId || '',
      classTeacherName: ct ? ct.name : 'Unassigned',
      roomNumber: params.roomNumber || `Room-${trimmedSection}`,
      academicYear: effectiveAY,
    };

    setClasses((prev) => [newClass, ...prev]);
    if (ct) {
      setUserAccounts((prev) =>
        prev.map((u) => (u.id === ct.id ? { ...u, assignedClass: trimmedName, assignedClassId: newId } : u))
      );
    }
    showToast(`Classroom "${trimmedName}" created (Demo Mode, Join Code: ${generatedCode})`, 'success');
    addAuditLog('Classroom Created', trimmedName, `Created classroom with join code ${generatedCode}`, 'success');
    return { success: true, data: { ...newClass, join_code: generatedCode } };
  };

  const updateClassroom = async (
    classroomId: string,
    params: {
      name: string;
      semester: string;
      section: string;
      academicYear?: string;
      joinCode?: string;
      classTeacherId?: string;
      department?: string;
      roomNumber?: string;
    }
  ): Promise<{ success: boolean; data?: any; error?: string }> => {
    const trimmedName = params.name.trim();
    const trimmedSemester = params.semester.trim();
    const trimmedSection = params.section.toUpperCase().trim();
    const effectiveAY = (params.academicYear || academicConfig.academicYear || '2026-27').trim();

    if (!trimmedName || !trimmedSemester || !trimmedSection) {
      const err = 'Classroom name, semester, and section are required.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    const existingClass = classes.find((c) => c.id === classroomId);

    if (isSupabaseConfigured) {
      const updates: {
        name: string;
        semester: string;
        section: string;
        academic_year: string;
        join_code?: string;
      } = {
        name: trimmedName,
        semester: trimmedSemester,
        section: trimmedSection,
        academic_year: effectiveAY,
      };
      if (params.joinCode && params.joinCode.trim()) {
        updates.join_code = params.joinCode.trim().toUpperCase();
      }

      const res = await supabaseUpdateClassroom(classroomId, updates);
      if (res.error) {
        showToast(`Failed to update classroom: ${res.error}`, 'error');
        return { success: false, error: res.error };
      }

      const prevTeacherId = existingClass?.classTeacherId || '';
      const nextTeacherId = params.classTeacherId || '';
      if (prevTeacherId !== nextTeacherId) {
        if (nextTeacherId) {
          const assignRes = await supabaseAssignClassTeacher(classroomId, nextTeacherId);
          if (assignRes.error) {
            showToast(`Classroom updated, but failed to assign Class Teacher: ${assignRes.error}`, 'warning');
          }
        } else if (prevTeacherId) {
          const remRes = await supabaseRemoveClassTeacherAssignment(classroomId, prevTeacherId);
          if (remRes.error) {
            showToast(`Classroom updated, but failed to unassign previous mentor: ${remRes.error}`, 'warning');
          }
        }
      }

      classroomOverridesRef.current.set(classroomId, {
        roomNumber: params.roomNumber || existingClass?.roomNumber,
        department: params.department || existingClass?.department,
      });

      addAuditLog(
        'Classroom Updated',
        trimmedName,
        `Updated section ${trimmedSection}, Semester ${trimmedSemester}, AY ${effectiveAY}`,
        'info'
      );
      await refreshData();
      showToast(`Classroom "${trimmedName}" updated successfully!`, 'success');
      return { success: true, data: res.data };
    }

    // Demo Mode
    const nextTeacherId = params.classTeacherId || '';
    const ct = nextTeacherId
      ? classTeachers.find((t) => t.id === nextTeacherId) || userAccounts.find((u) => u.id === nextTeacherId)
      : undefined;

    setClasses((prev) =>
      prev.map((c) =>
        c.id === classroomId
          ? {
            ...c,
            name: trimmedName,
            semester: parseInt(trimmedSemester, 10) || c.semester,
            section: trimmedSection,
            department: params.department || c.department,
            roomNumber: params.roomNumber || c.roomNumber,
            academicYear: effectiveAY,
            classTeacherId: nextTeacherId,
            classTeacherName: ct ? ct.name : 'Unassigned',
          }
          : c
      )
    );
    showToast(`Classroom "${trimmedName}" updated (Demo Mode)`, 'success');
    addAuditLog('Classroom Updated', trimmedName, 'Updated classroom in Demo Mode', 'info');
    return { success: true };
  };

  const createSubject = async (params: {
    name: string;
    code: string;
    department?: string;
    semester?: number;
    credits?: number;
  }): Promise<{ success: boolean; data?: any; error?: string }> => {
    const trimmedName = params.name.trim();
    const trimmedCode = params.code.toUpperCase().trim();

    if (!trimmedName || !trimmedCode) {
      const err = 'Subject name and code are required.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (!/^[0-9A-Z\-]{2,20}$/.test(trimmedCode)) {
      const err = 'Subject code must be 2-20 uppercase alphanumeric characters or hyphens (e.g. BCS401).';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (subjects.some((s) => s.code.toUpperCase() === trimmedCode)) {
      const err = `Subject code ${trimmedCode} already exists in curriculum.`;
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (isSupabaseConfigured) {
      const res = await adminCreateSubject({
        name: trimmedName,
        code: trimmedCode,
      });

      if (res.error) {
        showToast(`Failed to create subject: ${res.error}`, 'error');
        return { success: false, error: res.error };
      }

      addAuditLog(
        'Subject Created',
        `${trimmedCode} - ${trimmedName}`,
        `Registered new subject in institutional curriculum`,
        'success'
      );
      await refreshData();
      showToast(`Subject "${trimmedCode}: ${trimmedName}" created successfully!`, 'success');
      return { success: true, data: res.data };
    }

    // Demo Mode

    const newSub: Subject = {
      id: `sub-${Date.now()}`,
      collegeId: 'col-1',
      code: trimmedCode,
      name: trimmedName,
      department: params.department || 'Computer Science & Engineering',
      semester: params.semester || 1,
      credits: params.credits || 4,
      type: trimmedCode.includes('L') ? 'Lab' : 'Theory',
      syllabusHours: 45,
    };

    setSubjects((prev) => [...prev, newSub]);
    showToast(`Subject "${trimmedCode} - ${trimmedName}" added to curriculum (Demo Mode)`, 'success');
    addAuditLog('Subject Created', `${trimmedCode} - ${trimmedName}`, 'Added subject in Demo Mode', 'success');
    return { success: true, data: newSub };
  };

  const updateSubject = async (
    subjectId: string,
    params: { name: string; code: string }
  ): Promise<{ success: boolean; data?: any; error?: string }> => {
    const trimmedName = params.name.trim();
    const trimmedCode = params.code.toUpperCase().trim();

    if (!trimmedName || !trimmedCode) {
      const err = 'Subject name and code are required.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (!/^[0-9A-Z\-]{2,20}$/.test(trimmedCode)) {
      const err = 'Subject code must be 2-20 uppercase alphanumeric characters or hyphens (e.g. BCS401).';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (subjects.some((s) => s.id !== subjectId && s.code.toUpperCase() === trimmedCode)) {
      const err = `Subject code ${trimmedCode} already exists in curriculum.`;
      showToast(err, 'error');
      return { success: false, error: err };
    }

    const existingSub = subjects.find((s) => s.id === subjectId);

    if (isSupabaseConfigured) {
      const res = await supabaseUpdateSubject(subjectId, {
        name: trimmedName,
        code: trimmedCode,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return { success: false, error: res.error };
      }

      addAuditLog(
        'Subject Updated',
        `${trimmedCode} - ${trimmedName}`,
        `Updated subject from ${existingSub?.code || ''} (${existingSub?.name || ''})`,
        'success'
      );
      await refreshData();
      showToast(`Subject "${trimmedCode}: ${trimmedName}" updated successfully!`, 'success');
      return { success: true, data: res.data };
    }

    const oldCode = existingSub?.code;
    setSubjects((prev) =>
      prev.map((s) => (s.id === subjectId ? { ...s, name: trimmedName, code: trimmedCode } : s))
    );
    setAllSubjectAllocations((prev) =>
      prev.map((a) => (a.subjectId === subjectId ? { ...a, subjectName: trimmedName, subjectCode: trimmedCode } : a))
    );
    setTimetables((prev) =>
      prev.map((t) => (t.subjectId === subjectId ? { ...t, subjectName: trimmedName, subjectCode: trimmedCode } : t))
    );
    if (oldCode) {
      setAssignments((prev) =>
        prev.map((a) => (a.subjectCode === oldCode ? { ...a, subjectCode: trimmedCode, subjectName: trimmedName } : a))
      );
    }
    showToast(`Subject "${trimmedCode}: ${trimmedName}" updated (Demo Mode)`, 'success');
    addAuditLog('Subject Updated', `${trimmedCode} - ${trimmedName}`, 'Updated subject in Demo Mode', 'success');
    return { success: true };
  };

  const deleteSubject = async (subjectId: string): Promise<{ success: boolean; error?: string }> => {
    const targetSub = subjects.find((s) => s.id === subjectId);
    const links: string[] = [];

    if (timetables.some((t) => t.subjectId === subjectId)) {
      links.push('timetable periods');
    }
    if (
      targetSub &&
      students.some((stu) =>
        stu.subjects?.some(
          (sub) =>
            sub.subjectCode === targetSub.code &&
            (sub.classesHeld > 0 || sub.ia1 !== null || sub.ia2 !== null || sub.ia3 !== null)
        )
      )
    ) {
      links.push('attendance or IA marks');
    }
    if (targetSub && assessmentHistory.some((h) => h.subjectCode === targetSub.code)) {
      links.push('assessment history');
    }
    if (targetSub && assignments.some((a) => a.subjectCode === targetSub.code)) {
      links.push('assignments');
    }

    if (links.length > 0) {
      const err = `Cannot delete subject "${targetSub?.name || ''}" (${targetSub?.code || ''}) because it is linked to existing ${links.join(', ')}.`;
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (isSupabaseConfigured) {
      const res = await supabaseDeleteSubject(subjectId);
      if (res.error) {
        showToast(res.error, 'error');
        return { success: false, error: res.error };
      }

      addAuditLog(
        'Subject Deleted',
        `${targetSub?.code || subjectId} - ${targetSub?.name || ''}`,
        'Deleted unused subject from institutional curriculum',
        'success'
      );
      await refreshData();
      showToast(`Subject "${targetSub?.code || ''}: ${targetSub?.name || ''}" deleted.`, 'success');
      return { success: true };
    }

    setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
    setAllSubjectAllocations((prev) => prev.filter((a) => a.subjectId !== subjectId));
    setTeachingRequests((prev) => prev.filter((r) => r.subjectId !== subjectId));
    showToast(`Subject "${targetSub?.code || ''}: ${targetSub?.name || ''}" deleted (Demo Mode)`, 'success');
    addAuditLog('Subject Deleted', `${targetSub?.code || ''} - ${targetSub?.name || ''}`, 'Deleted subject in Demo Mode', 'success');
    return { success: true };
  };

  const pendingTeachingRequests = useMemo(() => {
    const activeTeacherIds = new Set<string>();
    if (currentUser?.id) activeTeacherIds.add(currentUser.id);
    if (!isSupabaseConfigured && (currentRole === 'teacher' || currentRole === 'class_teacher')) {
      activeTeacherIds.add(currentRole === 'teacher' ? 't-1' : 'ct-1');
    }
    return teachingRequests.filter(
      (r) => r.status === 'pending' && activeTeacherIds.has(r.teacherId)
    );
  }, [teachingRequests, currentUser?.id, isSupabaseConfigured, currentRole]);

  const handleAdminAssignSubjectTeacher = async (
    classroomId: string,
    subjectId: string,
    teacherId: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!classroomId || !subjectId || !teacherId) {
      const err = 'Classroom, subject, and teacher selections are required.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    const sub = subjects.find((s) => s.id === subjectId);
    const teacher =
      userAccounts.find((u) => u.id === teacherId) ||
      subjectTeachers.find((t) => t.id === teacherId) ||
      classTeachers.find((t) => t.id === teacherId);
    const cls = classes.find((c) => c.id === classroomId);

    // Check existing accepted allocation or pending request for exact (classroomId, subjectId, teacherId)
    const alreadyAccepted = allSubjectAllocations.some(
      (a) => a.classroomId === classroomId && a.subjectId === subjectId && a.teacherId === teacherId && a.status === 'accepted'
    );
    if (alreadyAccepted) {
      return { success: true };
    }
    const alreadyPending = teachingRequests.some(
      (r) => r.classroomId === classroomId && r.subjectId === subjectId && r.teacherId === teacherId && r.status === 'pending'
    );
    if (alreadyPending) {
      showToast(
        `Teaching request for ${sub?.code || 'course'} (${cls?.name || 'section'}) is already pending ${teacher?.name || 'teacher'}'s response.`,
        'info'
      );
      return { success: true };
    }

    if (isSupabaseConfigured) {
      const res = await supabaseRequestSubjectTeacher(classroomId, subjectId, teacherId);
      if (res.error) {
        showToast(`Failed to send teaching request: ${res.error}`, 'error');
        return { success: false, error: res.error };
      }

      addAuditLog(
        'Teaching Request Sent',
        `${sub?.code || 'Subject'} -> ${cls?.name || 'Classroom'}`,
        `Requested ${teacher?.name || 'Teacher'} to teach ${sub?.name || 'course'} (awaiting acceptance)`,
        'info'
      );
      await refreshData();
      showToast(`Teaching request sent to ${teacher?.name || 'Teacher'} for ${sub?.code || 'course'} (${cls?.name || 'section'})`, 'success');
      return { success: true };
    }

    // Demo Mode: create pending request in teachingRequests (never in allSubjectAllocations until accepted)
    if (!sub || !teacher || !cls) {
      showToast('Subject, Teacher, or Classroom not found in local state', 'error');
      return { success: false, error: 'Entity not found' };
    }

    const nowIso = new Date().toISOString();
    setTeachingRequests((prev) => {
      const updated = prev.map((r) =>
        r.classroomId === classroomId && r.subjectId === subjectId && r.teacherId !== teacherId && r.status === 'pending'
          ? { ...r, status: 'cancelled' as const }
          : r
      );
      return [
        {
          id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          classroomId,
          classroomName: cls.name,
          subjectId,
          subjectCode: sub.code,
          subjectName: sub.name,
          teacherId: teacher.id,
          teacherName: teacher.name,
          teacherDepartment: teacher.department,
          status: 'pending',
          requestedBy: currentUser?.id || (currentRole === 'admin' ? 'admin-1' : 'ct-1'),
          requestedAt: nowIso,
        },
        ...updated,
      ];
    });

    showToast(`Teaching request sent to ${teacher.name} for ${sub.code} (${cls.name})`, 'success');
    addAuditLog('Teaching Request Sent', `${sub.code} -> ${cls.name}`, `Requested ${teacher.name} (awaiting acceptance)`, 'info');
    return { success: true };
  };

  const respondToTeachingRequest = async (
    classroomId: string,
    subjectId: string,
    decision: 'accepted' | 'rejected',
    note?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const sub = subjects.find((s) => s.id === subjectId);
    const cls = classes.find((c) => c.id === classroomId);

    if (isSupabaseConfigured) {
      const res = await supabaseRespondToTeachingRequest(classroomId, subjectId, decision, note);
      if (res.error) {
        showToast(`Could not process teaching request: ${res.error}`, 'error');
        return { success: false, error: res.error };
      }

      addAuditLog(
        decision === 'accepted' ? 'Teaching Request Accepted' : 'Teaching Request Rejected',
        `${sub?.code || 'Subject'} (${cls?.name || 'Classroom'})`,
        `${currentUser?.name || 'Faculty'} ${decision} the teaching assignment.`,
        decision === 'accepted' ? 'success' : 'warning'
      );
      await refreshData();
      showToast(
        decision === 'accepted'
          ? `Accepted ${sub?.code || 'subject'} for ${cls?.name || 'classroom'}. Workspace & schedule synced.`
          : `Rejected ${sub?.code || 'subject'} for ${cls?.name || 'classroom'}.`,
        decision === 'accepted' ? 'success' : 'info'
      );
      return { success: true };
    }

    // Demo Mode
    const targetTeacherId = currentUser?.id || (currentRole === 'teacher' ? 't-1' : 'ct-1');
    const pendingMatch = teachingRequests.find(
      (r) =>
        r.classroomId === classroomId &&
        r.subjectId === subjectId &&
        r.teacherId === targetTeacherId &&
        r.status === 'pending'
    );
    if (!pendingMatch) {
      const err = 'Teaching request is no longer pending (it may have been cancelled or already processed).';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    const nowIso = new Date().toISOString();
    setTeachingRequests((prev) =>
      prev.map((r) => {
        if (r.id === pendingMatch.id) {
          return { ...r, status: decision, respondedAt: nowIso, responseNote: note };
        }
        if (
          decision === 'accepted' &&
          r.classroomId === classroomId &&
          r.subjectId === subjectId &&
          r.teacherId !== targetTeacherId &&
          r.status === 'pending'
        ) {
          return { ...r, status: 'cancelled' as const };
        }
        return r;
      })
    );

    if (decision === 'accepted' && sub && cls) {
      const teacher =
        userAccounts.find((u) => u.id === targetTeacherId) ||
        subjectTeachers.find((t) => t.id === targetTeacherId) ||
        classTeachers.find((t) => t.id === targetTeacherId);
      setAllSubjectAllocations((prev) => [
        ...prev.filter((a) => !(a.classroomId === classroomId && a.subjectId === subjectId)),
        {
          id: `${classroomId}_${subjectId}_${targetTeacherId}`,
          classroomId,
          classroomName: cls.name,
          subjectId,
          subjectCode: sub.code,
          subjectName: sub.name,
          teacherId: targetTeacherId,
          teacherName: teacher?.name || pendingMatch.teacherName,
          teacherDepartment: teacher?.department || pendingMatch.teacherDepartment,
          assignedAt: nowIso,
          status: 'accepted',
          requestedBy: pendingMatch.requestedBy,
          requestedAt: pendingMatch.requestedAt,
          respondedAt: nowIso,
          responseNote: note,
        },
      ]);

      const isLab = sub.code.toUpperCase().includes('L') || sub.name.toLowerCase().includes('lab');
      setTeacherCourses((prev) => {
        const exists = prev.some((c) => c.classId === classroomId && c.subjectId === subjectId);
        if (exists) return prev;
        return [
          ...prev,
          {
            id: `${classroomId}_${subjectId}`,
            subjectId: sub.id,
            code: sub.code,
            name: sub.name,
            classId: cls.id,
            className: cls.name,
            semester: cls.semester,
            section: cls.section,
            credits: isLab ? 2 : 4,
            studentsCount: cls.totalStudents || 0,
            type: isLab ? 'Lab' : 'Theory',
          },
        ];
      });
    }

    showToast(
      decision === 'accepted'
        ? `Accepted ${sub?.code || 'subject'} for ${cls?.name || 'classroom'}.`
        : `Rejected ${sub?.code || 'subject'} for ${cls?.name || 'classroom'}.`,
      decision === 'accepted' ? 'success' : 'info'
    );
    return { success: true };
  };

  const handleAdminRemoveSubjectTeacher = async (
    classroomId: string,
    subjectId: string,
    teacherId: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!classroomId || !subjectId || !teacherId) {
      const err = 'Classroom, subject, and teacher parameters are required.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    const sub = subjects.find((s) => s.id === subjectId);
    const cls = classes.find((c) => c.id === classroomId);
    const teacher = userAccounts.find((u) => u.id === teacherId) || subjectTeachers.find((t) => t.id === teacherId);

    if (isSupabaseConfigured) {
      const res = await supabaseCancelTeachingRequest(classroomId, subjectId, teacherId);
      if (res.error) {
        const remRes = await supabaseAdminRemoveSubjectTeacher(classroomId, subjectId, teacherId);
        if (remRes.error) {
          const fallback = await supabaseRemoveSubjectTeacherAssignment(classroomId, subjectId, teacherId);
          if (fallback.error) {
            showToast(`Failed to remove assignment: ${res.error}`, 'error');
            return { success: false, error: res.error };
          }
        }
      }

      addAuditLog(
        'Subject Teacher Removed',
        `${sub?.code || 'Subject'} (${cls?.name || 'Classroom'})`,
        `Cancelled/removed ${teacher?.name || 'Teacher'} allocation`,
        'warning'
      );
      await refreshData();
      showToast(`Removed teacher allocation for ${sub?.code || 'course'}`, 'info');
      return { success: true };
    }

    // Demo Mode: cancel request and remove active allocation
    setTeachingRequests((prev) =>
      prev.map((r) =>
        r.classroomId === classroomId && r.subjectId === subjectId && r.teacherId === teacherId && (r.status === 'pending' || r.status === 'accepted')
          ? { ...r, status: 'cancelled' as const }
          : r
      )
    );
    setAllSubjectAllocations((prev) =>
      prev.filter((a) => !(a.classroomId === classroomId && a.subjectId === subjectId && a.teacherId === teacherId))
    );
    setTeacherCourses((prev) =>
      prev.filter((c) => !(c.classId === classroomId && c.subjectId === subjectId))
    );
    showToast('Teacher assignment cancelled', 'info');
    addAuditLog('Subject Teacher Removed', `${sub?.code || 'Subject'} (${cls?.name || 'Classroom'})`, 'Cancelled teacher allocation (Demo Mode)', 'warning');
    return { success: true };
  };

  const updateAcademicConfig = async (
    cfg: AcademicConfig
  ): Promise<{ success: boolean; error?: string }> => {
    // 1. Numeric boundary validation (0–100)
    const {
      minAttendancePercent,
      attendanceWarningPercent,
      attendanceCriticalPercent,
      iaWarningThresholdPercent,
      academicYear,
      semesterType,
      alertEvaluationFrequency,
      autoNotifyMentors,
    } = cfg;

    if (
      minAttendancePercent < 0 || minAttendancePercent > 100 ||
      attendanceWarningPercent < 0 || attendanceWarningPercent > 100 ||
      attendanceCriticalPercent < 0 || attendanceCriticalPercent > 100 ||
      iaWarningThresholdPercent < 0 || iaWarningThresholdPercent > 100
    ) {
      const err = 'All percentage thresholds must be between 0% and 100%.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    // 2. Hierarchy validation: Critical (<=) Minimum (<=) Warning
    if (attendanceCriticalPercent > minAttendancePercent || minAttendancePercent > attendanceWarningPercent) {
      const err = `Attendance thresholds must satisfy: Critical (${attendanceCriticalPercent}%) ≤ Minimum (${minAttendancePercent}%) ≤ Warning (${attendanceWarningPercent}%).`;
      showToast(err, 'error');
      return { success: false, error: err };
    }

    // 3. Academic Year & Cycle validation
    const cleanAY = academicYear?.trim();
    if (!cleanAY) {
      const err = 'Academic year cannot be blank.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (semesterType !== 'Odd' && semesterType !== 'Even') {
      const err = 'Semester type must be "Odd" or "Even".';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (
      alertEvaluationFrequency !== 'Daily' &&
      alertEvaluationFrequency !== 'Weekly' &&
      alertEvaluationFrequency !== 'Realtime'
    ) {
      const err = 'Alert evaluation frequency must be "Daily", "Weekly", or "Realtime".';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    if (isSupabaseConfigured) {
      const dbRow = frontendAcademicConfigToDb({
        minAttendancePercent,
        attendanceWarningPercent,
        attendanceCriticalPercent,
        iaWarningThresholdPercent,
        academicYear: cleanAY,
        semesterType,
        alertEvaluationFrequency,
        autoNotifyMentors,
        collegeName: cfg.collegeName?.trim(),
        collegeCode: cfg.collegeCode?.trim().toUpperCase(),
        affiliation: cfg.affiliation?.trim(),
        programLabel: cfg.programLabel?.trim(),
        logoUrl: cfg.logoUrl?.trim(),
        address: cfg.address?.trim(),
        contactEmail: cfg.contactEmail?.trim(),
        contactPhone: cfg.contactPhone?.trim(),
        departments: cfg.departments,
      });

      const res = await adminUpdateAcademicConfig(dbRow);
      if (res.error) {
        showToast(`Failed to update academic settings: ${res.error}`, 'error');
        return { success: false, error: res.error };
      }

      if (res.data) {
        setAcademicConfig(dbAcademicConfigToFrontend(res.data));
      } else {
        setAcademicConfig(cfg);
      }

      addAuditLog(
        'Academic Policy Updated',
        `AY ${cleanAY} (${semesterType} Semester)`,
        `Min: ${minAttendancePercent}%, Warn: ${attendanceWarningPercent}%, Crit: ${attendanceCriticalPercent}%, IA Warn: ${iaWarningThresholdPercent}%, Frequency: ${alertEvaluationFrequency}`,
        'success'
      );

      await refreshData();
      showToast('Institutional academic configurations saved to database successfully!', 'success');
      return { success: true };
    }

    // Demo Mode
    setAcademicConfig(cfg);
    showToast('Academic configurations saved successfully (Demo Mode)', 'success');
    addAuditLog(
      'Academic Policy Updated',
      `AY ${cleanAY} (${semesterType} Semester)`,
      `Updated thresholds in Demo Mode`,
      'success'
    );
    return { success: true };
  };

  const getSubjectConfig = (
    subjectCode: string,
    classroomId?: string,
    subjectId?: string
  ): SubjectAssessmentConfig => {
    const resolvedSub =
      (subjectId ? subjects.find((s) => s.id === subjectId) : undefined) ||
      subjects.find((s) => s.code === subjectCode);
    const resolvedSubjectId = subjectId || resolvedSub?.id;

    // Strictly scope to (classroom_id, subject_id) when classroomId is provided to prevent cross-classroom leakage
    const matched = classroomId
      ? subjectConfigs.find(
          (c) =>
            c.classId === classroomId &&
            ((resolvedSubjectId && c.subjectId === resolvedSubjectId) || c.subjectCode === subjectCode)
        )
      : subjectConfigs.find(
          (c) =>
            (resolvedSubjectId && c.subjectId === resolvedSubjectId) || c.subjectCode === subjectCode
        );
    if (matched) return matched;

    const baseline =
      initialSubjectAssessmentConfigs.find((c) => c.subjectCode === subjectCode) ||
      initialSubjectAssessmentConfigs[0];
    const cls = classroomId ? classes.find((c) => c.id === classroomId) : undefined;
    if (resolvedSub || classroomId) {
      return {
        ...baseline,
        id: `cfg-${classroomId || 'global'}-${resolvedSubjectId || subjectCode}`,
        subjectId: resolvedSubjectId,
        classId: classroomId || baseline.classId,
        className: cls?.name || baseline.className,
        subjectCode: resolvedSub?.code || subjectCode,
        subjectName: resolvedSub?.name || baseline.subjectName,
        department: resolvedSub?.department || cls?.department || baseline.department,
      };
    }
    return baseline;
  };

  const updateSubjectConfig = async (
    config: SubjectAssessmentConfig,
    scope?: { classroomId?: string; subjectId?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const assignmentCount = config.assignmentCount ?? 2;
    const attThreshold = config.attendanceShortageThreshold ?? 75;
    if (
      !Number.isFinite(config.iaTestCount) || config.iaTestCount < 1 || config.iaTestCount > 5 ||
      !Number.isFinite(config.iaMaxMarks) || config.iaMaxMarks < 1 || config.iaMaxMarks > 100 ||
      !Number.isFinite(assignmentCount) || assignmentCount < 0 || assignmentCount > 10 ||
      !Number.isFinite(config.assignmentMaxMarks) || config.assignmentMaxMarks < 1 || config.assignmentMaxMarks > 100 ||
      !Number.isFinite(config.passingMarksPercent) || config.passingMarksPercent < 1 || config.passingMarksPercent > 100 ||
      !Number.isFinite(attThreshold) || attThreshold < 1 || attThreshold > 100
    ) {
      const err = 'Invalid assessment values. IA tests (1–5), IA max (1–100), assignments (0–10), assignment max (1–100), passing % (1–100), and attendance threshold (1–100) must be within valid ranges.';
      showToast(err, 'error');
      return { success: false, error: err };
    }

    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const targetClassId = scope?.classroomId || config.classId;
    const targetSubjectId =
      scope?.subjectId ||
      config.subjectId ||
      subjects.find((s) => s.code === config.subjectCode)?.id;
    const lockedFlag = Boolean(config.isMarksLocked);
    let savedRowId = config.id;
    let savedUpdatedAt = timestamp;

    if (isSupabaseConfigured) {
      if (!targetClassId || !targetSubjectId) {
        const err = 'Missing classroom or subject identifier for saving configuration.';
        showToast(err, 'error');
        return { success: false, error: err };
      }

      const { data, error } = await upsertSubjectAssessmentConfig({
        classroom_id: targetClassId,
        subject_id: targetSubjectId,
        subject_code: config.subjectCode,
        ia_test_count: config.iaTestCount,
        ia_max_marks: config.iaMaxMarks,
        assignment_count: assignmentCount,
        assignment_max_marks: config.assignmentMaxMarks,
        passing_marks_percent: config.passingMarksPercent,
        attendance_shortage_threshold: attThreshold,
        is_marks_locked: lockedFlag,
        updated_by: currentUser?.id || null,
      });

      if (error || !data) {
        const errMsg = error || 'Failed to save subject configuration.';
        showToast(errMsg, 'error');
        return { success: false, error: errMsg };
      }
      savedRowId = data.id;
      savedUpdatedAt = data.updated_at ? data.updated_at.slice(0, 16).replace('T', ' ') : timestamp;
    }

    const updatedConfig: SubjectAssessmentConfig = {
      ...config,
      id: savedRowId,
      subjectId: targetSubjectId,
      assignmentCount,
      attendanceShortageThreshold: attThreshold,
      isMarksLocked: lockedFlag,
      classId: targetClassId || config.classId,
      lastUpdated: savedUpdatedAt,
    };

    setSubjectConfigs((prev) => {
      const matchFn = (c: SubjectAssessmentConfig) =>
        targetClassId
          ? c.classId === targetClassId &&
            ((targetSubjectId && c.subjectId === targetSubjectId) || c.subjectCode === config.subjectCode)
          : (targetSubjectId && c.subjectId === targetSubjectId) || c.subjectCode === config.subjectCode;
      const exists = prev.some(matchFn);
      return exists
        ? prev.map((c) => (matchFn(c) ? updatedConfig : c))
        : [...prev, updatedConfig];
    });
    showToast(`Assessment settings for ${config.subjectCode} saved`, 'success');
    addAuditLog(
      'Assessment Config Updated',
      `${config.subjectCode} (${config.subjectName})`,
      `IA Max: ${config.iaMaxMarks} (${config.iaTestCount} tests), Asg Max: ${config.assignmentMaxMarks}, Min Att: ${config.attendanceShortageThreshold}%, Status: ${config.isMarksLocked ? 'Locked' : 'Open'}`,
      'success'
    );
    return { success: true };
  };

  const resetSubjectConfig = async (
    subjectCode: string,
    scope?: { classroomId?: string; subjectId?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const targetClassId = scope?.classroomId;
    const targetSubjectId =
      scope?.subjectId ||
      subjects.find((s) => s.code === subjectCode)?.id;

    if (isSupabaseConfigured) {
      if (!targetClassId || !targetSubjectId) {
        const err = 'Missing classroom or subject identifier for resetting configuration.';
        showToast(err, 'error');
        return { success: false, error: err };
      }
      const { error } = await deleteSubjectAssessmentConfig(targetClassId, targetSubjectId);
      if (error) {
        showToast(`Failed to reset configuration: ${error}`, 'error');
        return { success: false, error };
      }
    }

    const sub =
      (targetSubjectId ? subjects.find((s) => s.id === targetSubjectId) : undefined) ||
      subjects.find((s) => s.code === subjectCode);
    const baselineTemplate = initialSubjectAssessmentConfigs.find((c) => c.subjectCode === subjectCode) || initialSubjectAssessmentConfigs[0];
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const restored: SubjectAssessmentConfig = {
      ...baselineTemplate,
      id: `cfg-${targetClassId || 'global'}-${targetSubjectId || subjectCode}`,
      subjectId: targetSubjectId,
      subjectCode,
      subjectName: sub?.name || baselineTemplate.subjectName,
      classId: targetClassId || baselineTemplate.classId,
      lastUpdated: timestamp,
    };

    setSubjectConfigs((prev) => {
      const matchFn = (c: SubjectAssessmentConfig) =>
        (targetClassId ? c.classId === targetClassId : true) &&
        ((targetSubjectId && c.subjectId === targetSubjectId) || c.subjectCode === subjectCode);
      if (isSupabaseConfigured) {
        return prev.filter((c) => !matchFn(c));
      }
      const exists = prev.some(matchFn);
      return exists
        ? prev.map((c) => (matchFn(c) ? restored : c))
        : [...prev, restored];
    });
    showToast(`Reset ${subjectCode} configuration to baseline`, 'info');
    addAuditLog(
      'Assessment Config Reset',
      subjectCode,
      'Restored academic assessment parameters to default baseline',
      'info'
    );
    return { success: true };
  };

  const fetchAssignments = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAssignments(initialAssignments);
      return;
    }
    setAssignmentsLoading(true);
    setAssignmentsError(null);
    try {
      const { data: rawAsgs, error: asgErr } = await listPersistentAssignments();
      if (asgErr) {
        setAssignmentsError(asgErr);
        return;
      }
      if (rawAsgs) {
        // Also fetch submissions relevant to caller
        const isStudent = currentRole === 'student';
        const { data: rawSubs } = await listAssignmentSubmissions(
          undefined,
          isStudent ? (currentUser?.id || undefined) : undefined
        );

        const subsByAsg = new Map<string, any[]>();
        const mySubByAsg = new Map<string, any>();
        (rawSubs || []).forEach((sub) => {
          const list = subsByAsg.get(sub.assignment_id) || [];
          list.push(sub);
          subsByAsg.set(sub.assignment_id, list);
          if (sub.student_id === currentUser?.id) {
            mySubByAsg.set(sub.assignment_id, sub);
          }
        });

        // Map persistent assignments
        const mapped: Assignment[] = rawAsgs.map((row) => {
          const foundClass = classes.find((c) => c.id === row.classroom_id);
          const foundSubject = subjects.find((s) => s.id === row.subject_id);
          const foundTeacher =
            classTeachers.find((t) => t.id === row.created_by) ||
            subjectTeachers.find((t) => t.id === row.created_by);
          const classStudentsCount = students.filter((s) => s.classId === row.classroom_id).length;
          const subCount = subsByAsg.get(row.id)?.length || 0;
          const mySub = mySubByAsg.get(row.id) || null;

          return persistentAssignmentToAssignment(row, {
            className: foundClass?.name,
            subjectCode: foundSubject?.code,
            subjectName: foundSubject?.name,
            teacherName: foundTeacher?.name || 'Instructor',
            submissionsCount: subCount,
            totalStudents: classStudentsCount || 60,
            studentSubmission: mySub,
          });
        });

        setAssignments(mapped);
      }
    } catch (err: any) {
      setAssignmentsError(err.message || 'Failed to fetch assignments');
    } finally {
      setAssignmentsLoading(false);
    }
  }, [classes, subjects, classTeachers, subjectTeachers, students, currentUser?.id, currentRole]);

  const createAssignment = async (
    a: Omit<Assignment, 'id'>,
    attachmentFile?: File
  ): Promise<boolean | void> => {
    if (isSupabaseConfigured) {
      setAssignmentsLoading(true);
      try {
        let attachmentPath: string | null = null;
        const tempId = crypto.randomUUID();

        // 1. Upload attachment if present
        if (attachmentFile) {
          const upRes = await uploadAssignmentAttachment(tempId, attachmentFile);
          if (upRes.data) {
            attachmentPath = upRes.data.path;
          } else if (upRes.error) {
            showToast(`Attachment upload notice: ${upRes.error}`, 'warning');
          }
        }

        // 2. Resolve and validate actual subject ID (never fall back to classroom_id)
        const resolvedSubjectId =
          a.subjectId ||
          subjects.find((s) => s.code.trim().toUpperCase() === (a.subjectCode || '').trim().toUpperCase())?.id;
        if (!resolvedSubjectId) {
          showToast(
            `Unable to resolve subject "${a.subjectCode || 'Unknown'}" for assignment creation. Please select a valid curriculum subject.`,
            'error'
          );
          return false;
        }

        // 3. Insert assignment
        const { data: createdRow, error: insertErr } = await insertPersistentAssignment({
          id: tempId,
          classroom_id: a.classId,
          subject_id: resolvedSubjectId,
          title: a.title,
          instructions: a.description || '',
          due_date: new Date(a.dueDate).toISOString(),
          max_marks: a.maxMarks || 20,
          attachment_path: attachmentPath,
          college_id: a.collegeId || currentUser?.profile?.college || 'col-1',
          status: 'active',
          created_by: currentUser?.id,
        });

        if (insertErr) {
          showToast(`Failed to create assignment: ${insertErr}`, 'error');
          return false;
        }

        if (createdRow) {
          const mappedAsg = persistentAssignmentToAssignment(createdRow, {
            className: a.className,
            subjectCode: a.subjectCode,
            subjectName: a.subjectName,
            teacherName: a.teacherName || currentUser?.name || 'Teacher',
            submissionsCount: 0,
            totalStudents: a.totalStudents || 60,
          });
          setAssignments((prev) => [mappedAsg, ...prev]);
          showToast(`Assignment "${a.title}" published to ${a.className}`, 'success');
          logActivity('Assignment Created', a.teacherName, 'Teacher', `Published assignment "${a.title}" in ${a.subjectCode}`);
          return true;
        }
      } catch (err: any) {
        showToast(err.message || 'Error publishing assignment', 'error');
        return false;
      } finally {
        setAssignmentsLoading(false);
      }
      return false;
    } else {
      const newAsg: Assignment = { ...a, id: `asg-${Date.now()}` };
      setAssignments((prev) => [newAsg, ...prev]);
      showToast(`Assignment "${a.title}" published to ${a.className}`, 'success');
      logActivity('Assignment Created', a.teacherName, 'Teacher', `Published assignment "${a.title}" in ${a.subjectCode}`);
      return true;
    }
  };

  const updateAssignment = async (id: string, updates: Partial<Assignment>): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const dbUpdates: any = {};
      if (updates.title !== undefined) dbUpdates.title = updates.title;
      if (updates.description !== undefined) dbUpdates.instructions = updates.description;
      if (updates.dueDate !== undefined) dbUpdates.due_date = new Date(updates.dueDate).toISOString();
      if (updates.maxMarks !== undefined) dbUpdates.max_marks = updates.maxMarks;
      if (updates.status !== undefined) dbUpdates.status = updates.status;

      const { data, error } = await updatePersistentAssignment(id, dbUpdates);
      if (error) {
        showToast(`Failed to update assignment: ${error}`, 'error');
        return false;
      }
      if (data) {
        setAssignments((prev) =>
          prev.map((asg) =>
            asg.id === id
              ? {
                ...asg,
                ...updates,
                title: data.title,
                description: data.instructions,
                dueDate: data.due_date.split('T')[0],
                maxMarks: data.max_marks,
                status: data.status,
              }
              : asg
          )
        );
        showToast('Assignment updated successfully', 'success');
        return true;
      }
      return false;
    } else {
      setAssignments((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
      showToast('Assignment updated (Demo)', 'info');
      return true;
    }
  };

  const deleteAssignment = async (id: string): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { error } = await supabaseDeletePersistentAssignment(id);
      if (error) {
        showToast(`Failed to delete assignment: ${error}`, 'error');
        return false;
      }
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      showToast('Assignment deleted successfully', 'success');
      return true;
    } else {
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      showToast('Assignment deleted (Demo)', 'info');
      return true;
    }
  };

  const submitAssignmentSolution = async (
    assignmentId: string,
    file: File,
    notes?: string
  ): Promise<boolean> => {
    const studentId = currentUser?.id || 'demo-student';
    if (isSupabaseConfigured) {
      try {
        // 1. Upload solution file to Supabase Storage
        const uploadRes = await uploadSubmissionFile(assignmentId, studentId, file);
        if (uploadRes.error || !uploadRes.data) {
          showToast(`File upload failed: ${uploadRes.error}`, 'error');
          return false;
        }

        // 2. Upsert submission record
        const { data: subData, error: subErr } = await submitStudentAssignment({
          assignment_id: assignmentId,
          student_id: studentId,
          file_path: uploadRes.data.path,
          file_name: file.name,
          file_size: file.size,
          notes: notes || '',
        });

        if (subErr) {
          showToast(`Submission failed: ${subErr}`, 'error');
          return false;
        }

        if (subData) {
          setAssignments((prev) =>
            prev.map((a) => {
              if (a.id === assignmentId) {
                return {
                  ...a,
                  studentSubmissionStatus: subData.marks_obtained !== null ? 'graded' : 'submitted',
                  studentScore: subData.marks_obtained !== null ? Number(subData.marks_obtained) : undefined,
                  studentSubmission: submissionRowToSubmissionItem(subData),
                  submissionsCount: a.submissionsCount + (a.studentSubmissionStatus === 'submitted' ? 0 : 1),
                };
              }
              return a;
            })
          );
          showToast('Assignment submitted successfully!', 'success');
          logActivity('Assignment Submitted', currentUser?.name || 'Student', 'Student', `Submitted solution for assignment #${assignmentId}`);
          return true;
        }
      } catch (err: any) {
        showToast(err.message || 'Error submitting assignment', 'error');
        return false;
      }
      return false;
    } else {
      setAssignments((prev) =>
        prev.map((a) => {
          if (a.id === assignmentId) {
            return {
              ...a,
              studentSubmissionStatus: 'submitted',
              submissionsCount: a.submissionsCount + 1,
            };
          }
          return a;
        })
      );
      showToast('Assignment submitted successfully (Demo)!', 'success');
      return true;
    }
  };

  const gradeSubmission = async (
    submissionId: string,
    marksObtained: number,
    feedback?: string
  ): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { data, error } = await gradeAssignmentSubmission(submissionId, marksObtained, feedback);
      if (error) {
        showToast(`Grading failed: ${error}`, 'error');
        return false;
      }
      showToast('Marks and feedback recorded successfully', 'success');
      return true;
    } else {
      showToast('Marks recorded (Demo)', 'info');
      return true;
    }
  };

  const downloadAssignmentFile = async (path: string): Promise<string | null> => {
    if (isSupabaseConfigured) {
      const { data, error } = await getAssignmentFileUrl(path, 3600);
      if (error) {
        showToast(`Failed to generate download URL: ${error}`, 'error');
        return null;
      }
      return data;
    }
    return null;
  };

  const resolveAlert = async (alertId: string) => {
    if (isSupabaseConfigured) {
      const ok = await markNotificationRead(alertId);
      if (!ok) return;
    }

    setAlerts((prev) =>
      prev.map((alt) => (alt.id === alertId ? { ...alt, status: 'resolved' as const } : alt))
    );
    showToast('Academic alert marked as addressed & resolved', 'success');
  };

  const fetchAnnouncements = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAnnouncements(initialAnnouncements);
      return;
    }
    setAnnouncementsLoading(true);
    setAnnouncementsError(null);
    try {
      const { data, error } = await listAnnouncements();
      if (error) {
        setAnnouncementsError(error);
      } else if (data) {
        setAnnouncements(data.map(announcementRowToAnnouncement));
      }
    } catch (err: any) {
      setAnnouncementsError(err.message || 'Failed to fetch announcements');
    } finally {
      setAnnouncementsLoading(false);
    }
  }, []);

  const createAnnouncement = async (ann: Omit<Announcement, 'id'>): Promise<boolean> => {
    if (isSupabaseConfigured) {
      setAnnouncementsLoading(true);
      try {
        const dbPayload = announcementToDbRow({
          ...ann,
          collegeId: ann.classroomId ? (currentUser?.profile?.college || undefined) : (ann.collegeId || 'all'),
          authorId: currentUser?.id,
          authorName: ann.authorName || currentUser?.profile?.display_name || 'Academio Faculty',
          authorRole: ann.authorRole || (currentRole === 'teacher' ? 'subject_teacher' : currentRole),
        });
        const { data, error } = await insertAnnouncement(dbPayload as any);
        if (error) {
          showToast(`Failed to publish announcement: ${error}`, 'error');
          setAnnouncementsError(error);
          return false;
        }
        if (data) {
          const created = announcementRowToAnnouncement(data);
          setAnnouncements((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
          showToast(`Announcement published: "${ann.title}"`, 'success');
          logActivity('Announcement Posted', ann.authorName, ann.authorRole, `Published announcement: ${ann.title}`);
          return true;
        }
      } catch (err: any) {
        showToast(err.message || 'Error publishing announcement', 'error');
        return false;
      } finally {
        setAnnouncementsLoading(false);
      }
      return false;
    } else {
      const newAnn: Announcement = { ...ann, id: `ann-${Date.now()}` };
      setAnnouncements((prev) => [newAnn, ...prev]);
      showToast(`Announcement published: "${ann.title}"`, 'success');
      logActivity('Announcement Posted', ann.authorName, ann.authorRole, `Published announcement: ${ann.title}`);
      return true;
    }
  };

  const deleteAnnouncement = async (id: string): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { error } = await supabaseDeleteAnnouncement(id);
      if (error) {
        showToast(`Failed to delete announcement: ${error}`, 'error');
        return false;
      }
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      showToast('Announcement deleted successfully', 'success');
      return true;
    } else {
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      showToast('Announcement deleted (Demo)', 'info');
      return true;
    }
  };

  const fetchNotifications = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setNotifications(initialNotifications);
      return;
    }
    setNotificationsLoading(true);
    setNotificationsError(null);
    try {
      const { data, error } = await listNotifications();
      if (error) {
        setNotificationsError(error);
      } else if (data) {
        setNotifications(data.map((row) => notificationRowToNotification(row)));
      }
    } catch (err: any) {
      setNotificationsError(err.message || 'Failed to fetch notifications');
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  const markNotificationRead = async (id: string): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { data, error } = await markNotificationAsRead(id);
      if (error) {
        showToast(`Failed to update notification: ${error}`, 'error');
        return false;
      }
      if (data) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: data.read_at } : n))
        );
        return true;
      }
      return false;
    } else {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
      return true;
    }
  };

  const markAllNotificationsRead = async (): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { error } = await markAllNotificationsAsRead();
      if (error) {
        showToast(`Failed to mark all as read: ${error}`, 'error');
        return false;
      }
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || now }))
      );
      showToast('All notifications marked as read', 'success');
      return true;
    } else {
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || now }))
      );
      showToast('All notifications marked as read', 'success');
      return true;
    }
  };

  const createNotification = async (notif: NotificationInsert): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { data, error } = await insertNotification(notif);
      if (error) {
        showToast(`Failed to dispatch notification: ${error}`, 'error');
        return false;
      }
      if (data) {
        const mapped = notificationRowToNotification(data);
        setNotifications((prev) => [mapped, ...prev]);
        return true;
      }
      return false;
    } else {
      const mockItem: InAppNotification = {
        id: `notif-${Date.now()}`,
        recipientId: notif.recipient_id,
        title: notif.title,
        message: notif.message,
        type: notif.type,
        severity: notif.severity || 'normal',
        relatedRecordType: notif.related_record_type,
        relatedRecordId: notif.related_record_id,
        classroomId: notif.classroom_id,
        subjectId: notif.subject_id,
        collegeId: notif.college_id || undefined,
        isRead: false,
        readAt: null,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => [mockItem, ...prev]);
      return true;
    }
  };

  /**
   * Evaluate attendance thresholds (<75% warning, <65% critical) and IA decline
   * to automatically emit notifications without duplicates.
   */
  const evaluateAttendanceAndIAIntelligence = async (params: {
    classroomId: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    students: Student[];
    attendanceRecords?: AttendanceRecordRow[];
    iaMarks?: IAMarkRow[];
  }): Promise<number> => {
    let generatedCount = 0;
    try {
      // 1. Evaluate Attendance Shortages
      if (params.attendanceRecords && params.attendanceRecords.length > 0) {
        const stats = computeClassroomAttendanceMetrics(
          params.students,
          params.attendanceRecords,
          { id: params.subjectId, code: params.subjectCode, name: params.subjectName } as any
        );

        for (const metric of stats.metrics) {
          if (metric.status === 'critical') {
            const hasExisting = notifications.some(
              (n) => n.recipientId === metric.studentId && n.type === 'attendance_critical' && !n.isRead
            );
            if (!hasExisting) {
              await createNotification({
                recipient_id: metric.studentId,
                title: `Critical Attendance Shortage: ${params.subjectCode}`,
                message: `Your current attendance is ${metric.percentage}% (${metric.attended}/${metric.conducted} classes). This is below the mandatory 65% university examination condonation threshold.`,
                type: 'attendance_critical',
                severity: 'critical',
                classroom_id: params.classroomId,
                subject_id: params.subjectId,
                college_id: currentUser?.profile?.college || 'col-1',
                related_record_type: 'attendance',
              });
              generatedCount++;
            }
          } else if (metric.status === 'warning') {
            const hasExisting = notifications.some(
              (n) => n.recipientId === metric.studentId && n.type === 'attendance_warning' && !n.isRead
            );
            if (!hasExisting) {
              await createNotification({
                recipient_id: metric.studentId,
                title: `Attendance Warning: ${params.subjectCode}`,
                message: `Your current attendance is ${metric.percentage}% (${metric.attended}/${metric.conducted} classes). Attend upcoming lectures to stay above the ${academicConfig?.minAttendancePercent ?? 75}% minimum attendance eligibility threshold.`,
                type: 'attendance_warning',
                severity: 'high',
                classroom_id: params.classroomId,
                subject_id: params.subjectId,
                college_id: currentUser?.profile?.college || 'col-1',
                related_record_type: 'attendance',
              });
              generatedCount++;
            }
          }
        }
      }

      // 2. Evaluate IA Performance Declines
      if (params.iaMarks && params.iaMarks.length > 0) {
        const declines = detectIAPerformanceDeclines(
          params.students,
          params.iaMarks,
          { id: params.subjectId, code: params.subjectCode, name: params.subjectName } as any
        );

        for (const item of declines) {
          const hasExisting = notifications.some(
            (n) => n.recipientId === item.studentId && n.type === 'ia_decline' && !n.isRead
          );
          if (!hasExisting) {
            await createNotification({
              recipient_id: item.studentId,
              title: `Internal Assessment Performance Decline: ${params.subjectCode}`,
              message: `Your score in ${params.subjectName} dropped from IA-1 (${item.ia1Percentage}%) to IA-2 (${item.ia2Percentage}%). Contact your instructor for academic remediation before final CIE evaluation.`,
              type: 'ia_decline',
              severity: 'high',
              classroom_id: params.classroomId,
              subject_id: params.subjectId,
              college_id: currentUser?.profile?.college || 'col-1',
              related_record_type: 'ia_marks',
            });
            generatedCount++;
          }
        }
      }
    } catch (err) {
      console.warn('[Academio] Automated intelligence evaluation notice:', err);
    }
    return generatedCount;
  };

  const deleteNotificationItem = async (id: string): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const { error } = await supabaseDeleteNotification(id);
      if (error) {
        showToast(`Failed to delete notification: ${error}`, 'error');
        return false;
      }
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      return true;
    } else {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      return true;
    }
  };

  const approveStudentJoinRequest = async (id: string) => {
    const req = studentJoinRequests.find((r) => r.id === id);
    if (!req) return;

    if (isSupabaseConfigured) {
      if (req.status !== 'pending') {
        showToast('This join request has already been processed.', 'info');
        return;
      }
      const { error } = await respondToJoinRequest(id, 'approved');
      if (error) {
        showToast(`Supabase RPC Error: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Approved join request for ${req.studentName} (${req.usn}) in Supabase`, 'success');
      return;
    }

    setStudentJoinRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'approved' as const } : r))
    );
    const exists = students.some((s) => s.usn.toLowerCase() === req.usn.toLowerCase());
    if (!exists) {
      const newStudent: Student = {
        id: `stu-${Date.now()}`,
        name: req.studentName,
        usn: req.usn,
        email: req.email,
        phone: req.phone,
        collegeId: 'col-1',
        collegeName: academicConfig?.collegeName || 'Institution',
        classId: req.classId,
        className: '5th Sem CSE - Section A',
        semester: req.semester,
        branch: req.branch,
        overallAttendance: 85.0,
        totalClassesAttended: 156,
        totalClassesHeld: 184,
        avgIA: 80.0,
        alertsCount: 0,
        status: 'active',
        mentorName: 'Dr. K. Srinivas'
      };
      setStudents((prev) => [newStudent, ...prev]);
    }
    showToast(`Approved join request for ${req.studentName} (${req.usn})`, 'success');
    logActivity('Student Join Request Approved', 'Dr. K. Srinivas', 'Class Teacher', `Approved admission to Section A for ${req.studentName} (${req.usn})`);
  };

  const rejectStudentJoinRequest = async (id: string, reason: string = 'Verification criteria not satisfied') => {
    const req = studentJoinRequests.find((r) => r.id === id);
    if (!req) return;

    if (isSupabaseConfigured) {
      if (req.status !== 'pending') {
        showToast('This join request has already been processed.', 'info');
        return;
      }
      const { error } = await respondToJoinRequest(id, 'rejected');
      if (error) {
        showToast(`Supabase RPC Error: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Rejected request for ${req.studentName}: ${reason} in Supabase`, 'warning');
      return;
    }

    setStudentJoinRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'rejected' as const, rejectionReason: reason } : r))
    );
    showToast(`Rejected request for ${req.studentName}: ${reason}`, 'warning');
    logActivity('Student Join Request Rejected', 'Dr. K. Srinivas', 'Class Teacher', `Rejected request for ${req.studentName} (${req.usn}): ${reason}`);
  };

  const addAuditLog = useCallback(
    async (
      action: string,
      targetResource: string,
      details: string,
      status: 'success' | 'warning' | 'info' = 'info'
    ) => {
      const performerName = currentUser?.profile?.display_name || 'Administrator';
      const newAudit: AuditLogItem = {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        performedBy: performerName,
        performerRole: currentRole.toUpperCase(),
        action,
        targetResource,
        status,
        details,
      };
      setAuditLogs((prev) => [newAudit, ...prev]);
      setAuditLogsTotalCount((prev) => prev + 1);

      if (isSupabaseConfigured && currentUser?.id && currentRole === 'admin') {
        try {
          await insertAuditLog({
            action,
            target_resource: targetResource,
            details,
            performed_by: currentUser.id,
            performer_name: performerName,
            performer_role: currentRole,
            status,
          });
        } catch (err) {
          console.warn('[Academio] Audit log save notice:', err);
        }
      }
    },
    [currentUser, currentRole]
  );

  const fetchAuditLogs = useCallback(
    async (
      options?: ListAuditLogsOptions
    ): Promise<{ success: boolean; data?: { rows: AuditLogItem[]; totalCount: number }; error?: string }> => {
      const seq = ++auditFetchSeqRef.current;
      const isInitialLoad = auditLogsRef.current.length === 0;
      if (isInitialLoad) {
        setIsAuditLoading(true);
      }
      try {
        if (!isSupabaseConfigured) {
          // Demo Mode in-memory filtering & pagination
          let filtered = [...auditLogsRef.current];

          if (options?.action && options.action !== 'all') {
            filtered = filtered.filter(
              (l) => l.action.toLowerCase() === options.action!.toLowerCase()
            );
          }
          if (options?.status && options.status !== 'all') {
            filtered = filtered.filter((l) => l.status === options.status);
          }
          if (options?.performer && options.performer !== 'all') {
            filtered = filtered.filter((l) =>
              l.performedBy.toLowerCase().includes(options.performer!.toLowerCase())
            );
          }
          if (options?.startDate) {
            const start = new Date(options.startDate);
            filtered = filtered.filter((l) => new Date(l.timestamp) >= start);
          }
          if (options?.endDate) {
            const end = new Date(options.endDate);
            end.setHours(23, 59, 59, 999);
            filtered = filtered.filter((l) => new Date(l.timestamp) <= end);
          }
          if (options?.search && options.search.trim()) {
            const term = options.search.trim().toLowerCase();
            filtered = filtered.filter(
              (l) =>
                l.action.toLowerCase().includes(term) ||
                l.targetResource.toLowerCase().includes(term) ||
                l.details.toLowerCase().includes(term) ||
                l.performedBy.toLowerCase().includes(term)
            );
          }

          const totalCount = filtered.length;
          const page = options?.page ?? 1;
          const pageSize = options?.pageSize ?? 25;
          const from = (page - 1) * pageSize;
          const rows = filtered.slice(from, from + pageSize);

          return { success: true, data: { rows, totalCount } };
        }

        const res = await listAuditLogs(options);
        if (seq !== auditFetchSeqRef.current) {
          return { success: false, error: 'Stale audit request superseded' };
        }
        if (res.error) {
          return { success: false, error: res.error };
        }

        const items = res.data.rows.map(auditLogRowToItem);
        // If it was the first page with no custom filters, sync default auditLogs
        if (
          !options ||
          (options.page === 1 &&
            !options.search &&
            (!options.action || options.action === 'all') &&
            (!options.status || options.status === 'all'))
        ) {
          setAuditLogs(items);
          setAuditLogsTotalCount(res.data.totalCount);
        }

        return {
          success: true,
          data: {
            rows: items,
            totalCount: res.data.totalCount,
          },
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to fetch audit logs';
        return { success: false, error: message };
      } finally {
        if (seq === auditFetchSeqRef.current) {
          setIsAuditLoading(false);
        }
      }
    },
    []
  );

  const addUserAccount = async (
    user: Omit<UserAccount, 'id' | 'createdAt' | 'lastLogin'> & { password?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    if (isSupabaseConfigured) {
      const dbRole = frontendRoleToDb(user.role);
      const res = await adminProvisionUser({
        email: user.email,
        name: user.name,
        role: dbRole,
        department: user.department || null,
        phone: user.phone || null,
        identifier: user.identifier || null,
        assignedClassId: user.assignedClassId || null,
        password: user.password || null,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return { success: false, error: res.error };
      }

      await refreshData();
      showToast(`User account for ${user.name} provisioned successfully in Supabase`, 'success');
      addAuditLog(
        'User Account Created',
        `${user.name} (${user.identifier})`,
        `Provisioned ${user.role.toUpperCase()} account in Supabase via Edge Function.`,
        'success'
      );
      return { success: true };
    }

    const newUser: UserAccount = {
      ...user,
      id: `usr-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
      lastLogin: 'Never logged in',
    };
    setUserAccounts((prev) => [newUser, ...prev]);
    showToast(`User account created for ${user.name} (${user.identifier})`, 'success');
    addAuditLog('User Account Created', `${user.name} (${user.identifier})`, `Created ${user.role.toUpperCase()} account with status ${user.status}.`, 'success');
    return { success: true };
  };

  const updateUserAccount = async (user: UserAccount): Promise<boolean> => {
    const isClassTeacherCaller =
      currentRole === 'class_teacher' || currentUser?.profile?.role === 'class_teacher';

    if (isSupabaseConfigured) {
      if (isClassTeacherCaller) {
        const { error } = await coordinatorUpdateFacultyProfile(user.id, {
          display_name: user.name,
          phone: user.phone ?? '',
          department: user.department ?? '',
          usn: user.identifier ?? '',
        });
        if (error) {
          showToast(`Failed to update faculty profile in Supabase: ${error}`, 'error');
          return false;
        }
      } else {
        const { error } = await adminUpdateProfile(user.id, {
          department: user.department || null,
          usn: user.identifier || null,
        });
        if (error) {
          showToast(`Failed to update profile in Supabase: ${error}`, 'error');
          return false;
        }
        if (user.phone) {
          await supabaseUpdateProfile(user.id, { phone: user.phone });
        }
      }
      await refreshData();
      showToast(`Updated account details for ${user.name} in Supabase`, 'success');
      addAuditLog('Account Updated', `${user.name} (${user.identifier})`, `${isClassTeacherCaller ? 'Class Teacher' : 'Administrator'} updated account profile info.`, 'info');
      return true;
    }

    setUserAccounts((prev) => prev.map((u) => (u.id === user.id ? user : u)));
    if (user.role === 'teacher') {
      setSubjectTeachers((prev) =>
        prev.map((st) =>
          st.id === user.id || (user.email && st.email === user.email)
            ? {
                ...st,
                name: user.name,
                phone: user.phone || st.phone,
                department: user.department || st.department,
                identifier: user.identifier || st.identifier,
              }
            : st
        )
      );
    }
    showToast(`Updated account details for ${user.name}`, 'success');
    addAuditLog('Account Updated', `${user.name} (${user.identifier})`, `${isClassTeacherCaller ? 'Class Teacher' : 'Administrator'} updated account profile info.`, 'info');
    return true;
  };

  const toggleUserStatus = async (id: string, explicitStatus?: 'active' | 'suspended' | 'inactive'): Promise<boolean> => {
    // 1. Prevent self-suspension
    if (currentUser && currentUser.id === id) {
      showToast('You cannot suspend or deactivate your own account.', 'error');
      return false;
    }

    const isClassTeacherCaller =
      currentRole === 'class_teacher' || currentUser?.profile?.role === 'class_teacher';
    const targetUser = userAccounts.find((u) => u.id === id);
    const nextStatus: 'active' | 'suspended' | 'inactive' =
      explicitStatus || (targetUser?.status === 'active' ? 'suspended' : 'active');

    // 2. Live Supabase integration
    if (isSupabaseConfigured) {
      const { error } = isClassTeacherCaller
        ? await coordinatorToggleFacultyStatus(id, nextStatus)
        : await adminToggleUserStatus(id, nextStatus);
      if (error) {
        showToast(`Failed to update account status in Supabase: ${error}`, 'error');
        return false;
      }
      await refreshData();
      showToast(
        `Account for ${targetUser?.name || 'user'} is now ${nextStatus.toUpperCase()}`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
      addAuditLog(
        nextStatus === 'active' ? 'Account Activated' : nextStatus === 'suspended' ? 'Account Suspended' : 'Account Deactivated',
        `${targetUser?.name || 'User'} (${targetUser?.identifier || id.slice(0, 8)})`,
        `${isClassTeacherCaller ? 'Class Teacher' : 'Administrator'} switched account status to ${nextStatus}.`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
      return true;
    }

    // 3. Demo Mode (offline) fallback
    let modifiedUser: UserAccount | undefined;
    setUserAccounts((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          modifiedUser = { ...u, status: nextStatus };
          return modifiedUser;
        }
        return u;
      })
    );
    if (modifiedUser) {
      const email = modifiedUser.email;
      setClassTeachers((prev) =>
        prev.map((ct) => (ct.id === id || ct.email === email ? { ...ct, status: nextStatus === 'active' ? 'active' : 'inactive' } : ct))
      );
      setSubjectTeachers((prev) =>
        prev.map((st) => (st.id === id || st.email === email ? { ...st, status: nextStatus === 'active' ? 'active' : 'inactive' } : st))
      );
      setStudents((prev) =>
        prev.map((st) => (st.email === email ? { ...st, status: nextStatus === 'active' ? 'active' : 'inactive' } : st))
      );
      showToast(
        `Account for ${modifiedUser.name} is now ${nextStatus.toUpperCase()}`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
      addAuditLog(
        nextStatus === 'active' ? 'Account Activated' : nextStatus === 'suspended' ? 'Account Suspended' : 'Account Deactivated',
        `${modifiedUser.name} (${modifiedUser.identifier})`,
        `Administrator switched account status to ${nextStatus}.`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
    }
    return Boolean(modifiedUser);
  };

  const changeUserRole = async (id: string, newRole: UserRole): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const dbRole = frontendRoleToDb(newRole);
      const { error } = await adminUpdateUserRole(id, dbRole);
      if (error) {
        showToast(`Failed to update role in Supabase: ${error}`, 'error');
        return false;
      }
      await refreshData();
      showToast(`Role updated to ${newRole.replace('_', ' ').toUpperCase()}`, 'success');
      addAuditLog('User Role Changed', `User ID: ${id.slice(0, 8)}`, `Role modified to ${newRole}.`, 'info');
      return true;
    }

    let targetUser: UserAccount | undefined;
    setUserAccounts((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          targetUser = u;
          return { ...u, role: newRole };
        }
        return u;
      })
    );
    if (targetUser) {
      showToast(`Updated role for ${targetUser.name} to ${newRole.replace('_', ' ').toUpperCase()}`, 'success');
      addAuditLog('User Role Changed', `${targetUser.name} (${targetUser.identifier})`, `Role modified from ${targetUser.role} to ${newRole}.`, 'info');
    }
    return Boolean(targetUser);
  };

  const createClassTeacherAccount = async (data: {
    name: string;
    email: string;
    identifier: string;
    phone?: string;
    department: string;
    status: 'active' | 'inactive';
    assignedClassId?: string;
    password?: string;
  }): Promise<boolean> => {
    if (isSupabaseConfigured) {
      const res = await adminProvisionUser({
        email: data.email,
        name: data.name,
        role: 'class_teacher',
        department: data.department || null,
        phone: data.phone || null,
        identifier: data.identifier || null,
        assignedClassId: data.assignedClassId || null,
        password: data.password || null,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return false;
      }

      await refreshData();
      showToast(`Class teacher account for ${data.name} provisioned successfully`, 'success');
      addAuditLog(
        'Class Teacher Appointed',
        `${data.name}`,
        `Provisioned class teacher account with assigned classroom in Supabase.`,
        'success'
      );
      return true;
    }

    const exists = userAccounts.some(
      (u) => u.email.toLowerCase() === data.email.toLowerCase() || u.identifier.toLowerCase() === data.identifier.toLowerCase()
    );
    if (exists) {
      showToast(`Account with email "${data.email}" or ID "${data.identifier}" already exists`, 'error');
      return false;
    }

    const assignedClassObj = classes.find((c) => c.id === data.assignedClassId);
    const newCTId = `ct-${Date.now()}`;

    const newCT: ClassTeacher = {
      id: newCTId,
      name: data.name,
      email: data.email,
      phone: data.phone || '+91 98450 00000',
      collegeId: selectedCollegeId,
      collegeName: colleges.find((c) => c.id === selectedCollegeId)?.name || academicConfig?.collegeName || 'Institution',
      department: data.department || 'Computer Science & Engineering',
      assignedClass: assignedClassObj ? assignedClassObj.name : 'Unassigned',
      assignedClassId: data.assignedClassId || '',
      totalStudents: assignedClassObj ? assignedClassObj.totalStudents : 0,
      status: data.status,
    };

    setClassTeachers((prev) => [newCT, ...prev]);

    const newUser: UserAccount = {
      id: `usr-${newCTId}`,
      name: data.name,
      email: data.email,
      identifier: data.identifier,
      role: 'class_teacher',
      department: data.department || 'Computer Science & Engineering',
      status: data.status,
      assignedClass: assignedClassObj ? assignedClassObj.name : 'Unassigned',
      assignedClassId: data.assignedClassId || '',
      phone: data.phone,
      lastLogin: 'Never logged in',
      createdAt: new Date().toISOString().split('T')[0]
    };
    setUserAccounts((prev) => [newUser, ...prev]);

    if (assignedClassObj) {
      setClasses((prev) =>
        prev.map((c) =>
          c.id === data.assignedClassId
            ? { ...c, classTeacherId: newCTId, classTeacherName: data.name }
            : c
        )
      );
    }

    showToast(`Created Class Teacher account for ${data.name}`, 'success');
    addAuditLog(
      'Class Teacher Created',
      `${data.name} (${data.identifier})`,
      `Created Class Teacher account ${assignedClassObj ? 'and assigned to ' + assignedClassObj.name : '(unassigned classroom)'}.`,
      'success'
    );
    return true;
  };

  const promoteTeacherToClassTeacher = async (teacherId: string, assignedClassId?: string): Promise<boolean> => {
    const teacher = subjectTeachers.find((t) => t.id === teacherId) || userAccounts.find((u) => u.id === teacherId);
    if (!teacher) return false;

    if (isSupabaseConfigured) {
      const { error: roleErr } = await adminUpdateUserRole(teacherId, 'class_teacher');
      if (roleErr) {
        showToast(`Failed to update role in Supabase: ${roleErr}`, 'error');
        return false;
      }
      if (assignedClassId) {
        const { error: assignErr } = await supabaseAssignClassTeacher(assignedClassId, teacherId);
        if (assignErr) {
          showToast(`Role updated, but classroom assignment notice: ${assignErr}`, 'warning');
        }
      }
      await refreshData();
      showToast(`Promoted ${teacher.name} to Class Teacher in Supabase`, 'success');
      addAuditLog(
        'User Role Updated',
        teacher.name,
        `Promoted Teacher to Class Teacher role${assignedClassId ? ' and assigned classroom' : ''}.`,
        'success'
      );
      return true;
    }

    const assignedClassObj = classes.find((c) => c.id === assignedClassId);
    const newCTId = `ct-${Date.now()}`;

    const newCT: ClassTeacher = {
      id: newCTId,
      name: teacher.name,
      email: teacher.email,
      phone: teacher.phone || '+91 98450 00000',
      collegeId: selectedCollegeId,
      collegeName: colleges.find((c) => c.id === selectedCollegeId)?.name || 'Institutional Campus',
      department: teacher.department,
      assignedClass: assignedClassObj ? assignedClassObj.name : 'Unassigned',
      assignedClassId: assignedClassId || '',
      totalStudents: assignedClassObj ? assignedClassObj.totalStudents : 0,
      status: 'active'
    };

    setClassTeachers((prev) => [newCT, ...prev]);

    setUserAccounts((prev) =>
      prev.map((u) =>
        u.email === teacher.email
          ? {
            ...u,
            role: 'class_teacher',
            assignedClass: assignedClassObj ? assignedClassObj.name : 'Unassigned',
            assignedClassId: assignedClassId || ''
          }
          : u
      )
    );

    if (assignedClassObj) {
      setClasses((prev) =>
        prev.map((c) =>
          c.id === assignedClassId
            ? { ...c, classTeacherId: newCTId, classTeacherName: teacher.name }
            : c
        )
      );
    }

    showToast(`Promoted ${teacher.name} to Class Teacher`, 'success');
    addAuditLog(
      'User Role Updated',
      `${teacher.name}`,
      `Promoted Teacher to Class Teacher role ${assignedClassObj ? 'and assigned to ' + assignedClassObj.name : ''}.`,
      'success'
    );
    return true;
  };

  const assignClassTeacherToClass = async (classTeacherId: string, classId: string) => {
    const ct =
      classTeachers.find((c) => c.id === classTeacherId) ||
      userAccounts.find((u) => u.id === classTeacherId);
    const cls = classes.find((c) => c.id === classId);
    if (!ct || !cls) return;

    if (isSupabaseConfigured) {
      const { error } = await supabaseAssignClassTeacher(classId, classTeacherId);
      if (error) {
        showToast(`Failed to assign classroom: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Assigned ${ct.name} to ${cls.name} in Supabase`, 'success');
      addAuditLog('Classroom Assigned', `${cls.name}`, `Assigned ${ct.name} as official Class Teacher.`, 'success');
      return;
    }

    const previousTeacherId = cls.classTeacherId && cls.classTeacherId !== classTeacherId ? cls.classTeacherId : '';

    setClassTeachers((prev) =>
      prev.map((item) => {
        if (item.id === classTeacherId) {
          return { ...item, assignedClass: cls.name, assignedClassId: cls.id, totalStudents: cls.totalStudents };
        }
        if (previousTeacherId && item.id === previousTeacherId) {
          return { ...item, assignedClass: 'Unassigned', assignedClassId: '', totalStudents: 0 };
        }
        return item;
      })
    );

    setClasses((prev) =>
      prev.map((c) =>
        c.id === classId
          ? { ...c, classTeacherId: ct.id, classTeacherName: ct.name }
          : c.classTeacherId === ct.id
            ? { ...c, classTeacherId: '', classTeacherName: 'Unassigned' }
            : c
      )
    );

    setUserAccounts((prev) =>
      prev.map((u) => {
        if (u.id === ct.id || u.email === ct.email) {
          return { ...u, assignedClass: cls.name, assignedClassId: cls.id };
        }
        if (previousTeacherId && u.id === previousTeacherId) {
          return { ...u, assignedClass: 'Unassigned', assignedClassId: '' };
        }
        return u;
      })
    );

    showToast(`Assigned ${ct.name} to ${cls.name}`, 'success');
    addAuditLog('Classroom Assigned', `${cls.name}`, `Assigned ${ct.name} as official Class Teacher.`, 'success');
  };

  const removeClassTeacherAssignment = async (classTeacherId: string, classroomId?: string) => {
    const ct =
      classTeachers.find((c) => c.id === classTeacherId) ||
      userAccounts.find((u) => u.id === classTeacherId);
    const targetClassId =
      classroomId ||
      ct?.assignedClassId ||
      classes.find((c) => c.classTeacherId === classTeacherId)?.id;
    const targetClass = targetClassId ? classes.find((c) => c.id === targetClassId) : undefined;
    const oldClassName = targetClass?.name || ct?.assignedClass || 'Classroom';

    if (isSupabaseConfigured) {
      if (!targetClassId) return;
      const { error } = await supabaseRemoveClassTeacherAssignment(targetClassId, classTeacherId || undefined);
      if (error) {
        showToast(`Failed to remove assignment: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Removed classroom assignment${ct ? ` from ${ct.name}` : ''}`, 'warning');
      addAuditLog('Classroom Unassigned', `${oldClassName}`, `Removed Class Teacher assignment${ct ? ` for ${ct.name}` : ''}.`, 'warning');
      return;
    }

    setClassTeachers((prev) =>
      prev.map((item) =>
        item.id === classTeacherId
          ? { ...item, assignedClass: 'Unassigned', assignedClassId: '', totalStudents: 0 }
          : item
      )
    );

    setClasses((prev) =>
      prev.map((c) =>
        c.id === targetClassId || c.classTeacherId === classTeacherId
          ? { ...c, classTeacherId: '', classTeacherName: 'Unassigned' }
          : c
      )
    );

    setUserAccounts((prev) =>
      prev.map((u) =>
        u.id === classTeacherId || (ct?.email && u.email === ct.email)
          ? { ...u, assignedClass: 'Unassigned', assignedClassId: '' }
          : u
      )
    );

    showToast(`Removed classroom assignment from ${ct.name}`, 'warning');
    addAuditLog('Classroom Unassigned', `${oldClassName}`, `Removed Class Teacher assignment for ${ct.name}.`, 'warning');
  };

  const toggleClassTeacherStatus = (classTeacherId: string) => {
    let targetCT: ClassTeacher | undefined;
    setClassTeachers((prev) =>
      prev.map((ct) => {
        if (ct.id === classTeacherId) {
          targetCT = ct;
          const nextStatus = ct.status === 'active' ? 'inactive' : 'active';
          return { ...ct, status: nextStatus };
        }
        return ct;
      })
    );
    if (targetCT) {
      const nextStatus = targetCT.status === 'active' ? 'inactive' : 'active';
      setUserAccounts((prev) =>
        prev.map((u) => (u.email === targetCT?.email ? { ...u, status: nextStatus } : u))
      );
      showToast(`Class Teacher ${targetCT.name} marked as ${nextStatus.toUpperCase()}`, nextStatus === 'active' ? 'success' : 'warning');
      addAuditLog(
        nextStatus === 'active' ? 'Account Activated' : 'Account Deactivated',
        `${targetCT.name}`,
        `Administrator set Class Teacher status to ${nextStatus}.`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
    }
  };

  // Phase 6: College Management Workflows
  const upsertTimetableEntry = async (entry: Omit<TimetableEntry, 'id'> & { id?: string }): Promise<{ success: boolean; error?: string }> => {
    try {
      const acceptedMatches = allSubjectAllocations.filter(
        (a) => a.classroomId === entry.classroomId && a.subjectId === entry.subjectId && a.status === 'accepted'
      );
      if (acceptedMatches.length > 1) {
        const err = `Multiple accepted teachers exist for this classroom and subject (${acceptedMatches.map((m) => m.teacherName).join(', ')}). Resolve the conflict in Classroom Allotments first.`;
        showToast(err, 'error');
        return { success: false, error: err };
      }
      const resolvedEntry: Omit<TimetableEntry, 'id'> & { id?: string } = {
        ...entry,
        teacherId: acceptedMatches.length === 1 ? acceptedMatches[0].teacherId : undefined,
        teacherName: acceptedMatches.length === 1 ? acceptedMatches[0].teacherName : 'Unassigned',
      };

      if (isSupabaseConfigured) {
        const row = entryToTimetableRow(resolvedEntry);
        const res = await supabaseUpsertTimetable(row);
        if (res.error) {
          showToast(`Failed to update timetable: ${res.error}`, 'error');
          return { success: false, error: res.error };
        }
        if (!res.data) {
          return { success: false, error: 'No data returned from timetable update' };
        }
        const mapped = timetableRowToEntry(res.data, {
          classroomName: classes.find(c => c.id === resolvedEntry.classroomId)?.name,
          subjectCode: subjects.find(s => s.id === resolvedEntry.subjectId)?.code,
          subjectName: subjects.find(s => s.id === resolvedEntry.subjectId)?.name,
          teacherName: resolvedEntry.teacherName || 'Unassigned',
        });
        setTimetables(prev => {
          const idx = prev.findIndex(t => t.id === mapped.id || (t.classroomId === mapped.classroomId && t.dayOfWeek === mapped.dayOfWeek && t.periodNumber === mapped.periodNumber));
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = mapped;
            return next;
          }
          return [...prev, mapped];
        });
      } else {
        const id = resolvedEntry.id || `tt-${Date.now()}`;
        const newEntry: TimetableEntry = {
          ...resolvedEntry,
          id,
          classroomName: resolvedEntry.classroomName || classes.find(c => c.id === resolvedEntry.classroomId)?.name,
          subjectCode: resolvedEntry.subjectCode || subjects.find(s => s.id === resolvedEntry.subjectId)?.code || 'SUB',
          subjectName: resolvedEntry.subjectName || subjects.find(s => s.id === resolvedEntry.subjectId)?.name || 'Subject',
          teacherName: resolvedEntry.teacherName || 'Unassigned',
        };
        setTimetables(prev => {
          const idx = prev.findIndex(t => (t.classroomId === newEntry.classroomId && t.dayOfWeek === newEntry.dayOfWeek && t.periodNumber === newEntry.periodNumber));
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = newEntry;
            return next;
          }
          return [...prev, newEntry];
        });
      }
      if (entry.teacherId) {
        const existingAlloc = allSubjectAllocations.find(
          (a) =>
            a.classroomId === entry.classroomId &&
            a.subjectId === entry.subjectId &&
            a.teacherId === entry.teacherId
        );
        if (!existingAlloc || (existingAlloc.status !== 'accepted' && existingAlloc.status !== 'pending')) {
          await handleAdminAssignSubjectTeacher(entry.classroomId, entry.subjectId, entry.teacherId);
        }
      }
      showToast(`Period ${entry.periodNumber} schedule saved for ${entry.dayOfWeek}`, 'success');
      addAuditLog('Timetable Updated', `${entry.dayOfWeek} Period ${entry.periodNumber}`, `Scheduled ${entry.subjectCode || 'Course'} in classroom.`, 'success');
      return { success: true };
    } catch (err: any) {
      showToast(err.message || 'Error updating timetable', 'error');
      return { success: false, error: err.message };
    }
  };

  const deleteTimetableEntry = async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      if (isSupabaseConfigured) {
        const res = await supabaseDeleteTimetable(id);
        if (res.error) {
          showToast(`Failed to remove timetable entry: ${res.error}`, 'error');
          return { success: false, error: res.error };
        }
      }
      setTimetables(prev => prev.filter(t => t.id !== id));
      showToast('Timetable period removed', 'info');
      addAuditLog('Timetable Period Removed', `Period ID ${id}`, 'Deleted scheduled timetable period.', 'info');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const bulkImportStudents = async (
    studentsList: {
      rowNumber?: number;
      fullName: string;
      usn: string;
      email: string;
      department: string;
      semester: number;
      section: string;
      classroomId: string;
      classroomName?: string;
      temporaryPassword?: string;
    }[]
  ): Promise<{
    created: number;
    skipped: number;
    failed: number;
    imported: number;
    errors: string[];
    failedRows: FailedImportRowReport[];
    createdCredentials: CreatedStudentCredential[];
  }> => {
    const errors: string[] = [];
    const failedRows: FailedImportRowReport[] = [];
    const createdCredentials: CreatedStudentCredential[] = [];
    let created = 0;
    let skipped = 0;
    let failed = 0;

    const existingUsns = new Set(
      students.map((s) => s.usn.trim().toUpperCase()).filter(Boolean)
    );
    const existingEmails = new Set<string>();
    students.forEach((s) => {
      if (s.email) existingEmails.add(s.email.trim().toLowerCase());
    });
    userAccounts.forEach((u) => {
      if (u.role === 'student' && u.identifier) existingUsns.add(u.identifier.trim().toUpperCase());
      if (u.email) existingEmails.add(u.email.trim().toLowerCase());
    });

    const seenBatchUsns = new Set<string>();
    const seenBatchEmails = new Set<string>();
    const createdDemoStudents: Student[] = [];
    const createdDemoUsers: UserAccount[] = [];

    for (let idx = 0; idx < studentsList.length; idx++) {
      const item = studentsList[idx];
      const rowNumber = item.rowNumber ?? idx + 1;
      const cleanName = (item.fullName || '').trim();
      const cleanUsn = (item.usn || '').trim().toUpperCase();
      const cleanEmail = (item.email || '').trim();
      const cleanEmailLower = cleanEmail.toLowerCase();
      const normalizedDept = normalizeDepartment(item.department, academicConfig.departments);
      const canonicalDept = normalizedDept.canonical;
      const normalizedSem = normalizeSemester(item.semester);
      const targetClass = classes.find((c) => c.id === item.classroomId);

      const recordSkipOrFail = (kind: 'skip' | 'fail', reason: string) => {
        if (kind === 'skip') skipped += 1;
        else failed += 1;
        errors.push(`Row ${rowNumber} (${cleanUsn || cleanEmail || 'Unknown'}): ${reason}`);
        failedRows.push({
          rowNumber,
          fullName: cleanName,
          usn: cleanUsn,
          email: cleanEmail,
          department: canonicalDept || item.department || '',
          semester: normalizedSem ?? item.semester ?? '',
          section: item.section || '',
          reason,
        });
      };

      if (!cleanName || cleanName.length < 2) {
        recordSkipOrFail('skip', 'Full name is required (min 2 characters).');
        continue;
      }
      if (!cleanUsn || !isValidUsn(cleanUsn)) {
        recordSkipOrFail('skip', 'Invalid USN format.');
        continue;
      }
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        recordSkipOrFail('skip', 'Valid email address is required.');
        continue;
      }
      if (!canonicalDept) {
        recordSkipOrFail('skip', `Unrecognized department "${item.department || ''}".`);
        continue;
      }
      if (!normalizedSem) {
        recordSkipOrFail('skip', `Invalid semester "${item.semester ?? ''}".`);
        continue;
      }
      if (!targetClass) {
        recordSkipOrFail('skip', 'Target classroom could not be resolved.');
        continue;
      }

      if (seenBatchUsns.has(cleanUsn) || existingUsns.has(cleanUsn)) {
        recordSkipOrFail('skip', `Duplicate or existing USN "${cleanUsn}".`);
        continue;
      }
      if (seenBatchEmails.has(cleanEmailLower) || existingEmails.has(cleanEmailLower)) {
        recordSkipOrFail('skip', `Duplicate or existing email "${cleanEmail}".`);
        continue;
      }

      const rawPw = (item.temporaryPassword || '').trim();
      const tempPassword = rawPw || generateStrongTempPassword();
      const pwErr = validateStrongPassword(tempPassword);
      if (pwErr) {
        recordSkipOrFail('skip', pwErr);
        continue;
      }

      seenBatchUsns.add(cleanUsn);
      seenBatchEmails.add(cleanEmailLower);

      if (isSupabaseConfigured) {
        const res = await adminProvisionUser({
          email: cleanEmail,
          name: cleanName,
          role: 'student',
          department: canonicalDept,
          phone: null,
          identifier: cleanUsn,
          assignedClassId: targetClass.id,
          password: tempPassword,
        });

        if (res.error) {
          recordSkipOrFail('fail', res.error);
          continue;
        }
        existingUsns.add(cleanUsn);
        existingEmails.add(cleanEmailLower);
        createdCredentials.push({
          fullName: cleanName,
          usn: cleanUsn,
          email: cleanEmail,
          temporaryPassword: tempPassword,
          classroomName: targetClass.name,
        });
        created += 1;
      } else {
        const derivedMentor =
          targetClass.classTeacherName && targetClass.classTeacherName !== 'Unassigned'
            ? targetClass.classTeacherName
            : '';
        const newStuId = `stu-${Date.now()}-${idx}`;
        const newStu: Student = {
          id: newStuId,
          usn: cleanUsn,
          name: cleanName,
          email: cleanEmail,
          phone: '',
          collegeId: targetClass.collegeId || 'col-1',
          collegeName: targetClass.collegeName || academicConfig?.collegeName || 'Institution',
          classId: targetClass.id,
          className: targetClass.name,
          semester: Number(targetClass.semester) || normalizedSem,
          branch: canonicalDept,
          section: targetClass.section,
          overallAttendance: 0,
          totalClassesAttended: 0,
          totalClassesHeld: 0,
          avgIA: 0,
          alertsCount: 0,
          status: 'active',
          mentorName: derivedMentor,
        };
        const newUser: UserAccount = {
          id: `usr-${newStuId}`,
          name: cleanName,
          email: cleanEmail,
          identifier: cleanUsn,
          role: 'student',
          department: canonicalDept,
          status: 'active',
          assignedClass: targetClass.name,
          assignedClassId: targetClass.id,
          phone: '',
          lastLogin: 'Never logged in',
          createdAt: new Date().toISOString().split('T')[0],
        };
        createdDemoStudents.push(newStu);
        createdDemoUsers.push(newUser);
        existingUsns.add(cleanUsn);
        existingEmails.add(cleanEmailLower);
        createdCredentials.push({
          fullName: cleanName,
          usn: cleanUsn,
          email: cleanEmail,
          temporaryPassword: tempPassword,
          classroomName: targetClass.name,
        });
        created += 1;
      }
    }

    if (isSupabaseConfigured && created > 0) {
      await refreshData();
    } else if (!isSupabaseConfigured && createdDemoStudents.length > 0) {
      setStudents((prev) => [...createdDemoStudents, ...prev]);
      setUserAccounts((prev) => [...createdDemoUsers, ...prev]);
    }

    if (created > 0) {
      showToast(`Imported ${created} student(s) via Excel`, 'success');
      addAuditLog(
        'Bulk Student Import',
        `${created} Created, ${skipped} Skipped, ${failed} Failed`,
        `Provisioned ${created} student account(s) from Excel workbook.`,
        failed > 0 ? 'warning' : 'success'
      );
    } else if (failed > 0) {
      showToast(`Bulk import failed for ${failed} row(s).`, 'error');
    }

    return { created, skipped, failed, imported: created, errors, failedRows, createdCredentials };
  };

  const bulkImportFaculty = async (
    facultyList: {
      rowNumber?: number;
      name: string;
      email: string;
      identifier: string;
      department: string;
      role: string;
      phone?: string;
    }[]
  ): Promise<{
    created: number;
    skipped: number;
    failed: number;
    imported: number;
    errors: string[];
    failedRows: FailedFacultyImportRowReport[];
    createdCredentials: CreatedFacultyCredential[];
  }> => {
    const errors: string[] = [];
    const failedRows: FailedFacultyImportRowReport[] = [];
    const createdCredentials: CreatedFacultyCredential[] = [];
    let created = 0;
    let skipped = 0;
    let failed = 0;

    const existingIdentifiers = new Set(
      userAccounts.map((u) => (u.identifier || '').trim().toUpperCase()).filter(Boolean)
    );
    const existingEmails = new Set(
      userAccounts.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
    );
    const seenIdentifiers = new Set<string>();
    const seenEmails = new Set<string>();

    const demoUsers: UserAccount[] = [];
    const demoClassTeachers: ClassTeacher[] = [];
    const demoSubjectTeachers: SubjectTeacher[] = [];

    for (let idx = 0; idx < facultyList.length; idx++) {
      const f = facultyList[idx];
      const rowNumber = f.rowNumber ?? idx + 1;
      const cleanName = (f.name || '').trim();
      const cleanEmail = (f.email || '').trim();
      const cleanEmailLower = cleanEmail.toLowerCase();
      const cleanIdentifier = (f.identifier || '').trim().replace(/[-\s]+/g, '').toUpperCase();
      const cleanPhone = (f.phone || '').trim();
      const normalizedDept = normalizeDepartment(f.department, academicConfig.departments);
      const canonicalDept = normalizedDept.canonical;
      const canonicalRole = normalizeFacultyRole(f.role);

      const recordSkipOrFail = (kind: 'skip' | 'fail', reason: string) => {
        if (kind === 'skip') skipped += 1;
        else failed += 1;
        errors.push(`Row ${rowNumber} (${cleanIdentifier || cleanEmail || 'Unknown'}): ${reason}`);
        failedRows.push({
          rowNumber,
          name: cleanName,
          email: cleanEmail,
          identifier: cleanIdentifier,
          department: canonicalDept || f.department || '',
          role: canonicalRole || f.role || '',
          phone: cleanPhone,
          reason,
        });
      };

      if (!cleanName || cleanName.length < 2) {
        recordSkipOrFail('skip', 'Full name is required (min 2 characters).');
        continue;
      }
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        recordSkipOrFail('skip', 'Valid email address is required.');
        continue;
      }
      if (!cleanIdentifier || !isValidUsn(cleanIdentifier)) {
        recordSkipOrFail('skip', 'Identifier must be 3–25 uppercase alphanumeric characters.');
        continue;
      }
      if (!canonicalDept) {
        recordSkipOrFail('skip', `Unrecognized department "${f.department || ''}".`);
        continue;
      }
      if (!canonicalRole) {
        recordSkipOrFail('skip', `Invalid role "${f.role || ''}" (allowed: teacher, class_teacher).`);
        continue;
      }

      if (seenIdentifiers.has(cleanIdentifier) || existingIdentifiers.has(cleanIdentifier)) {
        recordSkipOrFail('skip', `Duplicate or existing identifier "${cleanIdentifier}".`);
        continue;
      }
      if (seenEmails.has(cleanEmailLower) || existingEmails.has(cleanEmailLower)) {
        recordSkipOrFail('skip', `Duplicate or existing email "${cleanEmail}".`);
        continue;
      }

      seenIdentifiers.add(cleanIdentifier);
      seenEmails.add(cleanEmailLower);
      const tempPassword = generateStrongTempPassword();

      if (isSupabaseConfigured) {
        const dbRole = canonicalRole === 'class_teacher' ? 'class_teacher' : 'subject_teacher';
        const provRes = await adminProvisionUser({
          email: cleanEmail,
          password: tempPassword,
          name: cleanName,
          role: dbRole,
          department: canonicalDept,
          phone: cleanPhone || null,
          identifier: cleanIdentifier,
        });
        if (provRes.error) {
          recordSkipOrFail('fail', provRes.error);
          continue;
        }
        existingIdentifiers.add(cleanIdentifier);
        existingEmails.add(cleanEmailLower);
        createdCredentials.push({
          name: cleanName,
          identifier: cleanIdentifier,
          email: cleanEmail,
          role: canonicalRole,
          department: canonicalDept,
          temporaryPassword: tempPassword,
        });
        created += 1;
      } else {
        const id = `fac-${Date.now()}-${idx}`;
        demoUsers.push({
          id,
          name: cleanName,
          email: cleanEmail,
          identifier: cleanIdentifier,
          role: canonicalRole,
          department: canonicalDept,
          status: 'active',
          phone: cleanPhone || '',
          lastLogin: 'Never logged in',
          createdAt: new Date().toISOString().split('T')[0],
          assignedClass: 'Unassigned',
          assignedClassId: '',
        });
        if (canonicalRole === 'class_teacher') {
          demoClassTeachers.push({
            id,
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone || '',
            collegeId: 'col-1',
            collegeName: academicConfig?.collegeName || 'Institution',
            department: canonicalDept,
            assignedClass: 'Unassigned',
            assignedClassId: '',
            totalStudents: 0,
            status: 'active',
          });
        } else {
          demoSubjectTeachers.push({
            id,
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone || '',
            collegeId: 'col-1',
            collegeName: academicConfig?.collegeName || 'Institution',
            department: canonicalDept,
            assignedSubjects: [],
            status: 'active',
          });
        }
        existingIdentifiers.add(cleanIdentifier);
        existingEmails.add(cleanEmailLower);
        createdCredentials.push({
          name: cleanName,
          identifier: cleanIdentifier,
          email: cleanEmail,
          role: canonicalRole,
          department: canonicalDept,
          temporaryPassword: tempPassword,
        });
        created += 1;
      }
    }

    if (isSupabaseConfigured && created > 0) {
      await refreshData();
    } else if (!isSupabaseConfigured && demoUsers.length > 0) {
      setUserAccounts((prev) => [...demoUsers, ...prev]);
      if (demoClassTeachers.length > 0) {
        setClassTeachers((prev) => [...demoClassTeachers, ...prev]);
      }
      if (demoSubjectTeachers.length > 0) {
        setSubjectTeachers((prev) => [...demoSubjectTeachers, ...prev]);
      }
    }

    if (created > 0) {
      showToast(`Imported ${created} faculty account(s) via Excel`, 'success');
      addAuditLog(
        'Bulk Faculty Import',
        `${created} Created, ${skipped} Skipped, ${failed} Failed`,
        `Provisioned ${created} faculty account(s) from Excel workbook.`,
        failed > 0 ? 'warning' : 'success'
      );
    } else if (failed > 0) {
      showToast(`Bulk faculty import failed for ${failed} row(s).`, 'error');
    }

    return { created, skipped, failed, imported: created, errors, failedRows, createdCredentials };
  };

  const transferStudentClassroom = async (studentId: string, targetClassroomId: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const targetClass = classes.find(c => c.id === targetClassroomId);
      if (!targetClass) {
        showToast('Target classroom not found', 'error');
        return { success: false, error: 'Target classroom not found' };
      }

      if (isSupabaseConfigured) {
        const res = await supabaseTransferStudentClassroom(studentId, targetClassroomId);
        if (res.error) {
          showToast(`Transfer failed: ${res.error}`, 'error');
          return { success: false, error: res.error };
        }
      }

      setStudents(prev =>
        prev.map(s => {
          if (s.id === studentId) {
            return {
              ...s,
              classId: targetClass.id,
              className: targetClass.name,
              semester: targetClass.semester,
              section: targetClass.section,
              branch: targetClass.department || s.branch,
              mentorName: targetClass.classTeacherName || s.mentorName,
            };
          }
          return s;
        })
      );

      showToast(`Student transferred to ${targetClass.name}`, 'success');
      addAuditLog('Student Classroom Transfer', `${targetClass.name}`, `Transferred student ${studentId} to ${targetClass.name}.`, 'success');
      return { success: true };
    } catch (err: any) {
      showToast(err.message || 'Error transferring student', 'error');
      return { success: false, error: err.message };
    }
  };

  const promoteClassroomStudents = async (sourceClassroomId: string, targetSemester: number, targetClassroomId?: string): Promise<{ success: boolean; promotedCount: number; error?: string }> => {
    try {
      let count = 0;
      if (isSupabaseConfigured) {
        const res = await supabasePromoteClassroomStudents(sourceClassroomId, targetSemester, targetClassroomId);
        if (res.error) {
          showToast(`Promotion failed: ${res.error}`, 'error');
          return { success: false, promotedCount: 0, error: res.error };
        }
        count = res.data?.promoted_count || 0;
      }

      const targetClass = targetClassroomId ? classes.find(c => c.id === targetClassroomId) : undefined;

      setStudents(prev =>
        prev.map(s => {
          if (s.classId === sourceClassroomId) {
            count++;
            return {
              ...s,
              semester: targetSemester,
              classId: targetClass ? targetClass.id : s.classId,
              className: targetClass ? targetClass.name : `${targetSemester}th Sem ${s.branch} - Sec ${s.section || 'A'}`,
              section: targetClass ? targetClass.section : s.section,
            };
          }
          return s;
        })
      );

      showToast(`Successfully promoted ${count} students to Semester ${targetSemester}`, 'success');
      addAuditLog('Semester Promotion', `Sem ${targetSemester}`, `Promoted ${count} students from classroom to Semester ${targetSemester}.`, 'success');
      return { success: true, promotedCount: count };
    } catch (err: any) {
      showToast(err.message || 'Promotion error', 'error');
      return { success: false, promotedCount: 0, error: err.message };
    }
  };

  const rolloverAcademicYear = async (newAcademicYear: string, semesterType: 'ODD' | 'EVEN'): Promise<{ success: boolean; error?: string }> => {
    try {
      const updatedConfig: AcademicConfig = {
        ...academicConfig,
        academicYear: newAcademicYear,
        semesterType,
      };
      const res = await updateAcademicConfig(updatedConfig);
      if (!res.success) {
        return { success: false, error: res.error };
      }
      showToast(`Academic Year rolled over to ${newAcademicYear} (${semesterType} Semester)`, 'success');
      addAuditLog('Academic Year Rollover', `${newAcademicYear} (${semesterType})`, `Rolled over institutional calendar to ${newAcademicYear}.`, 'success');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const updateStudentGuardian = async (studentId: string, guardianData: {
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
    guardianRelation?: string;
    preferredContactMethod?: 'in_app' | 'email' | 'sms' | 'whatsapp';
    guardianAlertThreshold?: number;
  }): Promise<{ success: boolean; error?: string }> => {
    try {
      if (isSupabaseConfigured) {
        const res = await supabaseUpdateStudentProfileExtended(studentId, {
          guardianName: guardianData.guardianName,
          guardianPhone: guardianData.guardianPhone,
          guardianEmail: guardianData.guardianEmail,
          guardianRelation: guardianData.guardianRelation,
          preferredContactMethod: guardianData.preferredContactMethod,
          guardianAlertThreshold: guardianData.guardianAlertThreshold,
        });
        if (res.error) {
          showToast(`Failed updating guardian: ${res.error}`, 'error');
          return { success: false, error: res.error };
        }
      }

      setStudents(prev =>
        prev.map(s => {
          if (s.id === studentId) {
            return {
              ...s,
              ...guardianData,
            };
          }
          return s;
        })
      );

      showToast('Guardian contact details updated', 'success');
      addAuditLog('Guardian Updated', `Student ${studentId}`, 'Updated guardian contact info & alert preferences.', 'info');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentRole,
        setCurrentRole,
        selectedCollegeId,
        setSelectedCollegeId,
        currentPage,
        setCurrentPage,
        searchTerm,
        setSearchTerm,
        currentUser,
        isSupabaseConfigured,
        isAuthLoading,
        profileError,
        isLoadingData,
        dataError,
        login,
        register,
        logout,
        isPasswordRecovery,
        setIsPasswordRecovery,
        mustChangePassword,
        passwordSetupMode,
        setPasswordSetupMode,
        authCallbackError,
        clearAuthCallbackError,
        requestPasswordReset,
        updatePassword,
        refreshData,
        refreshCurrentUserProfile,
        resendVerification,
        colleges,
        departments,
        classes,
        subjects,
        classTeachers,
        subjectTeachers,
        teacherCourses,
        teacherClassrooms,
        teacherStudents,
        students,
        userAccounts,
        auditLogs,
        auditLogsTotalCount,
        isAuditLoading,
        fetchAuditLogs,
        alerts,
        assignments,
        assignmentsLoading,
        assignmentsError,
        fetchAssignments,
        announcements,
        announcementsLoading,
        announcementsError,
        fetchAnnouncements,
        notifications,
        notificationsLoading,
        notificationsError,
        unreadNotificationsCount,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        createNotification,
        deleteNotificationItem,
        evaluateAttendanceAndIAIntelligence,
        activityLogs,
        academicConfig,
        toasts,
        showToast,
        dismissToast,
        addCollege,
        updateCollege,
        toggleCollegeStatus,
        addStudent,
        enrollExistingStudent,
        updateStudent,
        deleteStudent,
        addClassTeacher,
        addSubjectTeacher,
        assignTeacherToSubject,
        updateAcademicConfig,
        createAssignment,
        updateAssignment,
        deleteAssignment,
        submitAssignmentSolution,
        gradeSubmission,
        downloadAssignmentFile,
        resolveAlert,
        createAnnouncement,
        deleteAnnouncement,
        logActivity,
        studentJoinRequests,
        approveStudentJoinRequest,
        rejectStudentJoinRequest,
        addUserAccount,
        updateUserAccount,
        toggleUserStatus,
        changeUserRole,
        createClassTeacherAccount,
        promoteTeacherToClassTeacher,
        assignClassTeacherToClass,
        removeClassTeacherAssignment,
        toggleClassTeacherStatus,
        addAuditLog,
        allSubjectAllocations,
        teachingRequests,
        createClassroom,
        updateClassroom,
        createSubject,
        updateSubject,
        deleteSubject,
        adminAssignSubjectTeacher: handleAdminAssignSubjectTeacher,
        adminRemoveSubjectTeacher: handleAdminRemoveSubjectTeacher,
        pendingTeachingRequests,
        respondToTeachingRequest,
        subjectConfigs,
        assessmentHistory,
        getSubjectConfig,
        updateSubjectConfig,
        resetSubjectConfig,
        timetables,
        upsertTimetableEntry,
        deleteTimetableEntry,
        bulkImportStudents,
        bulkImportFaculty,
        transferStudentClassroom,
        promoteClassroomStudents,
        rolloverAcademicYear,
        updateStudentGuardian
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
