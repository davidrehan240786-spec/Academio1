import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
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
  CorrectionRequest,
  Announcement,
  InAppNotification,
  ActivityLog,
  AcademicConfig,
  UserAccount,
  AuditLogItem,
  StudentJoinRequest,
  SubjectAssessmentConfig,
  AssessmentHistoryRecord,
  ClassroomSubjectAllocation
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
  initialCorrectionRequests,
  initialAnnouncements,
  initialActivityLogs,
  initialAcademicConfig,
  initialUserAccounts,
  initialAuditLogs,
  initialStudentJoinRequests,
  initialSubjectAssessmentConfigs,
  initialAssessmentHistory,
  initialNotifications,
} from '../data/mockData';
import {
  supabase,
  isSupabaseConfigured,
  signIn as supabaseSignIn,
  signUp as supabaseSignUp,
  signOut as supabaseSignOut,
  resetPasswordForEmail as supabaseResetPasswordForEmail,
  updatePassword as supabaseUpdatePassword,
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
  listAllEnrollments,
  listAuditLogs,
  ListAuditLogsOptions,
  insertAuditLog,
  updateProfile as supabaseUpdateProfile,
  adminUpdateUserRole,
  adminUpdateProfile,
  coordinatorUpdateStudentProfile,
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
  assignSubjectTeacher as supabaseAssignSubjectTeacher,
  removeSubjectTeacherAssignment as supabaseRemoveSubjectTeacherAssignment,
  adminCreateClassroom,
  adminCreateSubject,
  adminAssignSubjectTeacher as supabaseAdminAssignSubjectTeacher,
  adminRemoveSubjectTeacher as supabaseAdminRemoveSubjectTeacher,
  fetchAcademicConfig,
  adminUpdateAcademicConfig,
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
} from '../lib/supabase';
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
  correctionRequests: CorrectionRequest[];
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
  getSubjectConfig: (subjectCode: string) => SubjectAssessmentConfig;
  updateSubjectConfig: (config: SubjectAssessmentConfig) => void;
  resetSubjectConfig: (subjectCode: string) => void;
  toasts: ToastItem[];

  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  dismissToast: (id: string) => void;

  // Academic Actions
  addCollege: (c: Omit<College, 'id'>) => void;
  updateCollege: (c: College) => void;
  toggleCollegeStatus: (id: string) => void;
  addStudent: (s: Omit<Student, 'id'>) => void;
  updateStudent: (s: Student) => Promise<void> | void;
  deleteStudent: (id: string) => Promise<void> | void;
  addClassTeacher: (t: Omit<ClassTeacher, 'id'>) => Promise<void> | void;
  addSubjectTeacher: (t: Omit<SubjectTeacher, 'id'>) => Promise<void> | void;
  assignTeacherToSubject: (subjectCode: string, classId: string, teacherName: string) => void;
  updateAcademicConfig: (cfg: AcademicConfig) => Promise<{ success: boolean; error?: string }>;
  createAssignment: (a: Omit<Assignment, 'id'>, attachmentFile?: File) => Promise<boolean | void>;
  updateAssignment: (id: string, updates: Partial<Assignment>) => Promise<boolean>;
  deleteAssignment: (id: string) => Promise<boolean>;
  submitAssignmentSolution: (assignmentId: string, file: File, notes?: string) => Promise<boolean>;
  gradeSubmission: (submissionId: string, marksObtained: number, feedback?: string) => Promise<boolean>;
  downloadAssignmentFile: (path: string) => Promise<string | null>;
  resolveAlert: (alertId: string) => void;
  resolveCorrectionRequest: (requestId: string, status: 'approved' | 'rejected', note?: string) => void;
  createAnnouncement: (ann: Omit<Announcement, 'id'>) => Promise<boolean> | void;
  deleteAnnouncement: (id: string) => Promise<boolean> | void;
  logActivity: (action: string, performedBy: string, role: string, details: string) => void;
  approveStudentJoinRequest: (id: string) => void;
  rejectStudentJoinRequest: (id: string, reason?: string) => void;

  // Admin Account & Role Actions
  addUserAccount: (user: Omit<UserAccount, 'id' | 'createdAt' | 'lastLogin'>) => Promise<{ success: boolean; error?: string }> | void;
  updateUserAccount: (user: UserAccount) => void;
  toggleUserStatus: (id: string, explicitStatus?: 'active' | 'suspended' | 'inactive') => Promise<void> | void;
  changeUserRole: (id: string, newRole: UserRole) => void;
  createClassTeacherAccount: (data: {
    name: string;
    email: string;
    identifier: string;
    phone?: string;
    department: string;
    status: 'active' | 'inactive';
    assignedClassId?: string;
  }) => Promise<boolean> | boolean;
  promoteTeacherToClassTeacher: (teacherId: string, assignedClassId?: string) => void;
  assignClassTeacherToClass: (classTeacherId: string, classId: string) => void;
  removeClassTeacherAssignment: (classTeacherId: string) => void;
  toggleClassTeacherStatus: (classTeacherId: string) => void;
  addAuditLog: (action: string, targetResource: string, details: string, status?: 'success' | 'warning' | 'info') => void;

  // Class & Subject Management (Admin Phase 4)
  allSubjectAllocations: ClassroomSubjectAllocation[];
  createClassroom: (params: {
    name: string;
    semester: string;
    section: string;
    academicYear?: string;
    joinCode?: string;
    classTeacherId?: string;
    department?: string;
  }) => Promise<{ success: boolean; data?: any; error?: string }>;
  createSubject: (params: {
    name: string;
    code: string;
    department?: string;
    semester?: number;
    credits?: number;
  }) => Promise<{ success: boolean; data?: any; error?: string }>;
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

  // Password Recovery Actions
  isPasswordRecovery: boolean;
  setIsPasswordRecovery: (val: boolean) => void;
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string; errorDetails?: AuthErrorDetails | null }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string; errorDetails?: AuthErrorDetails | null }>;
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

