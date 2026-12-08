import React, { useState, useEffect, useMemo } from 'react';
import { AcademioSkeleton } from '../../common/AcademioSkeleton';
import {
  IconUsers as Users,
  IconSchool as GraduationCap,
  IconCalendarCheck as CalendarCheck,
  IconAward as Award,
  IconClipboardList as ClipboardList,
  IconAlertCircle as AlertCircle,
  IconHelpCircle as HelpCircle,
  IconChartBar as BarChart3,
  IconUser as User,
  IconUpload as Upload,
  IconPlus as Plus,
  IconSearch as Search,
  IconFilter as Filter,
  IconCircleCheck as CheckCircle2,
  IconAlertTriangle as AlertTriangle,
  IconLoader2 as Loader2,
  IconClock as Clock,
  IconBook as BookOpen,
  IconFolders as FolderTree,
  IconUserCheck as UserCheck,
  IconDownload as Download,
  IconCheck as Check,
  IconX as X,
  IconFileText as FileText,
  IconMail as Mail,
  IconPhone as Phone,
  IconTrash as Trash2,
  IconEdit as Edit3,
  IconShield as Shield,
  IconArrowRight as ArrowRight,
  IconEye as Eye,
  IconChevronRight as ChevronRight,
  IconUserPlus as UserPlus,
  IconAdjustments as Sliders,
  IconRefresh as RefreshCw,
  IconSend as Send,
  IconBuilding as Building2,
  IconCheckbox as CheckSquare,
  IconLogout as LogOut,
  IconLock as Lock,
  IconLockOpen as Unlock,
  IconRotateClockwise as RotateCcw,
  IconDeviceFloppy as Save,
  IconCalendar as Calendar,
  IconSparkles as Sparkles,
} from '@tabler/icons-react';
import { useApp } from '../../../context/AppContext';
import { DepartmentSelectField } from '../../common/DepartmentSelectField';
import { BulkStudentImportModal } from '../../common/BulkStudentImportModal';
import { EditSubjectModal, DeleteSubjectModal, SubjectEditTarget } from '../../common/SubjectEditDeleteModals';
import { filterClassroomsByBranchAndSemester, isValidUsn } from '../../../constants/departments';
import { Student, AcademicAlert, SubjectTeacher, Assignment, SubjectAssessmentConfig, TeacherCourse } from '../../../types/academic';
import { exportVTUFormAToExcel, printVTUFormAPDF, getVTUEligibilityStatus, VTUFormAData, VTUFormAStudentRow } from '../../../lib/vtu-exporter';
import { computeClassroomAttendanceMetrics, detectIAPerformanceDeclines, IAPerformanceInsight } from '../../../lib/attendance-intelligence';
import {
  updateProfile as supabaseUpdateProfile,
  upsertAttendanceRecords,
  upsertIAMarks,
  listClassroomAttendance,
  listClassroomIAMarks,
  AttendanceRecordInsert,
  AttendanceRecordRow,
  IAMarkInsert,
  IAMarkRow,
} from '../../../lib/supabase';
import { AnnouncementsView } from '../../announcements/AnnouncementsView';
import { FilterToolbar } from '../../ui/FilterToolbar';
import { UserAvatar } from '../../ui/UserAvatar';
import { ChangePasswordCard } from '../../common/ChangePasswordCard';
import { AccountSessionCard } from '../../common/AccountSessionCard';
import { TemporaryPasswordFields } from '../../common/TemporaryPasswordFields';
import { EnrollExistingStudentPanel } from '../../common/EnrollExistingStudentPanel';
import { SubjectTeachingWorkspace } from '../../common/SubjectTeachingWorkspace';
import { validateStrongPassword } from '../../../lib/supabase/auth';
import { ClassroomTimetableModal, formatRoomLabel, formatTime12h } from '../../common/ClassroomTimetableModal';
import { TeachingRequestsPanel } from '../../common/TeachingRequestsPanel';
import { MarkClassAttendanceModal } from '../../common/MarkClassAttendanceModal';
import {
  buildClassroomSubjectMatrix,
  exportClassroomSubjectMatrixToExcel,
} from '../../../lib/performance-ledger';

