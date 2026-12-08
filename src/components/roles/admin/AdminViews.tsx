import React, { useState, useEffect } from 'react';
import { AcademioSkeleton } from '../../common/AcademioSkeleton';
import {
  IconUsers as Users,
  IconUserCheck as UserCheck,
  IconSchool as GraduationCap,
  IconFolders as FolderTree,
  IconShield as Shield,
  IconAdjustments as Sliders,
  IconHistory as History,
  IconSettings as Settings,
  IconSearch as Search,
  IconFilter as Filter,
  IconPlus as Plus,
  IconCircleCheck as CheckCircle2,
  IconAlertTriangle as AlertTriangle,
  IconCircleX as XCircle,
  IconPencil as Edit2,
  IconPencil as Pencil,
  IconCheck as Check,
  IconX as X,
  IconPhone as Phone,
  IconMail as Mail,
  IconCalendar as Calendar,
  IconAlertCircle as AlertCircle,
  IconEye as Eye,
  IconArrowRight as ArrowRight,
  IconUserPlus as UserPlus,
  IconRefresh as RefreshCw,
  IconInfoCircle as Info,
  IconBook as BookOpen,
  IconChevronRight as ChevronRight,
  IconChevronLeft as ChevronLeft,
  IconChevronDown as ChevronDown,
  IconChevronsLeft as ChevronsLeft,
  IconChevronsRight as ChevronsRight,
  IconDownload as Download,
  IconShieldExclamation as ShieldAlert,
  IconClock as Clock,
  IconFileText as FileText,
  IconAward as Award,
  IconLogout as LogOut,
  IconTrash as Trash2,
  IconCopy as Copy,
  IconSparkles as Sparkles,
  IconStack2 as Layers,
  IconDeviceFloppy as Save,
  IconRotateClockwise as RotateCcw,
  IconBell as Bell,
  IconBuilding as Building2,
  IconShieldCheck as ShieldCheck,
} from '@tabler/icons-react';
import { useApp } from '../../../context/AppContext';
import { FilterToolbar } from '../../ui/FilterToolbar';
import { UserAvatar } from '../../ui/UserAvatar';
import { DepartmentSelectField } from '../../common/DepartmentSelectField';
import { DEFAULT_DEPARTMENT_CODES, getDepartmentShortCode } from '../../../constants/departments';
import { EditSubjectModal, DeleteSubjectModal, SubjectEditTarget } from '../../common/SubjectEditDeleteModals';
import { ChangePasswordCard } from '../../common/ChangePasswordCard';
import { AccountSessionCard } from '../../common/AccountSessionCard';
import { adminUpdateProfile, isSupabaseConfigured, validateProductionConfig } from '../../../lib/supabase';
import { UserAccount, UserRole, ClassTeacher, AuditLogItem, ClassroomSubjectAllocation, Subject, AcademicConfig, ClassSection } from '../../../types/academic';
import { AdminTeacherManagement } from './AdminTeacherManagement';
import { AdminStudentManagement } from './AdminStudentManagement';
import { AdminClassroomDetailReport } from './AdminClassroomDetailReport';
import { AnnouncementsView } from '../../announcements/AnnouncementsView';
import { TemporaryPasswordFields } from '../../common/TemporaryPasswordFields';
import { validateStrongPassword } from '../../../lib/supabase/auth';
import { ClassroomTimetableModal } from '../../common/ClassroomTimetableModal';

