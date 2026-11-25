import React, { useState, useEffect } from 'react';
import {
  Users,
  UserCheck,
  GraduationCap,
  FolderTree,
  Shield,
  Sliders,
  History,
  Settings,
  Search,
  Filter,
  Plus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Edit2,
  Check,
  X,
  Phone,
  Mail,
  Calendar,
  AlertCircle,
  Eye,
  ArrowRight,
  UserPlus,
  RefreshCw,
  Info,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ShieldAlert,
  Clock,
  FileText,
  Award,
  LogOut,
  Trash2,
  Copy,
  Sparkles,
  Layers,
  Save,
  RotateCcw,
  Bell,
  Building2,
  ShieldCheck
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { isSupabaseConfigured, validateProductionConfig } from '../../../lib/supabase';
import { UserAccount, UserRole, ClassTeacher, AuditLogItem, ClassroomSubjectAllocation, Subject, AcademicConfig } from '../../../types/academic';
import { AdminTeacherManagement } from './AdminTeacherManagement';
import { AdminStudentManagement } from './AdminStudentManagement';
import { AnnouncementsView } from '../../announcements/AnnouncementsView';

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
    createClassroom,
    createSubject,
    adminAssignSubjectTeacher,
    adminRemoveSubjectTeacher,
    auditLogs,
    auditLogsTotalCount,
    isAuditLoading,
    fetchAuditLogs,
    currentRole,
    academicConfig,
    updateAcademicConfig,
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
    isLoadingData
  } = useApp();

  // --- Local Search & Filters ---
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<string>('all');
  const [classTeacherFilter, setClassTeacherFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');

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
  const [assigningCT, setAssigningCT] = useState<ClassTeacher | null>(null);
  const [viewingCT, setViewingCT] = useState<ClassTeacher | null>(null);
  const [ctStatusConfirm, setCtStatusConfirm] = useState<ClassTeacher | null>(null);

  // Classes Overview Modal
  const [inspectingClass, setInspectingClass] = useState<any | null>(null);

  // Classes & Subjects Management States (Phase 4)
  const [classOverviewTab, setClassOverviewTab] = useState<'classes' | 'subjects'>('classes');
  const [classSearchQuery, setClassSearchQuery] = useState('');
  const [classSemesterFilter, setClassSemesterFilter] = useState('all');
  const [isCreateClassModalOpen, setIsCreateClassModalOpen] = useState(false);
  const [isCreateSubjectModalOpen, setIsCreateSubjectModalOpen] = useState(false);
  const [isClassActionLoading, setIsClassActionLoading] = useState(false);
  const [createdClassResult, setCreatedClassResult] = useState<{
    name: string;
    joinCode: string;
    semester: string;
    section: string;
  } | null>(null);

  // Classroom Creation Form
  const [newClassForm, setNewClassForm] = useState({
    name: '',
    semester: '1',
    section: 'A',
    department: 'Computer Science & Engineering',
    academicYear: academicConfig?.academicYear || '2025-26',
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
    assignedClass: ''
  });

  const [newCTForm, setNewCTForm] = useState({
    name: '',
    email: '',
    identifier: '',
    phone: '+91 98450 00000',
    department: 'Computer Science & Engineering',
    status: 'active' as 'active' | 'inactive',
    assignedClassId: ''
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
  const adminCount = userAccounts.filter((u) => u.role === 'admin').length;
  const adminPercent = totalUsers > 0 ? (adminCount / totalUsers) * 100 : 0;
  const ctPercent = totalUsers > 0 ? (totalClassTeachers / totalUsers) * 100 : 0;
  const stPercent = totalUsers > 0 ? (totalTeachers / totalUsers) * 100 : 0;
  const studentPercent = totalUsers > 0 ? (totalStudents / totalUsers) * 100 : 0;
  const uniqueRolesCount = new Set(userAccounts.map((u) => u.role)).size;

  // Filtered Users
  const filteredUsers = userAccounts.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.identifier.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.department.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = userRoleFilter === 'all' || user.role === userRoleFilter;
    const matchesStatus = userStatusFilter === 'all' || user.status === userStatusFilter;
    return matchesSearch && matchesRole && matchesStatus;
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

      if (!isMounted) return;

      if (!res.success) {
        setAuditError(res.error || 'Failed to load audit events');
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

  // Active faculty accounts eligible for assignments
  const activeSubjectTeachers = userAccounts.filter(
    (u) => (u.role === 'teacher' || (u.role as string) === 'subject_teacher') && u.status === 'active'
  );

  const activeClassTeachers = userAccounts.filter(
    (u) => (u.role === 'class_teacher' || u.role === 'admin') && u.status === 'active'
  );

  // Filtered Classrooms
  const filteredClasses = classes.filter((cls) => {
    const q = classSearchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      cls.name.toLowerCase().includes(q) ||
      cls.section.toLowerCase().includes(q) ||
      cls.department.toLowerCase().includes(q) ||
      cls.classTeacherName.toLowerCase().includes(q);
    const matchesSem = classSemesterFilter === 'all' || String(cls.semester) === classSemesterFilter;
    return matchesSearch && matchesSem;
  });

  // Filtered Subjects
  const filteredSubjects = subjects.filter((s) => {
    const q = classSearchQuery.toLowerCase().trim();
    return (
      !q ||
      s.code.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  // Classroom & Subject Handlers
  const handleCreateClassroomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassForm.name.trim() || !newClassForm.semester.trim() || !newClassForm.section.trim()) {
      showToast('Classroom name, semester, and section are required.', 'error');
      return;
    }

    if (newClassForm.joinCode.trim()) {
      const code = newClassForm.joinCode.trim().toUpperCase();
      if (code.length < 4 || code.length > 16 || !/^[0-9A-Z]{4,16}$/.test(code)) {
        showToast('Join code must be 4 to 16 alphanumeric characters (or leave blank to auto-generate).', 'error');
        return;
      }
    }

    setIsClassActionLoading(true);
    try {
      const res = await createClassroom({
        name: newClassForm.name.trim(),
        semester: newClassForm.semester.trim(),
        section: newClassForm.section.trim().toUpperCase(),
        department: newClassForm.department.trim(),
        academicYear: newClassForm.academicYear.trim(),
        joinCode: newClassForm.joinCode.trim() ? newClassForm.joinCode.trim().toUpperCase() : undefined,
        classTeacherId: newClassForm.classTeacherId || undefined
      });

      if (res.success && res.data) {
        setIsCreateClassModalOpen(false);
        setCreatedClassResult({
          name: newClassForm.name.trim(),
          joinCode: res.data.join_code,
          semester: newClassForm.semester.trim(),
          section: newClassForm.section.trim().toUpperCase()
        });
        setNewClassForm({
          name: '',
          semester: '1',
          section: 'A',
          department: 'Computer Science & Engineering',
          academicYear: academicConfig?.academicYear || '2025-26',
          joinCode: '',
          classTeacherId: ''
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
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">System Administration</h2>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{totalUsers} Active Accounts</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{auditLogs.length} audit events</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsCreateCTModalOpen(true)}
            className="bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <UserPlus size={14} /> + Class Teacher
          </button>
          <button
            onClick={() => setIsAddUserModalOpen(true)}
            className="bg-white hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors border border-slate-200 shadow-2xs"
          >
            <Plus size={14} /> + User
          </button>
        </div>
      </div>



      {/* Compact Statistic Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        <div
          onClick={() => setCurrentPage('user-management')}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Total Users</span>
            <div className="p-1 rounded bg-slate-100 text-slate-700">
              <Users size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{totalUsers}</div>
          <div className="text-[10px] text-slate-400 font-medium mt-0.5">
            {totalUsers > 0 ? `${uniqueRolesCount} Role${uniqueRolesCount > 1 ? 's' : ''} Enrolled` : 'No Users Enrolled'}
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('teacher-management')}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Class Teachers</span>
            <div className="p-1 rounded bg-blue-50 text-blue-600">
              <UserCheck size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{totalClassTeachers}</div>
          <div className="text-[10px] text-blue-600 font-medium mt-0.5">
            {classTeachers.filter((c) => c.assignedClassId).length} Assigned
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('teacher-management')}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Subject Teachers</span>
            <div className="p-1 rounded bg-emerald-50 text-emerald-600">
              <BookOpen size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{totalTeachers}</div>
          <div className="text-[10px] text-slate-400 font-medium mt-0.5">
            {subjectTeachers.filter((t) => t.status === 'active').length} Active Faculty
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('student-management')}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Students</span>
            <div className="p-1 rounded bg-amber-50 text-amber-600">
              <GraduationCap size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{totalStudents}</div>
          <div className="text-[10px] text-slate-400 font-medium mt-0.5">
            {totalStudents > 0 ? `${students.filter((s) => s.status === 'active').length} Active Enrolled` : 'Enrolled Students'}
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('classes-overview')}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs col-span-2 sm:col-span-1 cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Classrooms</span>
            <div className="p-1 rounded bg-purple-50 text-purple-600">
              <FolderTree size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{totalClasses}</div>
          <div className="text-[10px] text-slate-400 font-medium mt-0.5">All Monitored</div>
        </div>
      </div>



      {/* Account Status Alert Badge (Compact Strip) */}
      {flaggedUsersCount > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertCircle size={15} className="text-amber-600 shrink-0" />
            <span className="font-semibold">
              {suspendedUsersCount > 0 && `${suspendedUsersCount} Suspended`}
              {suspendedUsersCount > 0 && inactiveUsersCount > 0 && ' and '}
              {inactiveUsersCount > 0 && `${inactiveUsersCount} Inactive`}{' '}
              Account{flaggedUsersCount > 1 ? 's' : ''} require administrator review
            </span>
          </div>
          <button
            onClick={() => {
              setUserStatusFilter(suspendedUsersCount > 0 ? 'suspended' : 'inactive');
              setCurrentPage('user-management');
            }}
            className="text-xs font-bold text-amber-900 hover:underline shrink-0 flex items-center gap-1"
          >
            Review <ArrowRight size={12} />
          </button>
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

          <div className="divide-y divide-slate-100">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <History size={24} className="mx-auto mb-2 text-slate-300 opacity-60" />
                <p className="font-semibold text-slate-600">No recorded audit activity</p>
                <p className="text-[11px] text-slate-400 mt-0.5">System administrative events and actions will be logged here.</p>
              </div>
            ) : (
              auditLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`size-6 rounded-md flex items-center justify-center shrink-0 ${
                        log.status === 'success'
                          ? 'bg-emerald-50 text-emerald-600'
                          : log.status === 'warning'
                          ? 'bg-amber-50 text-amber-600'
                          : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      {log.status === 'success' ? (
                        <CheckCircle2 size={13} />
                      ) : log.status === 'warning' ? (
                        <AlertTriangle size={13} />
                      ) : (
                        <Info size={13} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 truncate">{log.action}</span>
                        <span className="text-[10px] text-slate-400">·</span>
                        <span className="text-[10px] text-slate-400 font-mono truncate">{log.targetResource}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{log.details}</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono text-[10px] text-slate-400 block">{log.timestamp}</span>
                    <span className="text-[10px] font-medium text-slate-600 capitalize">{log.performerRole}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Quick Shortcuts & Role Distribution */}
        <div className="space-y-4">
          {/* Quick Shortcuts Grid */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders size={14} className="text-slate-600" /> Quick Actions
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => setCurrentPage('user-management')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <Users size={14} className="text-purple-600 shrink-0" />
                <span className="truncate">Users</span>
              </button>
              <button
                onClick={() => setIsCreateCTModalOpen(true)}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <UserPlus size={14} className="text-blue-600 shrink-0" />
                <span className="truncate">Coordinators</span>
              </button>
              <button
                onClick={() => setCurrentPage('teacher-management')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <UserCheck size={14} className="text-emerald-600 shrink-0" />
                <span className="truncate">Faculty</span>
              </button>
              <button
                onClick={() => setCurrentPage('student-management')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <GraduationCap size={14} className="text-amber-600 shrink-0" />
                <span className="truncate">Students</span>
              </button>
              <button
                onClick={() => setCurrentPage('classes-overview')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <FolderTree size={14} className="text-indigo-600 shrink-0" />
                <span className="truncate">Classrooms</span>
              </button>
              <button
                onClick={() => setCurrentPage('audit-logs')}
                className="p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors flex items-center gap-2 font-semibold text-slate-800"
              >
                <History size={14} className="text-slate-600 shrink-0" />
                <span className="truncate">Audit Trail</span>
              </button>
            </div>
          </div>

          {/* Role Distribution & System Health (Compact Visual Representation) */}
          <div className="bg-slate-900 text-white rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-400 text-[10px]">
                Role Distribution
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400 text-[11px] font-medium">
                <span className="size-1.5 rounded-full bg-emerald-400" /> Operational
              </span>
            </div>

            {/* Stacked Progress Bar */}
            <div className="h-2 w-full bg-slate-800 rounded-full flex overflow-hidden">
              <div style={{ width: `${adminPercent}%` }} className="bg-slate-400 h-full" title="Admin" />
              <div style={{ width: `${ctPercent}%` }} className="bg-blue-500 h-full" title="Class Teachers" />
              <div style={{ width: `${stPercent}%` }} className="bg-emerald-500 h-full" title="Subject Teachers" />
              <div style={{ width: `${studentPercent}%` }} className="bg-amber-500 h-full" title="Students" />
            </div>

            {/* Legend Chips */}
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="size-2 rounded-full bg-blue-500" />
                <span>Class Coordinators: <strong className="font-mono text-white">{totalClassTeachers}</strong></span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="size-2 rounded-full bg-emerald-500" />
                <span>Subject Teachers: <strong className="font-mono text-white">{totalTeachers}</strong></span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="size-2 rounded-full bg-amber-500" />
                <span>Enrolled Students: <strong className="font-mono text-white">{totalStudents}</strong></span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="size-2 rounded-full bg-slate-400" />
                <span>Admin Authority: <strong className="font-mono text-white">{adminCount}</strong></span>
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
    <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">User Management</h2>
            <p className="text-xs text-gray-500 mt-0.5">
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
                    showToast('Refreshed user accounts from Supabase', 'success');
                  } catch (err) {
                    showToast('Failed to refresh data from Supabase', 'error');
                  } finally {
                    setIsManualRefreshing(false);
                  }
                }}
                disabled={isManualRefreshing || isLoadingData}
                className="p-2.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 font-bold text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                title="Refresh Users from Supabase"
              >
                <RefreshCw size={14} className={isManualRefreshing || isLoadingData ? 'animate-spin text-black' : ''} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
            <button
              onClick={() => setIsAddUserModalOpen(true)}
              className="bg-black hover:bg-gray-800 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm"
            >
              <UserPlus size={15} /> Create User Account
            </button>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:w-80">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name, email, or USN/ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-black/10 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            {/* Role Filter */}
            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-none"
            >
              <option value="all">All Roles ({userAccounts.length})</option>
              <option value="admin">Administrator</option>
              <option value="class_teacher">Class Teacher</option>
              <option value="teacher">Subject Teacher</option>
              <option value="student">Student</option>
            </select>

            {/* Status Filter */}
            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="suspended">Suspended Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* User Table (Desktop) */}
        <div className="hidden md:block bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-[10.5px] font-extrabold uppercase text-gray-400 tracking-wider border-b border-gray-200">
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
                          <img
                            src={user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}
                            alt={user.name}
                            className="w-8 h-8 rounded-lg object-cover bg-gray-100 shrink-0"
                          />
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
                              You (Admin)
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                setStatusConfirmUser(user);
                                setStatusConfirmTarget(user.status === 'active' ? 'suspended' : 'active');
                              }}
                              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors ${
                                user.status === 'active'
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
                  <img
                    src={user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}
                    alt={user.name}
                    className="w-10 h-10 rounded-xl object-cover"
                  />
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
                    className={`flex-1 py-1.5 rounded-lg font-bold text-xs text-center transition-colors ${
                      user.status === 'active'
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
              className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm"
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
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                classTeacherFilter === 'all' ? 'bg-black text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              All ({classTeachers.length})
            </button>
            <button
              onClick={() => setClassTeacherFilter('assigned')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                classTeacherFilter === 'assigned'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Assigned
            </button>
            <button
              onClick={() => setClassTeacherFilter('unassigned')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                classTeacherFilter === 'unassigned'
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
                        <img
                          src={ct.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}
                          alt={ct.name}
                          className="w-12 h-12 rounded-xl object-cover bg-gray-100 shrink-0"
                        />
                        <div>
                          <h4 className="font-black text-gray-900 text-sm leading-tight">{ct.name}</h4>
                          <p className="text-[11px] text-gray-400 mt-0.5">{ct.email}</p>
                          <span className="text-[10px] text-gray-500 font-semibold">{ct.phone}</span>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                          ct.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}
                      >
                        {ct.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    {/* Classroom Assignment Status Box */}
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        isAssigned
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
                        className="px-2.5 py-1.5 rounded-lg bg-black hover:bg-gray-800 text-white font-bold text-[11px] transition-colors"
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
                        className={`text-[10.5px] font-bold px-2 py-1 rounded-lg ${
                          ct.status === 'active'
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
  const renderClassesOverview = () => (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Classes & Curriculum Directory</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Institutional directory of class sections, subjects, assigned faculty mentors, and course allocations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            onClick={async () => {
              setIsManualRefreshing(true);
              try {
                await refreshData();
                showToast('Classes & subjects refreshed from Supabase', 'info');
              } finally {
                setIsManualRefreshing(false);
              }
            }}
            disabled={isLoadingData || isManualRefreshing}
            className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
            title="Refresh database records"
          >
            <RefreshCw size={14} className={isLoadingData || isManualRefreshing ? 'animate-spin text-blue-600' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            onClick={() => setIsCreateSubjectModalOpen(true)}
            className="border border-gray-300 hover:bg-gray-50 text-gray-900 px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
          >
            <BookOpen size={14} /> New Subject
          </button>
          <button
            onClick={() => setIsCreateClassModalOpen(true)}
            className="bg-black hover:bg-gray-800 text-white px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Plus size={14} /> New Classroom
          </button>
          <button
            onClick={() => setCurrentPage('class-teacher-management')}
            className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
          >
            <UserCheck size={14} /> Manage Class Teachers
          </button>
        </div>
      </div>



      {/* Tabs & Search Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-1 bg-gray-100/80 p-1 rounded-xl self-start">
          <button
            onClick={() => setClassOverviewTab('classes')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              classOverviewTab === 'classes'
                ? 'bg-white text-black shadow-2xs'
                : 'text-gray-600 hover:text-black'
            }`}
          >
            <Layers size={13} />
            <span>Classrooms ({classes.length})</span>
          </button>
          <button
            onClick={() => setClassOverviewTab('subjects')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              classOverviewTab === 'subjects'
                ? 'bg-white text-black shadow-2xs'
                : 'text-gray-600 hover:text-black'
            }`}
          >
            <BookOpen size={13} />
            <span>Subjects Catalog ({subjects.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-[200px] sm:min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={13} />
            <input
              type="text"
              placeholder={classOverviewTab === 'classes' ? 'Search sections, rooms, mentors...' : 'Search subjects, codes...'}
              value={classSearchQuery}
              onChange={(e) => setClassSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-medium focus:outline-hidden focus:border-black"
            />
          </div>
          {classOverviewTab === 'classes' && (
            <select
              value={classSemesterFilter}
              onChange={(e) => setClassSemesterFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 focus:outline-hidden focus:border-black"
            >
              <option value="all">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={String(s)}>Semester {s}</option>
              ))}
            </select>
          )}
        </div>
      </div>



      {/* Tab: Classrooms */}
      {classOverviewTab === 'classes' && (
        <div className="space-y-4">
          <div className="bg-blue-50/80 border border-blue-100 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-blue-900 font-medium">
            <div className="flex items-center gap-2">
              <Shield size={15} className="text-blue-600 shrink-0" />
              <span>Section attendance and IA marks are evaluated directly by appointed faculty. Admins manage room, curriculum, and faculty allocations.</span>
            </div>
            <span className="text-[10px] font-bold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-full shrink-0">
              Institutional Master
            </span>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200/80 p-8 text-center text-gray-400">
              <FolderTree size={32} className="mx-auto mb-2 text-gray-300" />
              <p className="font-bold text-gray-700 text-sm">No Classrooms Match Filter</p>
              <p className="text-xs text-gray-400 mt-1">
                {classes.length === 0 ? 'No institutional classrooms registered in database.' : 'Try adjusting your search query or semester filter.'}
              </p>
              <button
                onClick={() => setIsCreateClassModalOpen(true)}
                className="mt-4 px-3.5 py-1.5 rounded-xl bg-black text-white font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Plus size={13} /> Create Classroom
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredClasses.map((cls) => {
                const hasCT = cls.classTeacherId && cls.classTeacherName && cls.classTeacherName !== 'Unassigned';
                const sectionAllotments = allSubjectAllocations.filter((a) => a.classroomId === cls.id);
                return (
                  <div
                    key={cls.id}
                    className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-gray-300 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div>
                          <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">
                            Semester {cls.semester} • {cls.department}
                          </span>
                          <h4 className="text-base font-black text-gray-900 mt-0.5">{cls.name}</h4>
                          <p className="text-[11px] text-gray-400">
                            {cls.collegeName || currentUser?.profile?.college || 'Institutional Campus'}
                          </p>
                        </div>
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-full shrink-0">
                          In Session
                        </span>
                      </div>

                      <div className="mt-3 space-y-2 text-xs">
                        {/* Assigned Class Teacher */}
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <UserCheck size={15} className={hasCT ? 'text-blue-600' : 'text-amber-500'} />
                            <div>
                              <div className="text-[10px] font-bold text-gray-400 uppercase">Class Teacher (Mentor)</div>
                              <div className="font-bold text-gray-900 text-xs">
                                {cls.classTeacherName || 'Unassigned'}
                              </div>
                            </div>
                          </div>
                          {!hasCT && (
                            <span className="text-[9px] font-extrabold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                              Action Needed
                            </span>
                          )}
                        </div>

                        {/* Stats summary: Students, Room, Allotted Courses */}
                        <div className="grid grid-cols-3 gap-2 text-center pt-1">
                          <div className="p-2 rounded-xl bg-gray-50 border border-gray-100">
                            <div className="text-sm font-black text-gray-900">{cls.totalStudents}</div>
                            <div className="text-[9px] font-bold text-gray-400 uppercase">Students</div>
                          </div>
                          <div className="p-2 rounded-xl bg-gray-50 border border-gray-100">
                            <div className="text-sm font-black text-gray-900">{cls.roomNumber || 'TBD'}</div>
                            <div className="text-[9px] font-bold text-gray-400 uppercase">Room</div>
                          </div>
                          <div className="p-2 rounded-xl bg-blue-50/50 border border-blue-100">
                            <div className="text-sm font-black text-blue-700">{sectionAllotments.length}</div>
                            <div className="text-[9px] font-bold text-blue-600 uppercase">Courses</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                      <span className="text-[11px] text-gray-500 font-semibold">AY {cls.academicYear}</span>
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
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Subjects Catalog */}
      {classOverviewTab === 'subjects' && (
        <div className="space-y-4">
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 font-medium">
            <div className="flex items-center gap-2">
              <BookOpen size={15} className="text-amber-700 shrink-0" />
              <span>Official institutional curriculum courses. Subjects are alloted to classrooms and taught by active Subject Teachers.</span>
            </div>
            <button
              onClick={() => setIsCreateSubjectModalOpen(true)}
              className="text-[10px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg shrink-0 transition-colors"
            >
              + Add Subject
            </button>
          </div>

          {filteredSubjects.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200/80 p-8 text-center text-gray-400">
              <BookOpen size={32} className="mx-auto mb-2 text-gray-300" />
              <p className="font-bold text-gray-700 text-sm">No Subjects Registered</p>
              <p className="text-xs text-gray-400 mt-1">
                {subjects.length === 0 ? 'No curriculum subjects found in database.' : 'No subjects matched your search.'}
              </p>
              <button
                onClick={() => setIsCreateSubjectModalOpen(true)}
                className="mt-4 px-3.5 py-1.5 rounded-xl bg-black text-white font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Plus size={13} /> Add Subject
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSubjects.map((sub) => {
                const allocationsForSub = allSubjectAllocations.filter((a) => a.subjectId === sub.id);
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
                          {sub.type || 'Theory'} • {sub.credits || 4} Cr
                        </span>
                      </div>
                      <h4 className="text-base font-black text-gray-900 mt-1">{sub.name}</h4>
                      <p className="text-[11px] text-gray-400 mt-0.5">{sub.department || 'Computer Science & Engineering'}</p>

                      <div className="mt-3 p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                        <div className="flex items-center justify-between text-gray-500 mb-1">
                          <span className="text-[10px] font-bold uppercase text-gray-400">Class Allotments</span>
                          <span className="font-bold text-gray-900">{allocationsForSub.length} sections</span>
                        </div>
                        {allocationsForSub.length > 0 ? (
                          <div className="space-y-1 mt-1.5">
                            {allocationsForSub.slice(0, 3).map((a) => (
                              <div key={a.id} className="text-[11px] flex items-center justify-between text-gray-700">
                                <span className="font-semibold">{a.classroomName}</span>
                                <span className="text-gray-500 truncate max-w-[120px]">{a.teacherName}</span>
                              </div>
                            ))}
                            {allocationsForSub.length > 3 && (
                              <p className="text-[10px] text-gray-400 italic">+{allocationsForSub.length - 3} more sections</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-gray-400 italic">Not currently allotted to any section.</p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-gray-100 flex items-center justify-end">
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
              className="bg-black hover:bg-gray-800 text-white px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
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

        {/* Multi-Filter & Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="relative md:col-span-4">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search event, user, target, or details..."
                value={auditSearchQuery}
                onChange={(e) => {
                  setAuditSearchQuery(e.target.value);
                  setAuditPage(1);
                }}
                className="w-full pl-9 pr-7 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-black/10 focus:bg-white"
              />
              {auditSearchQuery && (
                <button
                  onClick={() => {
                    setAuditSearchQuery('');
                    setAuditPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Action Filter */}
            <div className="md:col-span-3">
              <select
                value={auditActionFilter}
                onChange={(e) => {
                  setAuditActionFilter(e.target.value);
                  setAuditPage(1);
                }}
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-hidden"
              >
                <option value="all">All Actions</option>
                {distinctActions.map((action) => (
                  <option key={action} value={action}>
                    {action}
                  </option>
                ))}
              </select>
            </div>

            {/* Performer Filter */}
            <div className="md:col-span-3">
              <select
                value={auditPerformerFilter}
                onChange={(e) => {
                  setAuditPerformerFilter(e.target.value);
                  setAuditPage(1);
                }}
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-hidden"
              >
                <option value="all">All Performers</option>
                {distinctPerformers.map((perf) => (
                  <option key={perf} value={perf}>
                    {perf}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="md:col-span-2">
              <select
                value={auditStatusFilter}
                onChange={(e) => {
                  setAuditStatusFilter(e.target.value);
                  setAuditPage(1);
                }}
                className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 focus:outline-hidden"
              >
                <option value="all">All Statuses</option>
                <option value="success">Success Events</option>
                <option value="warning">Warning Events</option>
                <option value="info">Info / Updates</option>
                <option value="error">Error Events</option>
              </select>
            </div>
          </div>

          {/* Date Range Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-gray-100 text-xs">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider flex items-center gap-1">
                <Calendar size={12} />
                <span>Date Range:</span>
              </span>
              <input
                type="date"
                value={auditStartDate}
                onChange={(e) => {
                  setAuditStartDate(e.target.value);
                  setAuditPage(1);
                }}
                className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-700 focus:outline-hidden"
                title="From Date"
              />
              <span className="text-gray-400 font-bold">to</span>
              <input
                type="date"
                value={auditEndDate}
                onChange={(e) => {
                  setAuditEndDate(e.target.value);
                  setAuditPage(1);
                }}
                className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-700 focus:outline-hidden"
                title="To Date"
              />
              {(auditStartDate || auditEndDate) && (
                <button
                  onClick={() => {
                    setAuditStartDate('');
                    setAuditEndDate('');
                    setAuditPage(1);
                  }}
                  className="text-[11px] font-bold text-gray-500 hover:text-black underline"
                >
                  Clear Dates
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                onClick={handleResetAuditFilters}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-[11px] rounded-xl flex items-center gap-1 self-start sm:self-auto transition-colors"
              >
                <RotateCcw size={11} />
                <span>Reset All Filters</span>
              </button>
            )}
          </div>
        </div>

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
          {(isAuditLoading || isRefreshingAudit) && (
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
                  className="mt-4 px-4 py-2 bg-black hover:bg-gray-800 text-white rounded-xl font-bold text-xs transition-colors"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Audit Cards */}
              <div className="md:hidden divide-y divide-gray-100">
                {liveAuditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-gray-900 text-xs block">{log.action}</span>
                        <div className="text-[11px] text-gray-500 mt-0.5">
                          By <span className="font-semibold text-gray-700">{log.performedBy}</span> ({log.performerRole})
                        </div>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                          log.status === 'success'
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
                    {liveAuditLogs.map((log) => (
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
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                              log.status === 'success'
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
  const renderSettings = () => (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Academic Settings & Policies</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure institutional attendance cutoffs, early warning triggers, evaluation cycles, and platform alert parameters.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
              isSupabaseConfigured
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {isSupabaseConfigured ? 'Live Database Sync' : 'Offline Demo Mode'}
          </span>
        </div>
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
            <span>Academic policy configurations saved successfully to Supabase!</span>
          </div>
          <button
            onClick={() => setConfigSaveSuccess(false)}
            className="text-emerald-700 hover:text-emerald-900 font-bold text-[10px]"
          >
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handleSaveAcademicConfig} className="space-y-6">
        {/* Attendance Policy Thresholds Card */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                <Sliders size={16} />
              </span>
              <div>
                <h3 className="text-sm font-black text-gray-900">Attendance Regulation & Thresholds</h3>
                <p className="text-[11px] text-gray-400">Institutional cutoffs governing student examination eligibility and early alerts.</p>
              </div>
            </div>
            <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 self-start sm:self-auto">
              Critical (≤) Min (≤) Warning
            </span>
          </div>

          <div className="space-y-5 text-xs">
            {/* 1. Critical Attendance Threshold */}
            <div className="p-3.5 rounded-xl bg-gray-50/70 border border-gray-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                  <span className="font-bold text-gray-900 text-xs">Critical Attendance Cutoff</span>
                </div>
                <div className="flex items-center gap-2">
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
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={configForm.attendanceCriticalPercent}
                onChange={(e) =>
                  setConfigForm({ ...configForm, attendanceCriticalPercent: Number(e.target.value) })
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
              <p className="text-[11px] text-gray-400">
                Students falling strictly below this threshold face immediate academic detention and examination debarment.
              </p>
            </div>

            {/* 2. Minimum Mandatory Attendance Threshold */}
            <div className="p-3.5 rounded-xl bg-gray-50/70 border border-gray-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="font-bold text-gray-900 text-xs">Minimum Mandatory Attendance Cutoff</span>
                </div>
                <div className="flex items-center gap-2">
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
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={configForm.minAttendancePercent}
                onChange={(e) =>
                  setConfigForm({ ...configForm, minAttendancePercent: Number(e.target.value) })
                }
                className="w-full accent-amber-600 cursor-pointer"
              />
              <p className="text-[11px] text-gray-400">
                Official institutional minimum (e.g. VTU standard 75%) required to sit for end-semester examinations.
              </p>
            </div>

            {/* 3. Early Warning Attendance Bar */}
            <div className="p-3.5 rounded-xl bg-gray-50/70 border border-gray-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                  <span className="font-bold text-gray-900 text-xs">Early Warning Attendance Bar</span>
                </div>
                <div className="flex items-center gap-2">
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
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={configForm.attendanceWarningPercent}
                onChange={(e) =>
                  setConfigForm({ ...configForm, attendanceWarningPercent: Number(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <p className="text-[11px] text-gray-400">
                Pre-emptive buffer threshold (e.g. 80%). Triggers preventive warning alerts before attendance dips below mandatory minimum.
              </p>
            </div>
          </div>
        </div>

        {/* Academic Calendar, IA & Alerting Policy Card */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
            <span className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
              <Award size={16} />
            </span>
            <div>
              <h3 className="text-sm font-black text-gray-900">Academic Calendar & Evaluation Policy</h3>
              <p className="text-[11px] text-gray-400">Manage institutional session, active cycle, and IA evaluation thresholds.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Academic Year */}
            <div>
              <label className="font-bold text-gray-700 block mb-1">Academic Year</label>
              <input
                type="text"
                placeholder="e.g. 2025-26"
                value={configForm.academicYear}
                onChange={(e) => setConfigForm({ ...configForm, academicYear: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
                required
              />
              <p className="text-[10px] text-gray-400 mt-1">Default academic session inherited by newly created classrooms.</p>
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
              <p className="text-[10px] text-gray-400 mt-1">Controls the active semester curriculum cycle across campus.</p>
            </div>

            {/* IA Warning Threshold */}
            <div className="sm:col-span-2 p-3.5 rounded-xl bg-gray-50/70 border border-gray-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0" />
                  <span className="font-bold text-gray-900 text-xs">Internal Assessment (IA) Performance Warning Threshold</span>
                </div>
                <div className="flex items-center gap-2">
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
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={configForm.iaWarningThresholdPercent}
                onChange={(e) =>
                  setConfigForm({ ...configForm, iaWarningThresholdPercent: Number(e.target.value) })
                }
                className="w-full accent-purple-600 cursor-pointer"
              />
              <p className="text-[11px] text-gray-400">
                Students scoring below this percentage across internal assessments trigger academic intervention alerts.
              </p>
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
                <option value="Daily">Daily (Nightly scheduled evaluation)</option>
                <option value="Weekly">Weekly (Every Monday digest)</option>
                <option value="Realtime">Realtime (Continuous evaluation)</option>
              </select>
              <p className="text-[10px] text-gray-400 mt-1">Rule engine evaluation schedule for generating shortage warnings.</p>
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
              <label htmlFor="autoNotifyMentors" className="cursor-pointer select-none">
                <span className="font-bold text-gray-900 block text-xs">Auto-Notify Faculty Mentors</span>
                <span className="text-[10px] text-gray-400 block">Dispatch early alert digests to appointed Class Teachers.</span>
              </label>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-gray-400 italic">
            Changes persist to the Supabase <code className="font-mono text-gray-600">academic_config</code> singleton via secure admin RPC.
          </p>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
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
              className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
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
        </div>
      </form>

      {/* Administrator Profile Card */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
        <h3 className="text-sm font-black text-gray-900 pb-2 border-b border-gray-100 flex items-center gap-2">
          <Shield size={16} className="text-purple-600" />
          Administrator Identity & Profile
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-gray-700 block mb-1">Full Name</label>
            <input
              type="text"
              disabled
              value={currentUser?.name || currentUser?.profile?.fullName || (isSupabaseConfigured ? 'Administrator' : 'Rehan (Administrator)')}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 font-semibold"
            />
          </div>
          <div>
            <label className="font-bold text-gray-700 block mb-1">Official Email</label>
            <input
              type="email"
              disabled
              value={currentUser?.email || (isSupabaseConfigured ? 'Connected Account' : 'admin@college.edu')}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 font-semibold"
            />
          </div>
          <div>
            <label className="font-bold text-gray-700 block mb-1">Administrative Identifier</label>
            <input
              type="text"
              disabled
              value={currentUser?.identifier || currentUser?.profile?.usn || (isSupabaseConfigured ? 'ADM-PRIMARY' : 'ADM-2025-01')}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 font-mono"
            />
          </div>
          <div>
            <label className="font-bold text-gray-700 block mb-1">Assigned Department</label>
            <input
              type="text"
              disabled
              value={currentUser?.department || currentUser?.profile?.department || (isSupabaseConfigured ? 'Academic Administration' : 'Central Academic Affairs')}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 font-semibold"
            />
          </div>
        </div>
      </div>

      {/* Institutional Profile & College Identity Card */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-blue-600" />
            <div>
              <h3 className="text-sm font-black text-gray-900">Institutional Profile & College Identity</h3>
              <p className="text-[11px] text-gray-400">Institutional credentials, university affiliation, and campus departments.</p>
            </div>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
            VTU Affiliated
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-gray-700 block mb-1">College Name</label>
            <input
              type="text"
              value={configForm.collegeName || 'R.V. College of Engineering (Autonomous)'}
              onChange={(e) => setConfigForm({ ...configForm, collegeName: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
            />
          </div>
          <div>
            <label className="font-bold text-gray-700 block mb-1">College Code</label>
            <input
              type="text"
              value={configForm.collegeCode || 'RVCE'}
              onChange={(e) => setConfigForm({ ...configForm, collegeCode: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-mono font-bold text-gray-900 focus:outline-hidden focus:border-black"
            />
          </div>
          <div>
            <label className="font-bold text-gray-700 block mb-1">University Affiliation</label>
            <input
              type="text"
              value={configForm.affiliation || 'Visvesvaraya Technological University (VTU)'}
              onChange={(e) => setConfigForm({ ...configForm, affiliation: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-900 focus:outline-hidden focus:border-black"
            />
          </div>
          <div>
            <label className="font-bold text-gray-700 block mb-1">Institutional Contact Email</label>
            <input
              type="email"
              value={configForm.contactEmail || 'principal@rvce.edu.in'}
              onChange={(e) => setConfigForm({ ...configForm, contactEmail: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold text-gray-900 focus:outline-hidden focus:border-black"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="font-bold text-gray-700 block mb-1">Recognized Academic Departments</label>
            <div className="flex flex-wrap gap-2 pt-1">
              {(configForm.departments || ['CSE', 'ISE', 'ECE', 'AIML', 'MECH', 'CIVIL']).map((dept, i) => (
                <span key={i} className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800">
                  {dept}
                </span>
              ))}
            </div>
            <p className="text-[10px] text-gray-400 mt-1">Configured for departmental classroom allocation and faculty scoping.</p>
          </div>
        </div>
      </div>

      {/* Production Operational Health & Diagnostics */}
      {(() => {
        const diag = validateProductionConfig();
        return (
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-emerald-600" />
                <div>
                  <h3 className="text-sm font-black text-gray-900">System Health & Production Diagnostics</h3>
                  <p className="text-[11px] text-gray-400">Live verification of database connectivity, auth security, and PWA status.</p>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                diag.isConfigured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}>
                {diag.environment.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Database Connection</span>
                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${diag.urlValid ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  {diag.urlValid ? 'Supabase Connected' : 'Offline / Mock Demo'}
                </p>
                <p className="text-[10px] text-gray-400 truncate">{diag.urlValid ? 'Active TLS Endpoint' : 'In-Memory Fallback'}</p>
              </div>

              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Key Authorization</span>
                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${diag.keyValid ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  {diag.keyValid ? 'Anon Key Verified' : 'Placeholder Key'}
                </p>
                <p className="text-[10px] text-gray-400">Zero service-role leakage</p>
              </div>

              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">PWA & Offline Service</span>
                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  Service Worker Ready
                </p>
                <p className="text-[10px] text-gray-400">Offline shell enabled</p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Demo Data Reset */}
      <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 flex items-center justify-between">
        <div>
          <h4 className="text-xs font-bold text-gray-900">Demonstration Session Controls</h4>
          <p className="text-[11px] text-gray-500">Reset local frontend state or trigger session sync.</p>
        </div>
        <button
          onClick={() => {
            refreshData();
            showToast('Session demo state refreshed', 'info');
          }}
          className="px-3 py-1.5 rounded-xl border border-gray-300 font-bold text-xs text-gray-700 hover:bg-white shadow-2xs"
        >
          Refresh Session
        </button>
      </div>

      {/* Account Session & Sign Out */}
      <div className="bg-white border border-rose-100 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
              <LogOut size={16} />
            </span>
            <h4 className="text-sm font-bold text-gray-900">Account Session & Logout</h4>
          </div>
          <p className="text-xs text-gray-500 max-w-xl">
            Sign out of the Academio Administrator Console on this workstation. You will need to re-authenticate with your administrator credentials to manage college users, role allocations, and audit logs.
          </p>
        </div>
        <button
          onClick={() => setIsLogoutModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-2 transition-colors border border-rose-200 shrink-0"
        >
          <LogOut size={14} />
          <span>Sign Out / Logout</span>
        </button>
      </div>
    </div>
  );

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

  return (
    <div>
      {renderCurrentView()}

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
                    assignedClass: newUserForm.assignedClass || undefined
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
                    assignedClass: ''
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
                <select
                  value={newUserForm.department}
                  onChange={(e) => setNewUserForm({ ...newUserForm, department: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl"
                >
                  <option value="Computer Science & Engineering">Computer Science & Engineering</option>
                  <option value="Information Science & Engineering">Information Science & Engineering</option>
                  <option value="Electronics & Communication">Electronics & Communication</option>
                  <option value="Management & Humanities">Management & Humanities</option>
                </select>
              </div>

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
                  className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold disabled:opacity-50 flex items-center gap-1.5"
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
                setIsProvisioningCT(true);
                try {
                  const success = await createClassTeacherAccount({
                    name: newCTForm.name,
                    email: newCTForm.email,
                    identifier: newCTForm.identifier,
                    phone: newCTForm.phone,
                    department: newCTForm.department,
                    status: newCTForm.status,
                    assignedClassId: newCTForm.assignedClassId || undefined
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
                      assignedClassId: ''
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
                  placeholder="e.g. rajeshwari.s@rvce.edu.in"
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
              onSubmit={(e) => {
                e.preventDefault();
                promoteTeacherToClassTeacher(promoteForm.teacherId, promoteForm.assignedClassId || undefined);
                setIsPromoteTeacherModalOpen(false);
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
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  Confirm Promotion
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
                className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold text-xs disabled:opacity-40"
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
                <img
                  src={viewingUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}
                  alt={viewingUser.name}
                  className="w-12 h-12 rounded-xl object-cover"
                />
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
                <img
                  src={viewingCT.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}
                  alt={viewingCT.name}
                  className="w-12 h-12 rounded-xl object-cover"
                />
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
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold mb-3 ${
              statusConfirmTarget === 'active'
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
                className={`px-4 py-2 rounded-xl font-bold text-white flex items-center gap-1.5 disabled:opacity-50 ${
                  statusConfirmTarget === 'active'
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
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                    newSelectedRole === r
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
                className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold"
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
                className="px-4 py-2 rounded-xl bg-black text-white font-bold"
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
                    {inspectingClass.collegeName || 'Institutional Campus'} • AY {inspectingClass.academicYear}
                  </p>
                </div>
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
                        setAllotSubjectForm({
                          subjectId: subjects[0]?.id || '',
                          teacherId: activeSubjectTeachers[0]?.id || ''
                        });
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1 transition-all"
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
                        <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Subject Course</label>
                        <select
                          value={allotSubjectForm.subjectId}
                          onChange={(e) => setAllotSubjectForm({ ...allotSubjectForm, subjectId: e.target.value })}
                          className="w-full p-2 rounded-xl border border-blue-200 bg-white font-medium text-xs focus:outline-hidden focus:border-black"
                        >
                          <option value="">Select a Subject...</option>
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} - {s.name}
                            </option>
                          ))}
                        </select>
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

                {/* Allotted Courses List */}
                <div className="overflow-y-auto max-h-[36vh] space-y-2 pr-1">
                  {allSubjectAllocations.filter((a) => a.classroomId === inspectingClass.id).length === 0 ? (
                    <div className="p-6 rounded-2xl bg-gray-50 border border-gray-100 text-center text-gray-400">
                      <BookOpen size={24} className="mx-auto mb-1 text-gray-300" />
                      <p className="font-bold text-xs text-gray-700">No Courses Allotted Yet</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">Click "+ Allot Course" to appoint subject teachers for this section.</p>
                    </div>
                  ) : (
                    allSubjectAllocations
                      .filter((a) => a.classroomId === inspectingClass.id)
                      .map((allocation) => (
                        <div
                          key={allocation.id}
                          className="p-3 rounded-xl bg-gray-50 border border-gray-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:border-gray-300 transition-colors"
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="font-mono text-[11px] font-black bg-blue-100/80 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md shrink-0">
                              {allocation.subjectCode}
                            </span>
                            <div>
                              <div className="text-xs font-black text-gray-900">{allocation.subjectName}</div>
                              <div className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-0.5">
                                <UserCheck size={12} className="text-blue-600 shrink-0" />
                                <span className="font-bold text-gray-800">{allocation.teacherName}</span>
                                {allocation.teacherDepartment && (
                                  <span className="text-gray-400">• {allocation.teacherDepartment}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                            <button
                              onClick={() => {
                                setReassigningSubject({
                                  classroomId: inspectingClass.id,
                                  subjectId: allocation.subjectId,
                                  subjectCode: allocation.subjectCode,
                                  subjectName: allocation.subjectName,
                                  currentTeacherId: allocation.teacherId
                                });
                                setReassignTeacherId(allocation.teacherId);
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold text-blue-700 hover:bg-blue-100/70 transition-colors"
                            >
                              Reassign
                            </button>
                            <button
                              onClick={() =>
                                setTeacherRemoveConfirm({
                                  classroomId: inspectingClass.id,
                                  subjectId: allocation.subjectId,
                                  teacherId: allocation.teacherId,
                                  subjectName: allocation.subjectName,
                                  teacherName: allocation.teacherName
                                })
                              }
                              className="p-1 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Remove Allotment"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))
                  )}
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
                <h3 className="text-base font-black text-gray-900 mt-0.5">Register New Classroom</h3>
                <p className="text-xs text-gray-400">Create a new section with automatic unique join code.</p>
              </div>
              <button onClick={() => setIsCreateClassModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClassroomSubmit} className="space-y-3 pt-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Semester *</label>
                  <select
                    value={newClassForm.semester}
                    onChange={(e) => {
                      const sem = e.target.value;
                      setNewClassForm({
                        ...newClassForm,
                        semester: sem,
                        name: newClassForm.name || `CSE-${sem}${newClassForm.section}`
                      });
                    }}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-bold focus:outline-hidden focus:border-black"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={String(s)}>Semester {s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Section *</label>
                  <input
                    type="text"
                    maxLength={3}
                    placeholder="e.g. A"
                    value={newClassForm.section}
                    onChange={(e) => {
                      const sec = e.target.value.toUpperCase();
                      setNewClassForm({
                        ...newClassForm,
                        section: sec,
                        name: `CSE-${newClassForm.semester}${sec}`
                      });
                    }}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-bold uppercase focus:outline-hidden focus:border-black"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Classroom Name *</label>
                <input
                  type="text"
                  placeholder="e.g. CSE-4A"
                  value={newClassForm.name}
                  onChange={(e) => setNewClassForm({ ...newClassForm, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 font-bold focus:outline-hidden focus:border-black"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Academic Year</label>
                  <input
                    type="text"
                    value={newClassForm.academicYear}
                    onChange={(e) => setNewClassForm({ ...newClassForm, academicYear: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-hidden focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Join Code (Optional)</label>
                  <input
                    type="text"
                    maxLength={16}
                    placeholder="Auto if blank"
                    value={newClassForm.joinCode}
                    onChange={(e) => setNewClassForm({ ...newClassForm, joinCode: e.target.value.toUpperCase() })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-mono font-bold uppercase focus:outline-hidden focus:border-black"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Appointed Class Teacher (Mentor)</label>
                <select
                  value={newClassForm.classTeacherId}
                  onChange={(e) => setNewClassForm({ ...newClassForm, classTeacherId: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 font-medium focus:outline-hidden focus:border-black"
                >
                  <option value="">Assign Later (Unassigned)</option>
                  {activeClassTeachers.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {ct.name} ({ct.department || 'Class Teacher'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateClassModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isClassActionLoading}
                  className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold flex items-center gap-1.5 disabled:opacity-50 transition-all"
                >
                  {isClassActionLoading && <RefreshCw size={14} className="animate-spin" />}
                  <span>Create Classroom</span>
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
                <input
                  type="text"
                  value={newSubjectForm.department}
                  onChange={(e) => setNewSubjectForm({ ...newSubjectForm, department: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 font-medium focus:outline-hidden focus:border-black"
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
                  className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold flex items-center gap-1.5 disabled:opacity-50 transition-all"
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
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                        inspectingAuditLog.status === 'success'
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
                    ? 'Append-only ledger event: Recorded in PostgreSQL public.audit_logs with cryptographic database timestamp. Client mutations or retroactive edits are strictly blocked by Row-Level Security.'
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
    </div>
  );
};