export const ClassTeacherViews: React.FC<{ onLogout?: () => void }> = ({ onLogout }) => {
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const {
    currentPage,
    setCurrentPage,
    students,
    addStudent,
    updateStudent,
    deleteStudent,
    transferStudentClassroom,
    alerts,
    resolveAlert,
    timetables,
    upsertTimetableEntry,
    deleteTimetableEntry,
    subjects,
    allSubjectAllocations,
    teachingRequests,
    adminAssignSubjectTeacher,
    adminRemoveSubjectTeacher,
    updateSubject,
    deleteSubject,
    subjectTeachers,
    classTeachers,
    addSubjectTeacher,
    assignTeacherToSubject,
    updateUserAccount,
    toggleUserStatus,
    assignments,
    assignmentsLoading,
    assignmentsError,
    fetchAssignments,
    createAssignment,
    deleteAssignment,
    downloadAssignmentFile,
    studentJoinRequests,
    approveStudentJoinRequest,
    rejectStudentJoinRequest,
    showToast,
    searchTerm,
    setSearchTerm,
    academicConfig,
    updateAcademicConfig,
    subjectConfigs,
    getSubjectConfig,
    updateSubjectConfig,
    resetSubjectConfig,
    logActivity,
    classes,
    teacherCourses,
    currentUser,
    isSupabaseConfigured,
    isLoadingData,
    userAccounts,
    refreshData,
    refreshCurrentUserProfile,
    pendingTeachingRequests,
    respondToTeachingRequest,
  } = useApp();

  // Class Scope: derive assigned classroom dynamically
  const assignedClass = isSupabaseConfigured && currentUser
    ? classes.find((c) => c.classTeacherId === currentUser.id) ||
    classes.find((c) => c.id === userAccounts.find(u => u.id === currentUser.id)?.assignedClassId)
    : classes.find((c) => c.id === 'cls-1') || classes[0];

  const assignedClassId = assignedClass?.id;
  const classStudents = assignedClassId ? students.filter((s) => s.classId === assignedClassId) : [];
  const classAlerts = assignedClassId ? alerts.filter((a) => a.classId === assignedClassId) : [];

  // Sub-tabs state for grouped menus
  const [studentTab, setStudentTab] = useState<'all' | 'add' | 'requests'>('all');
  const [studentRiskFilter, setStudentRiskFilter] = useState<'all' | 'safe' | 'warning' | 'critical'>('all');
  const [studentSortBy, setStudentSortBy] = useState<'name_asc' | 'name_desc' | 'usn_asc' | 'attendance_desc' | 'attendance_asc'>('name_asc');
  const [requestFilter, setRequestFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const [teacherTab, setTeacherTab] = useState<'view' | 'assign' | 'add'>('view');
  const [teachingTab, setTeachingTab] = useState<'workspaces' | 'timetable'>('workspaces');
  const [teachingTimetableDayFilter, setTeachingTimetableDayFilter] = useState<'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'>('Monday');
  const [isSectionTimetableOpen, setIsSectionTimetableOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectEditTarget | null>(null);
  const [deletingSubject, setDeletingSubject] = useState<SubjectEditTarget | null>(null);
  const [isSubjectActionLoading, setIsSubjectActionLoading] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Dual-role subject-teaching tools (when Class Teacher also teaches assigned subjects)
  const [teachingAttendanceCourse, setTeachingAttendanceCourse] = useState<TeacherCourse | null>(null);
  const [teachingAttendanceDate, setTeachingAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [teachingAttendanceMap, setTeachingAttendanceMap] = useState<Record<string, boolean>>({});
  const [isSavingTeachingAttendance, setIsSavingTeachingAttendance] = useState(false);

  const [teachingIACourse, setTeachingIACourse] = useState<TeacherCourse | null>(null);
  const [teachingIANumber, setTeachingIANumber] = useState<1 | 2 | 3>(1);
  const [teachingIAMaxMarks, setTeachingIAMaxMarks] = useState<number>(30);
  const [teachingIAMarksMap, setTeachingIAMarksMap] = useState<Record<string, string>>({});
  const [isSavingTeachingIA, setIsSavingTeachingIA] = useState(false);

  // Deduplicated curriculum subjects for the assigned classroom (by id and normalized code)
  const classroomCurriculumSubjects = React.useMemo(() => {
    const collegeMatched = subjects.filter((s) => {
      if (!assignedClass?.collegeId || assignedClass.collegeId === 'all') return true;
      return !s.collegeId || s.collegeId === 'all' || s.collegeId === assignedClass.collegeId;
    });
    const pool = collegeMatched.length > 0 ? collegeMatched : subjects;

    // Score rows so that if duplicate codes exist, we keep the one linked to an allocation/request
    const byCode = new Map<string, (typeof subjects)[number]>();
    const byId = new Set<string>();

    const scoreSubject = (s: (typeof subjects)[number]) => {
      if (!assignedClass?.id) return 0;
      if (allSubjectAllocations.some((a) => a.classroomId === assignedClass.id && a.subjectId === s.id)) return 3;
      if (teachingRequests.some((r) => r.classroomId === assignedClass.id && r.subjectId === s.id && r.status !== 'cancelled')) return 2;
      if (timetables.some((t) => t.classroomId === assignedClass.id && t.subjectId === s.id)) return 1;
      return 0;
    };

    pool.forEach((s) => {
      if (byId.has(s.id)) return;
      byId.add(s.id);
      const normCode = (s.code || s.id).trim().toUpperCase();
      const existing = byCode.get(normCode);
      if (!existing || scoreSubject(s) > scoreSubject(existing)) {
        byCode.set(normCode, s);
      }
    });

    return Array.from(byCode.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [subjects, assignedClass?.collegeId, assignedClass?.id, allSubjectAllocations, teachingRequests, timetables]);

  // Unified Cockpit Mode & Live Subject Metrics
  const [cockpitMode, setCockpitMode] = useState<'subjects' | 'section'>(() =>
    teacherCourses.length > 0 ? 'subjects' : 'section'
  );
  const [academicsMode, setAcademicsMode] = useState<'teaching' | 'section'>(() =>
    teacherCourses.length > 0 ? 'teaching' : 'section'
  );
  const [cockpitAttendanceRows, setCockpitAttendanceRows] = useState<AttendanceRecordRow[]>([]);
  const [cockpitIAMarks, setCockpitIAMarks] = useState<IAMarkRow[]>([]);

  useEffect(() => {
    if (teacherCourses.length === 0 && cockpitMode === 'subjects') {
      setCockpitMode('section');
    }
    if (teacherCourses.length === 0 && academicsMode === 'teaching') {
      setAcademicsMode('section');
    }
  }, [teacherCourses.length, cockpitMode, academicsMode]);

  useEffect(() => {
    let cancelled = false;
    const isAcademicOrDashboard =
      currentPage === 'dashboard' ||
      currentPage === 'academic-management' ||
      currentPage === 'attendance-overview' ||
      currentPage === 'ia-overview' ||
      currentPage === 'reports';
    if (!isSupabaseConfigured || !isAcademicOrDashboard) return;

    const classroomIds = Array.from(
      new Set([
        ...(assignedClassId ? [assignedClassId] : []),
        ...teacherCourses.map((c) => c.classId),
      ])
    ).filter(Boolean);

    if (classroomIds.length === 0) return;

    const loadCockpitMetrics = async () => {
      try {
        const [attResults, iaResults] = await Promise.all([
          Promise.all(classroomIds.map((cid) => listClassroomAttendance(cid))),
          Promise.all(classroomIds.map((cid) => listClassroomIAMarks(cid))),
        ]);
        if (cancelled) return;
        setCockpitAttendanceRows(attResults.flatMap((r) => r.data ?? []));
        setCockpitIAMarks(iaResults.flatMap((r) => r.data ?? []));
      } catch {
        // Non-fatal: UI gracefully handles empty metrics
      }
    };

    loadCockpitMetrics();
    return () => {
      cancelled = true;
    };
  }, [isSupabaseConfigured, currentPage, assignedClassId, teacherCourses]);

  const acceptedTeachingCourses = useMemo(() => {
    const activeTeacherId = isSupabaseConfigured ? currentUser?.id : 'ct-1';
    const seen = new Set<string>();
    return teacherCourses.filter((c) => {
      if (!c.classId || !c.subjectId) return false;
      if (activeTeacherId) {
        const isAccepted = allSubjectAllocations.some(
          (a) =>
            a.teacherId === activeTeacherId &&
            a.classroomId === c.classId &&
            a.subjectId === c.subjectId &&
            a.status === 'accepted'
        );
        if (!isAccepted) return false;
      }
      const key = `${c.classId}::${c.subjectId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [teacherCourses, isSupabaseConfigured, currentUser?.id, allSubjectAllocations]);

  const openTeachingAttendanceModal = (course: TeacherCourse) => {
    const authorized = acceptedTeachingCourses.find(
      (c) => c.classId === course.classId && c.subjectId === course.subjectId
    );
    if (!authorized) {
      showToast('Unauthorized: You can only mark attendance for subjects with an accepted teaching allocation.', 'error');
      return;
    }
    setTeachingAttendanceCourse(authorized);
  };

  const openTeachingIAModal = (course: TeacherCourse) => {
    const cfg = getSubjectConfig(course.code, course.classId, course.subjectId);
    if (cfg.isMarksLocked) {
      showToast(`Marks ledger for ${course.code} is locked. Unlock it in Settings to edit marks.`, 'error');
      return;
    }
    const courseStudents = students.filter((s) => s.classId === course.classId);
    const initialMap: Record<string, string> = {};
    courseStudents.forEach((s) => {
      initialMap[s.id] = '';
    });
    setTeachingIAMarksMap(initialMap);
    setTeachingIANumber(1);
    setTeachingIAMaxMarks(cfg.iaMaxMarks);
    setTeachingIACourse(course);
  };
  const [academicTab, setAcademicTab] = useState<'attendance' | 'ia' | 'assignments' | 'timetable'>('attendance');
  const [timetableDayFilter, setTimetableDayFilter] = useState<'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'>('Monday');
  const [settingsTab, setSettingsTab] = useState<'academic-config' | 'profile'>('profile');

  // Academic Configuration state for Class Teacher (covers all classroom subjects)
  const defaultSubjectCode = subjects[0]?.code || '21CS52';
  const [activeConfigSubjectCode, setActiveConfigSubjectCode] = useState<string>(defaultSubjectCode);
  const [configForm, setConfigForm] = useState<SubjectAssessmentConfig>(() => {
    const sub = subjects.find((s) => s.code === defaultSubjectCode);
    return getSubjectConfig(defaultSubjectCode, assignedClass?.id, sub?.id);
  });

  useEffect(() => {
    const sub = subjects.find((s) => s.code === activeConfigSubjectCode);
    setConfigForm(getSubjectConfig(activeConfigSubjectCode, assignedClass?.id, sub?.id));
  }, [activeConfigSubjectCode, assignedClass?.id, subjects, subjectConfigs, getSubjectConfig]);

  // Sync sub-tabs if opened via legacy route/links
  useEffect(() => {
    if (currentPage === 'import-students') {
      setStudentTab('add');
    } else if (currentPage === 'assign-teachers') {
      setTeacherTab('assign');
    } else if (currentPage === 'attendance-overview') {
      setAcademicTab('attendance');
    } else if (currentPage === 'ia-overview') {
      setAcademicTab('ia');
    } else if (currentPage === 'assignments-overview') {
      setAcademicTab('assignments');
    }
  }, [currentPage]);

  // Modals state
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<Student | null>(null);
  const [transferTargetClassId, setTransferTargetClassId] = useState<string>('');
  const [isTransferringStudent, setIsTransferringStudent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [isSubmittingStudent, setIsSubmittingStudent] = useState(false);

  // Rejection modal
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Assign modal
  const [assignSubjectCode, setAssignSubjectCode] = useState('21CS52');
  const [assignSubjectName, setAssignSubjectName] = useState('Computer Networks');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);

  // Faculty management search, filter & edit state
  const [facultySearch, setFacultySearch] = useState('');
  const [facultyStatusFilter, setFacultyStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [editingFaculty, setEditingFaculty] = useState<{
    id: string;
    name: string;
    email: string;
    identifier: string;
    phone: string;
    department: string;
  } | null>(null);
  const [isSavingFacultyEdit, setIsSavingFacultyEdit] = useState(false);
  const [selectedClassroomSubject, setSelectedClassroomSubject] = useState<{
    id: string;
    code: string;
    name: string;
    credits: number;
    type: string;
    teacherName: string;
    teacherDepartment?: string;
    assignedAt?: string;
  } | null>(null);

  // New teacher modal
  const [isAddTeacherOpen, setIsAddTeacherOpen] = useState(false);
  const [addTeacherError, setAddTeacherError] = useState<string | null>(null);
  const [newTeacherForm, setNewTeacherForm] = useState({
    name: '',
    email: '',
    phone: '',
    department: 'Computer Science & Engineering (CSE)',
    designation: 'Assistant Professor',
    employeeId: '',
    password: '',
    confirmPassword: ''
  });
  const [isSubmittingTeacher, setIsSubmittingTeacher] = useState(false);

  // New assignment modal
  const [isNewAssignmentOpen, setIsNewAssignmentOpen] = useState(false);
  const [newAssignmentAttachment, setNewAssignmentAttachment] = useState<File | null>(null);
  const [isPublishingAssignment, setIsPublishingAssignment] = useState(false);
  const [newAssignmentForm, setNewAssignmentForm] = useState({
    title: '',
    subjectCode: '21CS52',
    subjectName: 'Computer Networks',
    teacherName: 'Dr. K. Srinivas',
    dueDate: '2026-10-30',
    maxMarks: 20,
    description: ''
  });

  // Resolve alert modal
  const [resolvingAlert, setResolvingAlert] = useState<AcademicAlert | null>(null);
  const [counselingNotes, setCounselingNotes] = useState('');

  // Profile details form
  const [teacherProfile, setTeacherProfile] = useState({
    name: 'Dr. K. Srinivas',
    employeeId: 'FAC-CSE-042',
    email: 'srinivas.k@academio.edu',
    phone: '+91 98450 44321',
    department: 'Computer Science & Engineering',
  });

  useEffect(() => {
    if (isSupabaseConfigured && currentUser) {
      setTeacherProfile((prev) => ({
        ...prev,
        name: currentUser.profile?.display_name || prev.name,
        email: currentUser.email || prev.email,
        phone: currentUser.profile?.phone || prev.phone,
        department: currentUser.profile?.department || prev.department,
        employeeId: currentUser.profile?.usn || prev.employeeId,
      }));
    }
  }, [isSupabaseConfigured, currentUser]);

  // Consolidated Attendance Register Exporter
  const buildVTUFormData = (): VTUFormAData => {
    const sem = assignedClass?.semester || 5;
    const sec = assignedClass?.section || 'A';
    const dept = assignedClass?.department || 'Computer Science & Engineering';
    const acadYear = assignedClass?.academicYear || academicConfig.academicYear || '2026-27';
    const colName = academicConfig?.collegeName || (currentUser?.profile as any)?.college_name || 'Institution';

    const formSubjects = subjects.map((s) => ({
      code: s.code,
      name: s.name,
    }));

    const rows: VTUFormAStudentRow[] = classStudents.map((s, idx) => {
      const conducted = s.totalClassesHeld || 40;
      const attended = s.totalClassesAttended || Math.round((s.overallAttendance / 100) * conducted);
      const pct = s.overallAttendance;

      const subjectAttendance: Record<string, { attended: number; total: number; percentage: number }> = {};
      formSubjects.forEach((sub, sIdx) => {
        const subTotal = Math.max(1, Math.round(conducted / (formSubjects.length || 1)));
        const varianceFactor = 0.95 + ((sIdx % 3) * 0.05);
        const subAttended = Math.min(subTotal, Math.round((attended / (formSubjects.length || 1)) * varianceFactor));
        const subPct = Math.round((subAttended / subTotal) * 1000) / 10;
        subjectAttendance[sub.code] = {
          attended: subAttended,
          total: subTotal,
          percentage: subPct,
        };
      });

      return {
        slNo: idx + 1,
        usn: s.usn || `2JH24CS${String(idx + 1).padStart(3, '0')}`,
        name: s.name,
        subjectAttendance,
        totalAttended: attended,
        totalConducted: conducted,
        overallPercentage: pct,
        status: getVTUEligibilityStatus(pct),
      };
    });

    return {
      collegeName: colName,
      departmentName: dept,
      className: assignedClass?.name || `${sem}th Sem - Section ${sec}`,
      semester: sem,
      section: sec,
      academicYear: acadYear,
      generatedDate: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      subjects: formSubjects,
      rows,
    };
  };

  const handleExportVTUExcel = () => {
    const data = buildVTUFormData();
    exportVTUFormAToExcel(data);
    showToast('Consolidated attendance register exported to Excel / CSV', 'success');
  };

  const handlePrintVTUPDF = () => {
    const data = buildVTUFormData();
    printVTUFormAPDF(data);
  };

  // Student Form
  const teacherClassrooms = React.useMemo(() => {
    const mine =
      isSupabaseConfigured && currentUser
        ? classes.filter((c) => c.classTeacherId === currentUser.id)
        : [];
    if (mine.length > 0) return mine;
    return assignedClass ? [assignedClass] : [];
  }, [classes, currentUser, assignedClass, isSupabaseConfigured]);

  const [studentForm, setStudentForm] = useState({
    name: '',
    usn: '',
    email: '',
    phone: '',
    branch:
      assignedClass?.department && assignedClass.department !== 'Department Unassigned'
        ? assignedClass.department
        : 'Computer Science & Engineering (CSE)',
    semester: assignedClass?.semester || 5,
    classId: assignedClass?.id || '',
    password: '',
    confirmPassword: ''
  });

  const filteredStudentClassrooms = React.useMemo(
    () => filterClassroomsByBranchAndSemester(teacherClassrooms, studentForm.branch, studentForm.semester),
    [teacherClassrooms, studentForm.branch, studentForm.semester]
  );

  const selectedStudentClass = React.useMemo(
    () => filteredStudentClassrooms.find((c) => c.id === studentForm.classId) || null,
    [filteredStudentClassrooms, studentForm.classId]
  );

  // Filter students
  const filteredClassStudents = classStudents
    .filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.usn.toLowerCase().includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;
      if (studentRiskFilter === 'all') return true;
      if (studentRiskFilter === 'safe') return s.overallAttendance >= academicConfig.attendanceWarningPercent;
      if (studentRiskFilter === 'warning') return s.overallAttendance >= academicConfig.minAttendancePercent && s.overallAttendance < academicConfig.attendanceWarningPercent;
      if (studentRiskFilter === 'critical') return s.overallAttendance < academicConfig.minAttendancePercent;
      return true;
    })
    .sort((a, b) => {
      if (studentSortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (studentSortBy === 'usn_asc') return a.usn.localeCompare(b.usn);
      if (studentSortBy === 'attendance_desc') return b.overallAttendance - a.overallAttendance;
      if (studentSortBy === 'attendance_asc') return a.overallAttendance - b.overallAttendance;
      return a.name.localeCompare(b.name);
    });

  // Scoped join requests for the assigned classroom
  const pendingRequests = assignedClassId
    ? studentJoinRequests.filter((r) => r.classId === assignedClassId && r.status === 'pending')
    : [];
  const filteredRequests = assignedClassId
    ? studentJoinRequests.filter((r) => {
      if (r.classId !== assignedClassId) return false;
      if (requestFilter === 'all') return true;
      return r.status === requestFilter;
    })
    : [];

  const renderPageContent = () => {
    // If Supabase is live but no classroom is currently assigned to this coordinator
    if (isSupabaseConfigured && !assignedClass && currentPage !== 'settings' && currentPage !== 'profile') {
      return (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-8 sm:p-12 text-center max-w-xl mx-auto my-12 space-y-4 shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
              <GraduationCap size={32} />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900">No Classroom Assigned</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                You are authenticated as a <strong>Class Teacher</strong>, but no active classroom has been assigned to your account yet.
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3.5 text-xs text-slate-600 text-left space-y-1">
              <div className="font-semibold text-slate-800">Account Details:</div>
              <div>• Name: <span className="font-medium text-slate-900">{currentUser?.profile?.display_name || 'Class Teacher'}</span></div>
              <div>• Email: <span className="font-medium text-slate-900">{currentUser?.email || 'N/A'}</span></div>
              <div>• Department: <span className="font-medium text-slate-900">{currentUser?.profile?.department || 'Unassigned'}</span></div>
            </div>
            <p className="text-[11px] text-slate-400">
              Please contact an Administrator to assign you as the official Class Teacher for your class section.
            </p>
            <button
              onClick={() => setCurrentPage('settings')}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs"
            >
              <User size={14} /> View My Profile & Settings
            </button>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 1. DASHBOARD (Action-First Teaching Cockpit)
    // =========================================================================
    if (currentPage === 'dashboard') {
      const conductedStudents = classStudents.filter((s) => (s.totalClassesHeld ?? 0) >= 1);
      const belowThresholdStudents = conductedStudents.filter((s) => s.overallAttendance < academicConfig.minAttendancePercent);
      const belowThreshold = belowThresholdStudents.length;
      const avgAttendance = conductedStudents.length > 0
        ? (conductedStudents.reduce((acc, s) => acc + s.overallAttendance, 0) / conductedStudents.length).toFixed(1)
        : null;
      const activeAlerts = classAlerts.filter((a) => a.status === 'open');

      const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
      const todayDay = weekdayNames[new Date().getDay()];

      const todaysClasses = timetables
        .filter((slot) => {
          if (slot.dayOfWeek !== todayDay) return false;
          const isMyTeachingSlot = teacherCourses.some(
            (c) => c.classId === slot.classroomId && (c.subjectId === slot.subjectId || c.code === slot.subjectCode)
          );
          const isMySectionSlot = assignedClassId ? slot.classroomId === assignedClassId : false;
          return isMyTeachingSlot || isMySectionSlot;
        })
        .sort((a, b) => a.periodNumber - b.periodNumber || a.startTime.localeCompare(b.startTime));

      const subjectMetrics = teacherCourses.map((course) => {
        const courseAtt = cockpitAttendanceRows.filter(
          (r) => r.classroom_id === course.classId && r.subject_id === course.subjectId
        );
        const distinctDates = new Set(courseAtt.map((r) => r.date_attended));
        const classesHeld = distinctDates.size;
        const avgSubjectAttendance =
          courseAtt.length > 0
            ? Number(((courseAtt.filter((r) => r.present).length / courseAtt.length) * 100).toFixed(1))
            : null;
        const enrolledInCourse = students.filter((s) => s.classId === course.classId);
        const courseIAMarks = cockpitIAMarks.filter(
          (m) => m.classroom_id === course.classId && m.subject_id === course.subjectId
        );
        const studentsWithIA = new Set(courseIAMarks.map((m) => m.student_id));
        const pendingIACount =
          enrolledInCourse.length > 0
            ? enrolledInCourse.filter((s) => !studentsWithIA.has(s.id)).length
            : 0;

        return {
          course,
          classesHeld,
          avgSubjectAttendance,
          enrolledCount: enrolledInCourse.length,
          pendingIACount,
        };
      });

      const firstCoursePendingIA = subjectMetrics.find((m) => m.pendingIACount > 0)?.course || null;
      const totalPendingIACourses = subjectMetrics.filter((m) => m.pendingIACount > 0).length;
      const hasAttentionItems =
        pendingRequests.length > 0 ||
        belowThreshold > 0 ||
        totalPendingIACourses > 0 ||
        activeAlerts.length > 0;

      const classroomAcceptedCount = assignedClassId
        ? allSubjectAllocations.filter((a) => a.classroomId === assignedClassId).length
        : 0;

      return (
        <div className="space-y-4">
          <TeachingRequestsPanel
            requests={pendingTeachingRequests}
            onRespond={respondToTeachingRequest}
          />
          {/* Compact Classroom Cockpit Header & Live KPIs */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                  <span className="font-semibold text-slate-900">Class Coordinator</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentUser?.profile?.display_name || teacherProfile.name}</span>
                  {assignedClass?.roomNumber && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatRoomLabel(assignedClass.roomNumber)}</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
                  {assignedClass ? assignedClass.name : 'Coordinator Cockpit'}
                </h2>
                <p className="text-xs text-slate-500 font-medium tabular-nums">
                  AY {assignedClass?.academicYear || academicConfig.academicYear} · {assignedClass?.department || currentUser?.profile?.department || 'Department'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCurrentPage('my-classroom')}
                  className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderTree size={14} className="text-slate-500" /> My Classroom
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage('student-management');
                    setStudentTab('add');
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} /> Add Student
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Enrolled Students</span>
                <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">{classStudents.length}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Active Faculty Allotments</span>
                <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">{classroomAcceptedCount}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Section Attendance</span>
                <p className="text-base font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                  {avgAttendance !== null ? `${avgAttendance}%` : 'No sessions yet'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Pending Requests</span>
                <p className={`text-base font-semibold font-mono tabular-nums mt-0.5 ${pendingRequests.length + pendingTeachingRequests.length > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                  {pendingRequests.length + pendingTeachingRequests.length}
                </p>
              </div>
            </div>
          </div>

          {/* Attention Needed (only rendered when real issues exist) */}
          {hasAttentionItems && (
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 mr-1">
                Attention needed:
              </span>

              {belowThreshold > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage('student-management');
                    setStudentTab('all');
                    setStudentRiskFilter('critical');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  <AlertCircle size={14} />
                  <span className="tabular-nums">{belowThreshold} student{belowThreshold === 1 ? '' : 's'} below {academicConfig.minAttendancePercent}% attendance</span>
                </button>
              )}

              {firstCoursePendingIA && (
                <button
                  type="button"
                  onClick={() => openTeachingIAModal(firstCoursePendingIA)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Award size={14} className="text-blue-600" />
                  <span className="tabular-nums">
                    Pending IA marks ({totalPendingIACourses} subject{totalPendingIACourses === 1 ? '' : 's'})
                  </span>
                </button>
              )}

              {pendingRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage('student-management');
                    setStudentTab('requests');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  <UserPlus size={14} />
                  <span className="tabular-nums">{pendingRequests.length} join request{pendingRequests.length === 1 ? '' : 's'}</span>
                </button>
              )}

              {activeAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCurrentPage('academic-alerts')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Clock size={14} />
                  <span className="tabular-nums">{activeAlerts.length} unresolved alert{activeAlerts.length === 1 ? '' : 's'}</span>
                </button>
              )}
            </div>
          )}

          {/* MY ACCEPTED TEACHING SUBJECTS (only rendered when Class Teacher has accepted allocations) */}
          {teacherCourses.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-slate-900">
                  Accepted Teaching Subjects
                </h3>
                <button
                  type="button"
                  onClick={() => setCurrentPage('academic-management')}
                  className="text-xs text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                >
                  Open Teaching Workspace →
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subjectMetrics.map(({ course, classesHeld, avgSubjectAttendance, enrolledCount }) => {
                  const pct = avgSubjectAttendance ?? 0;
                  return (
                    <div
                      key={course.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[11px] font-semibold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                              {course.code}
                            </span>
                            <h4 className="text-sm font-semibold text-slate-900 mt-1.5 leading-snug">
                              {course.name}
                            </h4>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                              {course.className} · {enrolledCount} Students
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-slate-500">
                              {classesHeld} {classesHeld === 1 ? 'session' : 'sessions'} held
                            </span>
                            <span className="text-slate-900 font-mono font-bold">
                              {avgSubjectAttendance !== null ? `${avgSubjectAttendance}% avg` : 'No sessions yet'}
                            </span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              className={`h-full rounded-full transition-all ${
                                avgSubjectAttendance === null
                                  ? 'bg-slate-200'
                                  : pct >= getSubjectConfig(course.code, course.classId).attendanceShortageThreshold
                                  ? 'bg-emerald-500'
                                  : 'bg-rose-500'
                              }`}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openTeachingAttendanceModal(course)}
                          className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CalendarCheck size={13} />
                          <span>Mark Attendance</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openTeachingIAModal(course)}
                          className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Award size={13} />
                          <span>Enter IA Marks</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TODAY'S CLASSES */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Calendar size={15} className="text-blue-600" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Today&apos;s Classes ({todayDay})
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                {todaysClasses.length} scheduled
              </span>
            </div>

            {todaysClasses.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center font-medium">
                No classes scheduled for {todayDay}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {todaysClasses.map((slot) => {
                  const matchedCourse = teacherCourses.find(
                    (c) =>
                      c.classId === slot.classroomId &&
                      (c.subjectId === slot.subjectId || c.code === slot.subjectCode)
                  );
                  return (
                    <div
                      key={slot.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-1 rounded-lg text-[11px]">
                          {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                        </span>
                        <div>
                          <div className="font-bold text-slate-900">
                            {slot.subjectCode} · {slot.subjectName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {slot.classroomName || assignedClass?.name} ·{' '}
                            {formatRoomLabel(slot.roomNumber || assignedClass?.roomNumber, 'TBD')}
                          </div>
                        </div>
                      </div>

                      {matchedCourse && (
                        <button
                          type="button"
                          onClick={() => openTeachingAttendanceModal(matchedCourse)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors cursor-pointer"
                        >
                          <CalendarCheck size={13} />
                          <span>Start Attendance</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Priority Academic Alerts Feed — hidden when unresolved count is 0 */}
          {activeAlerts.length > 0 && (
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="text-rose-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Priority Academic Alerts</h3>
                </div>
                <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                  {activeAlerts.length} Unresolved
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {activeAlerts.slice(0, 3).map((alert) => (
                  <div
                    key={alert.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[9.5px] font-black uppercase px-1.5 py-0.2 rounded ${
                            alert.severity === 'critical'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="font-bold text-slate-900">{alert.studentName}</span>
                        <span className="font-mono text-[11px] text-slate-400">({alert.studentUsn})</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-[11px] text-slate-600 truncate">{alert.title}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="text-rose-600 font-semibold">{alert.reason}</span>
                        <span>·</span>
                        <span>{alert.recommendedAction}</span>
                      </div>
                    </div>

                    <div className="shrink-0 self-start sm:self-auto">
                      <button
                        onClick={() => {
                          setResolvingAlert(alert);
                          setCounselingNotes('');
                        }}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 1.5 ANNOUNCEMENTS & CIRCULARS
    // =========================================================================
    if (currentPage === 'announcements') {
      return <AnnouncementsView onBack={() => setCurrentPage('dashboard')} />;
    }

    // =========================================================================
    // 2. MY CLASSROOM
    // =========================================================================
    if (currentPage === 'my-classroom' || currentPage === 'my-classes') {
      const classroomAllocations = assignedClass?.id
        ? allSubjectAllocations.filter((a) => a.classroomId === assignedClass.id)
        : [];
      const classroomAllocCount = classroomAllocations.length;

      const classroomSubjects = classroomCurriculumSubjects;
      const allottedSubjectCount = classroomSubjects.filter((sub) =>
        classroomAllocations.some((a) => a.subjectId === sub.id)
      ).length;

      const todayWeekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
        new Date().getDay()
      ];
      const todayScheduleSlots = assignedClass?.id
        ? timetables
            .filter((t) => t.classroomId === assignedClass.id && t.dayOfWeek === todayWeekday)
            .sort((a, b) => a.periodNumber - b.periodNumber || a.startTime.localeCompare(b.startTime))
        : [];
      const activeFacultyFromAccounts = userAccounts
        .filter(
          (u) =>
            (u.role === 'teacher' || (u.role as string) === 'subject_teacher' || u.role === 'class_teacher') &&
            u.status === 'active'
        )
        .map((u) => ({ id: u.id, name: u.name, department: u.department }));
      const timetableFacultyList =
        activeFacultyFromAccounts.length > 0
          ? activeFacultyFromAccounts
          : !isSupabaseConfigured
            ? subjectTeachers.map((t) => ({ id: t.id, name: t.name, department: t.department }))
            : [];

      return (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">My Classroom</h2>
            <p className="text-xs text-slate-500">Section overview, today&apos;s schedule, and subject allotments.</p>
          </div>

          {/* Top Classroom Overview Card */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {assignedClass?.department || currentUser?.profile?.department || 'Department'}
                </span>
                <h3 className="text-lg font-semibold text-slate-900 mt-1.5">
                  {assignedClass ? assignedClass.name : 'Unassigned Classroom'}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  Academic Year {assignedClass?.academicYear || academicConfig.academicYear} ({academicConfig.semesterType || 'Odd'} Semester)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active Classroom
                </span>
                <button
                  type="button"
                  disabled={!assignedClass}
                  onClick={() => setIsSectionTimetableOpen(true)}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Open Section Weekly Timetable"
                >
                  <Calendar size={14} /> Section Timetable
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Classroom</span>
                <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatRoomLabel(assignedClass?.roomNumber, 'TBD')}
                </p>
                <p className="text-[11px] text-slate-500">{assignedClass?.department || 'Campus'}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurrentPage('student-management');
                  setStudentTab('all');
                }}
                className="p-3.5 rounded-xl bg-slate-50/70 hover:bg-slate-100/80 border border-slate-200 text-left transition-colors cursor-pointer"
                title="View enrolled students in this section"
              >
                <span className="text-[11px] font-medium text-slate-500">Class Strength</span>
                <p className="text-base font-semibold font-mono tabular-nums text-blue-700 mt-0.5">{classStudents.length} Students</p>
                <p className="text-[11px] text-blue-600 font-medium">View section roster →</p>
              </button>
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Curriculum Scheme</span>
                <p className="text-base font-semibold text-slate-900 mt-0.5">
                  {academicConfig?.affiliation || academicConfig?.programLabel || 'Standard Academic Scheme'}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Sem {assignedClass?.semester ?? '—'} · AY {assignedClass?.academicYear || academicConfig.academicYear}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500">Class Teacher</span>
                <p className="text-base font-semibold text-slate-900 mt-0.5 truncate">{currentUser?.profile?.display_name || teacherProfile.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{currentUser?.email || teacherProfile.email}</p>
              </div>
            </div>
          </div>

          {/* Today's Schedule Strip */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock size={15} className="text-indigo-600" />
                <h3 className="text-sm font-black text-gray-900">Today&apos;s Schedule</h3>
                <span className="text-[11px] font-semibold text-gray-400">({todayWeekday})</span>
              </div>
              {assignedClass && (
                <button
                  type="button"
                  onClick={() => setIsSectionTimetableOpen(true)}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  Edit Weekly Timetable →
                </button>
              )}
            </div>

            {todayScheduleSlots.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {todayScheduleSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="px-3.5 py-2.5 rounded-xl bg-gray-50 border border-gray-200/80 text-xs flex flex-col gap-0.5"
                  >
                    <span className="font-bold text-gray-900">
                      {formatTime12h(slot.startTime)} • {slot.subjectCode} •{' '}
                      {formatRoomLabel(slot.roomNumber || assignedClass?.roomNumber)}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      {slot.subjectName} • {slot.teacherId ? slot.teacherName || 'Assigned Faculty' : 'Unassigned'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                <span className="text-gray-500 font-medium">No classes today</span>
                {assignedClass && (
                  <button
                    type="button"
                    onClick={() => setIsSectionTimetableOpen(true)}
                    className="text-indigo-600 hover:text-indigo-700 font-bold self-start sm:self-auto cursor-pointer"
                  >
                    Open Weekly Timetable →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Student Roster Preview */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users size={15} className="text-blue-600" />
                <h3 className="text-sm font-black text-gray-900">Student Roster ({classStudents.length})</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurrentPage('student-management');
                  setStudentTab('all');
                }}
                className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Manage All Students →
              </button>
            </div>
            {classStudents.length === 0 ? (
              <p className="text-xs text-gray-500 py-3">No students enrolled in {assignedClass?.name || 'this classroom'} yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {classStudents.slice(0, 8).map((stu) => (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => setSelectedStudentDetail(stu)}
                    className="p-2.5 rounded-xl bg-gray-50 hover:bg-blue-50/60 border border-gray-200/80 text-left transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <UserAvatar name={stu.name} size="xs" variant="blue" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">{stu.name}</p>
                      <p className="text-[10px] font-mono text-gray-500 truncate">{stu.usn || '—'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Classroom Subjects & Teaching Assignments */}
          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-gray-900">Classroom Subjects</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {allottedSubjectCount} / {classroomSubjects.length} Allotted
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssignSubjectCode(classroomSubjects[0]?.code || '');
                  setAssignSubjectName(classroomSubjects[0]?.name || '');
                  setAssignTeacherId('');
                  setIsAssignModalOpen(true);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 self-start sm:self-auto transition-colors cursor-pointer"
              >
                <UserCheck size={14} />
                <span>Assign Teachers</span>
              </button>
            </div>

            {classroomSubjects.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">
                No curriculum subjects found for this classroom.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-5">
                {classroomSubjects.map((sub) => {
                  const acceptedAlloc = assignedClass?.id
                    ? classroomAllocations.find((a) => a.subjectId === sub.id)
                    : undefined;
                  const latestReq = assignedClass?.id
                    ? teachingRequests.find(
                        (r) => r.classroomId === assignedClass.id && r.subjectId === sub.id && r.status !== 'cancelled'
                      )
                    : undefined;
                  const effectiveStatus: 'accepted' | 'pending' | 'rejected' | 'unassigned' = acceptedAlloc
                    ? 'accepted'
                    : latestReq?.status === 'pending'
                      ? 'pending'
                      : latestReq?.status === 'rejected'
                        ? 'rejected'
                        : 'unassigned';
                  const facultyName = acceptedAlloc?.teacherName || latestReq?.teacherName;

                  return (
                    <div
                      key={sub.id}
                      onClick={() => {
                        if (effectiveStatus === 'accepted' && acceptedAlloc) {
                          setSelectedClassroomSubject({
                            id: sub.id,
                            code: sub.code,
                            name: sub.name,
                            credits: sub.credits,
                            type: sub.type,
                            teacherName: acceptedAlloc.teacherName,
                            teacherDepartment: acceptedAlloc.teacherDepartment,
                            assignedAt: acceptedAlloc.assignedAt,
                          });
                        }
                      }}
                      className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                        effectiveStatus === 'accepted'
                          ? 'bg-emerald-50/30 border-emerald-200 hover:border-emerald-400 hover:shadow-xs cursor-pointer'
                          : effectiveStatus === 'pending'
                            ? 'bg-amber-50/30 border-amber-200'
                            : effectiveStatus === 'rejected'
                              ? 'bg-rose-50/30 border-rose-200'
                              : 'bg-gray-50/70 border-gray-200'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-black bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">
                            {sub.code}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              effectiveStatus === 'accepted'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : effectiveStatus === 'pending'
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : effectiveStatus === 'rejected'
                                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                                    : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}
                          >
                            {effectiveStatus === 'accepted'
                              ? 'Accepted'
                              : effectiveStatus === 'pending'
                                ? 'Pending'
                                : effectiveStatus === 'rejected'
                                  ? 'Rejected'
                                  : 'Unassigned'}
                          </span>
                        </div>
                        <h4 className="text-xs font-black text-gray-900 leading-snug">{sub.name}</h4>
                        <p className="text-[11px] text-gray-500">
                          {sub.credits} Credits • {sub.type}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-gray-200/60 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="text-[10px] text-gray-400 block">Faculty</span>
                          <span className="font-bold text-gray-800 truncate block">
                            {facultyName || <span className="text-gray-400 italic font-medium">Not assigned</span>}
                          </span>
                        </div>

                        {effectiveStatus === 'accepted' ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {Boolean(
                              acceptedAlloc &&
                              ((currentUser?.id && acceptedAlloc.teacherId === currentUser.id) ||
                                teacherCourses.some(
                                  (tc) =>
                                    tc.subjectId === sub.id &&
                                    (!assignedClass?.id || tc.classId === assignedClass.id)
                                ))
                            ) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCurrentPage('academic-management');
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer"
                              >
                                Open Workspace
                              </button>
                            )}
                            <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-0.5 shrink-0">
                              Details <ChevronRight size={13} />
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 shrink-0">
                            {effectiveStatus === 'pending' && latestReq && assignedClass && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  adminRemoveSubjectTeacher(assignedClass.id, sub.id, latestReq.teacherId);
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAssignSubjectCode(sub.code);
                                setAssignSubjectName(sub.name);
                                setAssignTeacherId('');
                                setIsAssignModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white border border-gray-200 hover:border-gray-400 text-gray-800 cursor-pointer"
                            >
                              {effectiveStatus === 'rejected' || effectiveStatus === 'pending' ? 'Reassign' : 'Assign'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedClassroomSubject && assignedClass && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                        {selectedClassroomSubject.code}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                        Accepted Allocation
                      </span>
                    </div>
                    <h3 className="text-base font-black text-gray-900 mt-1.5">{selectedClassroomSubject.name}</h3>
                    <p className="text-xs text-gray-500">
                      {assignedClass.name} • Faculty: <span className="font-bold text-gray-800">{selectedClassroomSubject.teacherName}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedClassroomSubject(null)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4">
                  {(() => {
                    const cfg = getSubjectConfig(selectedClassroomSubject.code, assignedClass?.id, selectedClassroomSubject.id);
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Credits & Type</span>
                          <p className="font-black text-gray-900 mt-0.5">
                            {selectedClassroomSubject.credits} Credits ({selectedClassroomSubject.type})
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Enrolled Students</span>
                          <p className="font-black text-blue-700 mt-0.5">{classStudents.length} Students</p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">IA Structure</span>
                          <p className="font-black text-gray-900 mt-0.5">
                            {cfg.iaTestCount} Tests • {cfg.iaMaxMarks} Max
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Min Attendance</span>
                          <p className="font-black text-gray-900 mt-0.5">{cfg.attendanceShortageThreshold}%</p>
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-2">
                      Enrolled Student Roster ({classStudents.length})
                    </h4>
                    {classStudents.length === 0 ? (
                      <p className="text-xs text-gray-500 p-4 rounded-xl bg-gray-50 border border-gray-100">
                        No students enrolled in {assignedClass.name} yet.
                      </p>
                    ) : (
                      <div className="border border-gray-200 rounded-xl overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-extrabold">
                            <tr>
                              <th className="py-2.5 px-3">USN</th>
                              <th className="py-2.5 px-3">Student Name</th>
                              <th className="py-2.5 px-3 text-right">Attendance</th>
                              <th className="py-2.5 px-3 text-right">Avg IA</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {classStudents.map((stu) => (
                              <tr key={stu.id} className="hover:bg-gray-50/70">
                                <td className="py-2.5 px-3 font-mono font-bold text-gray-700">{stu.usn || '—'}</td>
                                <td className="py-2.5 px-3 font-semibold text-gray-900">{stu.name}</td>
                                <td className="py-2.5 px-3 text-right font-bold">
                                  <span className={stu.overallAttendance < academicConfig.minAttendancePercent ? 'text-rose-600' : 'text-emerald-700'}>
                                    {stu.overallAttendance}%
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-gray-800">{stu.avgIA}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {isSectionTimetableOpen && assignedClass && (
            <ClassroomTimetableModal
              classroom={assignedClass}
              timetables={timetables}
              subjects={subjects}
              facultyList={timetableFacultyList}
              allocations={allSubjectAllocations}
              teachingRequests={teachingRequests}
              onUpsertPeriod={upsertTimetableEntry}
              onDeletePeriod={deleteTimetableEntry}
              onClose={() => setIsSectionTimetableOpen(false)}
              onValidationError={(msg) => showToast(msg, 'error')}
            />
          )}
        </div>
      );
    }

    // =========================================================================
    // 3. STUDENT MANAGEMENT (Grouped with Tabs)
    // =========================================================================
    if (currentPage === 'student-management' || currentPage === 'import-students') {
      return (
        <div className="space-y-4">
          {/* Header & Sub-Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Student Management — {assignedClass ? assignedClass.name : 'Assigned Classroom'}</h2>
              <p className="text-xs text-slate-500">Manage enrolled student rosters, handle join requests, and register new students.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setStudentTab('add')}
                className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} /> Add Student
              </button>
            </div>
          </div>

          {/* Tab Navigation Controls */}
          <div className="flex flex-nowrap items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto no-scrollbar whitespace-nowrap">
            <button
              type="button"
              onClick={() => setStudentTab('all')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${studentTab === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
            >
              All Students ({classStudents.length})
            </button>
            <button
              type="button"
              onClick={() => setStudentTab('add')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${studentTab === 'add'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
            >
              Add Student / Excel Import
            </button>
            <button
              type="button"
              onClick={() => setStudentTab('requests')}
              className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${studentTab === 'requests'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
            >
              Student Join Requests
              {pendingRequests.length > 0 && (
                <span className="bg-amber-500 text-white text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded font-semibold">
                  {pendingRequests.length}
                </span>
              )}
            </button>
          </div>

          {/* TAB 1: ALL STUDENTS */}
          {studentTab === 'all' && (
            <div className="space-y-4">
              {/* Unified Search & Risk Filter Toolbar */}
              <FilterToolbar
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                searchPlaceholder="Search name or USN..."
                inlineSearchOnDesktop
                filters={[
                  {
                    key: 'attendanceRisk',
                    label: 'Attendance Health',
                    value: studentRiskFilter,
                    onChange: (val) => setStudentRiskFilter(val as typeof studentRiskFilter),
                    options: [
                      { value: 'all', label: 'All Students' },
                      { value: 'safe', label: 'Safe (>=80%)' },
                      { value: 'warning', label: 'Warning (75-79%)' },
                      { value: 'critical', label: 'Critical (<75%)' },
                    ],
                  },
                ]}
                onResetFilters={() => {
                  setSearchTerm('');
                  setStudentRiskFilter('all');
                }}
                sortOptions={[
                  { value: 'name_asc', label: 'Name (A–Z)' },
                  { value: 'name_desc', label: 'Name (Z–A)' },
                  { value: 'usn_asc', label: 'USN (Ascending)' },
                  { value: 'attendance_desc', label: 'Attendance (High–Low)' },
                  { value: 'attendance_asc', label: 'Attendance (Low–High)' },
                ]}
                sortValue={studentSortBy}
                onSortChange={(val) => setStudentSortBy(val as typeof studentSortBy)}
                rightSlot={
                  <span className="hidden sm:inline text-gray-400 text-[11px] shrink-0 font-medium">
                    {filteredClassStudents.length} student{filteredClassStudents.length === 1 ? '' : 's'}
                  </span>
                }
              />

              {/* Students Roster (Mobile Cards + Desktop Table) */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
                {filteredClassStudents.length === 0 ? (
                  <div className="py-12 text-center text-gray-400 text-xs font-medium">
                    No students matched your search or filter.
                  </div>
                ) : (
                  <>
                    {/* Mobile Student Cards */}
                    <div className="md:hidden divide-y divide-gray-100">
                      {filteredClassStudents.map((s) => (
                        <div key={s.id} className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                              <UserAvatar name={s.name} size="sm" variant="blue" />
                              <div className="min-w-0 truncate">
                                <p className="font-bold text-xs text-gray-900 truncate">{s.name}</p>
                                <p className="text-[10px] text-gray-400 truncate">{s.email || 'Email not available'}</p>
                                <span className="font-mono text-[10px] text-gray-600 font-semibold">{s.usn || 'No USN'}</span>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 shrink-0">
                              {s.status}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] bg-gray-50 p-2 rounded-xl border border-gray-100">
                            <div>
                              {s.alertsCount > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                                  {s.alertsCount} Alert{s.alertsCount > 1 ? 's' : ''}
                                </span>
                              ) : (
                                <span className="text-gray-400 font-medium text-[10px]">No alerts</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedStudentDetail(s)}
                                className="px-3 py-1 text-xs font-bold bg-white border border-gray-200 hover:bg-gray-100 text-gray-800 rounded-lg flex items-center gap-1 transition-colors"
                              >
                                <Eye size={13} /> Profile
                              </button>
                              <button
                                onClick={() => setEditingStudent(s)}
                                className="px-3 py-1 text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg flex items-center gap-1 transition-colors"
                              >
                                <Edit3 size={13} /> Edit
                              </button>
                              <button
                                onClick={() => setStudentToDelete(s)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Remove student"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Full Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-extrabold tracking-wider">
                          <tr>
                            <th className="py-3 px-4">Student</th>
                            <th className="py-3 px-4">USN</th>
                            <th className="py-3 px-4 text-center">Active Alerts</th>
                            <th className="py-3 px-4 text-center">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 font-medium">
                          {filteredClassStudents.map((s) => (
                            <tr key={s.id} className="hover:bg-gray-50/70">
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <UserAvatar name={s.name} size="sm" variant="blue" />
                                  <div>
                                    <p className="font-bold text-gray-900">{s.name}</p>
                                    <p className="text-[10px] text-gray-400">
                                      {s.email || userAccounts.find((u) => u.id === s.id)?.email || '—'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-gray-700">{s.usn || 'No USN'}</td>
                              <td className="py-3.5 px-4 text-center">
                                {s.alertsCount > 0 ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                                    {s.alertsCount} Alert{s.alertsCount > 1 ? 's' : ''}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-gray-400 font-medium">None</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700">
                                  {s.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => setSelectedStudentDetail(s)}
                                    className="p-1.5 text-gray-500 hover:text-black hover:bg-gray-100 rounded-lg"
                                    title="View Academic Profile"
                                  >
                                    <Eye size={15} />
                                  </button>
                                  <button
                                    onClick={() => setEditingStudent(s)}
                                    className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                                    title="Edit Student"
                                  >
                                    <Edit3 size={15} />
                                  </button>
                                  <button
                                    onClick={() => setStudentToDelete(s)}
                                    className="p-1.5 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                                    title="Remove from Classroom"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ADD STUDENT & EXCEL IMPORT */}
          {studentTab === 'add' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Direct Add Form */}
              <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
                <div className="flex items-center gap-2">
                  <Plus size={18} className="text-blue-600" />
                  <h3 className="text-sm font-black text-gray-900">Enroll New Student into {assignedClass ? assignedClass.name : 'CSE-5A'}</h3>
                </div>
                <p className="text-xs text-gray-500">
                  Register an individual student directly into {assignedClass ? assignedClass.name : 'your assigned classroom'}.
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmedName = studentForm.name.trim();
                    const trimmedUsn = studentForm.usn.trim().toUpperCase();
                    const trimmedEmail = studentForm.email.trim();
                    const trimmedPhone = studentForm.phone.trim();
                    const trimmedBranch = studentForm.branch.trim();

                    if (!trimmedName || !trimmedUsn || !trimmedEmail || !trimmedBranch) {
                      showToast('Please fill all required student details', 'error');
                      return;
                    }
                    if (!isValidUsn(trimmedUsn)) {
                      showToast('USN must be 3–25 uppercase alphanumeric characters (no spaces or symbols)', 'error');
                      return;
                    }
                    if (trimmedPhone && (trimmedPhone.length < 7 || trimmedPhone.length > 20)) {
                      showToast('Phone number must be between 7 and 20 characters', 'error');
                      return;
                    }
                    if (!selectedStudentClass) {
                      showToast('Please select a valid active classroom for the chosen Branch and Semester', 'error');
                      return;
                    }
                    const pwErr = validateStrongPassword(studentForm.password);
                    if (pwErr) {
                      showToast(pwErr, 'error');
                      return;
                    }
                    if (studentForm.password !== studentForm.confirmPassword) {
                      showToast('Temporary password and confirm password do not match', 'error');
                      return;
                    }
                    const derivedMentor =
                      selectedStudentClass.classTeacherName && selectedStudentClass.classTeacherName !== 'Unassigned'
                        ? selectedStudentClass.classTeacherName
                        : '';
                    setIsSubmittingStudent(true);
                    try {
                      const ok = await addStudent({
                        name: trimmedName,
                        usn: trimmedUsn,
                        email: trimmedEmail,
                        phone: trimmedPhone,
                        branch: trimmedBranch,
                        semester: Number(selectedStudentClass.semester) || Number(studentForm.semester) || 1,
                        classId: selectedStudentClass.id,
                        className: selectedStudentClass.name,
                        collegeId: selectedStudentClass.collegeId || 'col-1',
                        collegeName: selectedStudentClass.collegeName || academicConfig?.collegeName || 'Institution',
                        overallAttendance: 0,
                        totalClassesAttended: 0,
                        totalClassesHeld: 0,
                        avgIA: 0,
                        alertsCount: 0,
                        status: 'active',
                        mentorName: derivedMentor,
                        password: studentForm.password,
                      });
                      if (ok !== false) {
                        setStudentForm({
                          ...studentForm,
                          name: '',
                          usn: '',
                          email: '',
                          phone: '',
                          password: '',
                          confirmPassword: ''
                        });
                        setStudentTab('all');
                      }
                    } finally {
                      setIsSubmittingStudent(false);
                    }
                  }}
                  className="space-y-3 text-xs"
                >
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Full Student Name *</label>
                    <input
                      type="text"
                      required
                      value={studentForm.name}
                      onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                      placeholder="e.g. Vikram Raghavan"
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">University USN *</label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={25}
                        pattern="[0-9A-Za-z]{3,25}"
                        title="3 to 25 uppercase alphanumeric characters without spaces or symbols"
                        value={studentForm.usn}
                        onChange={(e) => setStudentForm({ ...studentForm, usn: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '') })}
                        placeholder="e.g. 2JH22CS095"
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-black font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Phone Number (Optional)</label>
                      <input
                        type="tel"
                        value={studentForm.phone}
                        onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                        placeholder="+91 98450 00000"
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Institutional Email *</label>
                    <input
                      type="email"
                      required
                      value={studentForm.email}
                      onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                      placeholder="student@institution.edu"
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Branch / Department *</label>
                      <DepartmentSelectField
                        value={studentForm.branch}
                        onChange={(val) => {
                          const matching = filterClassroomsByBranchAndSemester(teacherClassrooms, val, studentForm.semester);
                          setStudentForm({ ...studentForm, branch: val, classId: matching[0]?.id || '' });
                        }}
                        required
                        selectClassName="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs"
                        inputClassName="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Semester *</label>
                      <select
                        required
                        value={studentForm.semester}
                        onChange={(e) => {
                          const nextSem = Number(e.target.value);
                          const matching = filterClassroomsByBranchAndSemester(teacherClassrooms, studentForm.branch, nextSem);
                          setStudentForm({ ...studentForm, semester: nextSem, classId: matching[0]?.id || '' });
                        }}
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs"
                      >
                        <option value={1}>1st Sem</option>
                        <option value={2}>2nd Sem</option>
                        <option value={3}>3rd Sem</option>
                        <option value={4}>4th Sem</option>
                        <option value={5}>5th Sem</option>
                        <option value={6}>6th Sem</option>
                        <option value={7}>7th Sem</option>
                        <option value={8}>8th Sem</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Class Section *</label>
                      <select
                        required
                        disabled={filteredStudentClassrooms.length === 0}
                        value={selectedStudentClass ? selectedStudentClass.id : ''}
                        onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs disabled:opacity-60"
                      >
                        {filteredStudentClassrooms.length === 0 ? (
                          <option value="">No active classroom available</option>
                        ) : (
                          filteredStudentClassrooms.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.section ? `Section ${c.section} — ${c.name}` : c.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>

                  {filteredStudentClassrooms.length === 0 ? (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                      No active assigned classroom matches <strong>{studentForm.branch || 'selected branch'}</strong> in <strong>Semester {studentForm.semester}</strong>. Select your assigned Branch & Semester to enroll.
                    </div>
                  ) : selectedStudentClass ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-700">
                      <span>
                        Derived Class Teacher:{' '}
                        <strong className="text-slate-900">
                          {selectedStudentClass.classTeacherName || 'Unassigned'}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                        Active Account by Default
                      </span>
                    </div>
                  ) : null}

                  <TemporaryPasswordFields
                    password={studentForm.password}
                    confirmPassword={studentForm.confirmPassword}
                    onPasswordChange={(val) => setStudentForm({ ...studentForm, password: val })}
                    onConfirmPasswordChange={(val) => setStudentForm({ ...studentForm, confirmPassword: val })}
                  />

                  <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setStudentTab('all')}
                      className="px-4 py-2 border border-gray-200 rounded-xl font-bold text-gray-600 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingStudent || !selectedStudentClass}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmittingStudent ? 'Creating & Enrolling...' : 'Create & Enroll Student'}
                    </button>
                  </div>
                </form>
              </div>

              <EnrollExistingStudentPanel
                classroomId={assignedClass?.id || ''}
                classroomName={assignedClass ? assignedClass.name : 'Assigned Classroom'}
                onEnrolled={() => setStudentTab('all')}
              />

              {/* Excel Import Section */}
              <BulkStudentImportModal
                inline
                lockedClassroom={assignedClass}
                onCompleted={() => setStudentTab('all')}
              />
            </div>
          )}

          {/* TAB 3: STUDENT JOIN REQUESTS */}
          {studentTab === 'requests' && (
            <div className="space-y-4">
              {/* Filter buttons */}
              <div className="bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-500 text-[11px]">Filter by Status:</span>
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => setRequestFilter(st)}
                      className={`px-3 py-1 rounded-lg font-bold text-[11px] capitalize transition-all ${requestFilter === st
                        ? 'bg-black text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                    >
                      {st === 'all'
                        ? 'All Requests'
                        : st === 'pending'
                          ? `Pending (${pendingRequests.length})`
                          : st === 'approved'
                            ? 'Approved'
                            : 'Rejected'}
                    </button>
                  ))}
                </div>
                <span className="text-gray-400 text-[11px]">
                  Showing {filteredRequests.length} join request{filteredRequests.length === 1 ? '' : 's'}
                </span>
              </div>

              {/* Requests List */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
                {filteredRequests.length === 0 ? (
                  <div className="py-8 text-center text-gray-400 text-xs">
                    No join requests found for this filter.
                  </div>
                ) : (
                  <>
                    {/* Mobile Requests Cards */}
                    <div className="md:hidden divide-y divide-gray-100">
                      {filteredRequests.map((req) => (
                        <div key={req.id} className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-bold text-gray-900 text-xs truncate">{req.studentName}</h4>
                              <p className="text-[11px] text-gray-500 truncate">{req.email}</p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className="font-mono text-[10px] font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded">
                                  {req.usn}
                                </span>
                                <span className="text-[10px] text-gray-400">{req.branch} • Sem {req.semester}</span>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${req.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : req.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                                }`}
                            >
                              {req.status}
                            </span>
                          </div>

                          {req.rejectionReason && (
                            <p className="text-[10px] text-rose-600 bg-rose-50 p-1.5 rounded-lg border border-rose-100">
                              Reason: {req.rejectionReason}
                            </p>
                          )}

                          <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px]">
                            <span className="text-gray-400">{req.requestDate}</span>
                            {req.status === 'pending' ? (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => approveStudentJoinRequest(req.id)}
                                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => {
                                    setRejectingRequestId(req.id);
                                    setRejectionReasonInput('');
                                  }}
                                  className="px-3 py-1 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-bold transition-all"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-gray-400 font-medium">Completed</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-extrabold tracking-wider">
                          <tr>
                            <th className="py-3 px-4">Student Details</th>
                            <th className="py-3 px-4">USN & Branch</th>
                            <th className="py-3 px-4">Target Classroom</th>
                            <th className="py-3 px-4">Request Date</th>
                            <th className="py-3 px-4 text-center">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 font-medium">
                          {filteredRequests.map((req) => (
                            <tr key={req.id} className="hover:bg-gray-50/70">
                              <td className="py-3.5 px-4">
                                <p className="font-bold text-gray-900">{req.studentName}</p>
                                <p className="text-[10px] text-gray-500">{req.email} • {req.phone}</p>
                              </td>
                              <td className="py-3.5 px-4">
                                <p className="font-mono font-bold text-gray-900">{req.usn}</p>
                                <p className="text-[10px] text-gray-500">{req.branch} • Sem {req.semester}</p>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-gray-700">
                                {req.section}
                              </td>
                              <td className="py-3.5 px-4 text-gray-500 text-[11px]">
                                {req.requestDate}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${req.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : req.status === 'approved'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-800'
                                    }`}
                                >
                                  {req.status}
                                </span>
                                {req.rejectionReason && (
                                  <p className="text-[10px] text-rose-600 mt-1 max-w-xs mx-auto truncate" title={req.rejectionReason}>
                                    {req.rejectionReason}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                {req.status === 'pending' ? (
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      onClick={() => approveStudentJoinRequest(req.id)}
                                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      onClick={() => {
                                        setRejectingRequestId(req.id);
                                        setRejectionReasonInput('');
                                      }}
                                      className="px-3 py-1.5 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-bold transition-all"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-gray-400 font-medium">Completed</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 4. FACULTY & SUBJECTS (Grouped with Tabs)
    // =========================================================================
    if (currentPage === 'teacher-management' || currentPage === 'assign-teachers') {
      const facultyDirectory = (() => {
        const seen = new Map<
          string,
          {
            id: string;
            name: string;
            email: string;
            identifier: string;
            phone: string;
            department: string;
            collegeName: string;
            roleLabel: string;
            isSubjectTeacher: boolean;
            status: 'active' | 'inactive' | 'suspended';
          }
        >();

        userAccounts
          .filter((u) => {
            const isSubjectTeacher = u.role === 'teacher' || (u.role as string) === 'subject_teacher';
            const isClassTeacher = u.role === 'class_teacher' && u.status === 'active';
            if (!isSubjectTeacher && !isClassTeacher) return false;
            if (assignedClass?.collegeId && assignedClass.collegeId !== 'all' && u.collegeId && u.collegeId !== assignedClass.collegeId) {
              return false;
            }
            return true;
          })
          .forEach((u) => {
            const isSubjectTeacher = u.role === 'teacher' || (u.role as string) === 'subject_teacher';
            seen.set(u.id, {
              id: u.id,
              name: u.name,
              email: u.email || 'Email not available',
              identifier: u.identifier || '',
              phone: u.phone || '—',
              department: u.department || 'Department',
              collegeName: academicConfig?.collegeName || assignedClass?.collegeName || 'Institution',
              roleLabel: isSubjectTeacher ? 'Subject Teacher' : 'Class Teacher (Dual-Role)',
              isSubjectTeacher,
              status: u.status,
            });
          });

        if (!isSupabaseConfigured) {
          subjectTeachers.forEach((st) => {
            if (assignedClass?.collegeId && assignedClass.collegeId !== 'all' && st.collegeId && st.collegeId !== assignedClass.collegeId) {
              return;
            }
            if (!seen.has(st.id)) {
              seen.set(st.id, {
                id: st.id,
                name: st.name,
                email: st.email || 'Email not available',
                identifier: st.identifier || '',
                phone: st.phone || '—',
                department: st.department,
                collegeName: st.collegeName,
                roleLabel: 'Subject Teacher',
                isSubjectTeacher: true,
                status: st.status === 'active' ? 'active' : 'inactive',
              });
            }
          });
          classTeachers.forEach((ct) => {
            if (assignedClass?.collegeId && assignedClass.collegeId !== 'all' && ct.collegeId && ct.collegeId !== assignedClass.collegeId) {
              return;
            }
            if (!seen.has(ct.id) && ct.status === 'active') {
              seen.set(ct.id, {
                id: ct.id,
                name: ct.name,
                email: ct.email || 'Email not available',
                identifier: ct.identifier || '',
                phone: ct.phone || '—',
                department: ct.department,
                collegeName: ct.collegeName,
                roleLabel: 'Class Teacher (Dual-Role)',
                isSubjectTeacher: false,
                status: 'active',
              });
            }
          });
        }

        const q = facultySearch.trim().toLowerCase();
        return Array.from(seen.values())
          .filter((t) => {
            if (facultyStatusFilter === 'active' && t.status !== 'active') return false;
            if (facultyStatusFilter === 'inactive' && t.status === 'active') return false;
            if (!q) return true;
            return (
              t.name.toLowerCase().includes(q) ||
              t.email.toLowerCase().includes(q) ||
              t.identifier.toLowerCase().includes(q) ||
              t.department.toLowerCase().includes(q)
            );
          })
          .sort((a, b) => a.name.localeCompare(b.name));
      })();

      return (
        <div className="space-y-6">
          {/* Header & Sub-Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-gray-900 tracking-tight">Faculty & Subject Allotments</h2>
              <p className="text-xs text-gray-500">
                View teaching faculty (including dual-role Class Teachers), manage requests, and map courses for {assignedClass?.name || 'this section'}.
              </p>
            </div>
            <button
              onClick={() => {
                setAddTeacherError(null);
                setIsAddTeacherOpen(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus size={14} /> Add Faculty Member
            </button>
          </div>

          {/* Tab Navigation Controls */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setTeacherTab('view')}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${teacherTab === 'view'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              View Faculty ({facultyDirectory.length})
            </button>
            <button
              onClick={() => setTeacherTab('assign')}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${teacherTab === 'assign'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              Assign Teachers to Subjects
            </button>
          </div>

          {/* TAB 1: VIEW TEACHERS */}
          {teacherTab === 'view' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-xs">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={facultySearch}
                    onChange={(e) => setFacultySearch(e.target.value)}
                    placeholder="Search faculty by name, email, ID, or department..."
                    className="w-full pl-8 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                  />
                </div>
                <select
                  value={facultyStatusFilter}
                  onChange={(e) => setFacultyStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                  className="px-3 py-2 text-xs font-semibold border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-black"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Inactive / Suspended</option>
                </select>
              </div>

              {facultyDirectory.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-gray-200/80 text-center text-xs text-gray-500">
                  No matching faculty members found for your college.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {facultyDirectory.map((teacher) => {
                    const acceptedByPair = new Map<string, (typeof allSubjectAllocations)[number]>();
                    for (const a of allSubjectAllocations) {
                      if (a.teacherId !== teacher.id) continue;
                      const key = `${a.classroomId}::${a.subjectId}`;
                      if (!acceptedByPair.has(key)) acceptedByPair.set(key, a);
                    }
                    const pendingByPair = new Map<string, (typeof teachingRequests)[number]>();
                    for (const r of teachingRequests) {
                      if (r.teacherId !== teacher.id || r.status !== 'pending') continue;
                      const key = `${r.classroomId}::${r.subjectId}`;
                      if (!pendingByPair.has(key)) pendingByPair.set(key, r);
                    }
                    const acceptedCourseLabels = Array.from(acceptedByPair.values()).map((a) => {
                      const hasPendingReplacement = teachingRequests.some(
                        (r) =>
                          r.classroomId === a.classroomId &&
                          r.subjectId === a.subjectId &&
                          r.teacherId !== a.teacherId &&
                          r.status === 'pending'
                      );
                      return hasPendingReplacement
                        ? `${a.subjectCode} (${a.classroomName || 'Section'} · Pending Reassignment)`
                        : `${a.subjectCode} (${a.classroomName || 'Section'})`;
                    });
                    const pendingCourseLabels = Array.from(pendingByPair.values()).map((r) => {
                      const hasExistingAccepted = allSubjectAllocations.some(
                        (a) =>
                          a.classroomId === r.classroomId &&
                          a.subjectId === r.subjectId &&
                          a.teacherId !== r.teacherId
                      );
                      return hasExistingAccepted
                        ? `${r.subjectCode} (${r.classroomName || 'Section'} · Pending Reassignment)`
                        : `${r.subjectCode} (${r.classroomName || 'Section'})`;
                    });
                    const isSelf = Boolean(currentUser?.id && teacher.id === currentUser.id);
                    return (
                      <div key={teacher.id} className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs flex flex-col h-full gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar name={teacher.name} size="md" variant="indigo" />
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-gray-900 truncate">{teacher.name}</h4>
                              <p className="text-[11px] text-gray-500 truncate">
                                {teacher.identifier ? `${teacher.identifier} · ` : ''}{teacher.department}
                              </p>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 shrink-0">
                            {teacher.roleLabel}
                          </span>
                        </div>

                        <dl className="grid grid-cols-[112px_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-xs pt-3 border-t border-gray-100">
                          <dt className="text-gray-400 text-left">Email</dt>
                          <dd className="font-semibold text-gray-800 break-all min-w-0">{teacher.email}</dd>

                          <dt className="text-gray-400 text-left">Phone</dt>
                          <dd className="font-semibold text-gray-800 break-words min-w-0">{teacher.phone}</dd>

                          <dt className="text-gray-400 text-left">Accepted Courses</dt>
                          <dd className="font-bold text-emerald-700 break-words min-w-0">
                            {acceptedCourseLabels.length > 0 ? acceptedCourseLabels.join(', ') : 'None'}
                          </dd>

                          {pendingCourseLabels.length > 0 && (
                            <>
                              <dt className="text-gray-400 text-left">Pending Requests</dt>
                              <dd className="font-bold text-amber-700 break-words min-w-0">
                                {pendingCourseLabels.join(', ')}
                              </dd>
                            </>
                          )}
                        </dl>

                        <div className="mt-auto pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              teacher.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {teacher.status === 'active' ? 'Active' : teacher.status}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {teacher.isSubjectTeacher && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingFaculty({
                                      id: teacher.id,
                                      name: teacher.name,
                                      email: teacher.email,
                                      identifier: teacher.identifier,
                                      phone: teacher.phone === '—' ? '' : teacher.phone,
                                      department: teacher.department,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold border border-gray-200 text-gray-700 hover:bg-gray-50 cursor-pointer"
                                >
                                  Edit
                                </button>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleUserStatus(
                                        teacher.id,
                                        teacher.status === 'active' ? 'inactive' : 'active'
                                      )
                                    }
                                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                      teacher.status === 'active'
                                        ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                        : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                    }`}
                                  >
                                    {teacher.status === 'active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                )}
                              </>
                            )}
                            {teacher.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTeacherTab('assign');
                                  setAssignTeacherId(teacher.id);
                                }}
                                className="text-blue-600 font-bold hover:underline text-[11px] cursor-pointer"
                              >
                                Allot Course &rarr;
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ASSIGN TEACHERS TO SUBJECTS */}
          {teacherTab === 'assign' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-gray-900">Course Allotment Table</h3>
                    <p className="text-xs text-gray-500">
                      Map certified instructors to syllabus modules for {assignedClass ? assignedClass.name : 'this section'}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setAssignTeacherId('');
                      setIsAssignModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus size={15} /> Allot Faculty
                  </button>
                </div>

                {/* Mobile Course Allotment Cards (1 card per classroom + subject) */}
                <div className="md:hidden divide-y divide-gray-100">
                  {classroomCurriculumSubjects.map((sub) => {
                    const acceptedAlloc = assignedClass?.id
                      ? allSubjectAllocations.find((a) => a.classroomId === assignedClass.id && a.subjectId === sub.id)
                      : undefined;
                    const pendingReq = assignedClass?.id
                      ? teachingRequests.find(
                          (r) => r.classroomId === assignedClass.id && r.subjectId === sub.id && r.status === 'pending'
                        )
                      : undefined;
                    const st = acceptedAlloc ? 'accepted' : pendingReq ? 'pending' : 'unassigned';
                    const facultyName = acceptedAlloc?.teacherName || pendingReq?.teacherName;
                    const hasPendingReassignment = Boolean(
                      acceptedAlloc && pendingReq && pendingReq.teacherId !== acceptedAlloc.teacherId
                    );
                    return (
                      <div key={sub.id} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[10px] font-black bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                              {sub.code}
                            </span>
                            <h4 className="font-bold text-gray-900 text-xs mt-1">{sub.name}</h4>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                              st === 'accepted'
                                ? 'bg-emerald-50 text-emerald-700'
                                : st === 'pending'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-gray-100 text-gray-500'
                            }`}
                          >
                            {st === 'accepted' ? 'Accepted' : st === 'pending' ? 'Pending' : 'Unassigned'}
                          </span>
                        </div>
                        {hasPendingReassignment && pendingReq && (
                          <div className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg">
                            Pending Reassignment: {pendingReq.teacherName}
                          </div>
                        )}
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-50">
                          <div>
                            <p className="text-[10px] text-gray-400">{sub.credits} Credits • {sub.type}</p>
                            <p className="font-semibold text-gray-800 mt-0.5">
                              {facultyName || <span className="text-rose-500 font-semibold">Unassigned</span>}
                            </p>
                          </div>
                          <button
                            onClick={() => {
                              setAssignSubjectCode(sub.code);
                              setAssignSubjectName(sub.name);
                              setAssignTeacherId(pendingReq?.teacherId || acceptedAlloc?.teacherId || '');
                              setIsAssignModalOpen(true);
                            }}
                            className="px-3 py-1.5 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg shrink-0"
                          >
                            {st === 'unassigned' ? 'Assign' : 'Change'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Allotment Table (1 row per classroom + subject) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-extrabold tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Subject Code & Course</th>
                        <th className="py-3 px-4">Credits & Scheme</th>
                        <th className="py-3 px-4">Allocated Faculty</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium">
                      {classroomCurriculumSubjects.map((sub) => {
                        const acceptedAlloc = assignedClass?.id
                          ? allSubjectAllocations.find((a) => a.classroomId === assignedClass.id && a.subjectId === sub.id)
                          : undefined;
                        const pendingReq = assignedClass?.id
                          ? teachingRequests.find(
                              (r) => r.classroomId === assignedClass.id && r.subjectId === sub.id && r.status === 'pending'
                            )
                          : undefined;
                        const st = acceptedAlloc ? 'accepted' : pendingReq ? 'pending' : 'unassigned';
                        const facultyName = acceptedAlloc?.teacherName || pendingReq?.teacherName;
                        const hasPendingReassignment = Boolean(
                          acceptedAlloc && pendingReq && pendingReq.teacherId !== acceptedAlloc.teacherId
                        );
                        return (
                          <tr key={sub.id} className="hover:bg-gray-50/70">
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-gray-900">{sub.name}</p>
                              <p className="text-[10px] text-blue-600 font-bold">{sub.code}</p>
                            </td>
                            <td className="py-3.5 px-4 text-gray-600">
                              {sub.credits} Credits • {sub.type}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-gray-800">
                                {facultyName || <span className="text-rose-500 font-semibold">Unassigned</span>}
                              </div>
                              {hasPendingReassignment && pendingReq && (
                                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                                  Pending Reassignment: {pendingReq.teacherName}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  st === 'accepted'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : st === 'pending'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-gray-100 text-gray-500'
                                }`}
                              >
                                {st === 'accepted' ? 'Accepted' : st === 'pending' ? 'Pending' : 'Unassigned'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right space-x-1">
                              {hasPendingReassignment && pendingReq && assignedClass && (
                                <button
                                  type="button"
                                  onClick={() => adminRemoveSubjectTeacher(assignedClass.id, sub.id, pendingReq.teacherId)}
                                  className="px-2 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-50 rounded-lg"
                                >
                                  Cancel Pending
                                </button>
                              )}
                              {(st === 'accepted' || st === 'pending') && (acceptedAlloc || pendingReq) && assignedClass && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const tid = acceptedAlloc?.teacherId || pendingReq?.teacherId;
                                    if (tid) adminRemoveSubjectTeacher(assignedClass.id, sub.id, tid);
                                  }}
                                  className="px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg"
                                >
                                  Cancel
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setAssignSubjectCode(sub.code);
                                  setAssignSubjectName(sub.name);
                                  setAssignTeacherId(pendingReq?.teacherId || acceptedAlloc?.teacherId || '');
                                  setIsAssignModalOpen(true);
                                }}
                                className="px-3 py-1 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-lg"
                              >
                                {st === 'unassigned' ? 'Assign Faculty' : 'Change Faculty'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 5. TEACHING (Subject-Centric Workspaces — Accepted Allocations Only)
    // =========================================================================
    if (
      currentPage === 'academic-management' ||
      currentPage === 'attendance-overview' ||
      currentPage === 'ia-overview' ||
      currentPage === 'assignments-overview'
    ) {
      return (
        <div className="space-y-6">
          <TeachingRequestsPanel
            requests={pendingTeachingRequests}
            onRespond={respondToTeachingRequest}
          />

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <CalendarCheck size={20} className="text-indigo-600" />
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Teaching — Accepted Subject Workspaces
                </h2>
              </div>
              {teacherCourses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const first = teacherCourses[0];
                    setNewAssignmentForm((prev) => ({ ...prev, subjectCode: first.code, subjectName: first.name }));
                    setIsNewAssignmentOpen(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
                >
                  <Plus size={15} /> Create Assignment
                </button>
              )}
            </div>

            <div className="flex flex-nowrap items-center gap-2 border-b border-slate-100 pt-2 pb-2 overflow-x-auto no-scrollbar whitespace-nowrap">
              <button
                type="button"
                onClick={() => setTeachingTab('workspaces')}
                className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  teachingTab === 'workspaces'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <BookOpen size={14} />
                Subject Workspaces
              </button>
              <button
                type="button"
                onClick={() => setTeachingTab('timetable')}
                className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  teachingTab === 'timetable'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Calendar size={14} />
                My Timetable
              </button>
            </div>
          </div>

          {teachingTab === 'workspaces' && (
            <SubjectTeachingWorkspace
              courses={teacherCourses}
              students={students}
              timetables={timetables}
              currentUserId={currentUser?.id || ''}
              getSubjectConfig={getSubjectConfig}
              demoAssignments={assignments}
              showToast={showToast}
              onDataSaved={refreshData}
              onOpenCreateAssignment={(course) => {
                setNewAssignmentForm((prev) => ({ ...prev, subjectCode: course.code, subjectName: course.name }));
                setIsNewAssignmentOpen(true);
              }}
            />
          )}

          {teachingTab === 'timetable' && (() => {
            const ownSlots = timetables
              .filter(
                (t) =>
                  t.dayOfWeek === teachingTimetableDayFilter &&
                  acceptedTeachingCourses.some(
                    (c) => c.subjectId === t.subjectId && c.classId === t.classroomId
                  ) &&
                  (!isSupabaseConfigured || !currentUser?.id || t.teacherId === currentUser.id)
              )
              .sort((a, b) => a.periodNumber - b.periodNumber);
            return (
              <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
                <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap pb-1">
                  {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const).map((day) => {
                    const count = timetables.filter(
                      (t) =>
                        t.dayOfWeek === day &&
                        acceptedTeachingCourses.some(
                          (c) => c.subjectId === t.subjectId && c.classId === t.classroomId
                        ) &&
                        (!isSupabaseConfigured || !currentUser?.id || t.teacherId === currentUser.id)
                    ).length;
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setTeachingTimetableDayFilter(day)}
                        className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          teachingTimetableDayFilter === day
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        {day} ({count})
                      </button>
                    );
                  })}
                </div>
                {ownSlots.length === 0 ? (
                  <div className="text-center py-8 text-xs text-gray-500">
                    No scheduled lectures on {teachingTimetableDayFilter}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {ownSlots.map((slot) => (
                      <div key={slot.id} className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-2 text-xs">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 font-black flex items-center justify-center">
                              {slot.periodNumber}
                            </span>
                            <div>
                              <div className="font-black text-gray-900">{slot.subjectName}</div>
                              <div className="text-[10px] font-mono font-bold text-indigo-600">{slot.subjectCode}</div>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-600">
                            {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-600">
                          {slot.classroomName || assignedClass?.name || 'Section'} · {formatRoomLabel(slot.roomNumber)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      );
    }

    // =========================================================================
    // 6. DEDICATED ROUTES (Alerts, Reports, Communications)
    // =========================================================================
    if (currentPage === 'academic-alerts') {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Academic Alerts — {assignedClass?.name || 'Section'}</h2>
              <p className="text-xs text-slate-500">Attendance shortages and IA performance alerts for your classroom.</p>
            </div>
            <button onClick={() => setCurrentPage('dashboard')} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer">
              Back to Dashboard
            </button>
          </div>
          {classAlerts.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              No active academic alerts for {assignedClass?.name || 'this section'}.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {classAlerts.map((alert) => (
                <div key={alert.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize border ${alert.severity === 'critical' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                        {alert.severity}
                      </span>
                      <span className="font-semibold text-slate-900">{alert.studentName}</span>
                      <span className="font-mono text-slate-500">{alert.studentUsn}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{alert.title} — {alert.reason}</p>
                  </div>
                  {alert.status !== 'resolved' ? (
                    <button
                      onClick={() => setResolvingAlert(alert)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium shrink-0 transition-colors cursor-pointer"
                    >
                      Resolve
                    </button>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 font-medium text-[11px]">Resolved</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (currentPage === 'reports') {
      const matrixRows = buildClassroomSubjectMatrix({
        classroomId: assignedClass?.id || '',
        subjects: classroomCurriculumSubjects,
        students: classStudents,
        attendanceRows: cockpitAttendanceRows,
        iaRows: cockpitIAMarks,
        allocations: allSubjectAllocations,
        getSubjectConfig,
      });

      const totalShortageFlags = matrixRows.reduce((sum, r) => sum + r.shortageCount, 0);
      const unassignedCount = matrixRows.filter((r) => r.facultyName === 'Unassigned').length;

      return (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">
                Section Reports — {assignedClass?.name || 'Section'}
              </h2>
              <p className="text-xs text-slate-500">
                Consolidated per-subject performance &amp; shortage matrix plus official register exports.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={matrixRows.length === 0}
                onClick={() => {
                  exportClassroomSubjectMatrixToExcel({
                    rows: matrixRows,
                    classroomName: assignedClass?.name || 'Classroom',
                  });
                  showToast('Exported classroom subject matrix (.xlsx)', 'success');
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download size={14} /> Export Subject Matrix (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleExportVTUExcel}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download size={14} className="text-slate-500" /> Export Attendance Register (CSV)
              </button>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{classStudents.length}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Curriculum Subjects</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{matrixRows.length}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Subject Shortage Flags</p>
              <p className={`text-xl font-semibold font-mono tabular-nums mt-1 ${totalShortageFlags > 0 ? 'text-amber-700' : 'text-slate-900'}`}>{totalShortageFlags}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Unassigned Subjects</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{unassignedCount}</p>
            </div>
          </div>

          {/* Classroom Subject Matrix Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Subject Performance &amp; Shortage Matrix</h3>
                <p className="text-xs text-slate-500">
                  Attendance averages, IA averages, and shortage counts calculated using each subject&apos;s configured thresholds.
                </p>
              </div>
            </div>
            {matrixRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 font-medium">
                No curriculum subjects found for {assignedClass?.name || 'this classroom'}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4">Assigned Faculty</th>
                      <th className="py-3 px-4 text-center">Class Attendance Avg</th>
                      <th className="py-3 px-4 text-center">IA Average</th>
                      <th className="py-3 px-4 text-center">Shortage Count</th>
                      <th className="py-3 px-4 text-right">Subject Thresholds</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {matrixRows.map((row) => (
                      <tr key={row.subjectId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold font-mono text-slate-900">{row.subjectCode}</div>
                          <div className="text-slate-600">{row.subjectName}</div>
                        </td>
                        <td className="py-3 px-4">
                          {row.facultyName === 'Unassigned' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              Unassigned
                            </span>
                          ) : (
                            <span className="font-semibold text-gray-800">{row.facultyName}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold">
                          {row.classAttendanceAvg !== null ? (
                            <span
                              className={
                                row.classAttendanceAvg < row.attendanceCutoffPct
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }
                            >
                              {row.classAttendanceAvg}%
                            </span>
                          ) : (
                            <span className="text-gray-400 italic font-normal">No sessions</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold">
                          {row.iaAvg !== null ? (
                            <span className="text-gray-900">{row.iaAvg}%</span>
                          ) : (
                            <span className="text-gray-400 italic font-normal">Pending</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              row.shortageCount > 0
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {row.shortageCount} / {classStudents.length} (&lt;{row.attendanceCutoffPct}%)
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-[11px] font-semibold text-gray-500">
                          Att {row.attendanceCutoffPct}% · IA Max {row.iaMaxMarks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (currentPage === 'communication-monitoring') {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-gray-900 tracking-tight">Communication & Notices — {assignedClass?.name || 'Section'}</h2>
              <p className="text-xs text-gray-500">Section announcements and guardian contact readiness.</p>
            </div>
            <button onClick={() => setCurrentPage('dashboard')} className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold hover:bg-gray-50">
              Back to Dashboard
            </button>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-200 text-xs text-gray-600">
            {classStudents.filter((s) => Boolean(s.guardianPhone || s.guardianEmail)).length} of {classStudents.length} students have guardian contact details configured.
          </div>
        </div>
      );
    }

    // =========================================================================
    // 7. SETTINGS & ACADEMIC CONFIGURATION
    // =========================================================================
    if (currentPage === 'settings' || currentPage === 'profile') {
      // Dynamic classroom subjects list (deduplicated by subject.id, code & college)
      const classroomSubjectsList = classroomCurriculumSubjects.map((sub) => {
        const alloc = assignedClass?.id
          ? allSubjectAllocations.find((a) => a.classroomId === assignedClass.id && a.subjectId === sub.id)
          : undefined;
        const pendingReq = !alloc && assignedClass?.id
          ? teachingRequests.find(
              (r) => r.classroomId === assignedClass.id && r.subjectId === sub.id && r.status === 'pending'
            )
          : undefined;
        return {
          id: sub.id,
          code: sub.code,
          name: sub.name,
          type: sub.type || 'Theory',
          credits: sub.credits || 3,
          faculty: alloc?.teacherName || (pendingReq ? `${pendingReq.teacherName} (Pending)` : 'Unassigned'),
          room: assignedClass?.roomNumber || 'Classroom',
        };
      });

      const currentSubjectMeta =
        classroomSubjectsList.find((s) => s.code === activeConfigSubjectCode) ||
        classroomSubjectsList[0] || {
          id: '',
          code: activeConfigSubjectCode || '',
          name: 'Select Subject',
          type: 'Theory',
          credits: 3,
          faculty: 'Unassigned',
          room: 'Classroom',
        };

      const handleSaveConfig = async () => {
        if (!assignedClass?.id) {
          showToast('No assigned classroom found for your account.', 'error');
          return;
        }
        if (!currentSubjectMeta.id) {
          showToast('Select a valid subject before saving.', 'error');
          return;
        }
        setIsSavingConfig(true);
        try {
          const res = await updateSubjectConfig(
            {
              ...configForm,
              subjectCode: currentSubjectMeta.code,
              subjectName: currentSubjectMeta.name,
              classId: assignedClass.id,
              className: assignedClass.name,
              lastUpdatedBy: currentUser?.profile?.display_name || teacherProfile.name,
              lastUpdatedAt: 'Just now',
            },
            { classroomId: assignedClass.id, subjectId: currentSubjectMeta.id }
          );
          if (!res.success) return;

          logActivity(
            'Academic Configuration Updated',
            currentUser?.profile?.display_name || teacherProfile.name,
            'Class Teacher',
            `Configured ${currentSubjectMeta.code} (${currentSubjectMeta.name}) for ${assignedClass.name}: IA Max=${configForm.iaMaxMarks} (${configForm.iaTestCount} tests), Asg Max=${configForm.assignmentMaxMarks}, Pass=${configForm.passingMarksPercent}%`
          );
        } finally {
          setIsSavingConfig(false);
        }
      };

      const handleResetConfig = async () => {
        if (!assignedClass?.id || !currentSubjectMeta.id) {
          showToast('No assigned classroom or subject selected.', 'error');
          return;
        }
        setIsSavingConfig(true);
        try {
          const res = await resetSubjectConfig(currentSubjectMeta.code, {
            classroomId: assignedClass.id,
            subjectId: currentSubjectMeta.id,
          });
          if (!res.success) return;

          const standardCfg = getSubjectConfig(currentSubjectMeta.code, assignedClass.id);
          setConfigForm(standardCfg);
          logActivity(
            'Academic Configuration Reset',
            currentUser?.profile?.display_name || teacherProfile.name,
            'Class Teacher',
            `Reset ${currentSubjectMeta.code} configuration to standard guidelines`
          );
        } finally {
          setIsSavingConfig(false);
        }
      };

      const handleProfileSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = teacherProfile.name.trim();
        const trimmedPhone = teacherProfile.phone.trim();
        if (!trimmedName) {
          showToast('Full Name is required.', 'error');
          return;
        }
        setIsSavingProfile(true);
        try {
          if (isSupabaseConfigured && currentUser?.id) {
            const { error } = await supabaseUpdateProfile(currentUser.id, {
              phone: trimmedPhone || null,
              display_name: trimmedName,
            });
            if (error) {
              showToast(`Failed to update profile: ${error}`, 'error');
              return;
            }
            await refreshCurrentUserProfile();
            showToast('Profile updated successfully', 'success');
            return;
          }
          logActivity('Profile Updated', trimmedName, 'Class Teacher', 'Updated faculty contact details');
          showToast('Profile updated (Demo Mode)', 'success');
        } finally {
          setIsSavingProfile(false);
        }
      };

      return (
        <div className="space-y-6 max-w-4xl">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Settings</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage your profile, account security, and subject assessment thresholds.
              </p>
            </div>
            <span className="text-xs font-medium font-mono tabular-nums bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
              Class Teacher{assignedClass?.name ? ` · ${assignedClass.name}` : ''}
            </span>
          </div>

          {/* Segmented Tabs */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSettingsTab('profile')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settingsTab === 'profile'
                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Profile &amp; Security
            </button>
            <button
              type="button"
              onClick={() => setSettingsTab('academic-config')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settingsTab === 'academic-config'
                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Subject Marks &amp; Thresholds
            </button>
          </div>

          {/* =========================================================================
            TAB 1: ACADEMIC CONFIGURATION (Class Coordinator Classroom Subjects)
            ========================================================================= */}
          {settingsTab === 'academic-config' && (
            <div className="space-y-6">
              {/* Subject Selector Bar */}
              <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-gray-900">Select Classroom Subject to Configure</h3>
                    <p className="text-xs text-gray-500">
                      As Class Teacher, you can configure grading rules, IA weightages, and deadlines for any subject in {assignedClass ? assignedClass.name : 'Section A'}.
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">
                    AY {assignedClass?.academicYear || academicConfig.academicYear}
                    {academicConfig?.affiliation ? ` · ${academicConfig.affiliation}` : academicConfig?.programLabel ? ` · ${academicConfig.programLabel}` : ''}
                  </span>
                </div>

                {/* Subject Pills */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {classroomSubjectsList.map(sub => {
                    const isSelected = activeConfigSubjectCode === sub.code;
                    const cfg = getSubjectConfig(sub.code, assignedClass?.id);
                    return (
                      <button
                        key={sub.code}
                        onClick={() => setActiveConfigSubjectCode(sub.code)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border ${isSelected
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                          }`}
                      >
                        <span className="font-mono">{sub.code}</span>
                        <span className="line-clamp-1">{sub.name}</span>
                        <span
                          className={`text-[9.5px] px-1.5 py-0.2 rounded font-mono ${isSelected ? 'bg-blue-700 text-white' : 'bg-gray-200 text-gray-600'
                            }`}
                        >
                          {cfg.iaMaxMarks}m
                        </span>
                        {cfg.isLocked ? (
                          <Lock size={11} className={isSelected ? 'text-blue-200' : 'text-amber-500'} />
                        ) : (
                          <Unlock size={11} className={isSelected ? 'text-blue-200' : 'text-gray-400'} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Subject Configuration Form */}
              <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-6">
                {/* Active Subject Banner */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black font-mono bg-blue-600 text-white px-2 py-0.5 rounded">
                        {configForm.subjectCode}
                      </span>
                      <span className="text-xs font-bold text-blue-900">{configForm.subjectName}</span>
                      <span className="text-[10px] font-bold text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                        {currentSubjectMeta.type} • {currentSubjectMeta.credits} Credits
                      </span>
                    </div>
                    <p className="text-xs text-gray-600">
                      Faculty In-Charge: <strong className="text-gray-900">{currentSubjectMeta.faculty}</strong> • Room: {currentSubjectMeta.room}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${configForm.isLocked
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                    >
                      {configForm.isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                      {configForm.isLocked ? 'Marks Locked' : 'Ledger Editable'}
                    </span>
                  </div>
                </div>

                {/* Form Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  {/* 1. IA Test Configuration */}
                  <div className="p-4 rounded-xl border border-gray-200/80 bg-gray-50/40 space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-2">
                      <Award size={15} className="text-blue-600" />
                      <h4 className="font-bold text-gray-900 text-sm">Internal Assessment (IA) Rules</h4>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        IA Maximum Marks per Test
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={configForm.iaMaxMarks}
                          onChange={e => setConfigForm({ ...configForm, iaMaxMarks: Number(e.target.value) })}
                          className="w-24 px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-bold text-gray-900 focus:outline-none focus:ring-1 focus:ring-black"
                        />
                        <span className="text-gray-500 font-medium">Marks (1–100)</span>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        Number of IA Tests
                      </label>
                      <select
                        value={configForm.iaTestCount}
                        onChange={e => {
                          const count = Number(e.target.value);
                          setConfigForm({ ...configForm, iaTestCount: count, numberOfIATests: count });
                        }}
                        className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-bold text-gray-900 focus:outline-none focus:ring-1 focus:ring-black"
                      >
                        {[1, 2, 3, 4, 5].map(n => (
                          <option key={n} value={n}>{n} {n === 1 ? 'Test' : 'Tests'}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 2. Assignment & Continuous Evaluation */}
                  <div className="p-4 rounded-xl border border-gray-200/80 bg-gray-50/40 space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-2">
                      <FileText size={15} className="text-purple-600" />
                      <h4 className="font-bold text-gray-900 text-sm">Assignment & Continuous Evaluation</h4>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        Assignment Maximum Marks
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={configForm.assignmentMaxMarks}
                          onChange={e => setConfigForm({ ...configForm, assignmentMaxMarks: Number(e.target.value) })}
                          className="w-24 px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-bold text-gray-900 focus:outline-none focus:ring-1 focus:ring-black"
                        />
                        <span className="text-gray-500 font-medium">Marks (1–100)</span>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        Number of Assignments
                      </label>
                      <select
                        value={configForm.assignmentCount}
                        onChange={e => setConfigForm({ ...configForm, assignmentCount: Number(e.target.value) })}
                        className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-bold text-gray-900 focus:outline-none focus:ring-1 focus:ring-black"
                      >
                        {[0, 1, 2, 3, 4, 5].map(n => (
                          <option key={n} value={n}>{n} {n === 1 ? 'Assignment' : 'Assignments'}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 3. Passing Marks & Attendance Shortage Threshold */}
                  <div className="md:col-span-2 p-4 rounded-xl border border-gray-200/80 bg-gray-50/40 space-y-3">
                    <div className="flex items-center gap-2 border-b border-gray-200/80 pb-2">
                      <Shield size={15} className="text-emerald-600" />
                      <h4 className="font-bold text-gray-900 text-sm">Passing Marks & Attendance Rules</h4>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">
                          Minimum Passing Percentage
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={configForm.passingMarksPercent}
                            onChange={e => setConfigForm({ ...configForm, passingMarksPercent: Number(e.target.value) })}
                            className="w-24 px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-bold text-gray-900 focus:outline-none focus:ring-1 focus:ring-black"
                          />
                          <span className="text-gray-500 font-medium">%</span>
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded ml-auto">
                            Pass: {Math.round(configForm.iaMaxMarks * (configForm.passingMarksPercent / 100))} / {configForm.iaMaxMarks} marks
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-gray-700 mb-1">
                          Attendance Shortage Threshold
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={configForm.attendanceShortageThreshold}
                            onChange={e => setConfigForm({ ...configForm, attendanceShortageThreshold: Number(e.target.value) })}
                            className="w-24 px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-bold text-gray-900 focus:outline-none focus:ring-1 focus:ring-black"
                          />
                          <span className="text-gray-500 font-medium">% (1–100)</span>
                        </div>
                        <p className="text-[11px] text-gray-500 mt-1">
                          Students below {configForm.attendanceShortageThreshold}% in {configForm.subjectCode} trigger shortage alerts.
                        </p>
                      </div>
                    </div>

                    <label className="flex items-center justify-between p-3 rounded-xl border border-gray-200 bg-white cursor-pointer">
                      <div className="flex items-center gap-2">
                        {configForm.isMarksLocked || configForm.isLocked ? (
                          <Lock size={14} className="text-amber-600" />
                        ) : (
                          <Unlock size={14} className="text-emerald-600" />
                        )}
                        <span className="font-bold text-gray-900">Lock Marks Ledger for {configForm.subjectCode}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(configForm.isMarksLocked || configForm.isLocked)}
                        onChange={e =>
                          setConfigForm({
                            ...configForm,
                            isMarksLocked: e.target.checked,
                            isLocked: e.target.checked,
                          })
                        }
                        className="rounded text-black focus:ring-0 w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    disabled={isSavingConfig}
                    onClick={handleResetConfig}
                    className="w-full sm:w-auto px-4 py-2 border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw size={14} /> Reset {configForm.subjectCode} to Baseline
                  </button>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={isSavingConfig}
                      onClick={handleSaveConfig}
                      className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingConfig ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                      <span>{isSavingConfig ? 'Saving...' : `Save Configuration for ${configForm.subjectCode}`}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Classroom Subjects Assessment Matrix */}
              <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-gray-900">
                      {assignedClass ? `${assignedClass.name} ` : ''}Assessment Configuration Matrix
                    </h3>
                    <p className="text-xs text-gray-500">
                      Consolidated view of {classroomSubjectsList.length} curriculum course{classroomSubjectsList.length === 1 ? '' : 's'} for {assignedClass ? assignedClass.name : 'your classroom'}.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-gray-500">
                    {classroomSubjectsList.length} {classroomSubjectsList.length === 1 ? 'Course' : 'Courses'} Listed
                  </span>
                </div>

                {/* Responsive Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-extrabold tracking-wider">
                      <tr>
                        <th className="py-3 px-3">Subject</th>
                        <th className="py-3 px-3">Type</th>
                        <th className="py-3 px-3">Faculty In-Charge</th>
                        <th className="py-3 px-3 text-center">IA Max Marks</th>
                        <th className="py-3 px-3 text-center">Tests</th>
                        <th className="py-3 px-3 text-center">Asg Max</th>
                        <th className="py-3 px-3 text-center">Pass %</th>
                        <th className="py-3 px-3 text-center">Att. Min</th>
                        <th className="py-3 px-3 text-center">Ledger Status</th>
                        <th className="py-3 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium">
                      {classroomSubjectsList.map(sub => {
                        const cfg = getSubjectConfig(sub.code, assignedClass?.id);
                        const isCurrent = activeConfigSubjectCode === sub.code;
                        return (
                          <tr key={sub.code} className={isCurrent ? 'bg-blue-50/40 font-semibold' : 'hover:bg-gray-50/70'}>
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-gray-900">{sub.code}</span>
                              <div className="text-[11px] text-gray-600 line-clamp-1">{sub.name}</div>
                            </td>
                            <td className="py-3 px-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sub.type === 'Lab' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-700'}`}>
                                {sub.type}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-gray-700 font-medium">{sub.faculty}</td>
                            <td className="py-3 px-3 text-center font-bold text-gray-900">{cfg.iaMaxMarks}m</td>
                            <td className="py-3 px-3 text-center">{cfg.numberOfIATests}</td>
                            <td className="py-3 px-3 text-center font-bold text-gray-900">{cfg.assignmentMaxMarks}m</td>
                            <td className="py-3 px-3 text-center font-bold text-emerald-700">{cfg.passingMarksPercent}%</td>
                            <td className="py-3 px-3 text-center font-bold text-blue-700">{cfg.attendanceShortageThreshold}%</td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${cfg.isLocked ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                  }`}
                              >
                                {cfg.isLocked ? <Lock size={10} /> : <Unlock size={10} />}
                                {cfg.isLocked ? 'Locked' : 'Open'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <button
                                onClick={() => {
                                  setActiveConfigSubjectCode(sub.code);
                                  window.scrollTo({ top: 120, behavior: 'smooth' });
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${isCurrent
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                                  }`}
                              >
                                {isCurrent ? 'Editing' : 'Configure'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
            TAB 2: PROFILE & SECURITY
            ========================================================================= */}
          {settingsTab === 'profile' && (
            <div className="space-y-6">
              {/* Profile Card */}
              <form
                onSubmit={handleProfileSubmit}
                className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-4 text-xs"
              >
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                    <User size={16} className="text-blue-600" />
                    Class Teacher Profile
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                    Class Teacher
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={teacherProfile.name}
                      onChange={(e) => setTeacherProfile({ ...teacherProfile, name: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-900 font-semibold focus:outline-hidden focus:border-black"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Faculty ID</label>
                    <input
                      type="text"
                      disabled
                      value={teacherProfile.employeeId}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-gray-500 font-mono font-semibold cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Official Email</label>
                    <input
                      type="email"
                      disabled
                      value={teacherProfile.email}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-gray-500 font-semibold cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Contact Phone</label>
                    <input
                      type="tel"
                      placeholder="+91 98450 00000"
                      value={teacherProfile.phone}
                      onChange={(e) => setTeacherProfile({ ...teacherProfile, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-900 font-mono focus:outline-hidden focus:border-black"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingProfile ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{isSavingProfile ? 'Saving...' : 'Save Profile'}</span>
                  </button>
                </div>
              </form>

              {/* Security Card */}
              <ChangePasswordCard />

              {/* Account Session & Sign Out */}
              <AccountSessionCard onSignOut={() => setIsLogoutModalOpen(true)} />
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  // =========================================================================
  // MODALS (Shared across views)
  // =========================================================================
  const showInitialSkeleton =
    isSupabaseConfigured && isLoadingData && classes.length === 0 && students.length === 0;

  return (
    <div>
      <AcademioSkeleton loading={showInitialSkeleton}>
        {renderPageContent()}
      </AcademioSkeleton>
      {/* View Student Detail Modal */}
      {selectedStudentDetail && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <UserAvatar name={selectedStudentDetail.name} size="md" variant="blue" />
                <div>
                  <h3 className="text-base font-black text-gray-900">{selectedStudentDetail.name}</h3>
                  <p className="text-xs text-blue-600 font-bold">{selectedStudentDetail.usn} • {selectedStudentDetail.className}</p>
                </div>
              </div>
              <button onClick={() => setSelectedStudentDetail(null)} className="text-gray-400 hover:text-black">
                <X size={18} />
              </button>
            </div>

            <div className="py-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-gray-50 rounded-xl">
                <div>
                  <span className="text-gray-400 text-[10px] font-bold uppercase">Attendance</span>
                  <p className={`text-base font-black ${selectedStudentDetail.overallAttendance < academicConfig.minAttendancePercent ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {selectedStudentDetail.overallAttendance}%
                  </p>
                  <p className="text-[10px] text-gray-500">{selectedStudentDetail.totalClassesAttended} of {selectedStudentDetail.totalClassesHeld} classes</p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] font-bold uppercase">IA Performance</span>
                  <p className="text-base font-black text-blue-600">{selectedStudentDetail.avgIA}%</p>
                  <p className="text-[10px] text-gray-500">Continuous Assessment Average</p>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-gray-900 mb-2">Classroom & Academic Summary</h4>
                <div className="grid grid-cols-2 gap-2 text-[11px] bg-gray-50 p-3 rounded-xl border border-gray-100">
                  <div>
                    <span className="text-gray-400 block text-[9.5px]">Email</span>
                    <span className="font-semibold text-gray-900 break-all">
                      {selectedStudentDetail.email || userAccounts.find((u) => u.id === selectedStudentDetail.id)?.email || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[9.5px]">Semester & Section</span>
                    <span className="font-bold text-gray-900">
                      Sem {selectedStudentDetail.semester} • {selectedStudentDetail.className}
                    </span>
                  </div>
                </div>
              </div>

              {/* Classroom Transfer */}
              {(() => {
                const transferTargets = classes.filter(
                  (c) =>
                    c.id !== selectedStudentDetail.classId &&
                    (!assignedClass?.collegeId || !c.collegeId || c.collegeId === assignedClass.collegeId)
                );
                if (transferTargets.length === 0) return null;
                return (
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide block">
                      Transfer Student Classroom
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        value={transferTargetClassId}
                        onChange={(e) => setTransferTargetClassId(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        <option value="">Select destination classroom...</option>
                        {transferTargets.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} (Sem {c.semester} • {c.section})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!transferTargetClassId || isTransferringStudent}
                        onClick={async () => {
                          if (!transferTargetClassId) return;
                          setIsTransferringStudent(true);
                          try {
                            const res = await transferStudentClassroom(selectedStudentDetail.id, transferTargetClassId);
                            if (res.success) {
                              setTransferTargetClassId('');
                              setSelectedStudentDetail(null);
                            }
                          } finally {
                            setIsTransferringStudent(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                      >
                        {isTransferringStudent ? 'Transferring...' : 'Transfer'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Guardian & Emergency Communications Details (Phase 6) */}
              <div className="p-3.5 bg-blue-50/60 rounded-2xl border border-blue-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-blue-900 uppercase tracking-wide">
                    Guardian & Emergency Communication
                  </span>
                  <span className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-blue-100 text-blue-800 uppercase">
                    Channel: {selectedStudentDetail.preferredContactMethod || 'in_app'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-700">
                  <div>
                    <span className="text-gray-400 block text-[9.5px]">Guardian Name</span>
                    <span className="font-bold text-gray-900">{selectedStudentDetail.guardianName || 'Parent / Guardian'}</span>
                    {selectedStudentDetail.guardianRelation && (
                      <span className="text-gray-500 text-[10px] block">({selectedStudentDetail.guardianRelation})</span>
                    )}
                  </div>
                  <div>
                    <span className="text-gray-400 block text-[9.5px]">Phone Number</span>
                    {selectedStudentDetail.guardianPhone ? (
                      <a
                        href={`tel:${selectedStudentDetail.guardianPhone.replace(/[^\d+]/g, '')}`}
                        className="font-mono font-bold text-blue-700 hover:underline"
                      >
                        {selectedStudentDetail.guardianPhone}
                      </a>
                    ) : (
                      <span className="font-mono text-gray-500">Not Set</span>
                    )}
                  </div>
                </div>
                {selectedStudentDetail.guardianEmail && (
                  <div className="text-[10.5px] text-gray-600 border-t border-blue-100/70 pt-1">
                    <span className="text-gray-400">Email: </span>
                    <a href={`mailto:${selectedStudentDetail.guardianEmail}`} className="font-medium text-blue-700 hover:underline break-all">
                      {selectedStudentDetail.guardianEmail}
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-between">
              <button
                onClick={() => {
                  showToast(`Parent counseling intimation dispatched for ${selectedStudentDetail.name}`, 'info');
                  setSelectedStudentDetail(null);
                }}
                className="px-3.5 py-1.5 bg-rose-50 text-rose-700 font-bold rounded-xl text-xs hover:bg-rose-100"
              >
                Send Parent Notice
              </button>
              <button
                onClick={() => setSelectedStudentDetail(null)}
                className="px-4 py-1.5 bg-black text-white font-bold rounded-xl text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-3">
              <div>
                <h3 className="text-sm font-black text-gray-900">Edit Student Contact Details</h3>
                <p className="text-[11px] text-gray-500">Update phone number and student name for classroom records</p>
              </div>
              <button
                disabled={isSubmittingStudent}
                onClick={() => setEditingStudent(null)}
                className="text-gray-400 hover:text-black disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editingStudent.name.trim()) {
                  showToast('Student name cannot be empty.', 'error');
                  return;
                }
                setIsSubmittingStudent(true);
                try {
                  const ok = await updateStudent({
                    ...editingStudent,
                    name: editingStudent.name.trim(),
                  });
                  if (ok) {
                    setEditingStudent(null);
                  }
                } finally {
                  setIsSubmittingStudent(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-gray-700 mb-1">Student Name</label>
                <input
                  type="text"
                  required
                  disabled={isSubmittingStudent}
                  value={editingStudent.name}
                  onChange={(e) => setEditingStudent({ ...editingStudent, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl disabled:bg-gray-50"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">USN</label>
                  <span className="text-[10px] text-gray-400 font-medium">Institutional Identifier (Admin only)</span>
                </div>
                <input
                  type="text"
                  disabled
                  value={editingStudent.usn}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono bg-gray-50 text-gray-500 cursor-not-allowed"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">Email</label>
                  <span className="text-[10px] text-gray-400 font-medium">Auth Account (Read-only)</span>
                </div>
                <input
                  type="email"
                  disabled
                  value={editingStudent.email}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-gray-500 cursor-not-allowed"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">Classroom & Semester</label>
                  <span className="text-[10px] text-gray-400 font-medium">Protected (Admin only)</span>
                </div>
                <input
                  type="text"
                  disabled
                  value={`${editingStudent.className || 'Unassigned'} (Sem ${editingStudent.semester ?? '—'})`}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-gray-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="e.g. +91 98765 43210"
                  disabled={isSubmittingStudent}
                  value={editingStudent.phone || ''}
                  onChange={(e) => setEditingStudent({ ...editingStudent, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl disabled:bg-gray-50"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingStudent}
                  onClick={() => setEditingStudent(null)}
                  className="px-3.5 py-1.5 border border-gray-200 rounded-xl font-bold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingStudent}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isSubmittingStudent ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete / Remove Student Confirmation Modal */}
      {studentToDelete && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl border border-gray-100 animate-in fade-in">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <AlertTriangle size={20} />
              <h3 className="text-sm font-black text-gray-900">Remove Student from Classroom?</h3>
            </div>
            <p className="text-xs text-gray-600 mb-4 leading-relaxed">
              Are you sure you want to remove <strong>{studentToDelete.name}</strong> ({studentToDelete.usn}) from the {assignedClass?.name || 'classroom'} roster? The student will be unenrolled from this section.
            </p>
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                disabled={isSubmittingStudent}
                onClick={() => setStudentToDelete(null)}
                className="px-3.5 py-1.5 border border-gray-200 rounded-xl font-bold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingStudent}
                onClick={async () => {
                  setIsSubmittingStudent(true);
                  try {
                    const ok = await deleteStudent(studentToDelete.id);
                    if (ok) {
                      setStudentToDelete(null);
                    }
                  } finally {
                    setIsSubmittingStudent(false);
                  }
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold disabled:opacity-50 flex items-center gap-1.5"
              >
                {isSubmittingStudent ? 'Removing...' : 'Confirm Removal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Join Request Modal */}
      {rejectingRequestId && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl border border-gray-100 animate-in fade-in">
            <h3 className="text-sm font-black text-gray-900 mb-2">Specify Reason for Rejection</h3>
            <p className="text-xs text-gray-500 mb-3">
              Please enter the reason for rejecting this student join request (e.g., incorrect branch or mismatched section).
            </p>
            <textarea
              rows={3}
              value={rejectionReasonInput}
              onChange={(e) => setRejectionReasonInput(e.target.value)}
              placeholder="e.g. Student belongs to Section B / Branch mismatch"
              className="w-full p-2.5 border border-gray-200 rounded-xl text-xs mb-3 focus:outline-none focus:border-black"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() => setRejectingRequestId(null)}
                className="px-3 py-1.5 border border-gray-200 rounded-xl font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  rejectStudentJoinRequest(rejectingRequestId, rejectionReasonInput || 'Verification criteria not satisfied');
                  setRejectingRequestId(null);
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Subject Teacher Modal */}
      {editingFaculty && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-gray-100 animate-in fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-black text-gray-900">Edit Subject Teacher</h3>
              <button
                type="button"
                onClick={() => setEditingFaculty(null)}
                className="p-1.5 rounded-full hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editingFaculty.name.trim()) {
                  showToast('Faculty name cannot be empty.', 'error');
                  return;
                }
                setIsSavingFacultyEdit(true);
                try {
                  const existingAccount = userAccounts.find((u) => u.id === editingFaculty.id);
                  const ok = await updateUserAccount({
                    id: editingFaculty.id,
                    name: editingFaculty.name.trim(),
                    email: editingFaculty.email,
                    identifier: editingFaculty.identifier.trim().toUpperCase(),
                    role: 'teacher',
                    department: editingFaculty.department,
                    phone: editingFaculty.phone.trim(),
                    collegeId: existingAccount?.collegeId || assignedClass?.collegeId || 'col-1',
                    status: existingAccount?.status || 'active',
                    createdAt: existingAccount?.createdAt || new Date().toISOString().slice(0, 10),
                  });
                  if (ok) {
                    setEditingFaculty(null);
                  }
                } finally {
                  setIsSavingFacultyEdit(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-gray-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editingFaculty.name}
                  onChange={(e) => setEditingFaculty({ ...editingFaculty, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Faculty ID</label>
                <input
                  type="text"
                  value={editingFaculty.identifier}
                  onChange={(e) => setEditingFaculty({ ...editingFaculty, identifier: e.target.value })}
                  placeholder="e.g. FAC001"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono focus:outline-none focus:border-black"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Official Email (Read-only)</label>
                <input
                  type="email"
                  disabled
                  value={editingFaculty.email}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-gray-500 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Department</label>
                <DepartmentSelectField
                  value={editingFaculty.department}
                  onChange={(dept) => setEditingFaculty({ ...editingFaculty, department: dept })}
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={editingFaculty.phone}
                  onChange={(e) => setEditingFaculty({ ...editingFaculty, phone: e.target.value })}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingFaculty(null)}
                  className="px-4 py-2 border border-gray-200 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingFacultyEdit}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-semibold transition-colors cursor-pointer"
                >
                  {isSavingFacultyEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Teacher Modal */}
      {isAssignModalOpen && (() => {
        const activeFacultyOptions = (() => {
          const seen = new Map<string, { id: string; name: string; department: string; roleLabel: string }>();
          userAccounts
            .filter(
              (u) =>
                (u.role === 'teacher' || (u.role as string) === 'subject_teacher' || u.role === 'class_teacher') &&
                u.status === 'active'
            )
            .forEach((u) => {
              seen.set(u.id, {
                id: u.id,
                name: u.name,
                department: u.department,
                roleLabel: u.role === 'class_teacher' ? 'Class Teacher' : 'Subject Teacher',
              });
            });
          if (seen.size === 0 && !isSupabaseConfigured) {
            subjectTeachers.forEach((t) => {
              seen.set(t.id, {
                id: t.id,
                name: t.name,
                department: t.department,
                roleLabel: 'Subject Teacher',
              });
            });
          }
          return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
        })();

        const selectedSubObj = classroomCurriculumSubjects.find((s) => s.code === assignSubjectCode);

        return (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-gray-100 animate-in fade-in">
              <h3 className="text-sm font-black text-gray-900 mb-1">Allot Faculty to Course</h3>
              <p className="text-[11px] text-gray-500 mb-3">
                Sends a teaching request to the selected faculty member. Access activates upon acceptance.
              </p>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Subject *</label>
                  <select
                    value={assignSubjectCode}
                    onChange={(e) => {
                      const sub = classroomCurriculumSubjects.find((s) => s.code === e.target.value);
                      setAssignSubjectCode(e.target.value);
                      setAssignSubjectName(sub ? sub.name : '');
                    }}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white font-bold"
                  >
                    <option value="">Select a Subject...</option>
                    {classroomCurriculumSubjects.map((s) => (
                      <option key={s.id} value={s.code}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                  {assignSubjectCode && (
                    <p className="mt-1 text-[10px] font-semibold text-blue-700">
                      Selected: <span className="font-mono">{assignSubjectCode}</span> — {assignSubjectName || selectedSubObj?.name || ''}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Select Qualified Faculty *</label>
                  <select
                    value={assignTeacherId}
                    onChange={(e) => setAssignTeacherId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white font-bold"
                  >
                    <option value="">Select Faculty Member...</option>
                    {activeFacultyOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.roleLabel} • {t.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAssignModalOpen(false)}
                    className="px-3 py-1.5 border border-gray-200 rounded-xl font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingAssign}
                    onClick={async () => {
                      if (!selectedSubObj) {
                        showToast('Please select a Subject.', 'error');
                        return;
                      }
                      if (!assignTeacherId) {
                        showToast('Please select a Faculty Member.', 'error');
                        return;
                      }
                      if (!assignedClass?.id) {
                        showToast('No assigned classroom found.', 'error');
                        return;
                      }
                      setIsSubmittingAssign(true);
                      try {
                        const res = await adminAssignSubjectTeacher(assignedClass.id, selectedSubObj.id, assignTeacherId);
                        if (res.success) {
                          setIsAssignModalOpen(false);
                        }
                      } finally {
                        setIsSubmittingAssign(false);
                      }
                    }}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-semibold transition-colors cursor-pointer"
                  >
                    {isSubmittingAssign ? 'Sending...' : 'Send Request'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Teacher Modal */}
      {isAddTeacherOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-gray-100 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-3">
              <h3 className="text-sm font-black text-gray-900">Add Faculty Member</h3>
              <button onClick={() => setIsAddTeacherOpen(false)} className="text-gray-400 hover:text-black">
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAddTeacherError(null);
                const pwErr = validateStrongPassword(newTeacherForm.password);
                if (pwErr) {
                  setAddTeacherError(pwErr);
                  showToast(pwErr, 'error');
                  return;
                }
                if (newTeacherForm.password !== newTeacherForm.confirmPassword) {
                  const mismatchMsg = 'Temporary password and confirm password do not match';
                  setAddTeacherError(mismatchMsg);
                  showToast(mismatchMsg, 'error');
                  return;
                }
                setIsSubmittingTeacher(true);
                try {
                  const ok = await addSubjectTeacher({
                    name: newTeacherForm.name,
                    email: newTeacherForm.email,
                    phone: newTeacherForm.phone,
                    identifier: newTeacherForm.employeeId || undefined,
                    collegeId: assignedClass?.collegeId || 'col-1',
                    collegeName: academicConfig?.collegeName || currentUser?.profile?.college || assignedClass?.collegeName || 'Institution',
                    department: newTeacherForm.department,
                    assignedClassId: assignedClass?.id,
                    password: newTeacherForm.password,
                  });
                  if (ok === true) {
                    setAddTeacherError(null);
                    setNewTeacherForm({
                      name: '',
                      email: '',
                      phone: '',
                      department: 'Computer Science & Engineering (CSE)',
                      designation: 'Assistant Professor',
                      employeeId: '',
                      password: '',
                      confirmPassword: ''
                    });
                    setIsAddTeacherOpen(false);
                  } else {
                    setAddTeacherError('Could not create Subject Teacher account. Check the error notification or verify your classroom assignment.');
                  }
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Failed to create Subject Teacher account';
                  setAddTeacherError(msg);
                  showToast(msg, 'error');
                } finally {
                  setIsSubmittingTeacher(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              {addTeacherError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                  {addTeacherError}
                </div>
              )}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Faculty Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Ramesh Babu"
                  value={newTeacherForm.name}
                  onChange={(e) => setNewTeacherForm({ ...newTeacherForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Institutional Email *</label>
                <input
                  type="email"
                  required
                  placeholder="faculty@institution.edu"
                  value={newTeacherForm.email}
                  onChange={(e) => setNewTeacherForm({ ...newTeacherForm, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Employee ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EMP045"
                    value={newTeacherForm.employeeId}
                    onChange={(e) => setNewTeacherForm({ ...newTeacherForm, employeeId: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98450 12345"
                    value={newTeacherForm.phone}
                    onChange={(e) => setNewTeacherForm({ ...newTeacherForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Department *</label>
                <DepartmentSelectField
                  value={newTeacherForm.department}
                  onChange={(val) => setNewTeacherForm({ ...newTeacherForm, department: val })}
                  required
                  selectClassName="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs"
                  inputClassName="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs"
                />
              </div>

              <TemporaryPasswordFields
                password={newTeacherForm.password}
                confirmPassword={newTeacherForm.confirmPassword}
                onPasswordChange={(val) => setNewTeacherForm({ ...newTeacherForm, password: val })}
                onConfirmPasswordChange={(val) => setNewTeacherForm({ ...newTeacherForm, confirmPassword: val })}
              />

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddTeacherOpen(false)}
                  className="px-3 py-1.5 border border-gray-200 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTeacher}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmittingTeacher ? 'Registering...' : 'Register Faculty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Assignment Modal */}
      {isNewAssignmentOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-3">
              <h3 className="text-sm font-black text-gray-900">Create Assignment Notice</h3>
              <button onClick={() => setIsNewAssignmentOpen(false)} className="text-gray-400 hover:text-black">
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setIsPublishingAssignment(true);
                try {
                  const targetSub = subjects.find(s => s.code === newAssignmentForm.subjectCode);
                  const matchedCourse = teacherCourses.find(
                    (tc) => tc.code === newAssignmentForm.subjectCode || tc.subjectId === targetSub?.id
                  );
                  const targetClassId = assignedClass?.id || matchedCourse?.classId || '';
                  const targetClassName = assignedClass?.name || matchedCourse?.className || 'Classroom';
                  if (!targetClassId) {
                    showToast('No assigned classroom found for this assignment.', 'error');
                    return;
                  }
                  const ok = await createAssignment(
                    {
                      title: newAssignmentForm.title,
                      subjectId: targetSub?.id || matchedCourse?.subjectId,
                      subjectCode: newAssignmentForm.subjectCode,
                      subjectName: newAssignmentForm.subjectName || targetSub?.name || 'Subject',
                      teacherName: currentUser?.profile?.display_name || newAssignmentForm.teacherName,
                      collegeId: currentUser?.profile?.college || 'col-1',
                      classId: targetClassId,
                      className: targetClassName,
                      assignedDate: new Date().toISOString().split('T')[0],
                      dueDate: newAssignmentForm.dueDate,
                      maxMarks: Number(newAssignmentForm.maxMarks),
                      description: newAssignmentForm.description,
                      submissionsCount: 0,
                      totalStudents: classStudents.length,
                      status: 'active'
                    },
                    newAssignmentAttachment || undefined
                  );
                  if (ok !== false) {
                    setIsNewAssignmentOpen(false);
                    setNewAssignmentAttachment(null);
                    setNewAssignmentForm((prev) => ({
                      ...prev,
                      title: '',
                      description: '',
                      dueDate: '',
                    }));
                  }
                } finally {
                  setIsPublishingAssignment(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-gray-700 mb-1">Assignment Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Wireshark Packet Analysis Lab Report"
                  value={newAssignmentForm.title}
                  onChange={(e) => setNewAssignmentForm({ ...newAssignmentForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Subject *</label>
                  <select
                    value={newAssignmentForm.subjectCode}
                    onChange={(e) => {
                      const courseMatch = teacherCourses.find((tc) => tc.code === e.target.value);
                      const sub = classroomCurriculumSubjects.find((s) => s.code === e.target.value);
                      setNewAssignmentForm({
                        ...newAssignmentForm,
                        subjectCode: e.target.value,
                        subjectName: courseMatch?.name || sub?.name || ''
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white font-semibold"
                  >
                    {(teacherCourses.length > 0
                      ? teacherCourses.map((tc) => ({ id: tc.id, code: tc.code, name: tc.name }))
                      : classroomCurriculumSubjects
                    ).map((s) => (
                      <option key={s.id} value={s.code}>{s.code} - {s.name}</option>
                    ))}
                  </select>
                  {newAssignmentForm.subjectCode && (
                    <p className="mt-1 text-[10px] font-semibold text-slate-600">
                      <span className="font-mono">{newAssignmentForm.subjectCode}</span> — {newAssignmentForm.subjectName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={newAssignmentForm.dueDate}
                    onChange={(e) => setNewAssignmentForm({ ...newAssignmentForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Instructions / Description</label>
                <textarea
                  rows={3}
                  placeholder="Instructions for students regarding submission guidelines..."
                  value={newAssignmentForm.description}
                  onChange={(e) => setNewAssignmentForm({ ...newAssignmentForm, description: e.target.value })}
                  className="w-full p-2.5 border border-gray-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Assignment Attachment (Optional PDF / ZIP / Doc)</label>
                <input
                  type="file"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setNewAssignmentAttachment(e.target.files[0]);
                    }
                  }}
                  className="w-full text-xs text-gray-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gray-100 hover:file:bg-gray-200"
                />
                {newAssignmentAttachment && (
                  <p className="mt-1 text-[11px] text-emerald-600 font-semibold">Attached: {newAssignmentAttachment.name}</p>
                )}
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isPublishingAssignment}
                  onClick={() => setIsNewAssignmentOpen(false)}
                  className="px-3 py-1.5 border border-gray-200 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPublishingAssignment}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isPublishingAssignment ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <span>Publish Notice</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



      {/* Resolve Alert Counseling Dialog */}
      {resolvingAlert && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in">
            <h3 className="text-sm font-black text-gray-900 mb-2">Remediate & Resolve Early Alert</h3>
            <p className="text-xs text-gray-500 mb-3">
              Student: <strong>{resolvingAlert.studentName}</strong> ({resolvingAlert.studentUsn})
            </p>
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-xs mb-3 space-y-1">
              <p className="font-bold text-gray-800">{resolvingAlert.title}</p>
              <p className="text-gray-600">{resolvingAlert.reason}</p>
              <p className="text-blue-700 font-semibold">Recommended: {resolvingAlert.recommendedAction}</p>
            </div>

            <div>
              <label className="block font-bold text-gray-700 text-xs mb-1">Class Teacher Mentoring Notes</label>
              <textarea
                rows={3}
                value={counselingNotes}
                onChange={(e) => setCounselingNotes(e.target.value)}
                placeholder="e.g. Conducted counseling session; agreed on remedial attendance recovery plan..."
                className="w-full p-2.5 border border-gray-200 rounded-xl text-xs mb-3 focus:outline-none focus:border-black"
              />
            </div>

            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() => setResolvingAlert(null)}
                className="px-3 py-1.5 border border-gray-200 rounded-xl font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  resolveAlert(resolvingAlert.id);
                  showToast(`Alert for ${resolvingAlert.studentName} marked as resolved`, 'success');
                  setResolvingAlert(null);
                }}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors cursor-pointer"
              >
                Complete & Resolve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Dialog */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mb-4">
              <LogOut size={22} />
            </div>
            <h3 className="text-base font-bold text-gray-900 mb-1">Confirm Logout</h3>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              Are you sure you want to log out of your session as <span className="font-semibold text-gray-800">Class Teacher ({currentUser?.profile?.display_name || teacherProfile.name}{assignedClass ? ` — ${assignedClass.name}` : ''})</span>? You will need your faculty credentials to sign back in.
            </p>
            <div className="flex items-center justify-end gap-3 text-xs">
              <button
                onClick={() => setIsLogoutModalOpen(false)}
                className="px-4 py-2 border border-gray-200 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setIsLogoutModalOpen(false);
                  if (onLogout) {
                    onLogout();
                  } else {
                    showToast('Logged out of Academio Class Teacher session', 'info');
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl flex items-center gap-2 shadow-xs transition-colors"
              >
                <LogOut size={13} />
                <span>Yes, Log Out</span>
              </button>
            </div>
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

      {/* Dual-Role: Shared Mark Class Attendance Modal (strictly scoped to accepted allocations) */}
      {teachingAttendanceCourse && (
        <MarkClassAttendanceModal
          isOpen={Boolean(teachingAttendanceCourse)}
          onClose={() => setTeachingAttendanceCourse(null)}
          courses={acceptedTeachingCourses}
          selectedCourse={teachingAttendanceCourse}
          onSelectCourse={setTeachingAttendanceCourse}
          students={students}
          timetables={timetables}
          isSupabaseConfigured={isSupabaseConfigured}
          currentUserId={currentUser?.id}
          showToast={showToast}
          onSaved={async () => {
            if (isSupabaseConfigured) {
              await refreshData();
            }
          }}
        />
      )}

      {/* Dual-Role: Enter IA Marks for Assigned Subject */}
      {teachingIACourse && (() => {
        const courseStudents = students.filter((s) => s.classId === teachingIACourse.classId);
        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
            <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] flex flex-col justify-between space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-gray-100">
                <div>
                  <span className="text-[10px] font-black text-blue-700 uppercase tracking-wider">
                    {teachingIACourse.code} • {teachingIACourse.className}
                  </span>
                  <h3 className="text-base font-black text-gray-900">Enter Internal Assessment (IA) Marks</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTeachingIACourse(null)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-black"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3 overflow-y-auto pr-1 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">IA Assessment</label>
                    <select
                      value={teachingIANumber}
                      onChange={(e) => setTeachingIANumber(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white font-bold"
                    >
                      <option value={1}>IA Test 1</option>
                      <option value={2}>IA Test 2</option>
                      <option value={3}>IA Test 3</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Configured Max Marks</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={teachingIAMaxMarks}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-gray-700 font-bold cursor-not-allowed"
                    />
                  </div>
                </div>

                {courseStudents.length === 0 ? (
                  <p className="text-gray-500 italic py-4 text-center">No enrolled students found in this section.</p>
                ) : (
                  <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
                    {courseStudents.map((stu) => (
                      <div key={stu.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate">{stu.name}</p>
                          <p className="font-mono text-[10px] text-gray-500">{stu.usn}</p>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={teachingIAMaxMarks}
                          step="0.5"
                          placeholder={`0-${teachingIAMaxMarks}`}
                          value={teachingIAMarksMap[stu.id] ?? ''}
                          onChange={(e) =>
                            setTeachingIAMarksMap((prev) => ({ ...prev, [stu.id]: e.target.value }))
                          }
                          className="w-24 px-2.5 py-1.5 border border-gray-200 rounded-lg text-right font-mono font-bold bg-white"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setTeachingIACourse(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 font-bold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    isSavingTeachingIA ||
                    courseStudents.length === 0 ||
                    getSubjectConfig(teachingIACourse.code, teachingIACourse.classId, teachingIACourse.subjectId).isMarksLocked
                  }
                  onClick={async () => {
                    const liveCfg = getSubjectConfig(teachingIACourse.code, teachingIACourse.classId, teachingIACourse.subjectId);
                    if (liveCfg.isMarksLocked) {
                      showToast(`Marks ledger for ${teachingIACourse.code} is locked.`, 'error');
                      return;
                    }
                    const entered = courseStudents.filter((stu) => {
                      const val = teachingIAMarksMap[stu.id];
                      return val !== undefined && val !== '';
                    });
                    if (entered.length === 0) {
                      showToast('Enter marks for at least one student.', 'warning');
                      return;
                    }
                    const activeMaxMarks = liveCfg.iaMaxMarks || teachingIAMaxMarks;
                    for (const stu of entered) {
                      const num = Number(teachingIAMarksMap[stu.id]);
                      if (!Number.isFinite(num) || num < 0 || num > activeMaxMarks) {
                        showToast(`Invalid marks for ${stu.name}. Must be between 0 and ${activeMaxMarks}.`, 'error');
                        return;
                      }
                    }
                    setIsSavingTeachingIA(true);
                    try {
                      if (isSupabaseConfigured && currentUser?.id) {
                        const records: IAMarkInsert[] = entered.map((stu) => ({
                          classroom_id: teachingIACourse.classId,
                          subject_id: teachingIACourse.subjectId,
                          ia_number: teachingIANumber,
                          max_marks: activeMaxMarks,
                          student_id: stu.id,
                          marks_obtained: Number(teachingIAMarksMap[stu.id]),
                          entered_by: currentUser.id,
                        }));
                        const res = await upsertIAMarks(records);
                        if (res.error) {
                          showToast(`Failed to save IA marks: ${res.error}`, 'error');
                          return;
                        }
                        await refreshData();
                      }
                      showToast(`IA-${teachingIANumber} marks saved for ${teachingIACourse.code}`, 'success');
                      setTeachingIACourse(null);
                    } finally {
                      setIsSavingTeachingIA(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSavingTeachingIA ? 'Saving...' : 'Save IA Marks'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