export const AdminViews: React.FC<{ onLogout?: () => void }> = ({ onLogout }) => {
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const {
    currentUser,
    currentPage,
    setCurrentPage,
    userAccounts,
    classTeachers,
    subjectTeachers,
    students,
    classes,
    subjects,
    allSubjectAllocations,
    teachingRequests,
    createClassroom,
    updateClassroom,
    createSubject,
    updateSubject,
    deleteSubject,
    adminAssignSubjectTeacher,
    adminRemoveSubjectTeacher,
    auditLogs,
    auditLogsTotalCount,
    isAuditLoading,
    fetchAuditLogs,
    currentRole,
    academicConfig,
    updateAcademicConfig,
    subjectConfigs,
    getSubjectConfig,
    updateSubjectConfig,
    resetSubjectConfig,
    addUserAccount,
    updateUserAccount,
    toggleUserStatus,
    changeUserRole,
    createClassTeacherAccount,
    promoteTeacherToClassTeacher,
    assignClassTeacherToClass,
    removeClassTeacherAssignment,
    toggleClassTeacherStatus,
    showToast,
    searchTerm,
    setSearchTerm,
    refreshData,
    refreshCurrentUserProfile,
    isLoadingData,
    timetables,
    assignments,
    upsertTimetableEntry,
    deleteTimetableEntry,
    promoteClassroomStudents,
    rolloverAcademicYear
  } = useApp();

  // --- Local Search & Filters ---
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<string>('all');
  const [userSortBy, setUserSortBy] = useState<'name_asc' | 'name_desc' | 'role' | 'status'>('name_asc');
  const [classTeacherFilter, setClassTeacherFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [auditSortOrder, setAuditSortOrder] = useState<'newest' | 'oldest'>('newest');

  // --- Audit Logs State (Phase 6) ---
  const [auditStatusFilter, setAuditStatusFilter] = useState<string>('all');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('all');
  const [auditPerformerFilter, setAuditPerformerFilter] = useState<string>('all');
  const [auditStartDate, setAuditStartDate] = useState<string>('');
  const [auditEndDate, setAuditEndDate] = useState<string>('');
  const [auditSearchQuery, setAuditSearchQuery] = useState<string>('');
  const [auditPage, setAuditPage] = useState<number>(1);
  const [auditPageSize, setAuditPageSize] = useState<number>(25);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [isRefreshingAudit, setIsRefreshingAudit] = useState<boolean>(false);
  const [inspectingAuditLog, setInspectingAuditLog] = useState<AuditLogItem | null>(null);
  const [liveAuditLogs, setLiveAuditLogs] = useState<AuditLogItem[]>(auditLogs);
  const [liveTotalCount, setLiveTotalCount] = useState<number>(auditLogsTotalCount || auditLogs.length);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);

  useEffect(() => {
    if (currentPage === 'role-access' || currentPage === 'system-overview') {
      setCurrentPage('dashboard');
    }
  }, [currentPage, setCurrentPage]);

  // --- Modals State ---
  // User Management Modals
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState<UserAccount | null>(null);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [statusConfirmUser, setStatusConfirmUser] = useState<UserAccount | null>(null);
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<'active' | 'suspended' | 'inactive'>('suspended');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState<boolean>(false);
  const [changingRoleUser, setChangingRoleUser] = useState<UserAccount | null>(null);
  const [isProvisioningUser, setIsProvisioningUser] = useState<boolean>(false);
  const [isProvisioningCT, setIsProvisioningCT] = useState<boolean>(false);

  // Class Teacher Modals
  const [isCreateCTModalOpen, setIsCreateCTModalOpen] = useState(false);
  const [isPromoteTeacherModalOpen, setIsPromoteTeacherModalOpen] = useState(false);
  const [isPromotingTeacher, setIsPromotingTeacher] = useState(false);
  const [assigningCT, setAssigningCT] = useState<ClassTeacher | null>(null);
  const [viewingCT, setViewingCT] = useState<ClassTeacher | null>(null);
  const [ctStatusConfirm, setCtStatusConfirm] = useState<ClassTeacher | null>(null);

  // Classes Overview Modal & 3-Level Drilldown
  const [inspectingClass, setInspectingClass] = useState<any | null>(null);
  const [detailClassroom, setDetailClassroom] = useState<ClassSection | null>(null);

  // Classes & Subjects Management States (Phase 4)
  const [classOverviewTab, setClassOverviewTab] = useState<'classes' | 'subjects'>('classes');
  const [classSearchQuery, setClassSearchQuery] = useState('');
  const [classSemesterFilter, setClassSemesterFilter] = useState('all');
  const [classDepartmentFilter, setClassDepartmentFilter] = useState('all');
  const [classSortBy, setClassSortBy] = useState<'name_asc' | 'name_desc' | 'semester_asc' | 'students_desc'>('name_asc');
  const [isCreateClassModalOpen, setIsCreateClassModalOpen] = useState(false);
  const [editingClassroom, setEditingClassroom] = useState<ClassSection | null>(null);
  const [isCreateSubjectModalOpen, setIsCreateSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectEditTarget | null>(null);
  const [deletingSubject, setDeletingSubject] = useState<SubjectEditTarget | null>(null);
  const [isSubjectActionLoading, setIsSubjectActionLoading] = useState(false);
  const [isClassActionLoading, setIsClassActionLoading] = useState(false);
  const [createdClassResult, setCreatedClassResult] = useState<{
    name: string;
    joinCode: string;
    semester: string;
    section: string;
  } | null>(null);

  const [isSemesterMenuOpen, setIsSemesterMenuOpen] = useState(false);

  // Classroom Creation Form
  const generateJoinCode = (dept: string, sem: string, sec: string) => {
    const prefix = getDepartmentShortCode(dept).slice(0, 3);
    const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
    return `${prefix}${sem}${sec}${suffix}`.replace(/[^0-9A-Z]/g, '').slice(0, 10);
  };

  const [newClassForm, setNewClassForm] = useState({
    name: 'CSE-1A',
    semester: '1',
    section: 'A',
    department: 'Computer Science & Engineering (CSE)',
    roomNumber: 'Room-A',
    academicYear: '2026-27',
    joinCode: '',
    classTeacherId: ''
  });

  // Subject Creation Form
  const [newSubjectForm, setNewSubjectForm] = useState({
    name: '',
    code: '',
    department: 'Computer Science & Engineering',
    semester: 1,
    credits: 4
  });

  // Phase 6: Academic Administration Modals & State
  const [isPromoteCohortModalOpen, setIsPromoteCohortModalOpen] = useState(false);
  const [promoteSourceClassId, setPromoteSourceClassId] = useState('');
  const [promoteTargetSemester, setPromoteTargetSemester] = useState<number>(2);
  const [promoteTargetClassId, setPromoteTargetClassId] = useState('');
  const [isPromotingCohort, setIsPromotingCohort] = useState(false);

  const [isRolloverModalOpen, setIsRolloverModalOpen] = useState(false);
  const [rolloverTargetYear, setRolloverTargetYear] = useState('2026-27');
  const [rolloverSemesterType, setRolloverSemesterType] = useState<'ODD' | 'EVEN'>('EVEN');
  const [isRollingOver, setIsRollingOver] = useState(false);

  const [inspectingTimetableClass, setInspectingTimetableClass] = useState<any | null>(null);
  const [timetableDayFilter, setTimetableDayFilter] = useState<'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'>('Monday');
  const [isAddingPeriodModalOpen, setIsAddingPeriodModalOpen] = useState(false);
  const [periodForm, setPeriodForm] = useState({
    dayOfWeek: 'Monday' as 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday',
    periodNumber: 1,
    subjectId: '',
    teacherId: '',
    startTime: '09:00',
    endTime: '10:00',
    roomNumber: 'L-201'
  });
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);

  // Subject Teacher Allotment / Reassignment in Inspect Modal
  const [isAllottingSubject, setIsAllottingSubject] = useState(false);
  const [allotSubjectForm, setAllotSubjectForm] = useState({
    subjectId: '',
    teacherId: ''
  });
  const [teacherRemoveConfirm, setTeacherRemoveConfirm] = useState<{
    classroomId: string;
    subjectId: string;
    teacherId: string;
    subjectName: string;
    teacherName: string;
  } | null>(null);
  const [reassigningSubject, setReassigningSubject] = useState<{
    classroomId: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    currentTeacherId?: string;
  } | null>(null);
  const [reassignTeacherId, setReassignTeacherId] = useState('');

  // Forms State
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    identifier: '',
    role: 'student' as UserRole,
    department: 'Computer Science & Engineering',
    status: 'active' as 'active' | 'inactive',
    phone: '+91 98765 00000',
    assignedClass: '',
    password: '',
    confirmPassword: ''
  });

  const [newCTForm, setNewCTForm] = useState({
    name: '',
    email: '',
    identifier: '',
    phone: '+91 98450 00000',
    department: 'Computer Science & Engineering',
    status: 'active' as 'active' | 'inactive',
    assignedClassId: '',
    password: '',
    confirmPassword: ''
  });

  const [promoteForm, setPromoteForm] = useState({
    teacherId: subjectTeachers[0]?.id || '',
    assignedClassId: ''
  });

  const [selectedClassIdToAssign, setSelectedClassIdToAssign] = useState<string>('');
  const [newSelectedRole, setNewSelectedRole] = useState<UserRole>('student');

  // Academic Config Form State
  const [configForm, setConfigForm] = useState<AcademicConfig>(academicConfig);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configValidationErrors, setConfigValidationErrors] = useState<string[]>([]);
  const [configSaveSuccess, setConfigSaveSuccess] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'policy' | 'subjects' | 'institution' | 'profile'>('policy');
  const [adminConfigClassId, setAdminConfigClassId] = useState<string>(() => classes[0]?.id || '');
  const [adminConfigSubjectCode, setAdminConfigSubjectCode] = useState<string>(() => subjects[0]?.code || '');
  const [isSavingSubjectCfg, setIsSavingSubjectCfg] = useState(false);
  const [adminSubjectConfigForm, setAdminSubjectConfigForm] = useState(() => {
    const firstCls = classes[0]?.id || '';
    const firstSub = subjects[0];
    return getSubjectConfig(firstSub?.code || '', firstCls || undefined, firstSub?.id);
  });

  useEffect(() => {
    if (!adminConfigClassId && classes[0]?.id) {
      setAdminConfigClassId(classes[0].id);
    }
  }, [classes, adminConfigClassId]);

  useEffect(() => {
    if (!adminConfigSubjectCode && subjects[0]?.code) {
      setAdminConfigSubjectCode(subjects[0].code);
    }
  }, [subjects, adminConfigSubjectCode]);

  useEffect(() => {
    if (!adminConfigSubjectCode) return;
    const sub = subjects.find((s) => s.code === adminConfigSubjectCode);
    setAdminSubjectConfigForm(
      getSubjectConfig(adminConfigSubjectCode, adminConfigClassId || undefined, sub?.id)
    );
  }, [adminConfigClassId, adminConfigSubjectCode, subjects, subjectConfigs, getSubjectConfig]);
  const [newDepartmentInput, setNewDepartmentInput] = useState('');
  const [adminProfileForm, setAdminProfileForm] = useState({
    displayName: currentUser?.profile?.display_name || currentUser?.name || '',
    department: currentUser?.profile?.department || currentUser?.department || 'Computer Science & Engineering (CSE)',
    phone: currentUser?.profile?.phone || '',
  });
  const [isSavingAdminProfile, setIsSavingAdminProfile] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setAdminProfileForm({
        displayName: currentUser.profile?.display_name || currentUser.name || '',
        department: currentUser.profile?.department || currentUser.department || 'Computer Science & Engineering (CSE)',
        phone: currentUser.profile?.phone || '',
      });
    }
  }, [currentUser]);

  // Sync config form whenever academicConfig updates
  useEffect(() => {
    if (academicConfig) {
      setConfigForm(academicConfig);
    }
  }, [academicConfig]);

  const handleSaveAcademicConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigValidationErrors([]);
    setConfigSaveSuccess(false);

    // 1. Role verification check
    if (currentUser?.role && currentUser.role !== 'admin') {
      setConfigValidationErrors(['Access denied: Only active administrators can modify institutional academic configurations.']);
      return;
    }

    // 2. Client validation
    const errors: string[] = [];
    const crit = Number(configForm.attendanceCriticalPercent);
    const min = Number(configForm.minAttendancePercent);
    const warn = Number(configForm.attendanceWarningPercent);
    const ia = Number(configForm.iaWarningThresholdPercent);

    if (isNaN(crit) || crit < 0 || crit > 100) {
      errors.push('Critical attendance threshold must be a valid percentage between 0% and 100%.');
    }
    if (isNaN(min) || min < 0 || min > 100) {
      errors.push('Minimum mandatory attendance threshold must be a valid percentage between 0% and 100%.');
    }
    if (isNaN(warn) || warn < 0 || warn > 100) {
      errors.push('Early warning attendance threshold must be a valid percentage between 0% and 100%.');
    }
    if (isNaN(ia) || ia < 0 || ia > 100) {
      errors.push('IA warning threshold must be a valid percentage between 0% and 100%.');
    }

    // Critical <= Minimum <= Warning
    if (!isNaN(crit) && !isNaN(min) && !isNaN(warn)) {
      if (crit > min || min > warn) {
        errors.push(`Hierarchy requirement violated: Critical (${crit}%) ≤ Minimum (${min}%) ≤ Warning (${warn}%). Critical threshold cannot exceed Minimum, and Minimum cannot exceed Warning.`);
      }
    }

    if (!configForm.academicYear || !configForm.academicYear.trim()) {
      errors.push('Academic year cannot be blank (e.g. "2025-26").');
    }

    if (configForm.semesterType !== 'Odd' && configForm.semesterType !== 'Even') {
      errors.push('Semester cycle must be either "Odd" or "Even".');
    }

    if (
      configForm.alertEvaluationFrequency !== 'Daily' &&
      configForm.alertEvaluationFrequency !== 'Weekly' &&
      configForm.alertEvaluationFrequency !== 'Realtime'
    ) {
      errors.push('Alert evaluation frequency must be "Daily", "Weekly", or "Realtime".');
    }

    if (errors.length > 0) {
      setConfigValidationErrors(errors);
      showToast('Please correct the validation errors in settings.', 'error');
      return;
    }

    setIsSavingConfig(true);
    try {
      const res = await updateAcademicConfig({
        ...configForm,
        minAttendancePercent: min,
        attendanceWarningPercent: warn,
        attendanceCriticalPercent: crit,
        iaWarningThresholdPercent: ia,
        academicYear: configForm.academicYear.trim(),
      });

      if (res && res.success) {
        setConfigSaveSuccess(true);
        setTimeout(() => setConfigSaveSuccess(false), 4000);
      } else if (res && res.error) {
        setConfigValidationErrors([res.error]);
      }
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleResetConfigForm = () => {
    setConfigForm(academicConfig);
    setConfigValidationErrors([]);
    setConfigSaveSuccess(false);
    showToast('Reset settings to current database values', 'info');
  };

  // Derived counts
  const totalUsers = userAccounts.length;
  const totalClassTeachers = classTeachers.length;
  const totalTeachers = subjectTeachers.length;
  const totalStudents = students.length;
  const totalClasses = classes.length;
  const inactiveUsersCount = userAccounts.filter((u) => u.status === 'inactive').length;
  const suspendedUsersCount = userAccounts.filter((u) => u.status === 'suspended').length;
  const flaggedUsersCount = inactiveUsersCount + suspendedUsersCount;
  const unassignedClassesCount = classes.filter(
    (c) => !c.classTeacherId || !c.classTeacherName || c.classTeacherName === 'Unassigned'
  ).length;
  const unassignedStudentsCount = students.filter(
    (s) => !s.classId || s.className === 'Unassigned'
  ).length;

  const studentsWithAtt = students.filter((s) => s.totalClassesHeld > 0);
  const overallAttendanceAvg =
    studentsWithAtt.length > 0
      ? Number(
        (
          studentsWithAtt.reduce((acc, s) => acc + s.overallAttendance, 0) /
          studentsWithAtt.length
        ).toFixed(1)
      )
      : null;
  const studentsBelow75Count = studentsWithAtt.filter(
    (s) => s.overallAttendance < academicConfig.minAttendancePercent
  ).length;
  const studentsBelow75Pct =
    studentsWithAtt.length > 0
      ? Math.round((studentsBelow75Count / studentsWithAtt.length) * 100)
      : 0;
  const studentsWithIACount = students.filter((s) => (s.totalIATestsTaken ?? 0) > 0).length;
  const iaCompletionPct =
    students.length > 0 ? Math.round((studentsWithIACount / students.length) * 100) : 0;
  const uniqueRolesCount = new Set(userAccounts.map((u) => u.role)).size;

  // Filtered Users
  const filteredUsers = userAccounts
    .filter((user) => {
      const matchesSearch =
        user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.identifier.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.department.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesRole = userRoleFilter === 'all' || user.role === userRoleFilter;
      const matchesStatus = userStatusFilter === 'all' || user.status === userStatusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    })
    .sort((a, b) => {
      if (userSortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (userSortBy === 'role') return a.role.localeCompare(b.role) || a.name.localeCompare(b.name);
      if (userSortBy === 'status') return a.status.localeCompare(b.status) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });

  // Filtered Class Teachers
  const filteredClassTeachers = classTeachers.filter((ct) => {
    const matchesSearch =
      ct.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ct.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (ct.assignedClass && ct.assignedClass.toLowerCase().includes(searchTerm.toLowerCase()));
    const isAssigned = ct.assignedClassId && ct.assignedClassId.length > 0 && ct.assignedClass !== 'Unassigned';
    const matchesFilter =
      classTeacherFilter === 'all' ||
      (classTeacherFilter === 'assigned' && isAssigned) ||
      (classTeacherFilter === 'unassigned' && !isAssigned);
    return matchesSearch && matchesFilter;
  });

  // --- Audit Logs Data & Live Handlers (Phase 6) ---
  const auditFetchCounterRef = React.useRef(0);

  // Sync initial auditLogs when loaded from AppContext
  useEffect(() => {
    if (auditLogs && auditLogs.length > 0 && liveAuditLogs.length === 0) {
      setLiveAuditLogs(auditLogs);
      setLiveTotalCount(auditLogsTotalCount || auditLogs.length);
    }
  }, [auditLogs, auditLogsTotalCount]);

  // Load audit logs on page / filter changes
  useEffect(() => {
    if (currentPage !== 'audit-logs') return;

    let isMounted = true;
    const requestId = ++auditFetchCounterRef.current;
    const timer = setTimeout(async () => {
      setAuditError(null);
      const res = await fetchAuditLogs({
        page: auditPage,
        pageSize: auditPageSize,
        action: auditActionFilter,
        performer: auditPerformerFilter,
        status: auditStatusFilter,
        startDate: auditStartDate || undefined,
        endDate: auditEndDate || undefined,
        search: auditSearchQuery,
      });

      if (!isMounted || requestId !== auditFetchCounterRef.current) return;

      if (!res.success) {
        if (res.error !== 'Stale audit request superseded') {
          setAuditError(res.error || 'Failed to load audit events');
        }
      } else if (res.data) {
        setLiveAuditLogs(res.data.rows);
        setLiveTotalCount(res.data.totalCount);
      }
    }, 200);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [
    currentPage,
    auditPage,
    auditPageSize,
    auditActionFilter,
    auditPerformerFilter,
    auditStatusFilter,
    auditStartDate,
    auditEndDate,
    auditSearchQuery,
    fetchAuditLogs,
  ]);

  const distinctActions = React.useMemo(() => {
    const defaultActions = [
      'Account Created',
      'Account Updated',
      'Account Activated',
      'Account Deactivated',
      'User Role Changed',
      'Classroom Assigned',
      'Classroom Unassigned',
      'Student Profile Updated',
      'Student Record Removed',
      'Institutional Policy Updated',
      'Administrative Notice',
    ];
    const logActions = (auditLogs || []).map((l) => l.action).filter(Boolean);
    return Array.from(new Set([...defaultActions, ...logActions]));
  }, [auditLogs]);

  const distinctPerformers = React.useMemo(() => {
    const list = (auditLogs || []).map((l) => l.performedBy).filter(Boolean);
    userAccounts.forEach((u) => {
      if (u.name) list.push(u.name);
    });
    return Array.from(new Set(list));
  }, [auditLogs, userAccounts]);

  const handleRefreshAuditLogs = async () => {
    setIsRefreshingAudit(true);
    setAuditError(null);
    const res = await fetchAuditLogs({
      page: auditPage,
      pageSize: auditPageSize,
      action: auditActionFilter,
      performer: auditPerformerFilter,
      status: auditStatusFilter,
      startDate: auditStartDate || undefined,
      endDate: auditEndDate || undefined,
      search: auditSearchQuery,
    });
    if (!res.success) {
      setAuditError(res.error || 'Failed to refresh audit trail.');
      showToast(`Audit refresh notice: ${res.error}`, 'error');
    } else if (res.data) {
      setLiveAuditLogs(res.data.rows);
      setLiveTotalCount(res.data.totalCount);
      showToast('Audit trail refreshed with latest records', 'success');
    }
    setIsRefreshingAudit(false);
  };

  const handleExportAuditLogs = () => {
    const logsToExport = liveAuditLogs;
    if (!logsToExport || logsToExport.length === 0) {
      showToast('No audit records to export for the current filter', 'warning');
      return;
    }
    const headers = ['Event ID', 'Timestamp', 'Performed By', 'Role', 'Action', 'Target Resource', 'Status', 'Details'];
    const rows = logsToExport.map((l) => [
      `"${l.id}"`,
      `"${l.timestamp}"`,
      `"${(l.performedBy || '').replace(/"/g, '""')}"`,
      `"${(l.performerRole || '').replace(/"/g, '""')}"`,
      `"${(l.action || '').replace(/"/g, '""')}"`,
      `"${(l.targetResource || '').replace(/"/g, '""')}"`,
      `"${l.status || ''}"`,
      `"${(l.details || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `academio_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${logsToExport.length} audit records to CSV`, 'success');
  };

  const handleResetAuditFilters = () => {
    setAuditSearchQuery('');
    setAuditStatusFilter('all');
    setAuditActionFilter('all');
    setAuditPerformerFilter('all');
    setAuditStartDate('');
    setAuditEndDate('');
    setAuditPage(1);
  };

  const handleCopyLogId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedLogId(id);
    showToast('Event UUID copied to clipboard', 'info');
    setTimeout(() => setCopiedLogId(null), 2000);
  };

  // Active faculty accounts eligible for assignments (includes dual-role Class Teachers)
  const activeSubjectTeachers = userAccounts.filter(
    (u) =>
      (u.role === 'teacher' || (u.role as string) === 'subject_teacher' || u.role === 'class_teacher') &&
      u.status === 'active'
  );

  const activeClassTeachers = userAccounts.filter(
    (u) => (u.role === 'class_teacher' || u.role === 'admin') && u.status === 'active'
  );

  // Filtered Classrooms
  const filteredClasses = classes
    .filter((cls) => {
      const q = classSearchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        cls.name.toLowerCase().includes(q) ||
        cls.section.toLowerCase().includes(q) ||
        cls.department.toLowerCase().includes(q) ||
        cls.classTeacherName.toLowerCase().includes(q);
      const matchesSem = classSemesterFilter === 'all' || String(cls.semester) === classSemesterFilter;
      const matchesDept =
        classDepartmentFilter === 'all' ||
        getDepartmentShortCode(cls.department) === getDepartmentShortCode(classDepartmentFilter);
      return matchesSearch && matchesSem && matchesDept;
    })
    .sort((a, b) => {
      if (classSortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (classSortBy === 'semester_asc') return a.semester - b.semester || a.name.localeCompare(b.name);
      if (classSortBy === 'students_desc') return (b.studentCount || 0) - (a.studentCount || 0);
      return a.name.localeCompare(b.name);
    });

  // Filtered Subjects
  const filteredSubjects = subjects
    .filter((s) => {
      const q = classSearchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q);
      const matchesDept =
        classDepartmentFilter === 'all' ||
        getDepartmentShortCode(s.department) === getDepartmentShortCode(classDepartmentFilter);
      return matchesSearch && matchesDept;
    })
    .sort((a, b) => {
      if (classSortBy === 'name_desc') return b.name.localeCompare(a.name);
      return a.code.localeCompare(b.code) || a.name.localeCompare(b.name);
    });

  // Classroom & Subject Handlers
  const availableRoomOptions = Array.from(
    new Set([
      ...classes.map((c) => c.roomNumber).filter((r): r is string => Boolean(r && r.trim())),
      'Room-A',
      'Room-B',
      'Room-C',
      'Room-D',
      'CS-301',
      'CS-302',
      'CS-303',
      'CS-304',
    ])
  );

  const openCreateClassroomModal = () => {
    const defaultDept = 'Computer Science & Engineering (CSE)';
    const defaultSem = '1';
    const defaultSec = 'A';
    const defaultName = `${getDepartmentShortCode(defaultDept)}-${defaultSem}${defaultSec}`;
    setEditingClassroom(null);
    setNewClassForm({
      name: defaultName,
      semester: defaultSem,
      section: defaultSec,
      department: defaultDept,
      roomNumber: availableRoomOptions[0] || 'Room-A',
      academicYear: academicConfig?.academicYear || '2026-27',
      joinCode: generateJoinCode(defaultDept, defaultSem, defaultSec),
      classTeacherId: activeClassTeachers[0]?.id || '',
    });
    setIsCreateClassModalOpen(true);
  };

  const openEditClassroomModal = (cls: ClassSection) => {
    const resolvedDept =
      cls.department && cls.department !== 'Department Unassigned'
        ? cls.department
        : 'Computer Science & Engineering (CSE)';
    const resolvedSem = String(cls.semester || 1);
    const resolvedSec = (cls.section || 'A').toUpperCase();
    setEditingClassroom(cls);
    setNewClassForm({
      name: cls.name || `${getDepartmentShortCode(resolvedDept)}-${resolvedSem}${resolvedSec}`,
      semester: resolvedSem,
      section: resolvedSec,
      department: resolvedDept,
      roomNumber: cls.roomNumber || `Room-${resolvedSec}`,
      academicYear: cls.academicYear || '2026-27',
      joinCode: '',
      classTeacherId: cls.classTeacherId || '',
    });
    setIsCreateClassModalOpen(true);
  };

  useEffect(() => {
    if (inspectingClass) {
      const latest = classes.find((c) => c.id === inspectingClass.id);
      if (latest) {
        setInspectingClass(latest);
      }
    }
  }, [classes]);

  const handleCreateClassroomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassForm.department.trim() || !newClassForm.semester.trim() || !newClassForm.section.trim() || !newClassForm.name.trim()) {
      showToast('Department, semester, and section are required.', 'error');
      return;
    }
    if (!newClassForm.classTeacherId) {
      showToast('Please select an appointed Class Teacher (Mentor).', 'error');
      return;
    }

    const rawJoinCode = newClassForm.joinCode.trim().toUpperCase();
    if (editingClassroom) {
      if (rawJoinCode && (rawJoinCode.length < 4 || rawJoinCode.length > 16 || !/^[0-9A-Z]{4,16}$/.test(rawJoinCode))) {
        showToast('Join code must be 4 to 16 alphanumeric characters (or leave blank to keep existing).', 'error');
        return;
      }

      setIsClassActionLoading(true);
      try {
        const res = await updateClassroom(editingClassroom.id, {
          name: newClassForm.name.trim(),
          semester: newClassForm.semester.trim(),
          section: newClassForm.section.trim().toUpperCase(),
          department: newClassForm.department.trim(),
          roomNumber: newClassForm.roomNumber.trim() || `Room-${newClassForm.section.trim().toUpperCase()}`,
          academicYear: newClassForm.academicYear.trim() || '2026-27',
          joinCode: rawJoinCode || undefined,
          classTeacherId: newClassForm.classTeacherId,
        });
        if (res.success) {
          setIsCreateClassModalOpen(false);
          setEditingClassroom(null);
        }
      } finally {
        setIsClassActionLoading(false);
      }
      return;
    }

    const effectiveJoinCode = (rawJoinCode || generateJoinCode(newClassForm.department, newClassForm.semester, newClassForm.section)).toUpperCase();
    if (effectiveJoinCode.length < 4 || effectiveJoinCode.length > 16 || !/^[0-9A-Z]{4,16}$/.test(effectiveJoinCode)) {
      showToast('Join code must be 4 to 16 alphanumeric characters.', 'error');
      return;
    }

    setIsClassActionLoading(true);
    try {
      const res = await createClassroom({
        name: newClassForm.name.trim(),
        semester: newClassForm.semester.trim(),
        section: newClassForm.section.trim().toUpperCase(),
        department: newClassForm.department.trim(),
        roomNumber: newClassForm.roomNumber.trim() || `Room-${newClassForm.section.trim().toUpperCase()}`,
        academicYear: newClassForm.academicYear.trim() || '2026-27',
        joinCode: effectiveJoinCode,
        classTeacherId: newClassForm.classTeacherId
      });

      if (res.success && res.data) {
        setIsCreateClassModalOpen(false);
        setCreatedClassResult({
          name: newClassForm.name.trim(),
          joinCode: res.data.join_code || effectiveJoinCode,
          semester: newClassForm.semester.trim(),
          section: newClassForm.section.trim().toUpperCase()
        });
      }
    } finally {
      setIsClassActionLoading(false);
    }
  };

  const handleCreateSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newSubjectForm.code.trim().toUpperCase();
    const name = newSubjectForm.name.trim();

    if (!code || !name) {
      showToast('Subject code and subject name are required.', 'error');
      return;
    }

    if (!/^[0-9A-Z\-]{2,20}$/.test(code)) {
      showToast('Subject code must be 2 to 20 uppercase alphanumeric characters or hyphens (e.g. BCS401).', 'error');
      return;
    }

    setIsClassActionLoading(true);
    try {
      const res = await createSubject({
        code,
        name,
        department: newSubjectForm.department.trim(),
        semester: Number(newSubjectForm.semester) || 1,
        credits: Number(newSubjectForm.credits) || 4
      });

      if (res.success) {
        setIsCreateSubjectModalOpen(false);
        setNewSubjectForm({
          name: '',
          code: '',
          department: 'Computer Science & Engineering',
          semester: 1,
          credits: 4
        });
      }
    } finally {
      setIsClassActionLoading(false);
    }
  };

  const handleAllotSubjectSubmit = async (classroomId: string) => {
    if (!allotSubjectForm.subjectId || !allotSubjectForm.teacherId) {
      showToast('Please select both a subject and an active teacher.', 'error');
      return;
    }

    const alreadyAllocated = allSubjectAllocations.some(
      (a) => a.classroomId === classroomId && a.subjectId === allotSubjectForm.subjectId
    );
    if (alreadyAllocated) {
      showToast('This subject is already allocated to this classroom. Use Reassign to change faculty.', 'warning');
      return;
    }

    const alreadyPending = teachingRequests.some(
      (r) => r.classroomId === classroomId && r.subjectId === allotSubjectForm.subjectId && r.status === 'pending'
    );
    if (alreadyPending) {
      showToast('A teaching request is already pending for this subject. Cancel or reassign it from the row below.', 'warning');
      return;
    }

    setIsClassActionLoading(true);
    try {
      const res = await adminAssignSubjectTeacher(
        classroomId,
        allotSubjectForm.subjectId,
        allotSubjectForm.teacherId
      );

      if (res.success) {
        setIsAllottingSubject(false);
        setAllotSubjectForm({ subjectId: '', teacherId: '' });
      }
    } finally {
      setIsClassActionLoading(false);
    }
  };

  const handleReassignTeacherSubmit = async () => {
    if (!reassigningSubject || !reassignTeacherId) {
      showToast('Please select an active teacher to assign.', 'error');
      return;
    }

    setIsClassActionLoading(true);
    try {
      const res = await adminAssignSubjectTeacher(
        reassigningSubject.classroomId,
        reassigningSubject.subjectId,
        reassignTeacherId
      );

      if (res.success) {
        setReassigningSubject(null);
        setReassignTeacherId('');
      }
    } finally {
      setIsClassActionLoading(false);
    }
  };

  const handleRemoveTeacherSubmit = async () => {
    if (!teacherRemoveConfirm) return;

    setIsClassActionLoading(true);
    try {
      const res = await adminRemoveSubjectTeacher(
        teacherRemoveConfirm.classroomId,
        teacherRemoveConfirm.subjectId,
        teacherRemoveConfirm.teacherId
      );

      if (res.success) {
        setTeacherRemoveConfirm(null);
      }
    } finally {
      setIsClassActionLoading(false);
    }
  };

  // Helper for role styling
  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">Admin</span>;
      case 'class_teacher':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">Class Teacher</span>;
      case 'teacher':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">Teacher</span>;
      case 'student':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">Student</span>;
    }
  };

  // Helper for status styling
  const getStatusBadge = (status: 'active' | 'suspended' | 'inactive') => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Active
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Suspended
          </span>
        );
      case 'inactive':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Inactive
          </span>
        );
    }
  };

  // =========================================================================
  // 1. DASHBOARD VIEW (Clean, High-Density Institutional ERP)
  // =========================================================================
  const renderDashboard = () => (
    <div className="space-y-4">
      {/* Visual Admin Header Banner */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="font-semibold text-slate-900">Admin Console</span>
            <span aria-hidden="true">·</span>
            <span>{currentUser?.profile?.college || 'Institutional Portal'}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <span className="size-1.5 rounded-full bg-emerald-500" /> Live
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">System Administration</h2>
          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{totalUsers} Active Accounts</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{auditLogs.length} audit events</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsAddUserModalOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus size={14} /> User
          </button>
          <button
            onClick={() => setCurrentPage('teacher-management')}
            className="bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors border border-slate-200 cursor-pointer"
          >
            <UserPlus size={14} className="text-slate-500" /> Teacher
          </button>
        </div>
      </div>

      {/* Compact Statistic Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div
          onClick={() => setCurrentPage('user-management')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium text-slate-600">Total Users</span>
            <Users size={15} className="text-slate-400" />
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">{totalUsers}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {totalUsers > 0 ? `${uniqueRolesCount} Role${uniqueRolesCount > 1 ? 's' : ''} Enrolled` : 'No Users Enrolled'}
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('teacher-management')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium text-slate-600">Class Teachers</span>
            <UserCheck size={15} className="text-slate-400" />
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">{totalClassTeachers}</div>
          <div className="text-[11px] text-blue-600 font-medium mt-0.5 tabular-nums">
            {classTeachers.filter((c) => c.assignedClassId).length} Assigned
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('teacher-management')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium text-slate-600">Subject Teachers</span>
            <BookOpen size={15} className="text-slate-400" />
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">{totalTeachers}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {subjectTeachers.filter((t) => t.status === 'active').length} Active Faculty
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('student-management')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium text-slate-600">Students</span>
            <GraduationCap size={15} className="text-slate-400" />
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">{totalStudents}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {totalStudents > 0 ? `${students.filter((s) => s.status === 'active').length} Active Enrolled` : 'Enrolled Students'}
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('classes-overview')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 col-span-2 sm:col-span-1 cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium text-slate-600">Classrooms</span>
            <FolderTree size={15} className="text-slate-400" />
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">{totalClasses}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">All Monitored</div>
        </div>
      </div>



      {/* Compact Action-Needed Chips + Account Status Alert */}
      {(unassignedClassesCount > 0 || unassignedStudentsCount > 0 || flaggedUsersCount > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {unassignedClassesCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setClassOverviewTab('classes');
                setCurrentPage('classes-overview');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition-colors"
            >
              <AlertTriangle size={13} className="text-amber-600 shrink-0" />
              <span>{unassignedClassesCount} Unassigned Classroom{unassignedClassesCount > 1 ? 's' : ''}</span>
              <ArrowRight size={12} />
            </button>
          )}
          {unassignedStudentsCount > 0 && (
            <button
              type="button"
              onClick={() => setCurrentPage('student-management')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 text-xs font-bold transition-colors"
            >
              <AlertCircle size={13} className="text-rose-600 shrink-0" />
              <span>{unassignedStudentsCount} Unassigned Student{unassignedStudentsCount > 1 ? 's' : ''}</span>
              <ArrowRight size={12} />
            </button>
          )}
          {flaggedUsersCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setUserStatusFilter(suspendedUsersCount > 0 ? 'suspended' : 'inactive');
                setCurrentPage('user-management');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold transition-colors"
            >
              <ShieldAlert size={13} className="text-slate-600 shrink-0" />
              <span>
                {flaggedUsersCount} {suspendedUsersCount > 0 ? 'Suspended/Inactive' : 'Inactive'} Account{flaggedUsersCount > 1 ? 's' : ''}
              </span>
              <ArrowRight size={12} />
            </button>
          )}
        </div>
      )}

      {/* Two-Column Grid: Recent Activity & Quick Navigation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Administrative Activity Feed */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <History size={15} className="text-blue-600" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">System Audit Stream</h3>
            </div>
            <button
              onClick={() => setCurrentPage('audit-logs')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              Full Log ({auditLogs.length}) <ChevronRight size={12} />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {auditLogs.length === 0 ? (
              <p className="py-4 w-full text-center text-xs text-slate-400">No recorded audit activity</p>
            ) : (
              auditLogs.slice(0, 4).map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setCurrentPage('audit-logs')}
                  title={`${log.action} · ${log.targetResource} — ${log.details}`}
                  className="w-full px-3 py-2 rounded-full border border-slate-200/80 bg-slate-50/70 hover:bg-slate-100 hover:border-slate-300 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`size-2 rounded-full shrink-0 ${
                        log.status === 'success'
                          ? 'bg-emerald-500'
                          : log.status === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-blue-500'
                      }`}
                    />
                    <span className="font-bold text-slate-900 shrink-0">{log.action}</span>
                    <span className="text-slate-400 shrink-0">·</span>
                    <span className="text-slate-600 font-mono text-[11px] truncate">{log.targetResource}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">{log.timestamp}</span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Quick Actions & Attendance/IA Snapshot */}
        <div className="space-y-4">
          {/* Quick Actions */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders size={14} className="text-slate-600" /> Quick Actions
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setClassOverviewTab('classes');
                  setCurrentPage('classes-overview');
                  openCreateClassroomModal();
                }}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <Plus size={14} className="text-blue-600 shrink-0" />
                <span className="truncate">New Classroom</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setClassOverviewTab('subjects');
                  setCurrentPage('classes-overview');
                  setIsCreateSubjectModalOpen(true);
                }}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <BookOpen size={14} className="text-emerald-600 shrink-0" />
                <span className="truncate">New Subject</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('announcements')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <Bell size={14} className="text-amber-600 shrink-0" />
                <span className="truncate">Announcement</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('audit-logs')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <History size={14} className="text-slate-600 shrink-0" />
                <span className="truncate">Audit Trail</span>
              </button>
            </div>
          </div>

          {/* Attendance & IA Snapshot */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Award size={14} className="text-blue-600" /> Attendance &amp; IA Snapshot
              </h3>
              <span className="text-[10px] font-mono text-slate-500">{students.length} students</span>
            </div>

            <div className="space-y-3 text-xs">
              {/* Overall Attendance */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Overall Attendance</span>
                  <span className="font-mono font-bold text-slate-900">
                    {overallAttendanceAvg !== null ? `${overallAttendanceAvg}%` : 'No data'}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${overallAttendanceAvg ?? 0}%` }}
                    className={`h-full rounded-full transition-all ${overallAttendanceAvg !== null && overallAttendanceAvg >= academicConfig.minAttendancePercent
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                      }`}
                  />
                </div>
              </div>

              {/* Students Below 75% */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Below 75% Attendance</span>
                  <span className="font-mono font-bold text-rose-700">
                    {studentsWithAtt.length > 0
                      ? `${studentsBelow75Count} (${studentsBelow75Pct}%)`
                      : 'No data'}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${studentsBelow75Pct}%` }}
                    className="h-full bg-rose-500 rounded-full transition-all"
                  />
                </div>
              </div>

              {/* IA Completion */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">IA Marks Recorded</span>
                  <span className="font-mono font-semibold text-blue-700">
                    {students.length > 0
                      ? `${studentsWithIACount}/${students.length} (${iaCompletionPct}%)`
                      : 'No data'}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${iaCompletionPct}%` }}
                    className="h-full bg-blue-600 rounded-full transition-all"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>


    </div>
  );

  // =========================================================================
  // 2. USER MANAGEMENT VIEW (Section 5)
  // =========================================================================
  const renderUserManagement = () => (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">User Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage accounts, configure user roles, activate or suspend access, and inspect profile information.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isSupabaseConfigured && (
            <button
              onClick={async () => {
                setIsManualRefreshing(true);
                try {
                  await refreshData();
                  showToast('Refreshed user accounts', 'success');
                } catch (err) {
                  showToast('Failed to refresh user accounts', 'error');
                } finally {
                  setIsManualRefreshing(false);
                }
              }}
              disabled={isManualRefreshing || isLoadingData}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh Users"
            >
              <RefreshCw size={14} className={isManualRefreshing || isLoadingData ? 'animate-spin text-blue-600' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
          <button
            onClick={() => setIsAddUserModalOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus size={14} /> Create User Account
          </button>
        </div>
      </div>

      {/* Unified Filter & Search Toolbar */}
      <FilterToolbar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search by name, email, or USN/ID..."
        inlineSearchOnDesktop
        filters={[
          {
            key: 'role',
            label: 'Role',
            value: userRoleFilter,
            onChange: setUserRoleFilter,
            options: [
              { value: 'all', label: `All Roles (${userAccounts.length})` },
              { value: 'admin', label: 'Administrator' },
              { value: 'class_teacher', label: 'Class Teacher' },
              { value: 'teacher', label: 'Subject Teacher' },
              { value: 'student', label: 'Student' },
            ],
          },
          {
            key: 'status',
            label: 'Status',
            value: userStatusFilter,
            onChange: setUserStatusFilter,
            options: [
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active Only' },
              { value: 'suspended', label: 'Suspended Only' },
              { value: 'inactive', label: 'Inactive Only' },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearchTerm('');
          setUserRoleFilter('all');
          setUserStatusFilter('all');
        }}
        sortOptions={[
          { value: 'name_asc', label: 'Name (A–Z)' },
          { value: 'name_desc', label: 'Name (Z–A)' },
          { value: 'role', label: 'Role' },
          { value: 'status', label: 'Status' },
        ]}
        sortValue={userSortBy}
        onSortChange={(val) => setUserSortBy(val as typeof userSortBy)}
        rightSlot={
          <span className="hidden lg:inline text-xs text-gray-500 font-medium whitespace-nowrap">
            <strong className="text-gray-900">{filteredUsers.length}</strong> of {userAccounts.length}
          </span>
        }
      />

      {/* User Table (Desktop) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">User</th>
                <th className="px-4 py-3.5">Identifier</th>
                <th className="px-4 py-3.5">Assigned Role</th>
                <th className="px-4 py-3.5">Department</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Last Activity</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-medium">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                    No user accounts match the current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={user.name} size="sm" />
                        <div>
                          <div className="font-bold text-gray-900">{user.name}</div>
                          <div className="text-[11px] text-gray-400">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] font-bold text-gray-700">
                      {user.identifier}
                    </td>
                    <td className="px-4 py-3.5">{getRoleBadge(user.role)}</td>
                    <td className="px-4 py-3.5 text-gray-600 truncate max-w-[140px]">{user.department}</td>
                    <td className="px-4 py-3.5">
                      {getStatusBadge(user.status)}
                    </td>
                    <td className="px-4 py-3.5 text-gray-500 text-[11px]">{user.lastLogin}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setViewingUser(user)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100"
                          title="View Profile Details"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => {
                            setChangingRoleUser(user);
                            setNewSelectedRole(user.role);
                          }}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 font-bold text-[11px]"
                          title="Change Role"
                        >
                          Role
                        </button>
                        {currentUser?.id === user.id ? (
                          <span
                            className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-slate-400 bg-slate-100 cursor-not-allowed select-none"
                            title="You cannot suspend your own admin account"
                          >
                            ( Admin )
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setStatusConfirmUser(user);
                              setStatusConfirmTarget(user.status === 'active' ? 'suspended' : 'active');
                            }}
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors ${user.status === 'active'
                                ? 'text-rose-700 hover:bg-rose-50'
                                : 'text-emerald-700 hover:bg-emerald-50'
                              }`}
                            title={user.status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
                          >
                            {user.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Card Layout (Mobile) */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredUsers.map((user) => (
          <div key={user.id} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UserAvatar name={user.name} size="md" />
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">{user.name}</h4>
                  <p className="text-[11px] text-gray-400">{user.email}</p>
                  <span className="font-mono text-[10px] text-gray-500 font-semibold">{user.identifier}</span>
                </div>
              </div>
              <div>{getRoleBadge(user.role)}</div>
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-100">
              {getStatusBadge(user.status)}
              <span className="text-gray-400 text-[10px]">{user.department}</span>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => setViewingUser(user)}
                className="flex-1 py-1.5 rounded-lg border border-gray-200 text-gray-700 font-bold text-xs hover:bg-gray-50 text-center"
              >
                Details
              </button>
              <button
                onClick={() => {
                  setChangingRoleUser(user);
                  setNewSelectedRole(user.role);
                }}
                className="flex-1 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs text-center"
              >
                Change Role
              </button>
              {currentUser?.id === user.id ? (
                <div className="flex-1 py-1.5 rounded-lg bg-slate-100 text-slate-400 font-bold text-xs text-center cursor-not-allowed select-none">
                  You (Admin)
                </div>
              ) : (
                <button
                  onClick={() => {
                    setStatusConfirmUser(user);
                    setStatusConfirmTarget(user.status === 'active' ? 'suspended' : 'active');
                  }}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-xs text-center transition-colors ${user.status === 'active'
                      ? 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                      : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                >
                  {user.status === 'active' ? 'Suspend' : 'Reactivate'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>


  );

  // =========================================================================
  // 3. CLASS TEACHER MANAGEMENT VIEW (Section 6)
  // =========================================================================
  const renderClassTeacherManagement = () => (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
            Class Teacher Management
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Appoint Class Teachers, assign or reassign classrooms, and oversee class leadership across departments.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsPromoteTeacherModalOpen(true)}
            className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-2xs"
          >
            <Award size={15} className="text-blue-600" /> Promote Teacher
          </button>
          <button
            onClick={() => setIsCreateCTModalOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus size={15} /> Create Class Teacher
          </button>
        </div>
      </div>

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Total Class Teachers</span>
            <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
              <Shield size={14} />
            </div>
          </div>
          <span className="text-xl sm:text-2xl font-black text-gray-900 block">{classTeachers.length}</span>
          <span className="text-[11px] text-gray-500">Authorized faculty</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Assigned</span>
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <UserCheck size={14} />
            </div>
          </div>
          <span className="text-xl sm:text-2xl font-black text-blue-600 block">
            {classTeachers.filter((ct) => ct.assignedClassId && ct.assignedClass !== 'Unassigned').length}
          </span>
          <span className="text-[11px] text-gray-500">Active class mentors</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Unassigned</span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <AlertCircle size={14} />
            </div>
          </div>
          <span className="text-xl sm:text-2xl font-black text-amber-600 block">
            {classTeachers.filter((ct) => !ct.assignedClassId || ct.assignedClass === 'Unassigned').length}
          </span>
          <span className="text-[11px] text-amber-700">Available to assign</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Monitored Students</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <GraduationCap size={14} />
            </div>
          </div>
          <span className="text-xl sm:text-2xl font-black text-emerald-600 block">
            {classTeachers.reduce((acc, ct) => acc + (ct.totalStudents || 0), 0)}
          </span>
          <span className="text-[11px] text-gray-500">Under appointed mentors</span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search Class Teachers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-black/10 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setClassTeacherFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${classTeacherFilter === 'all' ? 'bg-black text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
          >
            All ({classTeachers.length})
          </button>
          <button
            onClick={() => setClassTeacherFilter('assigned')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${classTeacherFilter === 'assigned'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
          >
            Assigned
          </button>
          <button
            onClick={() => setClassTeacherFilter('unassigned')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${classTeacherFilter === 'unassigned'
                ? 'bg-amber-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
          >
            Unassigned
          </button>
        </div>
      </div>

      {/* Class Teachers Cards Grid */}
      {filteredClassTeachers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-8 text-center text-gray-400">
          <UserCheck size={32} className="mx-auto mb-2 text-gray-300" />
          <p className="font-bold text-gray-700 text-sm">No Class Teachers Found</p>
          <p className="text-xs text-gray-400 mt-1">
            {classTeachers.length === 0
              ? 'No class teachers have been appointed or assigned yet.'
              : 'No class teachers match your search or filter criteria.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClassTeachers.map((ct) => {
            const isAssigned = ct.assignedClassId && ct.assignedClass !== 'Unassigned';
            return (
              <div
                key={ct.id}
                className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-gray-300 transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar name={ct.name} size="lg" variant="blue" />
                      <div>
                        <h4 className="font-black text-gray-900 text-sm leading-tight">{ct.name}</h4>
                        <p className="text-[11px] text-gray-400 mt-0.5">{ct.email}</p>
                        <span className="text-[10px] text-gray-500 font-semibold">{ct.phone}</span>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${ct.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}
                    >
                      {ct.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {/* Classroom Assignment Status Box */}
                  <div
                    className={`p-3 rounded-xl border text-xs ${isAssigned
                        ? 'bg-blue-50/70 border-blue-200/80 text-blue-950'
                        : 'bg-amber-50/80 border-amber-200/80 text-amber-950'
                      }`}
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 mb-0.5">
                      Classroom Assignment
                    </div>
                    <div className="flex items-center justify-between font-bold">
                      <span className="truncate">{ct.assignedClass}</span>
                      {isAssigned && (
                        <span className="text-[10px] font-bold bg-white text-blue-700 px-2 py-0.5 rounded-full shadow-2xs border border-blue-200">
                          {ct.totalStudents} Students
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setAssigningCT(ct);
                        setSelectedClassIdToAssign(ct.assignedClassId || '');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] transition-colors cursor-pointer"
                    >
                      {isAssigned ? 'Reassign' : 'Assign Class'}
                    </button>
                    {isAssigned && (
                      <button
                        onClick={() => removeClassTeacherAssignment(ct.id)}
                        className="px-2 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 font-semibold text-[11px]"
                        title="Remove classroom assignment"
                      >
                        Unassign
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setViewingCT(ct)}
                      className="p-1.5 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100"
                      title="View Details"
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      onClick={() => setCtStatusConfirm(ct)}
                      className={`text-[10.5px] font-bold px-2 py-1 rounded-lg ${ct.status === 'active'
                          ? 'text-amber-700 hover:bg-amber-50'
                          : 'text-emerald-700 hover:bg-emerald-50'
                        }`}
                    >
                      {ct.status === 'active' ? 'Suspend' : 'Activate'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // =========================================================================
  // 4. CLASSES & CURRICULUM DIRECTORY (Section 7 - Administrator Control)
  // =========================================================================
  const renderClassesOverview = () => {
    if (detailClassroom) {
      const latestClassroom = classes.find((c) => c.id === detailClassroom.id) || detailClassroom;
      return (
        <AdminClassroomDetailReport
          classroom={latestClassroom}
          students={students}
          allocations={allSubjectAllocations}
          timetables={timetables}
          userAccounts={userAccounts}
          demoAssignments={assignments}
          onBackToClasses={() => setDetailClassroom(null)}
          onOpenInspectAllot={(cls) => {
            setInspectingClass(cls);
            setIsAllottingSubject(false);
          }}
          onOpenEditClassroom={(cls) => openEditClassroomModal(cls)}
        />
      );
    }

    return (
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Classes &amp; Curriculum Directory</h2>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              onClick={async () => {
                setIsManualRefreshing(true);
                try {
                  await refreshData();
                  showToast('Classes & subjects refreshed', 'info');
                } finally {
                  setIsManualRefreshing(false);
                }
              }}
              disabled={isLoadingData || isManualRefreshing}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh database records"
            >
              <RefreshCw size={14} className={isLoadingData || isManualRefreshing ? 'animate-spin text-blue-600' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              onClick={() => setIsCreateSubjectModalOpen(true)}
              className="border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 rounded-lg font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <BookOpen size={14} className="text-slate-500" /> New Subject
            </button>
            <button
              onClick={openCreateClassroomModal}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={14} /> New Classroom
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSemesterMenuOpen((prev) => !prev)}
                className="border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 rounded-lg font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <GraduationCap size={14} className="text-blue-600" />
                <span>Semester / Rollover</span>
                <ChevronDown size={14} className="text-slate-400" />
              </button>
              {isSemesterMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSemesterMenuOpen(false);
                      setIsPromoteCohortModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50 hover:text-blue-700 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <GraduationCap size={14} className="text-blue-600" />
                    <span>Promote Semester</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSemesterMenuOpen(false);
                      setIsRolloverModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-800 hover:bg-amber-50 hover:text-amber-900 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <RotateCcw size={14} className="text-amber-600" />
                    <span>Year Rollover</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>



        {/* Tabs & Unified Filter Toolbar */}
        <FilterToolbar
          tabs={[
            { key: 'classes', label: 'Classrooms', count: classes.length, icon: <Layers size={13} /> },
            { key: 'subjects', label: 'Subjects Catalog', count: subjects.length, icon: <BookOpen size={13} /> },
          ]}
          activeTab={classOverviewTab}
          onTabChange={(k) => setClassOverviewTab(k as 'classes' | 'subjects')}
          searchValue={classSearchQuery}
          onSearchChange={setClassSearchQuery}
          searchPlaceholder={classOverviewTab === 'classes' ? 'Search sections, rooms, mentors...' : 'Search subjects, codes...'}
          inlineSearchOnDesktop
          filters={[
            {
              key: 'department',
              label: 'Department',
              value: classDepartmentFilter,
              onChange: setClassDepartmentFilter,
              options: [
                { value: 'all', label: 'All Departments' },
                ...(academicConfig.departments && academicConfig.departments.length > 0
                  ? academicConfig.departments
                  : DEFAULT_DEPARTMENT_CODES
                ).map((d) => ({ value: d, label: d })),
              ],
            },
            ...(classOverviewTab === 'classes'
              ? [
                {
                  key: 'semester',
                  label: 'Semester',
                  value: classSemesterFilter,
                  onChange: setClassSemesterFilter,
                  options: [
                    { value: 'all', label: 'All Semesters' },
                    ...[1, 2, 3, 4, 5, 6, 7, 8].map((s) => ({
                      value: String(s),
                      label: `Semester ${s}`,
                    })),
                  ],
                },
              ]
              : []),
          ]}
          onResetFilters={() => {
            setClassSearchQuery('');
            setClassSemesterFilter('all');
            setClassDepartmentFilter('all');
          }}
          sortOptions={
            classOverviewTab === 'classes'
              ? [
                { value: 'name_asc', label: 'Section (A–Z)' },
                { value: 'name_desc', label: 'Section (Z–A)' },
                { value: 'semester_asc', label: 'Semester (1–8)' },
                { value: 'students_desc', label: 'Students (High–Low)' },
              ]
              : [
                { value: 'name_asc', label: 'Subject Code (A–Z)' },
                { value: 'name_desc', label: 'Subject Name (Z–A)' },
              ]
          }
          sortValue={classSortBy}
          onSortChange={(val) => setClassSortBy(val as typeof classSortBy)}
        />



        {/* Tab: Classrooms */}
        {classOverviewTab === 'classes' && (
          <div className="space-y-4">
            {filteredClasses.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200/80 p-8 text-center text-gray-400">
                <FolderTree size={32} className="mx-auto mb-2 text-gray-300" />
                <p className="font-bold text-gray-700 text-sm">No Classrooms Match Filter</p>
                <p className="text-xs text-gray-400 mt-1">
                  {classes.length === 0 ? 'No institutional classrooms registered in database.' : 'Try adjusting your search query or semester filter.'}
                </p>
                <button
                  onClick={openCreateClassroomModal}
                  className="mt-4 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={13} /> Create Classroom
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredClasses.map((cls) => {
                  const hasCT = cls.classTeacherId && cls.classTeacherName && cls.classTeacherName !== 'Unassigned';
                  const sectionAllotments = allSubjectAllocations.filter((a) => a.classroomId === cls.id);
                  const mentorInList = activeClassTeachers.some((ct) => ct.id === cls.classTeacherId);
                  return (
                    <div
                      key={cls.id}
                      className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-gray-300 transition-all"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <button
                            type="button"
                            onClick={() => setDetailClassroom(cls)}
                            className="text-left group cursor-pointer min-w-0"
                          >
                            <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                              Semester {cls.semester} • {cls.department}
                            </span>
                            <h4 className="text-base font-black text-gray-900 mt-0.5 group-hover:text-blue-700 transition-colors flex items-center gap-1">
                              <span>{cls.name}</span>
                              <ChevronRight size={14} className="text-gray-400 group-hover:text-blue-600 shrink-0" />
                            </h4>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-full">
                              In Session
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditClassroomModal(cls)}
                              title={`Edit ${cls.name}`}
                              aria-label={`Edit ${cls.name}`}
                              className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                            >
                              <Pencil size={12} />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 space-y-2 text-xs">
                          {/* Inline Class Teacher (Mentor) Assignment */}
                          <div className="px-2.5 py-2 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-gray-500 uppercase flex items-center gap-1 shrink-0">
                              <UserCheck size={12} className={hasCT ? 'text-blue-600' : 'text-amber-500'} />
                              Mentor
                            </span>
                            <select
                              value={cls.classTeacherId || ''}
                              onChange={async (e) => {
                                const nextTeacherId = e.target.value;
                                if (nextTeacherId) {
                                  await assignClassTeacherToClass(nextTeacherId, cls.id);
                                } else if (cls.classTeacherId) {
                                  await removeClassTeacherAssignment(cls.classTeacherId, cls.id);
                                }
                              }}
                              aria-label={`Assign Class Teacher for ${cls.name}`}
                              className="min-w-0 flex-1 px-2 py-1 rounded-lg border border-gray-200 bg-white text-slate-900 text-xs font-bold focus:outline-hidden focus:border-black"
                            >
                              <option value="">Unassigned</option>
                              {!mentorInList && hasCT && (
                                <option value={cls.classTeacherId}>{cls.classTeacherName}</option>
                              )}
                              {activeClassTeachers.map((ct) => (
                                <option key={ct.id} value={ct.id}>
                                  {ct.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Stats summary: Students, Room, Allotted Courses */}
                          <div className="grid grid-cols-3 gap-2 text-center pt-1">
                            <button
                              type="button"
                              onClick={() => setDetailClassroom(cls)}
                              className="p-2 rounded-xl bg-gray-50 hover:bg-blue-50/70 border border-gray-100 hover:border-blue-200 transition-colors cursor-pointer"
                              title={`View ${cls.name} students & academic reports`}
                            >
                              <div className="text-sm font-black text-gray-900">{cls.totalStudents}</div>
                              <div className="text-[9px] font-bold text-gray-400 uppercase">Students</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInspectingTimetableClass(cls);
                                setTimetableDayFilter('Monday');
                              }}
                              className="p-2 rounded-xl bg-gray-50 hover:bg-indigo-50/70 border border-gray-100 hover:border-indigo-200 transition-colors cursor-pointer"
                              title={`Open ${cls.name} timetable`}
                            >
                              <div className="text-sm font-black text-gray-900">{cls.roomNumber || 'TBD'}</div>
                              <div className="text-[9px] font-bold text-gray-400 uppercase">Room</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInspectingClass(cls);
                                setIsAllottingSubject(true);
                              }}
                              className="p-2 rounded-xl bg-blue-50/50 hover:bg-blue-100/70 border border-blue-100 hover:border-blue-300 transition-colors cursor-pointer"
                              title={`Open ${cls.name} subject allotments`}
                            >
                              <div className="text-sm font-black text-blue-700">{sectionAllotments.length}</div>
                              <div className="text-[9px] font-bold text-blue-600 uppercase">Courses</div>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                        <span className="text-[11px] text-gray-500 font-semibold">AY {cls.academicYear}</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setInspectingTimetableClass(cls);
                              setTimetableDayFilter('Monday');
                            }}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-2 py-1 rounded-lg flex items-center gap-1 transition-colors"
                          >
                            <Calendar size={13} />
                            <span>Timetable</span>
                          </button>
                          <button
                            onClick={() => {
                              setInspectingClass(cls);
                              setIsAllottingSubject(false);
                            }}
                            className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1"
                          >
                            <span>Inspect & Allot</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab: Subjects Catalog */}
        {classOverviewTab === 'subjects' && (
          <div className="space-y-4">
            {filteredSubjects.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200/80 p-8 text-center text-gray-400">
                <BookOpen size={32} className="mx-auto mb-2 text-gray-300" />
                <p className="font-bold text-gray-700 text-sm">No Subjects Registered</p>
                <p className="text-xs text-gray-400 mt-1">
                  {subjects.length === 0 ? 'No curriculum subjects found in database.' : 'No subjects matched your search.'}
                </p>
                <button
                  onClick={() => setIsCreateSubjectModalOpen(true)}
                  className="mt-4 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={13} /> Add Subject
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredSubjects.map((sub) => {
                  const allocationsForSub = allSubjectAllocations.filter((a) => a.subjectId === sub.id);
                  const groupedSectionsMap = new Map<
                    string,
                    { classroomId: string; classroomName: string; teacherNames: string[] }
                  >();
                  allocationsForSub.forEach((a) => {
                    const key = a.classroomId || a.classroomName;
                    const existing = groupedSectionsMap.get(key);
                    if (existing) {
                      if (a.teacherName && !existing.teacherNames.includes(a.teacherName)) {
                        existing.teacherNames.push(a.teacherName);
                      }
                    } else {
                      groupedSectionsMap.set(key, {
                        classroomId: a.classroomId,
                        classroomName: a.classroomName,
                        teacherNames: a.teacherName ? [a.teacherName] : [],
                      });
                    }
                  });
                  const groupedSections = Array.from(groupedSectionsMap.values());
                  const sectionCount = groupedSections.length;

                  return (
                    <div
                      key={sub.id}
                      className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-gray-300 transition-all"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="font-mono text-xs font-black bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
                            {sub.code}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            {sub.type}{sub.credits ? ` • ${sub.credits} Cr` : ''}
                          </span>
                        </div>
                        <h4 className="text-base font-black text-gray-900 mt-1">{sub.name}</h4>

                        <div className="mt-3 p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                          <div className="flex items-center justify-between text-gray-500 mb-1">
                            <span className="text-[10px] font-bold uppercase text-gray-400">Class Allotments</span>
                            <span className="font-bold text-gray-900">
                              {sectionCount} {sectionCount === 1 ? 'section' : 'sections'}
                            </span>
                          </div>
                          {sectionCount > 0 ? (
                            <div className="space-y-1.5 mt-1.5">
                              {groupedSections.slice(0, 3).map((sec) => (
                                <div key={sec.classroomId || sec.classroomName} className="text-[11px] flex items-start justify-between gap-2 text-gray-700">
                                  <span className="font-semibold shrink-0">{sec.classroomName}</span>
                                  <span className="text-gray-500 text-right break-words">
                                    {sec.teacherNames.join(', ') || 'Assigned'}
                                  </span>
                                </div>
                              ))}
                              {sectionCount > 3 && (
                                <p className="text-[10px] text-gray-400 italic">
                                  +{sectionCount - 3} more {sectionCount - 3 === 1 ? 'section' : 'sections'}
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="text-[11px] text-gray-400 italic">Not currently allotted to any section.</p>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingSubject({ id: sub.id, code: sub.code, name: sub.name })}
                            title="Edit Subject"
                            className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:text-black hover:bg-gray-50 transition-colors"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSubject({ id: sub.id, code: sub.code, name: sub.name })}
                            title="Delete Subject"
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <button
                          onClick={() => {
                            if (classes.length > 0) {
                              setInspectingClass(classes[0]);
                              setIsAllottingSubject(true);
                              setAllotSubjectForm({ subjectId: sub.id, teacherId: '' });
                            } else {
                              showToast('Please create a classroom first before allotting courses.', 'warning');
                            }
                          }}
                          className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1"
                        >
                          <span>Allot to Section</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // 7. AUDIT LOGS VIEW (Section 9)
  // =========================================================================
  const renderAuditLogs = () => {
    const isLiveAdmin = isSupabaseConfigured
      ? currentUser?.profile?.role === 'admin' && currentUser?.profile?.status === 'active'
      : currentRole === 'admin';

    if (!isLiveAdmin) {
      return (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-8 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-100">
            <ShieldAlert size={28} />
          </div>
          <h3 className="text-base font-black text-gray-900 tracking-tight">Access Restricted</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto mt-1 leading-relaxed">
            The institutional audit trail is cryptographically protected and strictly accessible only to active administrators. Your account permissions do not permit viewing historical audit records.
          </p>
        </div>
      );
    }

    const totalPages = Math.max(1, Math.ceil(liveTotalCount / auditPageSize));
    const fromRecord = liveTotalCount === 0 ? 0 : (auditPage - 1) * auditPageSize + 1;
    const toRecord = Math.min(auditPage * auditPageSize, liveTotalCount);
    const hasActiveFilters =
      auditSearchQuery.trim() !== '' ||
      auditStatusFilter !== 'all' ||
      auditActionFilter !== 'all' ||
      auditPerformerFilter !== 'all' ||
      auditStartDate !== '' ||
      auditEndDate !== '';

    // Quick stats on the current page records
    const successCount = liveAuditLogs.filter((l) => l.status === 'success').length;
    const warningCount = liveAuditLogs.filter((l) => l.status === 'warning').length;
    const infoCount = liveAuditLogs.filter((l) => l.status === 'info' || l.status === 'error').length;

    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Institutional Audit Logs</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Cryptographically authenticated, append-only record of administrative operations, policy changes, and account lifecycles.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleRefreshAuditLogs}
              disabled={isRefreshingAudit || isAuditLoading}
              className="px-3.5 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-xs"
              title="Fetch latest audit events from database"
            >
              <RefreshCw size={13} className={isRefreshingAudit || isAuditLoading ? 'animate-spin' : ''} />
              <span>{isRefreshingAudit || isAuditLoading ? 'Refreshing...' : 'Refresh Logs'}</span>
            </button>
            <button
              onClick={handleExportAuditLogs}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Download currently filtered audit trail as CSV"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Audit Metrics Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider block">Total Logged</span>
            <div className="text-lg font-black text-gray-900 mt-0.5">{liveTotalCount}</div>
            <span className="text-[10.5px] text-gray-500 mt-0.5 block">Historical events</span>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-emerald-600 tracking-wider block">Successful</span>
            <div className="text-lg font-black text-emerald-700 mt-0.5">{successCount}</div>
            <span className="text-[10.5px] text-gray-500 mt-0.5 block">On this page</span>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-amber-600 tracking-wider block">Security Warnings</span>
            <div className="text-lg font-black text-amber-700 mt-0.5">{warningCount}</div>
            <span className="text-[10.5px] text-gray-500 mt-0.5 block">On this page</span>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-blue-600 tracking-wider block">Policy & Updates</span>
            <div className="text-lg font-black text-blue-700 mt-0.5">{infoCount}</div>
            <span className="text-[10.5px] text-gray-500 mt-0.5 block">On this page</span>
          </div>
        </div>

        {/* Audit Notice */}
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 flex items-start gap-3">
          <Info size={18} className="text-gray-600 shrink-0 mt-0.5" />
          <div className="text-xs text-gray-700">
            <span className="font-bold text-gray-900 uppercase tracking-wide text-[10.5px] block">
              {isSupabaseConfigured ? 'Institutional Tamper-Proof Audit Record' : 'Demonstration Audit Record'}
            </span>
            <p className="mt-0.5 text-[11px] text-gray-600 leading-relaxed">
              {isSupabaseConfigured
                ? 'Administrative actions are cryptographically authenticated and persisted in public.audit_logs with append-only RLS security. Client modification is disabled; performer attribution is verified by database triggers.'
                : 'Administrative events are tracked in local session memory for this academic demonstration. No passwords, tokens, or private credentials are ever recorded or exposed.'}
            </p>
          </div>
        </div>

        {/* Unified Filter & Search Toolbar */}
        <FilterToolbar
          searchValue={auditSearchQuery}
          onSearchChange={(val) => {
            setAuditSearchQuery(val);
            setAuditPage(1);
          }}
          searchPlaceholder="Search event, user, target, or details..."
          inlineSearchOnDesktop
          filters={[
            {
              key: 'action',
              label: 'Action',
              value: auditActionFilter,
              onChange: (val) => {
                setAuditActionFilter(val);
                setAuditPage(1);
              },
              options: [
                { value: 'all', label: 'All Actions' },
                ...distinctActions.map((action) => ({ value: action, label: action })),
              ],
            },
            {
              key: 'performer',
              label: 'Performer',
              value: auditPerformerFilter,
              onChange: (val) => {
                setAuditPerformerFilter(val);
                setAuditPage(1);
              },
              options: [
                { value: 'all', label: 'All Performers' },
                ...distinctPerformers.map((perf) => ({ value: perf, label: perf })),
              ],
            },
            {
              key: 'status',
              label: 'Status',
              value: auditStatusFilter,
              onChange: (val) => {
                setAuditStatusFilter(val);
                setAuditPage(1);
              },
              options: [
                { value: 'all', label: 'All Statuses' },
                { value: 'success', label: 'Success Events' },
                { value: 'warning', label: 'Warning Events' },
                { value: 'info', label: 'Info / Updates' },
                { value: 'error', label: 'Error Events' },
              ],
            },
            {
              key: 'startDate',
              label: 'From Date',
              type: 'date',
              value: auditStartDate,
              defaultValue: '',
              onChange: (val) => {
                setAuditStartDate(val);
                setAuditPage(1);
              },
            },
            {
              key: 'endDate',
              label: 'To Date',
              type: 'date',
              value: auditEndDate,
              defaultValue: '',
              onChange: (val) => {
                setAuditEndDate(val);
                setAuditPage(1);
              },
            },
          ]}
          onResetFilters={handleResetAuditFilters}
          sortOptions={[
            { value: 'newest', label: 'Newest First' },
            { value: 'oldest', label: 'Oldest First' },
          ]}
          sortValue={auditSortOrder}
          onSortChange={(val) => setAuditSortOrder(val as 'newest' | 'oldest')}
          rightSlot={
            <span className="hidden lg:inline text-xs text-gray-500 font-medium whitespace-nowrap">
              <strong className="text-gray-900">{liveAuditLogs.length}</strong> of {liveTotalCount}
            </span>
          }
        />

        {/* Error Notice */}
        {auditError && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-rose-800">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-600 shrink-0" />
              <span>{auditError}</span>
            </div>
            <button
              onClick={handleRefreshAuditLogs}
              className="px-3 py-1 bg-white border border-rose-200 rounded-xl font-bold text-rose-800 hover:bg-rose-100/50"
            >
              Retry
            </button>
          </div>
        )}

        {/* Audit Log Table & Cards Container */}
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden relative">
          {(isAuditLoading || isRefreshingAudit) && liveAuditLogs.length === 0 && (
            <div className="absolute inset-0 bg-white/70 backdrop-blur-xs flex items-center justify-center z-10">
              <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-2xl border border-gray-200 shadow-lg text-xs font-bold text-gray-800">
                <RefreshCw size={14} className="animate-spin text-black" />
                <span>Loading audit records...</span>
              </div>
            </div>
          )}

          {liveAuditLogs.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs">
              <History size={32} className="mx-auto mb-3 text-gray-300 opacity-80" />
              <p className="font-bold text-gray-800 text-sm">No audit events found</p>
              <p className="text-gray-500 mt-1 max-w-sm mx-auto">
                {hasActiveFilters
                  ? 'No events match your search query and filters. Try adjusting dates or resetting filters.'
                  : 'No administrative activity has been logged in this database ledger yet.'}
              </p>
              {hasActiveFilters && (
                <button
                  onClick={handleResetAuditFilters}
                  className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Audit Cards */}
              <div className="md:hidden divide-y divide-gray-100">
                {(auditSortOrder === 'oldest' ? [...liveAuditLogs].reverse() : liveAuditLogs).map((log) => (
                  <div key={log.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-gray-900 text-xs block">{log.action}</span>
                        <div className="text-[11px] text-gray-500 mt-0.5">
                          By <span className="font-semibold text-gray-700">{log.performedBy}</span> ({log.performerRole})
                        </div>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${log.status === 'success'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : log.status === 'warning'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : log.status === 'error'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                      >
                        {log.status}
                      </span>
                    </div>

                    <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded-xl border border-gray-100">
                      <span className="font-semibold text-gray-800 text-[11px] block mb-0.5">
                        Target: {log.targetResource}
                      </span>
                      <p className="text-[11px] text-gray-500 leading-relaxed">{log.details}</p>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-gray-50 text-[10px]">
                      <span className="text-gray-400 font-mono flex items-center gap-1">
                        <Clock size={11} />
                        {log.timestamp}
                      </span>
                      <button
                        onClick={() => setInspectingAuditLog(log)}
                        className="font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                      >
                        <Eye size={12} />
                        <span>Inspect</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-[10px] font-extrabold uppercase text-gray-400 tracking-wider border-b border-gray-200">
                    <tr>
                      <th className="px-5 py-3.5">Timestamp</th>
                      <th className="px-4 py-3.5">Performed By</th>
                      <th className="px-4 py-3.5">Action</th>
                      <th className="px-4 py-3.5">Affected Account / Resource</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Details</th>
                      <th className="px-4 py-3.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-medium">
                    {(auditSortOrder === 'oldest' ? [...liveAuditLogs].reverse() : liveAuditLogs).map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="px-5 py-3.5 text-gray-500 font-mono text-[11px] shrink-0 whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-gray-900">{log.performedBy}</div>
                          <div className="text-[10px] text-gray-400 font-mono uppercase">{log.performerRole}</div>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-gray-900 whitespace-nowrap">{log.action}</td>
                        <td className="px-4 py-3.5">
                          <span className="font-semibold text-gray-800 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded-md text-[11px] inline-block max-w-[200px] truncate">
                            {log.targetResource}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${log.status === 'success'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : log.status === 'warning'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : log.status === 'error'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-gray-600 max-w-xs truncate text-[11.5px]" title={log.details}>
                          {log.details}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => setInspectingAuditLog(log)}
                            className="p-1.5 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg transition-colors inline-flex items-center gap-1 text-[11px] font-bold"
                            title="Inspect full event record"
                          >
                            <Eye size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls Footer */}
              <div className="p-4 bg-gray-50/80 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 text-gray-500 font-medium text-[11px]">
                  <span>
                    Showing <strong className="text-gray-900">{fromRecord}</strong>–<strong className="text-gray-900">{toRecord}</strong> of <strong className="text-gray-900">{liveTotalCount}</strong> entries
                  </span>
                  <div className="flex items-center gap-1.5 ml-2 border-l border-gray-300 pl-3">
                    <span className="text-[10px] uppercase font-bold text-gray-400">Rows:</span>
                    <select
                      value={auditPageSize}
                      onChange={(e) => {
                        setAuditPageSize(Number(e.target.value));
                        setAuditPage(1);
                      }}
                      className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 focus:outline-hidden"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setAuditPage(1)}
                    disabled={auditPage <= 1 || isAuditLoading}
                    className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-white text-gray-700"
                    title="First page"
                  >
                    <ChevronsLeft size={14} />
                  </button>
                  <button
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    disabled={auditPage <= 1 || isAuditLoading}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-white text-gray-700 font-bold text-xs flex items-center gap-1"
                    title="Previous page"
                  >
                    <ChevronLeft size={14} />
                    <span>Prev</span>
                  </button>
                  <span className="px-3 py-1 font-bold text-gray-800 text-[11px]">
                    Page {auditPage} of {totalPages}
                  </span>
                  <button
                    onClick={() => setAuditPage((p) => Math.min(totalPages, p + 1))}
                    disabled={auditPage >= totalPages || isAuditLoading}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-white text-gray-700 font-bold text-xs flex items-center gap-1"
                    title="Next page"
                  >
                    <span>Next</span>
                    <ChevronRight size={14} />
                  </button>
                  <button
                    onClick={() => setAuditPage(totalPages)}
                    disabled={auditPage >= totalPages || isAuditLoading}
                    className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-white text-gray-700"
                    title="Last page"
                  >
                    <ChevronsRight size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>


    );
  };

  // =========================================================================
  // 8. SETTINGS VIEW (Academic Policies & System Parameters)
  // =========================================================================
  const renderSettings = () => {
    const activeDepartments =
      configForm.departments && configForm.departments.length > 0
        ? configForm.departments
        : [...DEFAULT_DEPARTMENT_CODES];

    const handleSaveInstitutionSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      setConfigValidationErrors([]);
      setConfigSaveSuccess(false);
      if (!configForm.collegeName?.trim() || !configForm.collegeCode?.trim()) {
        setConfigValidationErrors(['Institution Name and Short Code are required.']);
        return;
      }
      setIsSavingConfig(true);
      try {
        const res = await updateAcademicConfig({
          ...configForm,
          departments: activeDepartments,
        });
        if (res.success) {
          setConfigSaveSuccess(true);
          setTimeout(() => setConfigSaveSuccess(false), 5000);
        } else if (res.error) {
          setConfigValidationErrors([res.error]);
        }
      } finally {
        setIsSavingConfig(false);
      }
    };

    const handleSaveAdminProfile = async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedName = adminProfileForm.displayName.trim();
      const trimmedDept = adminProfileForm.department.trim();
      const trimmedPhone = adminProfileForm.phone.trim();
      if (!trimmedName) {
        showToast('Full Name is required.', 'error');
        return;
      }
      setIsSavingAdminProfile(true);
      try {
        if (isSupabaseConfigured && currentUser?.id) {
          const res = await adminUpdateProfile(currentUser.id, {
            display_name: trimmedName,
            department: trimmedDept || null,
            phone: trimmedPhone || null,
          });
          if (res.error) {
            showToast(`Failed to update profile: ${res.error}`, 'error');
            return;
          }
          await refreshCurrentUserProfile();
          showToast('Administrator profile updated successfully!', 'success');
        } else {
          showToast('Administrator profile updated (Demo Mode)', 'success');
        }
      } finally {
        setIsSavingAdminProfile(false);
      }
    };

    return (
      <div className="max-w-4xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Settings</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage academic policies, institutional details, and your account security.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span
              className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${isSupabaseConfigured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
            >
              {isSupabaseConfigured ? 'Live System' : 'Offline Demo Mode'}
            </span>
          </div>
        </div>

        {/* 3 Compact Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSettingsTab('policy')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${settingsTab === 'policy'
                ? 'bg-white text-black shadow-2xs'
                : 'text-gray-600 hover:text-black'
              }`}
          >
            Academic Policy
          </button>
          <button
            type="button"
            onClick={() => setSettingsTab('subjects')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${settingsTab === 'subjects'
                ? 'bg-white text-black shadow-2xs'
                : 'text-gray-600 hover:text-black'
              }`}
          >
            Subject Configs
          </button>
          <button
            type="button"
            onClick={() => setSettingsTab('institution')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${settingsTab === 'institution'
                ? 'bg-white text-black shadow-2xs'
                : 'text-gray-600 hover:text-black'
              }`}
          >
            Institution &amp; Departments
          </button>
          <button
            type="button"
            onClick={() => setSettingsTab('profile')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${settingsTab === 'profile'
                ? 'bg-white text-black shadow-2xs'
                : 'text-gray-600 hover:text-black'
              }`}
          >
            Profile &amp; Security
          </button>
        </div>

        {/* Validation Errors Alert Banner */}
        {configValidationErrors.length > 0 && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-2 animate-in fade-in">
            <div className="flex items-center gap-2 font-black text-rose-800">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span>Configuration Validation Notice</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-[11.5px] text-rose-800">
              {configValidationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Save Success Alert Banner */}
        {configSaveSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>Settings saved successfully!</span>
            </div>
            <button
              type="button"
              onClick={() => setConfigSaveSuccess(false)}
              className="text-emerald-700 hover:text-emerald-900 font-bold text-[10px]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: ACADEMIC POLICY */}
        {settingsTab === 'policy' && (
          <form onSubmit={handleSaveAcademicConfig} className="space-y-5">
            {/* Attendance Policy Thresholds Card */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                    <Sliders size={16} />
                  </span>
                  <h3 className="text-sm font-black text-gray-900">Attendance Regulation &amp; Thresholds</h3>
                </div>
                <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 self-start sm:self-auto">
                  Critical ≤ Min ≤ Warning
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                {/* 1. Critical Attendance Threshold */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-gray-50/70 border border-gray-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                    <span className="font-bold text-gray-900">Critical Attendance Cutoff</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={configForm.attendanceCriticalPercent}
                      onChange={(e) =>
                        setConfigForm({ ...configForm, attendanceCriticalPercent: Number(e.target.value) })
                      }
                      className="w-16 px-2 py-1 bg-white border border-rose-300 rounded-lg text-right font-black text-rose-600 text-xs focus:outline-hidden focus:border-rose-600"
                    />
                    <span className="font-black text-rose-600">%</span>
                  </div>
                </div>

                {/* 2. Minimum Mandatory Attendance Threshold */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-gray-50/70 border border-gray-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                    <span className="font-bold text-gray-900">Minimum Mandatory Attendance Cutoff</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={configForm.minAttendancePercent}
                      onChange={(e) =>
                        setConfigForm({ ...configForm, minAttendancePercent: Number(e.target.value) })
                      }
                      className="w-16 px-2 py-1 bg-white border border-amber-300 rounded-lg text-right font-black text-amber-600 text-xs focus:outline-hidden focus:border-amber-600"
                    />
                    <span className="font-black text-amber-600">%</span>
                  </div>
                </div>

                {/* 3. Early Warning Attendance Bar */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-gray-50/70 border border-gray-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                    <span className="font-bold text-gray-900">Early Warning Attendance Bar</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={configForm.attendanceWarningPercent}
                      onChange={(e) =>
                        setConfigForm({ ...configForm, attendanceWarningPercent: Number(e.target.value) })
                      }
                      className="w-16 px-2 py-1 bg-white border border-blue-300 rounded-lg text-right font-black text-blue-600 text-xs focus:outline-hidden focus:border-blue-600"
                    />
                    <span className="font-black text-blue-600">%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Academic Calendar, IA & Alerting Policy Card */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
                <span className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
                  <Award size={16} />
                </span>
                <h3 className="text-sm font-black text-gray-900">Academic Calendar &amp; Evaluation Policy</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {/* Academic Year Dropdown */}
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Academic Year</label>
                  <select
                    value={configForm.academicYear || '2026-27'}
                    onChange={(e) => setConfigForm({ ...configForm, academicYear: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                    required
                  >
                    <option value="2025-26">2025-26</option>
                    <option value="2026-27">2026-27</option>
                    <option value="2027-28">2027-28</option>
                  </select>
                </div>

                {/* Semester Cycle */}
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Active Semester Cycle</label>
                  <select
                    value={configForm.semesterType}
                    onChange={(e) => setConfigForm({ ...configForm, semesterType: e.target.value as 'Odd' | 'Even' })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                  >
                    <option value="Odd">Odd Semester (1, 3, 5, 7)</option>
                    <option value="Even">Even Semester (2, 4, 6, 8)</option>
                  </select>
                </div>

                {/* IA Warning Threshold */}
                <div className="sm:col-span-2 flex items-center justify-between gap-4 p-3 rounded-xl bg-gray-50/70 border border-gray-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0" />
                    <span className="font-bold text-gray-900">IA Performance Warning Threshold</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={configForm.iaWarningThresholdPercent}
                      onChange={(e) =>
                        setConfigForm({ ...configForm, iaWarningThresholdPercent: Number(e.target.value) })
                      }
                      className="w-16 px-2 py-1 bg-white border border-purple-300 rounded-lg text-right font-black text-purple-600 text-xs focus:outline-hidden focus:border-purple-600"
                    />
                    <span className="font-black text-purple-600">%</span>
                  </div>
                </div>

                {/* Alert Evaluation Frequency */}
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Alert Evaluation Frequency</label>
                  <select
                    value={configForm.alertEvaluationFrequency}
                    onChange={(e) =>
                      setConfigForm({ ...configForm, alertEvaluationFrequency: e.target.value as 'Daily' | 'Weekly' | 'Realtime' })
                    }
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                  >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Realtime">Realtime</option>
                  </select>
                </div>

                {/* Mentor Notification Preference */}
                <div className="flex items-center gap-3 p-3 bg-gray-50/70 border border-gray-200/80 rounded-xl self-end">
                  <input
                    type="checkbox"
                    id="autoNotifyMentors"
                    checked={configForm.autoNotifyMentors}
                    onChange={(e) => setConfigForm({ ...configForm, autoNotifyMentors: e.target.checked })}
                    className="w-4 h-4 rounded text-black accent-black cursor-pointer"
                  />
                  <label htmlFor="autoNotifyMentors" className="cursor-pointer select-none font-bold text-gray-900 text-xs">
                    Auto-Notify Faculty Mentors
                  </label>
                </div>
              </div>
            </div>

            {/* Action Controls */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetConfigForm}
                disabled={isSavingConfig}
                className="px-3.5 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RotateCcw size={14} />
                <span>Reset Values</span>
              </button>
              <button
                type="submit"
                disabled={isSavingConfig || (currentUser?.role && currentUser.role !== 'admin')}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSavingConfig ? (
                  <>
                    <RefreshCw size={14} className="animate-spin text-white" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <>
                    <Save size={14} />
                    <span>Save Academic Policy</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: PER-CLASSROOM SUBJECT CONFIGURATIONS */}
        {settingsTab === 'subjects' && (
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-sm font-black text-gray-900">Classroom Subject Assessment &amp; Ledger Config</h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Keyed strictly by <span className="font-mono font-semibold">(classroom_id, subject_id)</span> so settings never leak across classrooms.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border self-start sm:self-auto ${
                  adminSubjectConfigForm.isMarksLocked
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {adminSubjectConfigForm.isMarksLocked ? 'Ledger Locked' : 'Ledger Open'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Classroom</label>
                <select
                  value={adminConfigClassId}
                  onChange={(e) => setAdminConfigClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Sem {c.semester})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Subject</label>
                <select
                  value={adminConfigSubjectCode}
                  onChange={(e) => setAdminConfigSubjectCode(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="font-bold text-gray-700 block mb-1">IA Max Marks (1–100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={adminSubjectConfigForm.iaMaxMarks}
                  onChange={(e) =>
                    setAdminSubjectConfigForm({ ...adminSubjectConfigForm, iaMaxMarks: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">IA Test Count (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={adminSubjectConfigForm.iaTestCount}
                  onChange={(e) =>
                    setAdminSubjectConfigForm({ ...adminSubjectConfigForm, iaTestCount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Passing Marks % (1–100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={adminSubjectConfigForm.passingMarksPercent}
                  onChange={(e) =>
                    setAdminSubjectConfigForm({ ...adminSubjectConfigForm, passingMarksPercent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Assignment Max Marks (1–100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={adminSubjectConfigForm.assignmentMaxMarks}
                  onChange={(e) =>
                    setAdminSubjectConfigForm({ ...adminSubjectConfigForm, assignmentMaxMarks: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Assignment Count (0–10)</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={adminSubjectConfigForm.assignmentCount}
                  onChange={(e) =>
                    setAdminSubjectConfigForm({ ...adminSubjectConfigForm, assignmentCount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 block mb-1">Attendance Shortage % (1–100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={adminSubjectConfigForm.attendanceShortageThreshold}
                  onChange={(e) =>
                    setAdminSubjectConfigForm({
                      ...adminSubjectConfigForm,
                      attendanceShortageThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
              <div>
                <span className="font-bold text-gray-900 block">Lock Marks Ledger</span>
                <span className="text-[11px] text-gray-500">
                  Blocks all IA and assignment marks edits for this classroom and subject.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(adminSubjectConfigForm.isMarksLocked)}
                onChange={(e) =>
                  setAdminSubjectConfigForm({ ...adminSubjectConfigForm, isMarksLocked: e.target.checked })
                }
                className="w-4 h-4 accent-black"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={isSavingSubjectCfg || !adminConfigClassId || !adminConfigSubjectCode}
                onClick={async () => {
                  const sub = subjects.find((s) => s.code === adminConfigSubjectCode);
                  if (!sub || !adminConfigClassId) return;
                  setIsSavingSubjectCfg(true);
                  try {
                    const res = await resetSubjectConfig(sub.code, {
                      classroomId: adminConfigClassId,
                      subjectId: sub.id,
                    });
                    if (res.success) {
                      setAdminSubjectConfigForm(getSubjectConfig(sub.code, adminConfigClassId, sub.id));
                    }
                  } finally {
                    setIsSavingSubjectCfg(false);
                  }
                }}
                className="px-4 py-2 rounded-xl border border-gray-200 font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Reset to Baseline
              </button>
              <button
                type="button"
                disabled={isSavingSubjectCfg || !adminConfigClassId || !adminConfigSubjectCode}
                onClick={async () => {
                  const sub = subjects.find((s) => s.code === adminConfigSubjectCode);
                  const cls = classes.find((c) => c.id === adminConfigClassId);
                  if (!sub || !cls) return;
                  setIsSavingSubjectCfg(true);
                  try {
                    await updateSubjectConfig(
                      {
                        ...adminSubjectConfigForm,
                        subjectId: sub.id,
                        subjectCode: sub.code,
                        subjectName: sub.name,
                        classId: cls.id,
                        className: cls.name,
                      },
                      { classroomId: cls.id, subjectId: sub.id }
                    );
                  } finally {
                    setIsSavingSubjectCfg(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Save size={14} />
                <span>{isSavingSubjectCfg ? 'Saving...' : 'Save Subject Config'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: INSTITUTION & DEPARTMENTS */}
        {settingsTab === 'institution' && (
          <form onSubmit={handleSaveInstitutionSettings} className="space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <Building2 size={16} className="text-blue-600" />
                  <h3 className="text-sm font-black text-gray-900">Institution Profile &amp; Departments</h3>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  {configForm.collegeCode || 'Academic ERP'}
                  {configForm.affiliation ? ` · ${configForm.affiliation}` : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Institution Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. National Institute of Engineering"
                    value={configForm.collegeName ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, collegeName: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Short Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. NIE"
                    value={configForm.collegeCode ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, collegeCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">University / Board Affiliation</label>
                  <input
                    type="text"
                    placeholder="Optional (e.g. Autonomous / State University)"
                    value={configForm.affiliation ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, affiliation: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Program Label</label>
                  <input
                    type="text"
                    placeholder="Optional (e.g. B.E. / B.Tech / B.Sc.)"
                    value={configForm.programLabel ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, programLabel: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Institutional Contact Email</label>
                  <input
                    type="email"
                    placeholder="Optional (e.g. admin@institution.edu)"
                    value={configForm.contactEmail ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Institutional Contact Phone</label>
                  <input
                    type="text"
                    placeholder="Optional (e.g. +91 80 0000 0000)"
                    value={configForm.contactPhone ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Institution Logo URL</label>
                  <input
                    type="url"
                    placeholder="Optional HTTPS image URL"
                    value={configForm.logoUrl ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, logoUrl: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Campus Address</label>
                  <input
                    type="text"
                    placeholder="Optional campus city or address"
                    value={configForm.address ?? ''}
                    onChange={(e) => setConfigForm({ ...configForm, address: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-hidden focus:border-black"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-gray-700">Recognized Academic Departments</label>
                    <button
                      type="button"
                      onClick={() => setConfigForm({ ...configForm, departments: [...DEFAULT_DEPARTMENT_CODES] })}
                      className="text-[10px] font-bold text-blue-600 hover:underline"
                    >
                      Reset to Default List
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeDepartments.map((dept, i) => (
                      <span
                        key={`${dept}-${i}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800"
                      >
                        <span>{dept}</span>
                        {dept !== 'Others' && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = activeDepartments.filter((_, idx) => idx !== i);
                              setConfigForm({ ...configForm, departments: next });
                            }}
                            aria-label={`Remove department ${dept}`}
                            className="text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add department code or name (e.g. AIDS, BioTech)"
                      value={newDepartmentInput}
                      onChange={(e) => setNewDepartmentInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newDepartmentInput.trim();
                          if (trimmed && !activeDepartments.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
                            const withoutOthers = activeDepartments.filter((d) => d !== 'Others');
                            setConfigForm({ ...configForm, departments: [...withoutOthers, trimmed, 'Others'] });
                            setNewDepartmentInput('');
                          }
                        }
                      }}
                      className="flex-1 px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-hidden focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = newDepartmentInput.trim();
                        if (!trimmed) return;
                        if (activeDepartments.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
                          showToast(`Department "${trimmed}" is already in the list.`, 'info');
                          return;
                        }
                        const withoutOthers = activeDepartments.filter((d) => d !== 'Others');
                        setConfigForm({ ...configForm, departments: [...withoutOthers, trimmed, 'Others'] });
                        setNewDepartmentInput('');
                      }}
                      className="px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-800 font-bold text-xs flex items-center gap-1 shrink-0"
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingConfig || (currentUser?.role && currentUser.role !== 'admin')}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSavingConfig ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{isSavingConfig ? 'Saving...' : 'Save Institution & Departments'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 3: MY PROFILE */}
        {settingsTab === 'profile' && (
          <div className="space-y-6">
            <form onSubmit={handleSaveAdminProfile} className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                  <Shield size={16} className="text-purple-600" />
                  Administrator Profile
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 uppercase">
                  {currentUser?.role || 'admin'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={adminProfileForm.displayName}
                    onChange={(e) => setAdminProfileForm({ ...adminProfileForm, displayName: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-900 font-semibold focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Official Email</label>
                  <input
                    type="email"
                    disabled
                    value={currentUser?.email || 'Not Available'}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-600 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Department</label>
                  <DepartmentSelectField
                    value={adminProfileForm.department}
                    onChange={(val) => setAdminProfileForm({ ...adminProfileForm, department: val })}
                    required={false}
                    selectClassName="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-900 font-semibold text-xs focus:outline-hidden focus:border-black"
                    inputClassName="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-900 font-semibold text-xs focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="+91 98450 00000"
                    value={adminProfileForm.phone}
                    onChange={(e) => setAdminProfileForm({ ...adminProfileForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-900 font-mono focus:outline-hidden focus:border-black"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingAdminProfile}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSavingAdminProfile ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{isSavingAdminProfile ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </div>
            </form>

            <ChangePasswordCard />
          </div>
        )}

        {/* Account Session & Sign Out */}
        <AccountSessionCard onSignOut={() => setIsLogoutModalOpen(true)} />
      </div>
    );
  };

  // =========================================================================
  // VIEW ROUTER & MODALS ROOT
  // =========================================================================
  const renderCurrentView = () => {
    switch (currentPage) {
      case 'dashboard':
        return renderDashboard();
      case 'user-management':
        return renderUserManagement();
      case 'teacher-management':
        return <AdminTeacherManagement />;
      case 'student-management':
        return <AdminStudentManagement />;
      case 'class-teacher-management':
        return renderClassTeacherManagement();
      case 'classes-overview':
        return renderClassesOverview();
      case 'audit-logs':
        return renderAuditLogs();
      case 'announcements':
        return <AnnouncementsView />;
      case 'settings':
      case 'profile':
        return renderSettings();
      default:
        return renderDashboard();
    }
  };

  const showInitialSkeleton =
    isSupabaseConfigured && isLoadingData && userAccounts.length === 0 && classes.length === 0;

  return (
    <div>
      <AcademioSkeleton loading={showInitialSkeleton}>
        {renderCurrentView()}
      </AcademioSkeleton>

      {/* 1. Create User Modal */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center font-bold">
                  <UserPlus size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Create User Account</h3>
                  <p className="text-[10px] text-gray-400">Add an authorized platform user</p>
                </div>
              </div>
              <button onClick={() => setIsAddUserModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newUserForm.name || !newUserForm.email || !newUserForm.identifier) {
                  showToast('Please fill all required fields', 'error');
                  return;
                }
                const pwError = validateStrongPassword(newUserForm.password);
                if (pwError) {
                  showToast(pwError, 'error');
                  return;
                }
                if (newUserForm.password !== newUserForm.confirmPassword) {
                  showToast('Temporary password and confirm password do not match', 'error');
                  return;
                }
                setIsProvisioningUser(true);
                try {
                  const res = await addUserAccount({
                    name: newUserForm.name,
                    email: newUserForm.email,
                    identifier: newUserForm.identifier,
                    role: newUserForm.role,
                    department: newUserForm.department,
                    status: newUserForm.status,
                    phone: newUserForm.phone,
                    assignedClass: newUserForm.assignedClass || undefined,
                    password: newUserForm.password
                  });
                  if (res && res.success === false) {
                    return;
                  }
                  setIsAddUserModalOpen(false);
                  setNewUserForm({
                    name: '',
                    email: '',
                    identifier: '',
                    role: 'student',
                    department: 'Computer Science & Engineering',
                    status: 'active',
                    phone: '+91 98765 00000',
                    assignedClass: '',
                    password: '',
                    confirmPassword: ''
                  });
                } finally {
                  setIsProvisioningUser(false);
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-gray-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={newUserForm.name}
                  onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. ramesh.k@college.edu"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">User Identifier *</label>
                  <input
                    type="text"
                    required
                    placeholder="USN or Emp ID"
                    value={newUserForm.identifier}
                    onChange={(e) => setNewUserForm({ ...newUserForm, identifier: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Platform Role *</label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                  >
                    <option value="student">Student</option>
                    <option value="teacher">Subject Teacher</option>
                    <option value="class_teacher">Class Teacher</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Department</label>
                <DepartmentSelectField
                  value={newUserForm.department}
                  onChange={(val) => setNewUserForm({ ...newUserForm, department: val })}
                  required
                  selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                  inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <TemporaryPasswordFields
                password={newUserForm.password}
                confirmPassword={newUserForm.confirmPassword}
                onPasswordChange={(val) => setNewUserForm({ ...newUserForm, password: val })}
                onConfirmPasswordChange={(val) => setNewUserForm({ ...newUserForm, confirmPassword: val })}
              />

              <div>
                <label className="font-bold text-gray-700 block mb-1">Initial Status</label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={newUserForm.status === 'active'}
                      onChange={() => setNewUserForm({ ...newUserForm, status: 'active' })}
                    />
                    <span>Active</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={newUserForm.status === 'inactive'}
                      onChange={() => setNewUserForm({ ...newUserForm, status: 'inactive' })}
                    />
                    <span>Inactive (Suspended)</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProvisioningUser}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {isProvisioningUser ? 'Provisioning...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Create Class Teacher Modal (Section 6) */}
      {isCreateCTModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
                  <UserCheck size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Create Class Teacher Account</h3>
                  <p className="text-[10px] text-gray-400">Assign classroom mentor authority</p>
                </div>
              </div>
              <button onClick={() => setIsCreateCTModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCTForm.name || !newCTForm.email || !newCTForm.identifier) {
                  showToast('Please provide name, email, and employee identifier', 'error');
                  return;
                }
                const pwError = validateStrongPassword(newCTForm.password);
                if (pwError) {
                  showToast(pwError, 'error');
                  return;
                }
                if (newCTForm.password !== newCTForm.confirmPassword) {
                  showToast('Temporary password and confirm password do not match', 'error');
                  return;
                }
                setIsProvisioningCT(true);
                try {
                  const success = await createClassTeacherAccount({
                    name: newCTForm.name,
                    email: newCTForm.email,
                    identifier: newCTForm.identifier,
                    phone: newCTForm.phone,
                    department: newCTForm.department,
                    status: newCTForm.status,
                    assignedClassId: newCTForm.assignedClassId || undefined,
                    password: newCTForm.password
                  });
                  if (success) {
                    setIsCreateCTModalOpen(false);
                    setNewCTForm({
                      name: '',
                      email: '',
                      identifier: '',
                      phone: '+91 98450 00000',
                      department: 'Computer Science & Engineering',
                      status: 'active',
                      assignedClassId: '',
                      password: '',
                      confirmPassword: ''
                    });
                  }
                } finally {
                  setIsProvisioningCT(false);
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="font-bold text-gray-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Rajeshwari S."
                  value={newCTForm.name}
                  onChange={(e) => setNewCTForm({ ...newCTForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. faculty@institution.edu"
                  value={newCTForm.email}
                  onChange={(e) => setNewCTForm({ ...newCTForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Employee Identifier *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EMP-CSE-045"
                    value={newCTForm.identifier}
                    onChange={(e) => setNewCTForm({ ...newCTForm, identifier: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-mono focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={newCTForm.phone}
                    onChange={(e) => setNewCTForm({ ...newCTForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Department *</label>
                <DepartmentSelectField
                  value={newCTForm.department}
                  onChange={(val) => setNewCTForm({ ...newCTForm, department: val })}
                  required
                  selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                  inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Classroom Assignment (Optional)</label>
                <select
                  value={newCTForm.assignedClassId}
                  onChange={(e) => setNewCTForm({ ...newCTForm, assignedClassId: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl"
                >
                  <option value="">Leave Unassigned (Assign Later)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.totalStudents} Students)
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-400 mt-1">
                  If left unassigned, the Class Teacher can manage or be linked to a classroom later.
                </p>
              </div>

              <TemporaryPasswordFields
                password={newCTForm.password}
                confirmPassword={newCTForm.confirmPassword}
                onPasswordChange={(val) => setNewCTForm({ ...newCTForm, password: val })}
                onConfirmPasswordChange={(val) => setNewCTForm({ ...newCTForm, confirmPassword: val })}
              />

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateCTModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProvisioningCT}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isProvisioningCT ? 'Provisioning...' : 'Create Class Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Promote Existing Teacher to Class Teacher Modal */}
      {isPromoteTeacherModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <Award size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Promote Teacher to Class Teacher</h3>
                  <p className="text-[10px] text-gray-400">Elevate role with classroom leadership</p>
                </div>
              </div>
              <button onClick={() => setIsPromoteTeacherModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (isPromotingTeacher) return;
                setIsPromotingTeacher(true);
                try {
                  const ok = await promoteTeacherToClassTeacher(
                    promoteForm.teacherId,
                    promoteForm.assignedClassId || undefined
                  );
                  if (ok) {
                    setIsPromoteTeacherModalOpen(false);
                  }
                } finally {
                  setIsPromotingTeacher(false);
                }
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="font-bold text-gray-700 block mb-1">Select Eligible Subject Teacher</label>
                <select
                  value={promoteForm.teacherId}
                  onChange={(e) => setPromoteForm({ ...promoteForm, teacherId: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                >
                  {subjectTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Assign Classroom (Optional)</label>
                <select
                  value={promoteForm.assignedClassId}
                  onChange={(e) => setPromoteForm({ ...promoteForm, assignedClassId: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl"
                >
                  <option value="">Leave Unassigned for now</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPromoteTeacherModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPromotingTeacher}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {isPromotingTeacher ? 'Promoting...' : 'Confirm Promotion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Assign Classroom Modal */}
      {assigningCT && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <h3 className="text-sm font-black text-gray-900 mb-1">Assign Classroom</h3>
            <p className="text-xs text-gray-500 mb-4">
              Select an authorized classroom for <strong>{assigningCT.name}</strong>.
            </p>

            <div className="space-y-3 text-xs mb-5">
              <label className="font-bold text-gray-700 block">Classroom</label>
              <select
                value={selectedClassIdToAssign}
                onChange={(e) => setSelectedClassIdToAssign(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold"
              >
                <option value="">-- Choose Classroom --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.totalStudents} students)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setAssigningCT(null)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 text-xs"
              >
                Cancel
              </button>
              <button
                disabled={!selectedClassIdToAssign}
                onClick={() => {
                  assignClassTeacherToClass(assigningCT.id, selectedClassIdToAssign);
                  setAssigningCT(null);
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors disabled:opacity-40 cursor-pointer"
              >
                Save Assignment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. View User Details Modal */}
      {viewingUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <UserAvatar name={viewingUser.name} size="lg" />
                <div>
                  <h3 className="text-sm font-black text-gray-900">{viewingUser.name}</h3>
                  <p className="text-xs text-gray-400">{viewingUser.email}</p>
                  <span className="font-mono text-[10px] text-gray-500 font-bold">{viewingUser.identifier}</span>
                </div>
              </div>
              <button onClick={() => setViewingUser(null)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Assigned Role</span>
                <div className="mt-1">{getRoleBadge(viewingUser.role)}</div>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Status</span>
                <div className="mt-1">{getStatusBadge(viewingUser.status)}</div>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Department</span>
                <div className="mt-1 font-bold text-gray-800">{viewingUser.department}</div>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Created On</span>
                <div className="mt-1 font-bold text-gray-800">{viewingUser.createdAt}</div>
              </div>
            </div>

            {viewingUser.assignedClass && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900">
                <span className="text-[10px] font-extrabold uppercase text-blue-600 block">Associated Classroom</span>
                <span className="font-bold">{viewingUser.assignedClass}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setViewingUser(null)}
                className="px-4 py-2 rounded-xl bg-black text-white font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. View Class Teacher Details Modal */}
      {viewingCT && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <UserAvatar name={viewingCT.name} size="lg" variant="blue" />
                <div>
                  <h3 className="text-sm font-black text-gray-900">{viewingCT.name}</h3>
                  <p className="text-xs text-gray-400">{viewingCT.email}</p>
                  <span className="text-[11px] text-gray-500">{viewingCT.phone}</span>
                </div>
              </div>
              <button onClick={() => setViewingCT(null)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-400 font-bold">Institution:</span>
                <span className="font-semibold text-gray-800">{viewingCT.collegeName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-bold">Department:</span>
                <span className="font-semibold text-gray-800">{viewingCT.department}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-bold">Assigned Class:</span>
                <span className="font-bold text-blue-700">{viewingCT.assignedClass}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-bold">Students Monitored:</span>
                <span className="font-bold text-gray-900">{viewingCT.totalStudents}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setViewingCT(null)}
                className="px-4 py-2 rounded-xl bg-black text-white font-bold text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Status Confirmation Dialog (Suspend / Reactivate Account) */}
      {statusConfirmUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold mb-3 ${statusConfirmTarget === 'active'
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-rose-50 text-rose-600'
              }`}>
              {statusConfirmTarget === 'active' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
            </div>
            <h3 className="text-sm font-black text-gray-900 mb-1">
              Confirm Account {statusConfirmTarget === 'active' ? 'Reactivation' : statusConfirmTarget === 'suspended' ? 'Suspension' : 'Deactivation'}
            </h3>

            {currentUser?.id === statusConfirmUser.id ? (
              <div className="p-3 my-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed font-medium">
                <strong>Self-protection warning:</strong> You cannot suspend or deactivate your own administrator account. This action is disabled to prevent admin lockout.
              </div>
            ) : (
              <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                Are you sure you want to {statusConfirmTarget === 'active' ? 'reactivate' : statusConfirmTarget === 'suspended' ? 'suspend' : 'deactivate'} the account for <strong>{statusConfirmUser.name}</strong> ({statusConfirmUser.identifier})?
                {statusConfirmTarget === 'suspended' && ' The user will be blocked from accessing protected resources and performing database operations until reactivated by an administrator.'}
                {statusConfirmTarget === 'active' && ' The user will regain standard access according to their assigned role.'}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => {
                  if (!isUpdatingStatus) setStatusConfirmUser(null);
                }}
                disabled={isUpdatingStatus}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (currentUser?.id === statusConfirmUser.id) {
                    showToast('Administrators cannot suspend their own account.', 'error');
                    return;
                  }
                  setIsUpdatingStatus(true);
                  try {
                    await toggleUserStatus(statusConfirmUser.id, statusConfirmTarget);
                    setStatusConfirmUser(null);
                  } finally {
                    setIsUpdatingStatus(false);
                  }
                }}
                disabled={isUpdatingStatus || currentUser?.id === statusConfirmUser.id}
                className={`px-4 py-2 rounded-xl font-bold text-white flex items-center gap-1.5 disabled:opacity-50 ${statusConfirmTarget === 'active'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                  }`}
              >
                {isUpdatingStatus && <RefreshCw size={12} className="animate-spin" />}
                Confirm {statusConfirmTarget === 'active' ? 'Reactivation' : statusConfirmTarget === 'suspended' ? 'Suspension' : 'Deactivation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Change Role Modal */}
      {changingRoleUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <h3 className="text-sm font-black text-gray-900 mb-1">Change User Role</h3>
            <p className="text-xs text-gray-500 mb-4">
              Update authorization role for <strong>{changingRoleUser.name}</strong>.
            </p>

            <div className="space-y-2 text-xs mb-5">
              {(['admin', 'class_teacher', 'teacher', 'student'] as UserRole[]).map((r) => (
                <label
                  key={r}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${newSelectedRole === r
                      ? 'bg-blue-50/60 border-blue-400 font-bold text-blue-900'
                      : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                    }`}
                >
                  <span className="capitalize">{r.replace('_', ' ')}</span>
                  <input
                    type="radio"
                    name="newRole"
                    checked={newSelectedRole === r}
                    onChange={() => setNewSelectedRole(r)}
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setChangingRoleUser(null)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  changeUserRole(changingRoleUser.id, newSelectedRole);
                  setChangingRoleUser(null);
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors cursor-pointer"
              >
                Save Role Change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Class Teacher Status Confirmation */}
      {ctStatusConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <h3 className="text-sm font-black text-gray-900 mb-1">
              {ctStatusConfirm.status === 'active' ? 'Deactivate' : 'Activate'} Class Teacher?
            </h3>
            <p className="text-xs text-gray-500 mb-4">
              Toggle access status for <strong>{ctStatusConfirm.name}</strong>.
            </p>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setCtStatusConfirm(null)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  toggleClassTeacherStatus(ctStatusConfirm.id);
                  setCtStatusConfirm(null);
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. Inspect Classroom & Faculty Allotments Modal */}
      {inspectingClass && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-start justify-between pb-3 border-b border-gray-100">
                <div>
                  <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                    Semester {inspectingClass.semester} • Section {inspectingClass.section} • {inspectingClass.department}
                  </span>
                  <h3 className="text-lg font-black text-gray-900 mt-0.5">{inspectingClass.name}</h3>
                  <p className="text-xs text-gray-400">
                    {academicConfig?.collegeName || inspectingClass.collegeName || 'Institution'} • AY {inspectingClass.academicYear}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditClassroomModal(inspectingClass)}
                    className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Pencil size={12} />
                    <span>Edit Section</span>
                  </button>
                  <button
                    onClick={() => {
                      setInspectingClass(null);
                      setIsAllottingSubject(false);
                    }}
                    className="p-1 rounded-lg text-gray-400 hover:text-black"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Classroom Overview Stats */}
              <div className="grid grid-cols-3 gap-2.5 my-4 text-center">
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-left">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Class Teacher</div>
                  <div className="font-bold text-gray-900 text-xs mt-0.5 truncate">
                    {inspectingClass.classTeacherName || 'Unassigned'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                  <div className="text-base font-black text-gray-900">{inspectingClass.totalStudents}</div>
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Enrolled Students</div>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                  <div className="text-base font-black text-gray-900">{inspectingClass.roomNumber || 'TBD'}</div>
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Room Allocation</div>
                </div>
              </div>

              {/* Curriculum & Faculty Allotments Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">Course & Faculty Allotments</h4>
                    <p className="text-[11px] text-gray-500">Subject teachers appointed to teach in this classroom section.</p>
                  </div>
                  <button
                    onClick={() => {
                      setIsAllottingSubject(!isAllottingSubject);
                      if (!isAllottingSubject) {
                        const allocatedIds = new Set(
                          allSubjectAllocations
                            .filter((a) => a.classroomId === inspectingClass.id)
                            .map((a) => a.subjectId)
                        );
                        const firstAvailable = subjects.find((s) => !allocatedIds.has(s.id));
                        setAllotSubjectForm({
                          subjectId: firstAvailable?.id || '',
                          teacherId: activeSubjectTeachers[0]?.id || ''
                        });
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>{isAllottingSubject ? 'Cancel' : 'Allot Course'}</span>
                  </button>
                </div>

                {/* Inline Allotment Form */}
                {isAllottingSubject && (
                  <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-3 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                        <Plus size={14} className="text-blue-700" /> Allot Subject to Classroom
                      </span>
                      <span className="text-[10px] text-blue-700 font-semibold">1:1 Mapping Enforced</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Subject Course *</label>
                        <select
                          value={allotSubjectForm.subjectId}
                          onChange={(e) => setAllotSubjectForm({ ...allotSubjectForm, subjectId: e.target.value })}
                          className="w-full p-2 rounded-xl border border-blue-200 bg-white font-medium text-xs focus:outline-hidden focus:border-black"
                        >
                          <option value="">Select a Subject...</option>
                          {subjects.map((s) => {
                            const isAllocated = allSubjectAllocations.some(
                              (a) => a.classroomId === inspectingClass.id && a.subjectId === s.id
                            );
                            return (
                              <option key={s.id} value={s.id} disabled={isAllocated}>
                                {s.code} - {s.name}{isAllocated ? ' (Already Allocated)' : ''}
                              </option>
                            );
                          })}
                        </select>
                        {allotSubjectForm.subjectId && (() => {
                          const sel = subjects.find((s) => s.id === allotSubjectForm.subjectId);
                          return sel ? (
                            <p className="mt-1 text-[10px] font-semibold text-blue-800">
                              Selected: <span className="font-mono">{sel.code}</span> — {sel.name}
                            </p>
                          ) : null;
                        })()}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Subject Teacher (Active)</label>
                        <select
                          value={allotSubjectForm.teacherId}
                          onChange={(e) => setAllotSubjectForm({ ...allotSubjectForm, teacherId: e.target.value })}
                          className="w-full p-2 rounded-xl border border-blue-200 bg-white font-medium text-xs focus:outline-hidden focus:border-black"
                        >
                          <option value="">Select a Faculty Member...</option>
                          {activeSubjectTeachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.department || 'Faculty'})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsAllottingSubject(false)}
                        className="px-3 py-1.5 rounded-xl text-gray-600 font-bold text-xs hover:bg-gray-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAllotSubjectSubmit(inspectingClass.id)}
                        disabled={isClassActionLoading || !allotSubjectForm.subjectId || !allotSubjectForm.teacherId}
                        className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
                      >
                        {isClassActionLoading ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
                        <span>Save Allotment</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Allotted Courses & Pending Reassignments List (1 row per classroom + subject) */}
                <div className="overflow-y-auto max-h-[36vh] space-y-2 pr-1">
                  {(() => {
                    type GroupedAllotmentRow = {
                      subjectId: string;
                      subjectCode: string;
                      subjectName: string;
                      accepted?: (typeof allSubjectAllocations)[number];
                      pending?: (typeof teachingRequests)[number];
                    };
                    const groupedMap = new Map<string, GroupedAllotmentRow>();

                    for (const a of allSubjectAllocations) {
                      if (a.classroomId !== inspectingClass.id) continue;
                      if (!groupedMap.has(a.subjectId)) {
                        groupedMap.set(a.subjectId, {
                          subjectId: a.subjectId,
                          subjectCode: a.subjectCode,
                          subjectName: a.subjectName,
                          accepted: a,
                        });
                      }
                    }

                    for (const r of teachingRequests) {
                      if (r.classroomId !== inspectingClass.id || r.status !== 'pending') continue;
                      const existing = groupedMap.get(r.subjectId);
                      if (existing) {
                        if (!existing.pending && (!existing.accepted || existing.accepted.teacherId !== r.teacherId)) {
                          existing.pending = r;
                        }
                      } else {
                        groupedMap.set(r.subjectId, {
                          subjectId: r.subjectId,
                          subjectCode: r.subjectCode,
                          subjectName: r.subjectName,
                          pending: r,
                        });
                      }
                    }

                    const groupedRows = Array.from(groupedMap.values());
                    if (groupedRows.length === 0) {
                      return (
                        <div className="p-6 rounded-2xl bg-gray-50 border border-gray-100 text-center text-gray-400">
                          <BookOpen size={24} className="mx-auto mb-1 text-gray-300" />
                          <p className="font-bold text-xs text-gray-700">No Courses Allotted Yet</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">Click &quot;+ Allot Course&quot; to appoint subject teachers for this section.</p>
                        </div>
                      );
                    }

                    return groupedRows.map((row) => {
                      const { accepted, pending } = row;
                      if (accepted) {
                        return (
                          <div
                            key={`${inspectingClass.id}_${row.subjectId}`}
                            className="p-3 rounded-xl bg-gray-50 border border-gray-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:border-gray-300 transition-colors"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="font-mono text-[11px] font-black bg-blue-100/80 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md shrink-0">
                                {row.subjectCode}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-black text-gray-900">{row.subjectName}</span>
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800">
                                    Accepted
                                  </span>
                                  {pending && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                                      Pending Reassignment: {pending.teacherName}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-0.5">
                                  <UserCheck size={12} className="text-blue-600 shrink-0" />
                                  <span className="font-bold text-gray-800">{accepted.teacherName}</span>
                                  {accepted.teacherDepartment && (
                                    <span className="text-gray-400">• {accepted.teacherDepartment}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                              {pending && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    adminRemoveSubjectTeacher(inspectingClass.id, row.subjectId, pending.teacherId)
                                  }
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-amber-700 hover:bg-amber-100/70 transition-colors"
                                  title={`Cancel pending reassignment to ${pending.teacherName}`}
                                >
                                  Cancel Pending
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setReassigningSubject({
                                    classroomId: inspectingClass.id,
                                    subjectId: row.subjectId,
                                    subjectCode: row.subjectCode,
                                    subjectName: row.subjectName,
                                    currentTeacherId: accepted.teacherId
                                  });
                                  setReassignTeacherId(pending?.teacherId || accepted.teacherId);
                                }}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-blue-700 hover:bg-blue-100/70 transition-colors"
                              >
                                Reassign
                              </button>
                              <button
                                onClick={() =>
                                  setTeacherRemoveConfirm({
                                    classroomId: inspectingClass.id,
                                    subjectId: row.subjectId,
                                    teacherId: accepted.teacherId,
                                    subjectName: row.subjectName,
                                    teacherName: accepted.teacherName
                                  })
                                }
                                className="p-1 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                title="Remove Allotment"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      if (!pending) return null;
                      return (
                        <div
                          key={`${inspectingClass.id}_${row.subjectId}`}
                          className="p-3 rounded-xl border bg-amber-50/50 border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="font-mono text-[11px] font-black bg-white text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-md shrink-0">
                              {row.subjectCode}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-gray-900">{row.subjectName}</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-100 text-amber-800">
                                  Pending
                                </span>
                              </div>
                              <div className="text-[11px] text-gray-500 mt-0.5">
                                Faculty: <span className="font-bold text-gray-800">{pending.teacherName}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                            <button
                              onClick={() => {
                                setReassigningSubject({
                                  classroomId: inspectingClass.id,
                                  subjectId: row.subjectId,
                                  subjectCode: row.subjectCode,
                                  subjectName: row.subjectName,
                                  currentTeacherId: pending.teacherId
                                });
                                setReassignTeacherId(pending.teacherId);
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold text-blue-700 hover:bg-blue-100/70 transition-colors"
                            >
                              Reassign
                            </button>
                            <button
                              onClick={() =>
                                adminRemoveSubjectTeacher(inspectingClass.id, row.subjectId, pending.teacherId)
                              }
                              className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-100/70 transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
              <span className="text-[10px] text-gray-400 italic">
                Evaluations & attendance are managed directly by appointed faculty.
              </span>
              <button
                onClick={() => {
                  setInspectingClass(null);
                  setIsAllottingSubject(false);
                }}
                className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. Create Classroom Modal */}
      {isCreateClassModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">Institution Setup</span>
                <h3 className="text-base font-black text-gray-900 mt-0.5">
                  {editingClassroom ? 'Edit Classroom' : 'Register New Classroom'}
                </h3>
                <p className="text-xs text-gray-400">
                  {editingClassroom
                    ? 'Update classroom section, room, academic year, and mentor assignment.'
                    : 'Create a new section with automatic unique join code.'}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsCreateClassModalOpen(false);
                  setEditingClassroom(null);
                }}
                className="p-1 rounded-lg text-gray-400 hover:text-black"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClassroomSubmit} className="space-y-3 pt-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Department *</label>
                <DepartmentSelectField
                  value={newClassForm.department}
                  onChange={(val) => {
                    const autoName = `${getDepartmentShortCode(val)}-${newClassForm.semester}${newClassForm.section}`;
                    setNewClassForm({
                      ...newClassForm,
                      department: val,
                      name: autoName,
                    });
                  }}
                  required
                  selectClassName="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-bold text-xs focus:outline-hidden focus:border-black"
                  inputClassName="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-bold text-xs focus:outline-hidden focus:border-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Semester *</label>
                  <select
                    required
                    value={newClassForm.semester}
                    onChange={(e) => {
                      const sem = e.target.value;
                      const autoName = `${getDepartmentShortCode(newClassForm.department)}-${sem}${newClassForm.section}`;
                      setNewClassForm({
                        ...newClassForm,
                        semester: sem,
                        name: autoName,
                      });
                    }}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-bold focus:outline-hidden focus:border-black"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={String(s)}>Semester {s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Section *</label>
                  <select
                    required
                    value={newClassForm.section}
                    onChange={(e) => {
                      const sec = e.target.value;
                      const autoName = `${getDepartmentShortCode(newClassForm.department)}-${newClassForm.semester}${sec}`;
                      setNewClassForm({
                        ...newClassForm,
                        section: sec,
                        name: autoName,
                      });
                    }}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-bold focus:outline-hidden focus:border-black"
                  >
                    {['A', 'B', 'C', 'D'].map((sec) => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                <span className="text-[10px] font-bold text-gray-500 uppercase">Auto-Generated Classroom Name</span>
                <span className="font-mono text-xs font-black text-slate-900">{newClassForm.name}</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Room *</label>
                  <select
                    required
                    value={newClassForm.roomNumber}
                    onChange={(e) => setNewClassForm({ ...newClassForm, roomNumber: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-black"
                  >
                    {availableRoomOptions.map((room) => (
                      <option key={room} value={room}>
                        {room}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Academic Year *</label>
                  <select
                    required
                    value={newClassForm.academicYear}
                    onChange={(e) => setNewClassForm({ ...newClassForm, academicYear: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-black"
                  >
                    <option value="2026-27">2026-27</option>
                    <option value="2025-26">2025-26</option>
                    <option value="2027-28">2027-28</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Appointed Class Teacher (Mentor) *</label>
                <select
                  required
                  value={newClassForm.classTeacherId}
                  onChange={(e) => setNewClassForm({ ...newClassForm, classTeacherId: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-medium focus:outline-hidden focus:border-black"
                >
                  <option value="">Select Class Teacher...</option>
                  {activeClassTeachers.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {ct.name} ({ct.department || 'Class Teacher'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold text-gray-600 uppercase">Join Code (Auto-Generated, Optional Override)</label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewClassForm({
                        ...newClassForm,
                        joinCode: generateJoinCode(newClassForm.department, newClassForm.semester, newClassForm.section),
                      })
                    }
                    className="text-[10px] font-bold text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <RefreshCw size={10} /> Regenerate
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={16}
                  placeholder={editingClassroom ? 'Leave blank to keep existing join code' : 'Auto-generated'}
                  value={newClassForm.joinCode}
                  onChange={(e) => setNewClassForm({ ...newClassForm, joinCode: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '') })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-mono font-bold uppercase focus:outline-hidden focus:border-black"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateClassModalOpen(false);
                    setEditingClassroom(null);
                  }}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isClassActionLoading}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isClassActionLoading && <RefreshCw size={14} className="animate-spin" />}
                  <span>{editingClassroom ? 'Save Changes' : 'Create Classroom'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 12. Created Classroom Celebration / Join Code Showcase Modal */}
      {createdClassResult && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <Sparkles size={24} />
            </div>
            <h3 className="text-base font-black text-gray-900">Classroom Created!</h3>
            <p className="text-xs text-gray-500">
              <strong>{createdClassResult.name}</strong> (Semester {createdClassResult.semester}, Section {createdClassResult.section}) has been registered in the database.
            </p>

            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/90 text-center">
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Classroom Join Code</div>
              <div className="text-2xl font-black font-mono text-gray-900 tracking-wider my-1">
                {createdClassResult.joinCode}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdClassResult.joinCode);
                  showToast('Join code copied to clipboard!', 'info');
                }}
                className="mt-1 px-3 py-1 rounded-lg bg-gray-200/80 hover:bg-gray-300 text-gray-800 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
              >
                <Copy size={12} />
                <span>Copy Join Code</span>
              </button>
            </div>

            <p className="text-[11px] text-gray-400">
              Share this secret join code with students so they can submit join requests for this section.
            </p>

            <button
              onClick={() => setCreatedClassResult(null)}
              className="w-full py-2.5 rounded-xl bg-black text-white font-bold text-xs hover:bg-gray-800 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}

      <EditSubjectModal
        subject={editingSubject}
        isSubmitting={isSubjectActionLoading}
        onClose={() => setEditingSubject(null)}
        onSave={async (subjectId, params) => {
          setIsSubjectActionLoading(true);
          try {
            return await updateSubject(subjectId, params);
          } finally {
            setIsSubjectActionLoading(false);
          }
        }}
      />

      <DeleteSubjectModal
        subject={deletingSubject}
        isSubmitting={isSubjectActionLoading}
        onClose={() => setDeletingSubject(null)}
        onConfirm={async (subjectId) => {
          setIsSubjectActionLoading(true);
          try {
            return await deleteSubject(subjectId);
          } finally {
            setIsSubjectActionLoading(false);
          }
        }}
      />

      {/* 13. Create Subject Modal */}
      {isCreateSubjectModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">Curriculum Setup</span>
                <h3 className="text-base font-black text-gray-900 mt-0.5">Register New Subject</h3>
                <p className="text-xs text-gray-400">Add an institutional course to the academic curriculum.</p>
              </div>
              <button onClick={() => setIsCreateSubjectModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubjectSubmit} className="space-y-3 pt-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Subject Code * (e.g. BCS401)</label>
                <input
                  type="text"
                  placeholder="e.g. BCS401"
                  value={newSubjectForm.code}
                  onChange={(e) => setNewSubjectForm({ ...newSubjectForm, code: e.target.value.toUpperCase() })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 font-mono font-bold uppercase focus:outline-hidden focus:border-black"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Subject Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Operating Systems"
                  value={newSubjectForm.name}
                  onChange={(e) => setNewSubjectForm({ ...newSubjectForm, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 font-bold focus:outline-hidden focus:border-black"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Semester</label>
                  <select
                    value={newSubjectForm.semester}
                    onChange={(e) => setNewSubjectForm({ ...newSubjectForm, semester: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-bold focus:outline-hidden focus:border-black"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Credits</label>
                  <select
                    value={newSubjectForm.credits}
                    onChange={(e) => setNewSubjectForm({ ...newSubjectForm, credits: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-bold focus:outline-hidden focus:border-black"
                  >
                    {[1, 2, 3, 4, 5, 6].map((c) => (
                      <option key={c} value={c}>{c} Credits</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Department</label>
                <DepartmentSelectField
                  value={newSubjectForm.department}
                  onChange={(val) => setNewSubjectForm({ ...newSubjectForm, department: val })}
                  required
                  selectClassName="w-full p-2.5 rounded-xl border border-gray-200 font-medium focus:outline-hidden focus:border-black text-xs"
                  inputClassName="w-full p-2.5 rounded-xl border border-gray-200 font-medium focus:outline-hidden focus:border-black text-xs"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateSubjectModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isClassActionLoading}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isClassActionLoading && <RefreshCw size={14} className="animate-spin" />}
                  <span>Create Subject</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 14. Reassign Course Faculty Modal */}
      {reassigningSubject && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200 space-y-4">
            <div>
              <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">Course Reassignment</span>
              <h3 className="text-base font-black text-gray-900 mt-0.5">Reassign Course Faculty</h3>
              <p className="text-xs text-gray-500 mt-1">
                Allot a new active teacher for <strong>{reassigningSubject.subjectCode} - {reassigningSubject.subjectName}</strong>.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block text-[10px] font-bold text-gray-600 uppercase">Appoint New Faculty</label>
              <select
                value={reassignTeacherId}
                onChange={(e) => setReassignTeacherId(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-gray-200 font-medium text-xs focus:outline-hidden focus:border-black"
              >
                <option value="">Select an active subject teacher...</option>
                {activeSubjectTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.department || 'Faculty'})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReassigningSubject(null)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold text-xs hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReassignTeacherSubmit}
                disabled={isClassActionLoading || !reassignTeacherId}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                {isClassActionLoading ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
                <span>Confirm Reassignment</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 15. Remove Course Faculty Confirmation Modal */}
      {teacherRemoveConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200 space-y-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
              <AlertTriangle size={20} />
            </div>
            <h3 className="text-sm font-black text-gray-900">Remove Course Allotment?</h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              Are you sure you want to remove <strong>{teacherRemoveConfirm.teacherName}</strong> from teaching <strong>{teacherRemoveConfirm.subjectName}</strong> in this classroom?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 text-xs">
              <button
                type="button"
                onClick={() => setTeacherRemoveConfirm(null)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRemoveTeacherSubmit}
                disabled={isClassActionLoading}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {isClassActionLoading ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>Remove Assignment</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 16. Inspect Audit Event Details Modal */}
      {inspectingAuditLog && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-3xl p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-start justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gray-100 text-gray-800 flex items-center justify-center">
                  <Shield size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Audit Log Entry</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${inspectingAuditLog.status === 'success'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : inspectingAuditLog.status === 'warning'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : inspectingAuditLog.status === 'error'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                    >
                      {inspectingAuditLog.status}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-gray-900 mt-0.5">{inspectingAuditLog.action}</h3>
                </div>
              </div>
              <button
                onClick={() => setInspectingAuditLog(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Event UUID & Copy */}
              <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block">Event ID (UUID)</span>
                  <span className="font-mono text-gray-800 text-[11px] truncate block select-all">{inspectingAuditLog.id}</span>
                </div>
                <button
                  onClick={() => handleCopyLogId(inspectingAuditLog.id)}
                  className="px-2.5 py-1.5 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl text-[11px] font-bold text-gray-700 flex items-center gap-1 shrink-0"
                >
                  {copiedLogId === inspectingAuditLog.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiedLogId === inspectingAuditLog.id ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Performer & Target Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 space-y-1">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block">Performed By</span>
                  <div className="font-bold text-gray-900 text-xs">{inspectingAuditLog.performedBy}</div>
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-200/70 text-gray-700 uppercase tracking-wider">
                    {inspectingAuditLog.performerRole}
                  </span>
                </div>

                <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 space-y-1">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide block">Target Resource</span>
                  <div className="font-bold text-gray-900 text-xs">{inspectingAuditLog.targetResource}</div>
                  <div className="text-[10px] text-gray-500 font-mono flex items-center gap-1 mt-0.5">
                    <Clock size={11} className="text-gray-400" />
                    <span>{inspectingAuditLog.timestamp}</span>
                  </div>
                </div>
              </div>

              {/* Event Details */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block">Event Details</span>
                <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-100 text-gray-700 text-xs leading-relaxed font-normal whitespace-pre-wrap">
                  {inspectingAuditLog.details}
                </div>
              </div>

              {/* Security Ledger Notice */}
              <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-100 flex items-start gap-2.5 text-blue-900">
                <Info size={15} className="text-blue-600 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed text-blue-800">
                  {isSupabaseConfigured
                    ? 'Append-only audit event: Recorded with a verified server timestamp. Retroactive edits or deletions are blocked.'
                    : 'Demonstration log event: Recorded in local memory for this academic session. No passwords, session secrets, or private API keys are ever stored.'}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setInspectingAuditLog(null)}
                className="px-4 py-2 bg-black hover:bg-gray-800 text-white rounded-xl text-xs font-bold transition-colors"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. Logout Confirmation Dialog */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold mb-3">
              <LogOut size={22} />
            </div>
            <h3 className="text-base font-black text-gray-900 mb-1">Confirm Administrator Logout</h3>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              Are you sure you want to log out of your session as <strong>Administrator ({currentUser?.name || 'Authorized Admin'})</strong>? You will be safely signed out and redirected to the login screen.
            </p>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setIsLogoutModalOpen(false)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setIsLogoutModalOpen(false);
                  if (onLogout) {
                    onLogout();
                  } else {
                    showToast('Logged out of Academio Administrator Console', 'info');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <LogOut size={14} />
                <span>Yes, Log Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12. Phase 6: Semester Promotion Modal */}
      {isPromoteCohortModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold mb-3">
              <GraduationCap size={22} />
            </div>
            <h3 className="text-base font-black text-gray-900 mb-1">Promote Classroom Cohort</h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Advance an entire section of active enrolled students to the next academic semester or new classroom.
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!promoteSourceClassId) {
                  showToast('Please select a source classroom to promote', 'warning');
                  return;
                }
                setIsPromotingCohort(true);
                try {
                  const res = await promoteClassroomStudents(
                    promoteSourceClassId,
                    Number(promoteTargetSemester),
                    promoteTargetClassId || undefined
                  );
                  if (res?.success === false || res?.error) return;
                  setIsPromoteCohortModalOpen(false);
                  setPromoteSourceClassId('');
                  setPromoteTargetClassId('');
                } finally {
                  setIsPromotingCohort(false);
                }
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Source Classroom *</label>
                <select
                  value={promoteSourceClassId}
                  onChange={(e) => {
                    setPromoteSourceClassId(e.target.value);
                    const selected = classes.find((c) => c.id === e.target.value);
                    if (selected) {
                      setPromoteTargetSemester(Number(selected.semester) + 1);
                    }
                  }}
                  required
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-purple-600"
                >
                  <option value="">Select source classroom...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Sem {c.semester} • {c.totalStudents} students)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">Target Semester *</label>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    value={promoteTargetSemester}
                    onChange={(e) => setPromoteTargetSemester(Number(e.target.value))}
                    required
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">Target Classroom (Optional)</label>
                  <select
                    value={promoteTargetClassId}
                    onChange={(e) => setPromoteTargetClassId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-purple-600"
                  >
                    <option value="">Keep same classroom</option>
                    {classes
                      .filter((c) => c.id !== promoteSourceClassId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Sem {c.semester})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-[11px] text-blue-900 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-blue-600" />
                  <span>Audited Batch Promotion</span>
                </div>
                <p className="text-blue-700 text-[10.5px]">
                  All active enrollments in the source classroom will have their semester updated and a system audit log created.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPromoteCohortModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPromotingCohort}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <GraduationCap size={14} />
                  <span>{isPromotingCohort ? 'Promoting...' : 'Confirm Promotion'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 13. Phase 6: Academic Year Rollover Modal */}
      {isRolloverModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold mb-3">
              <RotateCcw size={22} />
            </div>
            <h3 className="text-base font-black text-gray-900 mb-1">Academic Year Rollover</h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Transition the institutional calendar forward to a new academic year session (e.g. 2025-26 → 2026-27).
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setIsRollingOver(true);
                try {
                  const res = await rolloverAcademicYear(rolloverTargetYear, rolloverSemesterType);
                  if (res && !res.success) return;
                  setIsRolloverModalOpen(false);
                } finally {
                  setIsRollingOver(false);
                }
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">New Academic Year *</label>
                <input
                  type="text"
                  placeholder="e.g. 2026-27"
                  value={rolloverTargetYear}
                  onChange={(e) => setRolloverTargetYear(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Semester Cycle Type *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRolloverSemesterType('ODD')}
                    className={`py-2 rounded-xl font-bold text-xs border text-center transition-all ${rolloverSemesterType === 'ODD'
                        ? 'bg-amber-500 text-white border-amber-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                  >
                    ODD (Sem 1, 3, 5, 7)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRolloverSemesterType('EVEN')}
                    className={`py-2 rounded-xl font-bold text-xs border text-center transition-all ${rolloverSemesterType === 'EVEN'
                        ? 'bg-amber-500 text-white border-amber-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                  >
                    EVEN (Sem 2, 4, 6, 8)
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100 text-[11px] text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle size={14} className="text-amber-600" />
                  <span>Institutional Notice</span>
                </div>
                <p className="text-amber-700 text-[10.5px]">
                  Current active academic year ({academicConfig?.academicYear || '2025-26'}) will be updated. All subsequent attendance and timetable records will reference the new academic session.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRolloverModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRollingOver}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50"
                >
                  <RotateCcw size={14} />
                  <span>{isRollingOver ? 'Rolling Over...' : 'Apply Year Rollover'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 14. Phase 6: Classroom Timetable Inspector & Scheduler Modal */}
      {inspectingTimetableClass && (
        <ClassroomTimetableModal
          classroom={inspectingTimetableClass}
          timetables={timetables}
          subjects={subjects}
          facultyList={activeSubjectTeachers}
          allocations={allSubjectAllocations}
          teachingRequests={teachingRequests}
          onUpsertPeriod={upsertTimetableEntry}
          onDeletePeriod={deleteTimetableEntry}
          onClose={() => setInspectingTimetableClass(null)}
          onValidationError={(msg) => showToast(msg, 'error')}
          initialDay={timetableDayFilter}
        />
      )}
    </div>
  );
};