const AppContext = createContext<AppContextType | undefined>(undefined);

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
    isSupabaseConfigured
      ? []
      : initialTeacherCourses.map((tc) => ({
          id: tc.id,
          classroomId: tc.classId,
          classroomName: tc.className,
          subjectId: tc.subjectId,
          subjectCode: tc.code,
          subjectName: tc.name,
          teacherId: 't-1',
          teacherName: 'Dr. Suresh Kumar',
          teacherDepartment: 'Computer Science & Engineering',
        }))
  );
  const [students, setStudents] = useState<Student[]>(isSupabaseConfigured ? [] : initialStudents);
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>(isSupabaseConfigured ? [] : initialUserAccounts);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(isSupabaseConfigured ? [] : initialAuditLogs);
  const [auditLogsTotalCount, setAuditLogsTotalCount] = useState<number>(
    isSupabaseConfigured ? 0 : initialAuditLogs.length
  );
  const [isAuditLoading, setIsAuditLoading] = useState<boolean>(false);
  const [alerts, setAlerts] = useState<AcademicAlert[]>(isSupabaseConfigured ? [] : initialAlerts);
  const [assignments, setAssignments] = useState<Assignment[]>(isSupabaseConfigured ? [] : initialAssignments);
  const [assignmentsLoading, setAssignmentsLoading] = useState<boolean>(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [correctionRequests, setCorrectionRequests] = useState<CorrectionRequest[]>(isSupabaseConfigured ? [] : initialCorrectionRequests);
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

  // Sanitize any stale or legacy Academio client storage on provider mount
  useEffect(() => {
    clearAcademioLegacyStorage();
  }, []);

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
      showToast('Role switching is disabled in Supabase mode. Role is enforced by the database.', 'warning');
      return;
    }
    setCurrentRoleState(role);
    setCurrentPage('dashboard');
  }, [currentUser, showToast]);

  // Sync state from Supabase Cloud
  const refreshData = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    // Do NOT make protected database requests without an authenticated session
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        return;
      }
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

      // 5. Fetch Subject Teacher Assignments
      const { data: dbSTAs, error: staError } = await listAllSubjectTeacherAssignments();
      if (staError) console.warn('[Academio] Subject teacher assignments notice:', staError);

      // 6. Fetch Student Enrollments
      const { data: dbEnrollments, error: enrError } = await listAllEnrollments();
      if (enrError) console.warn('[Academio] Student enrollments notice:', enrError);

      // 7. Fetch Join Requests
      const { data: dbRequests, error: jrError } = await listJoinRequests();
      if (jrError) console.warn('[Academio] Join requests notice:', jrError);

      // 8. Fetch Genuine Audit Logs
      const { data: dbAuditResult, error: auditError } = await listAuditLogs({ page: 1, pageSize: 50 });
      if (auditError) console.warn('[Academio] Audit logs notice:', auditError);

      // 9. Fetch Institutional Academic Configuration
      const { data: dbConfig, error: configError } = await fetchAcademicConfig();
      if (configError) {
        console.warn('[Academio] Academic config fetch notice:', configError);
      } else if (dbConfig) {
        setAcademicConfig(dbAcademicConfigToFrontend(dbConfig));
      }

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

      const rawClasses = dbClasses || [];
      const rawSubjects = dbSubjects || [];
      const rawProfiles = dbProfiles || [];
      const rawCTAs = dbCTAs || [];
      const rawSTAs = dbSTAs || [];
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

      // 1. Classes with real teacher names and student enrollment counts
      const mappedClasses: ClassSection[] = rawClasses.map((c) => {
        const teacherId = ctaMap.get(c.id) || '';
        const teacherProfile = teacherId ? profileMap.get(teacherId) : undefined;
        const totalStudents = enrollmentCountMap.get(c.id) || 0;
        return {
          id: c.id,
          collegeId: 'col-1',
          collegeName: currentUser?.profile?.college || 'Institutional Campus',
          name: c.name,
          semester: Number(c.semester) || 0,
          department: teacherProfile?.department || 'Department Unassigned',
          section: c.section,
          totalStudents,
          classTeacherId: teacherId,
          classTeacherName: teacherProfile ? teacherProfile.display_name : 'Unassigned',
          roomNumber: `Room-${c.section}`,
          academicYear: c.academic_year,
        };
      });
      setClasses(mappedClasses);

      // Determine assigned classroom for current user (if Class Teacher)
      const userAssignedClassId = currentUser?.id ? teacherCtaMap.get(currentUser.id) : undefined;
      const targetClassId = userAssignedClassId || (rawClasses[0] ? rawClasses[0].id : undefined);
      const callerRole = currentUser?.role || rawProfiles.find((p) => p.id === currentUser?.id)?.role;
      const isAdmin = callerRole === 'admin';

      // Fetch Attendance Records and IA Marks
      let rawAttendance: any[] = [];
      let rawIAMarks: any[] = [];
      if (isAdmin) {
        // Admin view: fetch metrics across ALL classrooms
        try {
          const [attRes, iaRes] = await Promise.all([
            listClassroomAttendance(),
            listClassroomIAMarks()
          ]);
          if (attRes.data) rawAttendance = attRes.data;
          if (iaRes.data) rawIAMarks = iaRes.data;
        } catch (err) {
          console.warn('[Academio] Global admin metrics notice:', err);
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

      // 2. Subjects mapped with real course teacher allocations
      const classSubjectTeacherMap = new Map<string, string>(); // `${classroom_id}_${subject_id}` -> teacher_id
      rawSTAs.forEach((sta) => {
        classSubjectTeacherMap.set(`${sta.classroom_id}_${sta.subject_id}`, sta.teacher_id);
      });

      const mappedSubjects: Subject[] = rawSubjects.map((s) => {
        const sub = subjectRowToSubject(s);
        let assignedTeacherId: string | undefined;
        if (targetClassId) {
          assignedTeacherId = classSubjectTeacherMap.get(`${targetClassId}_${s.id}`);
        }
        if (!assignedTeacherId) {
          const sta = rawSTAs.find((a) => a.subject_id === s.id);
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

      // Build institutional subject allocations across all classrooms
      const mappedAllocations: ClassroomSubjectAllocation[] = rawSTAs.map((sta) => {
        const sub = subjectMap.get(sta.subject_id);
        const cls = classMap.get(sta.classroom_id);
        const teacher = profileMap.get(sta.teacher_id);
        return {
          id: `${sta.classroom_id}_${sta.subject_id}`,
          classroomId: sta.classroom_id,
          classroomName: cls?.name || 'Class Section',
          subjectId: sta.subject_id,
          subjectCode: sub?.code || 'COURSE',
          subjectName: sub?.name || 'Subject',
          teacherId: sta.teacher_id,
          teacherName: teacher?.display_name || 'Assigned Teacher',
          teacherDepartment: teacher?.department,
          assignedAt: sta.assigned_at,
        };
      });
      setAllSubjectAllocations(mappedAllocations);

      // 3. User Accounts (1:1 with Supabase public.profiles)
      const mappedUserAccounts: UserAccount[] = rawProfiles.map((p) => {
        const acc = profileToUserAccount(p);
        if (currentUser?.id === p.id && currentUser.email) {
          acc.email = currentUser.email;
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
        if (currentUser?.id === p.id && currentUser.email) {
          student.email = currentUser.email;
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
          email: currentUser?.id === p.id ? currentUser.email || '' : '',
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
      rawSTAs.forEach((sta) => {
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

      // Scoped courses for logged-in Subject Teacher
      if (currentUser?.id) {
        const mySTAs = rawSTAs.filter((sta) => sta.teacher_id === currentUser.id);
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

      // 7. Join Requests with real profile and classroom data
      if (dbRequests && dbRequests.length > 0) {
        setStudentJoinRequests(
          dbRequests.map((r) => {
            const studentProfile = profileMap.get(r.student_id);
            const classObj = classMap.get(r.classroom_id);
            return joinRequestToStudentJoinRequest(
              r,
              studentProfile?.display_name || 'Student',
              classObj?.name || 'Classroom',
              studentProfile?.usn || '',
              studentProfile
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
        setNotifications(
          dbNotifications.map((row) =>
            notificationRowToNotification(
              row,
              row.classroom_id ? classMap.get(row.classroom_id)?.name : undefined,
              row.subject_id ? subjectMap.get(row.subject_id)?.name : undefined
            )
          )
        );
        setNotificationsError(null);
      }
      setNotificationsLoading(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error syncing with Supabase';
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
        // 1. Check for auth callback parameters in URL (PKCE code or OTP error or recovery token)
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          const code = url.searchParams.get('code');
          const type = url.searchParams.get('type');
          const searchErrorCode = url.searchParams.get('error_code') || url.searchParams.get('error');
          const searchErrorDesc = url.searchParams.get('error_description');

          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          const hashType = hashParams.get('type');
          const hashErrorCode = hashParams.get('error_code') || hashParams.get('error');
          const hashErrorDesc = hashParams.get('error_description');

          const errorCode = searchErrorCode || hashErrorCode;
          const errorDesc = searchErrorDesc || hashErrorDesc;

          if (type === 'recovery' || hashType === 'recovery') {
            setIsPasswordRecovery(true);
            showToast('Password recovery session initiated. Please set a new password.', 'info');
          }

          if (errorCode) {
            console.warn('[Academio Auth] Callback error detected:', { errorCode, errorDesc });
            if (
              errorCode === 'otp_expired' ||
              errorDesc?.toLowerCase().includes('expired') ||
              errorDesc?.toLowerCase().includes('invalid')
            ) {
              showToast(
                'Email confirmation or password reset link has expired or has already been used. Please request a new link.',
                'error'
              );
            } else {
              showToast(`Authentication notice: ${errorDesc || errorCode}`, 'warning');
            }
            window.history.replaceState({}, document.title, window.location.pathname);
          } else if (code) {
            try {
              console.info('[Academio Auth] Exchanging authorization code for session...');
              const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
              window.history.replaceState({}, document.title, window.location.pathname);
              if (exchangeError) {
                console.warn('[Academio Auth] Code exchange notice:', exchangeError.message);
                showToast('Authentication link could not be verified. It may have already been used or expired.', 'warning');
              } else {
                showToast('Session verified successfully! Welcome to Academio.', 'success');
              }
            } catch (e) {
              console.warn('[Academio Auth] Exception during code exchange:', e);
              window.history.replaceState({}, document.title, window.location.pathname);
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
            'Authenticated successfully, but your profile row could not be loaded from Supabase. ' +
            'Please verify that database permissions and RLS policies allow reading your profile.'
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

        if (profile.status === 'active') {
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
        if (user.profile.status === 'active') {
          await refreshData();
        }
      } else {
        const profile = await fetchProfile(user.id);
        if (profile) {
          user.profile = profile;
          setCurrentUser(user);
          setProfileError(null);
          setCurrentRoleState(dbRoleToFrontend(profile.role));
          if (profile.status === 'active') {
            await refreshData();
          }
        } else {
          setCurrentUser(user);
          setProfileError(
            'Authenticated successfully, but your profile row could not be loaded from Supabase.'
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
      if (lower === 'admin@academio.edu' || lower === 'admin@rvce.edu.in' || lower === 'rehan@academio.edu') {
        role = 'admin';
      } else if (lower.startsWith('class.') || lower.includes('classteacher') || lower === 'srinivas.k@rvce.edu.in') {
        role = 'class_teacher';
      } else if (lower.startsWith('teacher.') || lower === 'ananya.sharma@rvce.edu.in' || lower === 'teacher@academio.edu') {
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

      showToast(`Welcome back, ${data.profile.display_name || cleanEmail}!`, 'success');
      await refreshData();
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

      const generatedUsn = identifier.trim() || `1RV22CS${Math.floor(100 + Math.random() * 900)}`;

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
        collegeName: extra?.college?.trim() || colleges.find((c) => c.id === selectedCollegeId)?.name || 'RV College of Engineering',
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
    if (isSupabaseConfigured) {
      await supabaseSignOut({ scope: 'local' });
      setCurrentRoleState('student');
      setTeacherCourses([]);
      setAllSubjectAllocations([]);
    } else {
      setCurrentRoleState('student');
      setTeacherCourses(initialTeacherCourses);
      setAllSubjectAllocations(
        initialTeacherCourses.map((tc) => ({
          id: tc.id,
          classroomId: tc.classId,
          classroomName: tc.className,
          subjectId: tc.subjectId,
          subjectCode: tc.code,
          subjectName: tc.name,
          teacherId: 't-1',
          teacherName: 'Dr. Suresh Kumar',
          teacherDepartment: 'Computer Science & Engineering',
        }))
      );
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
      showToast('Supabase is not configured (Demo Mode). Reset link simulated.', 'info');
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
      showToast('Supabase is not configured (Demo Mode). Password update simulated.', 'info');
      setIsPasswordRecovery(false);
      return { success: true };
    }
    const { data, error, errorDetails } = await supabaseUpdatePassword(newPassword);
    if (error || !data) {
      showToast(error || 'Failed to update password.', 'error');
      return { success: false, error: error || 'Failed to update password.', errorDetails };
    }
    setIsPasswordRecovery(false);
    setCurrentUser(data);
    if (data.profile) {
      setCurrentRoleState(dbRoleToFrontend(data.profile.role));
    }
    showToast('Password updated successfully! Welcome back to Academio.', 'success');
    return { success: true };
  };

  const resendVerification = async (email: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) {
      showToast('Supabase is not configured (Demo Mode).', 'info');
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

  const addStudent = async (s: Omit<Student, 'id'>) => {
    if (isSupabaseConfigured) {
      const matched = userAccounts.find(
        (u) =>
          (s.usn && u.identifier && u.identifier.toLowerCase() === s.usn.toLowerCase()) ||
          (s.email && u.email && u.email.toLowerCase() === s.email.toLowerCase())
      );
      if (matched && s.classId) {
        const { error } = await supabaseAddEnrollment(s.classId, matched.id);
        if (error) {
          showToast(`Failed to enroll student in Supabase: ${error}`, 'error');
          return;
        }
        await refreshData();
        showToast(`Enrolled student ${s.name} (${s.usn}) in Supabase`, 'success');
        return;
      } else if (!matched) {
        showToast(`Student must first register an account with USN (${s.usn}) before being enrolled`, 'warning');
        return;
      }
    }

    const newStuId = `stu-${Date.now()}`;
    const newStu: Student = { ...s, id: newStuId };
    setStudents((prev) => [newStu, ...prev]);
    const newUser: UserAccount = {
      id: `usr-${newStuId}`,
      name: s.name,
      email: s.email,
      identifier: s.usn,
      role: 'student',
      department: s.branch || 'Computer Science & Engineering',
      status: s.status,
      assignedClass: s.className,
      assignedClassId: s.classId,
      phone: s.phone,
      lastLogin: 'Never logged in',
      createdAt: new Date().toISOString().split('T')[0]
    };
    setUserAccounts((prev) => [newUser, ...prev]);
    showToast(`Student ${s.name} (${s.usn}) enrolled`, 'success');
    addAuditLog('Student Account Created', `${s.name} (${s.usn})`, `Enrolled student in ${s.className}`, 'success');
  };

  const updateStudent = async (s: Student) => {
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
          return;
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
        addAuditLog('Student Profile Updated', `${s.name} (${s.usn})`, `Updated academic and personal details in Supabase`, 'info');
        return;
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
          return;
        }

        await refreshData();
        showToast(`Student details for ${s.name} updated successfully`, 'success');
        addAuditLog('Student Contact Updated', `${s.name} (${s.usn})`, `Class Teacher updated student contact information`, 'info');
        return;
      }
    }

    setStudents((prev) => prev.map((item) => (item.id === s.id ? s : item)));
    setUserAccounts((prev) =>
      prev.map((u) => {
        if (u.identifier === s.usn || u.email === s.email || u.id === `usr-${s.id}`) {
          return {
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
    showToast(`Student profile for ${s.name} updated`, 'success');
    addAuditLog('Student Profile Updated', `${s.name} (${s.usn})`, `Updated academic and personal details`, 'info');
  };

  const deleteStudent = async (id: string) => {
    const stu = students.find((s) => s.id === id);
    if (isSupabaseConfigured) {
      if (stu?.classId) {
        const { error } = await supabaseRemoveEnrollment(stu.classId, id);
        if (error) {
          showToast(`Failed to unenroll student from classroom: ${error}`, 'error');
          return;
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
      return;
    }

    setStudents((prev) => prev.filter((s) => s.id !== id));
    if (stu) {
      setUserAccounts((prev) => prev.filter((u) => u.identifier !== stu.usn && u.email !== stu.email));
      showToast(`Student record removed: ${stu.name}`, 'warning');
      addAuditLog('Student Record Removed', `${stu.name} (${stu.usn})`, `Removed from ${stu.className}`, 'warning');
    }
  };

  const addClassTeacher = async (t: Omit<ClassTeacher, 'id'>) => {
    if (isSupabaseConfigured) {
      const res = await adminProvisionUser({
        email: t.email,
        name: t.name,
        role: 'class_teacher',
        department: t.department || 'Computer Science & Engineering',
        phone: t.phone || null,
        assignedClassId: t.assignedClassId || null,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return;
      }

      await refreshData();
      showToast(`Class teacher ${t.name} appointed successfully`, 'success');
      addAuditLog('Class Teacher Appointed', `${t.name}`, `Assigned to ${t.assignedClass}`, 'success');
      return;
    }

    const newTeacherId = `ct-${Date.now()}`;
    const newTeacher: ClassTeacher = { ...t, id: newTeacherId };
    setClassTeachers((prev) => [...prev, newTeacher]);
    const newUser: UserAccount = {
      id: `usr-${newTeacherId}`,
      name: t.name,
      email: t.email,
      identifier: `EMP-CT-${Date.now().toString().slice(-4)}`,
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
    showToast(`Class teacher ${t.name} appointed`, 'success');
    addAuditLog('Class Teacher Appointed', `${t.name}`, `Assigned to ${t.assignedClass}`, 'success');
  };

  const addSubjectTeacher = async (t: Omit<SubjectTeacher, 'id'>) => {
    if (isSupabaseConfigured) {
      const res = await adminProvisionUser({
        email: t.email,
        name: t.name,
        role: 'subject_teacher',
        department: t.department || 'Computer Science & Engineering',
        phone: t.phone || null,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return;
      }

      await refreshData();
      showToast(`Subject teacher ${t.name} registered successfully`, 'success');
      addAuditLog('Teacher Account Created', `${t.name}`, `Registered Subject Teacher in ${t.department}`, 'success');
      return;
    }

    const newTeacherId = `t-${Date.now()}`;
    const newTeacher: SubjectTeacher = { ...t, id: newTeacherId };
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
  };

  const assignTeacherToSubject = async (subjectCode: string, classId: string, teacherName: string) => {
    if (isSupabaseConfigured) {
      const sub = subjects.find((s) => s.code === subjectCode);
      const teacher = subjectTeachers.find((t) => t.name === teacherName) || userAccounts.find((u) => u.name === teacherName);
      if (!sub || !teacher) {
        showToast(`Could not find subject (${subjectCode}) or teacher (${teacherName}) in Supabase`, 'error');
        return;
      }
      let error: string | null = null;
      const res = await supabaseAdminAssignSubjectTeacher(classId, sub.id, teacher.id);
      if (res.error) {
        const fallback = await supabaseAssignSubjectTeacher(classId, sub.id, teacher.id);
        if (fallback.error) error = fallback.error;
      }
      if (error) {
        showToast(`Failed to assign subject teacher: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Assigned ${teacherName} to ${subjectCode} in Supabase`, 'success');
      return;
    }

    setSubjects((prev) =>
      prev.map((s) => (s.code === subjectCode ? { ...s, assignedTeacherName: teacherName } : s))
    );
    showToast(`Assigned ${teacherName} to ${subjectCode}`, 'success');
    logActivity('Faculty Allotment', 'Class Teacher', 'Class Teacher', `Assigned ${teacherName} for ${subjectCode}`);
  };

  const createClassroom = async (params: {
    name: string;
    semester: string;
    section: string;
    academicYear?: string;
    joinCode?: string;
    classTeacherId?: string;
    department?: string;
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
      collegeName: 'RV College of Engineering',
      name: trimmedName,
      semester: parseInt(trimmedSemester, 10) || 1,
      department: params.department || ct?.department || 'Computer Science & Engineering',
      section: trimmedSection,
      totalStudents: 0,
      classTeacherId: params.classTeacherId || '',
      classTeacherName: ct ? ct.name : 'Unassigned',
      roomNumber: `Room-${trimmedSection}`,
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
    if (subjects.some((s) => s.code.toUpperCase() === trimmedCode)) {
      const err = `Subject code ${trimmedCode} already exists in curriculum.`;
      showToast(err, 'error');
      return { success: false, error: err };
    }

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
    const teacher = userAccounts.find((u) => u.id === teacherId) || subjectTeachers.find((t) => t.id === teacherId);
    const cls = classes.find((c) => c.id === classroomId);

    if (isSupabaseConfigured) {
      const res = await supabaseAdminAssignSubjectTeacher(classroomId, subjectId, teacherId);
      if (res.error) {
        const fallback = await supabaseAssignSubjectTeacher(classroomId, subjectId, teacherId);
        if (fallback.error) {
          showToast(`Failed to assign subject teacher: ${res.error}`, 'error');
          return { success: false, error: res.error };
        }
      }

      addAuditLog(
        'Subject Teacher Allotted',
        `${sub?.code || 'Subject'} -> ${cls?.name || 'Classroom'}`,
        `Assigned ${teacher?.name || 'Teacher'} to teach ${sub?.name || 'course'}`,
        'success'
      );
      await refreshData();
      showToast(`Assigned ${teacher?.name || 'Teacher'} to ${sub?.code || 'course'} for ${cls?.name || 'section'}`, 'success');
      return { success: true };
    }

    // Demo Mode
    if (!sub || !teacher || !cls) {
      showToast('Subject, Teacher, or Classroom not found in local state', 'error');
      return { success: false, error: 'Entity not found' };
    }

    setAllSubjectAllocations((prev) => {
      const filtered = prev.filter((a) => !(a.classroomId === classroomId && a.subjectId === subjectId));
      return [
        ...filtered,
        {
          id: `${classroomId}_${subjectId}`,
          classroomId,
          classroomName: cls.name,
          subjectId,
          subjectCode: sub.code,
          subjectName: sub.name,
          teacherId: teacher.id,
          teacherName: teacher.name,
          teacherDepartment: teacher.department,
          assignedAt: new Date().toISOString(),
        },
      ];
    });

    showToast(`Assigned ${teacher.name} to ${sub.code} for ${cls.name}`, 'success');
    addAuditLog('Subject Teacher Allotted', `${sub.code} -> ${cls.name}`, `Assigned ${teacher.name}`, 'success');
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
      const res = await supabaseAdminRemoveSubjectTeacher(classroomId, subjectId, teacherId);
      if (res.error) {
        const fallback = await supabaseRemoveSubjectTeacherAssignment(classroomId, subjectId, teacherId);
        if (fallback.error) {
          showToast(`Failed to remove assignment: ${res.error}`, 'error');
          return { success: false, error: res.error };
        }
      }

      addAuditLog(
        'Subject Teacher Removed',
        `${sub?.code || 'Subject'} (${cls?.name || 'Classroom'})`,
        `Removed ${teacher?.name || 'Teacher'} allocation`,
        'warning'
      );
      await refreshData();
      showToast(`Removed teacher allocation for ${sub?.code || 'course'}`, 'info');
      return { success: true };
    }

    // Demo Mode
    setAllSubjectAllocations((prev) =>
      prev.filter((a) => !(a.classroomId === classroomId && a.subjectId === subjectId && a.teacherId === teacherId))
    );
    showToast('Teacher assignment removed', 'info');
    addAuditLog('Subject Teacher Removed', `${sub?.code || 'Subject'} (${cls?.name || 'Classroom'})`, 'Removed teacher allocation (Demo Mode)', 'warning');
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

  const getSubjectConfig = (subjectCode: string): SubjectAssessmentConfig => {
    return subjectConfigs.find((c) => c.subjectCode === subjectCode) || initialSubjectAssessmentConfigs[0];
  };

  const updateSubjectConfig = (config: SubjectAssessmentConfig) => {
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
    setSubjectConfigs((prev) =>
      prev.map((c) => (c.subjectCode === config.subjectCode ? { ...config, lastUpdated: timestamp } : c))
    );
    showToast(`Assessment settings for ${config.subjectCode} updated`, 'success');
    addAuditLog(
      'Assessment Config Updated',
      `${config.subjectCode} (${config.subjectName})`,
      `IA Max: ${config.iaMaxMarks}, Asg Max: ${config.assignmentMaxMarks}, Min Att: ${config.attendanceShortageThreshold}%, Status: ${config.isMarksLocked ? 'Locked' : 'Open'}`,
      'success'
    );
  };

  const resetSubjectConfig = (subjectCode: string) => {
    const baseline = initialSubjectAssessmentConfigs.find((c) => c.subjectCode === subjectCode);
    if (baseline) {
      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
      setSubjectConfigs((prev) =>
        prev.map((c) => (c.subjectCode === subjectCode ? { ...baseline, lastUpdated: timestamp } : c))
      );
      showToast(`Reset ${subjectCode} configuration to VTU baseline`, 'info');
      addAuditLog(
        'Assessment Config Reset',
        subjectCode,
        'Restored autonomous academic assessment parameters to VTU standard baseline',
        'info'
      );
    }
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

        // 2. Insert assignment
        const { data: createdRow, error: insertErr } = await insertPersistentAssignment({
          id: tempId,
          classroom_id: a.classId,
          subject_id: a.subjectId || subjects.find((s) => s.code === a.subjectCode)?.id || a.classId,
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

  const resolveAlert = (alertId: string) => {
    setAlerts((prev) =>
      prev.map((alt) => (alt.id === alertId ? { ...alt, status: 'resolved' as const } : alt))
    );
    showToast('Academic alert marked as addressed & resolved', 'success');
  };

  const resolveCorrectionRequest = (requestId: string, status: 'approved' | 'rejected', note?: string) => {
    setCorrectionRequests((prev) =>
      prev.map((req) => (req.id === requestId ? { ...req, status, resolutionNote: note } : req))
    );
    showToast(`Correction request ${status}`, status === 'approved' ? 'success' : 'warning');
    logActivity('Correction Resolved', 'Faculty', 'Class Teacher', `Marked correction request #${requestId} as ${status}`);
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
                message: `Your current attendance is ${metric.percentage}% (${metric.attended}/${metric.conducted} classes). Attend upcoming lectures to stay above the 75% minimum VTU eligibility threshold.`,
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
        collegeName: 'RV College of Engineering',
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
      setIsAuditLoading(true);
      try {
        if (!isSupabaseConfigured) {
          // Demo Mode in-memory filtering & pagination
          let filtered = [...auditLogs];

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
        setIsAuditLoading(false);
      }
    },
    [isSupabaseConfigured, auditLogs]
  );

  const addUserAccount = async (
    user: Omit<UserAccount, 'id' | 'createdAt' | 'lastLogin'>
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

  const updateUserAccount = async (user: UserAccount) => {
    if (isSupabaseConfigured) {
      const { error } = await adminUpdateProfile(user.id, {
        department: user.department || null,
        usn: user.identifier || null,
      });
      if (error) {
        showToast(`Failed to update profile in Supabase: ${error}`, 'error');
        return;
      }
      if (user.phone) {
        await supabaseUpdateProfile(user.id, { phone: user.phone });
      }
      await refreshData();
      showToast(`Updated account details for ${user.name} in Supabase`, 'success');
      addAuditLog('Account Updated', `${user.name} (${user.identifier})`, `Administrator updated account profile info.`, 'info');
      return;
    }

    setUserAccounts((prev) => prev.map((u) => (u.id === user.id ? user : u)));
    showToast(`Updated account details for ${user.name}`, 'success');
    addAuditLog('Account Updated', `${user.name} (${user.identifier})`, `Administrator updated account profile info.`, 'info');
  };

  const toggleUserStatus = async (id: string, explicitStatus?: 'active' | 'suspended' | 'inactive') => {
    // 1. Prevent admin self-suspension
    if (currentUser && currentUser.id === id) {
      showToast('Administrators cannot suspend or deactivate their own account.', 'error');
      return;
    }

    const targetUser = userAccounts.find((u) => u.id === id);
    const nextStatus: 'active' | 'suspended' | 'inactive' =
      explicitStatus || (targetUser?.status === 'active' ? 'suspended' : 'active');

    // 2. Live Supabase integration
    if (isSupabaseConfigured) {
      const { error } = await adminToggleUserStatus(id, nextStatus);
      if (error) {
        showToast(`Failed to update account status in Supabase: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(
        `Account for ${targetUser?.name || 'user'} is now ${nextStatus.toUpperCase()}`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
      addAuditLog(
        nextStatus === 'active' ? 'Account Activated' : nextStatus === 'suspended' ? 'Account Suspended' : 'Account Deactivated',
        `${targetUser?.name || 'User'} (${targetUser?.identifier || id.slice(0, 8)})`,
        `Administrator switched account status to ${nextStatus}.`,
        nextStatus === 'active' ? 'success' : 'warning'
      );
      return;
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
        prev.map((ct) => (ct.email === email ? { ...ct, status: nextStatus === 'active' ? 'active' : 'inactive' } : ct))
      );
      setSubjectTeachers((prev) =>
        prev.map((st) => (st.email === email ? { ...st, status: nextStatus === 'active' ? 'active' : 'inactive' } : st))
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
  };

  const changeUserRole = async (id: string, newRole: UserRole) => {
    if (isSupabaseConfigured) {
      const dbRole = frontendRoleToDb(newRole);
      const { error } = await adminUpdateUserRole(id, dbRole);
      if (error) {
        showToast(`Failed to update role in Supabase: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Role updated to ${newRole.replace('_', ' ').toUpperCase()} in Supabase`, 'success');
      addAuditLog('User Role Changed', `User ID: ${id.slice(0, 8)}`, `Role modified to ${newRole}.`, 'info');
      return;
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
  };

  const createClassTeacherAccount = async (data: {
    name: string;
    email: string;
    identifier: string;
    phone?: string;
    department: string;
    status: 'active' | 'inactive';
    assignedClassId?: string;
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
      collegeName: colleges.find((c) => c.id === selectedCollegeId)?.name || 'RV College of Engineering',
      department: data.department || 'Computer Science & Engineering',
      assignedClass: assignedClassObj ? assignedClassObj.name : 'Unassigned',
      assignedClassId: data.assignedClassId || '',
      totalStudents: assignedClassObj ? assignedClassObj.totalStudents : 0,
      status: data.status,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'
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

  const promoteTeacherToClassTeacher = async (teacherId: string, assignedClassId?: string) => {
    const teacher = subjectTeachers.find((t) => t.id === teacherId) || userAccounts.find((u) => u.id === teacherId);
    if (!teacher) return;

    if (isSupabaseConfigured) {
      const { error: roleErr } = await adminUpdateUserRole(teacherId, 'class_teacher');
      if (roleErr) {
        showToast(`Failed to update role in Supabase: ${roleErr}`, 'error');
        return;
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
      return;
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
  };

  const assignClassTeacherToClass = async (classTeacherId: string, classId: string) => {
    const ct = classTeachers.find((c) => c.id === classTeacherId);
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

    setClassTeachers((prev) =>
      prev.map((item) =>
        item.id === classTeacherId
          ? { ...item, assignedClass: cls.name, assignedClassId: cls.id, totalStudents: cls.totalStudents }
          : item
      )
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
      prev.map((u) =>
        u.email === ct.email
          ? { ...u, assignedClass: cls.name, assignedClassId: cls.id }
          : u
      )
    );

    showToast(`Assigned ${ct.name} to ${cls.name}`, 'success');
    addAuditLog('Classroom Assigned', `${cls.name}`, `Assigned ${ct.name} as official Class Teacher.`, 'success');
  };

  const removeClassTeacherAssignment = async (classTeacherId: string) => {
    const ct = classTeachers.find((c) => c.id === classTeacherId);
    if (!ct) return;

    const oldClassName = ct.assignedClass;

    if (isSupabaseConfigured && ct.assignedClassId) {
      const { error } = await supabaseRemoveClassTeacherAssignment(ct.assignedClassId, classTeacherId);
      if (error) {
        showToast(`Failed to remove assignment: ${error}`, 'error');
        return;
      }
      await refreshData();
      showToast(`Removed classroom assignment from ${ct.name} in Supabase`, 'warning');
      addAuditLog('Classroom Unassigned', `${oldClassName}`, `Removed Class Teacher assignment for ${ct.name}.`, 'warning');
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
        c.classTeacherId === ct.id
          ? { ...c, classTeacherId: '', classTeacherName: 'Unassigned' }
          : c
      )
    );

    setUserAccounts((prev) =>
      prev.map((u) =>
        u.email === ct.email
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
        correctionRequests,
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
        resolveCorrectionRequest,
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
        createClassroom,
        createSubject,
        adminAssignSubjectTeacher: handleAdminAssignSubjectTeacher,
        adminRemoveSubjectTeacher: handleAdminRemoveSubjectTeacher,
        subjectConfigs,
        assessmentHistory,
        getSubjectConfig,
        updateSubjectConfig,
        resetSubjectConfig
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
