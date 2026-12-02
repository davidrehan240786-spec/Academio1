import React, { useState, useMemo } from 'react';
import {
  Users,
  GraduationCap,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Edit2,
  Check,
  X,
  Phone,
  Mail,
  RefreshCw,
  Eye,
  Award,
  AlertCircle,
  Calendar,
  FolderTree,
  UserPlus,
  UserX,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  BookOpen,
  Upload,
  FileText,
  Download,
  ShieldCheck,
  UserCheck,
  ShieldAlert,
  Copy,
  Lock
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { FilterToolbar } from '../../ui/FilterToolbar';
import { UserAvatar } from '../../ui/UserAvatar';
import { DepartmentSelectField } from '../../common/DepartmentSelectField';
import {
  filterClassroomsByBranchAndSemester,
  getDepartmentFilterOptions,
  isValidUsn,
} from '../../../constants/departments';
import { generateStrongTempPassword, validateStrongPassword } from '../../../lib/supabase/auth';
import { isSupabaseConfigured } from '../../../lib/supabase/client';
import { Student } from '../../../types/academic';

export const AdminStudentManagement: React.FC = () => {
  const {
    students,
    classes,
    departments,
    addStudent,
    updateStudent,
    deleteStudent,
    toggleUserStatus,
    userAccounts,
    academicConfig,
    showToast,
    addAuditLog,
    refreshData,
    isLoadingData,
    bulkImportStudents,
    transferStudentClassroom,
    updateStudentGuardian,
  } = useApp();

  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [attendanceFilter, setAttendanceFilter] = useState('all'); // all | safe | warning
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'usn_asc' | 'attendance_desc' | 'attendance_asc' | 'ia_desc'>('name_asc');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [assigningClassStudent, setAssigningClassStudent] = useState<Student | null>(null);
  const [statusConfirmStudent, setStatusConfirmStudent] = useState<Student | null>(null);
  const [removingStudent, setRemovingStudent] = useState<Student | null>(null);

  // Async action loading states
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Bulk Import State
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [bulkImportText, setBulkImportText] = useState('');
  const [bulkParsedRows, setBulkParsedRows] = useState<any[]>([]);
  const [bulkImportErrors, setBulkImportErrors] = useState<string[]>([]);
  const [isBulkImporting, setIsBulkImporting] = useState(false);

  // Add Student Form
  const [copiedTempPassword, setCopiedTempPassword] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    usn: '',
    email: '',
    branch:
      classes[0]?.department && classes[0].department !== 'Department Unassigned'
        ? classes[0].department
        : 'Computer Science & Engineering (CSE)',
    semester: classes[0]?.semester || 1,
    classId: classes[0]?.id || '',
    password: '',
  });

  const filteredAddClassrooms = useMemo(
    () => filterClassroomsByBranchAndSemester(classes, addForm.branch, addForm.semester),
    [classes, addForm.branch, addForm.semester]
  );

  const selectedAddClass = useMemo(
    () => filteredAddClassrooms.find((c) => c.id === addForm.classId) || null,
    [filteredAddClassrooms, addForm.classId]
  );

  // Edit Student Form
  const [editForm, setEditForm] = useState({
    name: '',
    usn: '',
    email: '',
    phone: '',
    branch: '',
    semester: 1,
    classId: '',
    mentorName: '',
    overallAttendance: 0,
    avgIA: 0,
    status: 'active' as 'active' | 'inactive',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    guardianRelation: 'Father',
    preferredContactMethod: 'in_app' as 'in_app' | 'email' | 'sms' | 'whatsapp',
    guardianAlertThreshold: 75
  });

  // Assign Class Form
  const [assignBranch, setAssignBranch] = useState('Computer Science & Engineering (CSE)');
  const [assignSemester, setAssignSemester] = useState(1);
  const [targetClassId, setTargetClassId] = useState('');

  const filteredAssignClassrooms = useMemo(
    () => filterClassroomsByBranchAndSemester(classes, assignBranch, assignSemester),
    [classes, assignBranch, assignSemester]
  );

  // Available semesters derived from real data
  const availableSemesters = useMemo(() => {
    const sems = new Set<number>();
    classes.forEach((c) => {
      if (c.semester && Number(c.semester) > 0) sems.add(Number(c.semester));
    });
    students.forEach((s) => {
      if (s.semester && Number(s.semester) > 0) sems.add(Number(s.semester));
    });
    return Array.from(sems).sort((a, b) => a - b);
  }, [classes, students]);

  // Available branches / departments derived from real data
  const availableBranches = useMemo(() => {
    const branches = new Set<string>(
      getDepartmentFilterOptions([
        ...classes.map((c) => c.department),
        ...students.map((s) => s.branch),
      ])
    );
    departments.forEach((d) => {
      if (d.code) branches.add(d.code);
      if (d.name) branches.add(d.name);
    });
    return Array.from(branches).filter(Boolean);
  }, [departments, classes, students]);

  const minAttendanceThreshold = academicConfig?.minAttendancePercent ?? 75;

  // Filtered Students
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      // Semester filter
      if (semesterFilter === 'unassigned') {
        if (s.semester && s.semester > 0) return false;
      } else if (semesterFilter !== 'all' && s.semester.toString() !== semesterFilter) {
        return false;
      }

      // Branch filter
      if (branchFilter !== 'all' && s.branch !== branchFilter) return false;

      // Class filter
      if (classFilter === 'unassigned') {
        if (s.classId && s.className !== 'Unassigned') return false;
      } else if (classFilter !== 'all' && s.classId !== classFilter) {
        return false;
      }

      // Status filter
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;

      // Attendance filter
      if (attendanceFilter === 'safe') {
        if (!s.totalClassesHeld || s.totalClassesHeld === 0 || s.overallAttendance < minAttendanceThreshold) return false;
      }
      if (attendanceFilter === 'warning') {
        if (!s.totalClassesHeld || s.totalClassesHeld === 0 || s.overallAttendance >= minAttendanceThreshold) return false;
      }
      if (attendanceFilter === 'unrecorded') {
        if (s.totalClassesHeld && s.totalClassesHeld > 0) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = s.name.toLowerCase().includes(query);
        const matchesUsn = s.usn.toLowerCase().includes(query);
        const matchesEmail = s.email ? s.email.toLowerCase().includes(query) : false;
        const matchesClass = s.className ? s.className.toLowerCase().includes(query) : false;
        if (!matchesName && !matchesUsn && !matchesEmail && !matchesClass) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (sortBy === 'usn_asc') return a.usn.localeCompare(b.usn);
      if (sortBy === 'attendance_desc') return b.overallAttendance - a.overallAttendance;
      if (sortBy === 'attendance_asc') return a.overallAttendance - b.overallAttendance;
      if (sortBy === 'ia_desc') return b.avgIA - a.avgIA;
      return a.name.localeCompare(b.name);
    });
  }, [students, semesterFilter, branchFilter, classFilter, statusFilter, attendanceFilter, searchQuery, minAttendanceThreshold, sortBy]);

  // Stat metrics
  const totalStudentsCount = students.length;
  const activeStudentsCount = students.filter((s) => s.status === 'active').length;
  const classesCoveredCount = new Set(students.map((s) => s.classId).filter(Boolean)).size;
  const studentsWithAttendance = students.filter((s) => s.totalClassesHeld > 0);
  const avgAttendanceAll =
    studentsWithAttendance.length > 0
      ? (studentsWithAttendance.reduce((acc, s) => acc + s.overallAttendance, 0) / studentsWithAttendance.length).toFixed(1)
      : null;
  const atRiskCount = students.filter((s) => s.totalClassesHeld > 0 && s.overallAttendance < minAttendanceThreshold).length;

  // Handlers
  const handleOpenAddModal = () => {
    const defaultClass = classes[0];
    const defaultBranch =
      defaultClass?.department && defaultClass.department !== 'Department Unassigned'
        ? defaultClass.department
        : 'Computer Science & Engineering (CSE)';
    const defaultSemester = defaultClass?.semester || 1;
    const matchingClasses = filterClassroomsByBranchAndSemester(classes, defaultBranch, defaultSemester);
    setCopiedTempPassword(false);
    setAddForm({
      name: '',
      usn: '',
      email: '',
      branch: defaultBranch,
      semester: defaultSemester,
      classId: matchingClasses[0]?.id || '',
      password: generateStrongTempPassword(),
    });
    setIsAddModalOpen(true);
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = addForm.name.trim();
    const trimmedUsn = addForm.usn.trim().toUpperCase();
    const trimmedEmail = addForm.email.trim();
    const trimmedBranch = addForm.branch.trim();

    if (!trimmedName || !trimmedUsn || !trimmedEmail || !trimmedBranch) {
      showToast('Please fill all required student details', 'error');
      return;
    }

    if (!isValidUsn(trimmedUsn)) {
      showToast('USN must be 3–25 uppercase alphanumeric characters (no spaces or symbols)', 'error');
      return;
    }

    if (!selectedAddClass) {
      showToast('Please select a valid active classroom for the chosen Branch and Semester', 'error');
      return;
    }

    const pwErr = validateStrongPassword(addForm.password);
    if (pwErr) {
      showToast(pwErr, 'error');
      return;
    }

    const exists = students.some(
      (s) => s.usn.toLowerCase() === trimmedUsn.toLowerCase() ||
             (trimmedEmail && s.email && s.email.toLowerCase() === trimmedEmail.toLowerCase())
    );
    if (exists) {
      showToast(`Student with USN "${trimmedUsn}" or email already exists`, 'error');
      return;
    }

    const derivedMentor =
      selectedAddClass.classTeacherName && selectedAddClass.classTeacherName !== 'Unassigned'
        ? selectedAddClass.classTeacherName
        : '';

    setIsActionLoading(true);
    try {
      const ok = await addStudent({
        usn: trimmedUsn,
        name: trimmedName,
        email: trimmedEmail,
        phone: '',
        collegeId: selectedAddClass.collegeId || 'col-1',
        collegeName: selectedAddClass.collegeName || 'Jain College of Engineering and Technology, Hubli',
        classId: selectedAddClass.id,
        className: selectedAddClass.name,
        semester: Number(selectedAddClass.semester) || Number(addForm.semester) || 1,
        branch: trimmedBranch,
        overallAttendance: 0,
        totalClassesAttended: 0,
        totalClassesHeld: 0,
        avgIA: 0,
        alertsCount: 0,
        status: 'active',
        mentorName: derivedMentor,
        password: addForm.password,
      });

      if (ok !== false) {
        setIsAddModalOpen(false);
        setCopiedTempPassword(false);
      }
    } catch (err) {
      showToast('Failed to add student account', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenEdit = (student: Student) => {
    setEditingStudent(student);
    setEditForm({
      name: student.name,
      usn: student.usn,
      email: student.email,
      phone: student.phone,
      branch: student.branch,
      semester: student.semester || 1,
      classId: student.classId,
      mentorName: student.mentorName || '',
      overallAttendance: student.overallAttendance,
      avgIA: student.avgIA,
      status: student.status,
      guardianName: student.guardianName || '',
      guardianPhone: student.guardianPhone || '',
      guardianEmail: student.guardianEmail || '',
      guardianRelation: student.guardianRelation || 'Father',
      preferredContactMethod: student.preferredContactMethod || 'in_app',
      guardianAlertThreshold: student.guardianAlertThreshold ?? 75
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    const selectedCls = classes.find((c) => c.id === editForm.classId) || classes.find((c) => c.name === editingStudent.className);

    setIsActionLoading(true);
    try {
      await updateStudent({
        ...editingStudent,
        name: editForm.name,
        usn: editForm.usn.toUpperCase(),
        email: editForm.email,
        phone: editForm.phone,
        branch: editForm.branch,
        semester: Number(editForm.semester),
        classId: selectedCls ? selectedCls.id : (editForm.classId === '' ? '' : editingStudent.classId),
        className: selectedCls ? selectedCls.name : (editForm.classId === '' ? 'Unassigned' : editingStudent.className),
        mentorName: editForm.mentorName,
        overallAttendance: Number(editForm.overallAttendance),
        avgIA: Number(editForm.avgIA),
        status: editForm.status,
        guardianName: editForm.guardianName,
        guardianPhone: editForm.guardianPhone,
        guardianEmail: editForm.guardianEmail,
        guardianRelation: editForm.guardianRelation,
        preferredContactMethod: editForm.preferredContactMethod,
        guardianAlertThreshold: editForm.guardianAlertThreshold
      });

      if (updateStudentGuardian) {
        await updateStudentGuardian(editingStudent.id, {
          guardianName: editForm.guardianName,
          guardianPhone: editForm.guardianPhone,
          guardianEmail: editForm.guardianEmail,
          guardianRelation: editForm.guardianRelation,
          preferredContactMethod: editForm.preferredContactMethod,
          guardianAlertThreshold: editForm.guardianAlertThreshold
        });
      }

      setEditingStudent(null);
    } catch (err) {
      showToast('Failed to update student profile', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleParseBulkCSV = (text: string) => {
    setBulkImportText(text);
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      setBulkParsedRows([]);
      setBulkImportErrors([]);
      return;
    }

    const rows: any[] = [];
    const errors: string[] = [];
    const startIndex = lines[0].toLowerCase().includes('usn') ? 1 : 0;

    for (let i = startIndex; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim().replace(/^["']|["']$/g, ''));
      if (parts.length < 2) continue;

      const [usn, name, email, department, semester, section, phone, guardianName, guardianPhone] = parts;
      const isValidUsn = Boolean(usn && usn.length >= 3);
      const isValidName = Boolean(name && name.length >= 2);

      if (!isValidUsn || !isValidName) {
        errors.push(`Row ${i + 1}: Invalid USN or Name (${lines[i]})`);
      }

      rows.push({
        usn: usn ? usn.toUpperCase() : '',
        name: name || '',
        email: email || '',
        department: department || 'CSE',
        semester: semester ? Number(semester) : 1,
        section: section || 'A',
        phone: phone || '',
        guardianName: guardianName || '',
        guardianPhone: guardianPhone || '',
        isValid: Boolean(isValidUsn && isValidName),
      });
    }

    setBulkParsedRows(rows);
    setBulkImportErrors(errors);
  };

  const handleExecuteBulkImport = async () => {
    const validRows = bulkParsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      showToast('No valid rows found to import', 'error');
      return;
    }
    setIsBulkImporting(true);
    try {
      const res = await bulkImportStudents(validRows);
      if (res.imported > 0) {
        setIsBulkImportOpen(false);
        setBulkImportText('');
        setBulkParsedRows([]);
      }
    } finally {
      setIsBulkImporting(false);
    }
  };

  const handleOpenAssignClass = (student: Student) => {
    setAssigningClassStudent(student);
    const currentCls = classes.find((c) => c.id === student.classId);
    const initialBranch =
      (currentCls?.department && currentCls.department !== 'Department Unassigned'
        ? currentCls.department
        : student.branch && student.branch !== 'Department Unassigned'
        ? student.branch
        : '') || 'Computer Science & Engineering (CSE)';
    const initialSem = currentCls?.semester || (student.semester > 0 ? student.semester : classes[0]?.semester || 1);
    const matching = filterClassroomsByBranchAndSemester(classes, initialBranch, initialSem);
    setAssignBranch(initialBranch);
    setAssignSemester(initialSem);
    setTargetClassId(student.classId || matching[0]?.id || 'unassigned');
  };

  const handleSaveAssignClass = async () => {
    if (!assigningClassStudent) return;

    // Check if unassigning student
    if (!targetClassId || targetClassId === 'unassigned') {
      setIsActionLoading(true);
      try {
        await updateStudent({
          ...assigningClassStudent,
          classId: '',
          className: 'Unassigned',
        });
        showToast(`Unenrolled ${assigningClassStudent.name} from ${assigningClassStudent.className}`, 'info');
        setAssigningClassStudent(null);
      } catch (err) {
        showToast('Failed to unenroll student', 'error');
      } finally {
        setIsActionLoading(false);
      }
      return;
    }

    const targetCls = classes.find((c) => c.id === targetClassId);
    if (!targetCls) {
      showToast('Please select a valid classroom', 'error');
      return;
    }

    if (assigningClassStudent.classId === targetCls.id) {
      showToast(`Student is already enrolled in ${targetCls.name}`, 'info');
      setAssigningClassStudent(null);
      return;
    }

    setIsActionLoading(true);
    try {
      if (transferStudentClassroom) {
        const res = await transferStudentClassroom(assigningClassStudent.id, targetCls.id);
        if (!res.success) {
          return;
        }
      } else {
        await updateStudent({
          ...assigningClassStudent,
          classId: targetCls.id,
          className: targetCls.name,
          semester: targetCls.semester,
          branch: targetCls.department,
          section: targetCls.section
        });
        showToast(`Assigned ${assigningClassStudent.name} to ${targetCls.name}`, 'success');
        addAuditLog(
          'Class Assignment Modified',
          `${assigningClassStudent.name} (${assigningClassStudent.usn})`,
          `Reassigned from ${assigningClassStudent.className} to ${targetCls.name}`,
          'info'
        );
      }

      setAssigningClassStudent(null);
    } catch (err) {
      showToast('Failed to reassign classroom', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusConfirmStudent) return;

    const newStatus = statusConfirmStudent.status === 'active' ? 'inactive' : 'active';
    setIsActionLoading(true);
    try {
      // Toggle user status via AppContext toggleUserStatus if userAccount exists, or updateStudent
      const matchedUser = userAccounts.find(
        (u) => (u.identifier && statusConfirmStudent.usn && u.identifier.toLowerCase() === statusConfirmStudent.usn.toLowerCase()) ||
               (u.email && statusConfirmStudent.email && u.email.toLowerCase() === statusConfirmStudent.email.toLowerCase()) ||
               u.id === statusConfirmStudent.id
      );
      if (matchedUser) {
        await toggleUserStatus(matchedUser.id, newStatus);
      } else {
        await updateStudent({
          ...statusConfirmStudent,
          status: newStatus
        });
      }

      showToast(
        `Student ${statusConfirmStudent.name} account is now ${newStatus.toUpperCase()}`,
        newStatus === 'active' ? 'success' : 'warning'
      );
      setStatusConfirmStudent(null);
    } catch (err) {
      showToast('Failed to update student status', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleConfirmRemoval = async () => {
    if (!removingStudent) return;

    setIsActionLoading(true);
    try {
      await deleteStudent(removingStudent.id);
      setRemovingStudent(null);
    } catch (err) {
      showToast('Failed to remove student', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Student Management</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
              Admin Console
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Directory of enrolled students across class sections and semesters.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isSupabaseConfigured && (
            <button
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await refreshData();
                  showToast('Refreshed student metrics across all classrooms', 'success');
                } catch (err) {
                  showToast('Failed to refresh data from Supabase', 'error');
                } finally {
                  setIsRefreshing(false);
                }
              }}
              disabled={isRefreshing || isLoadingData}
              className="p-2.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 font-bold text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50 transition-all"
              title="Refresh Students and Classroom Metrics"
            >
              <RefreshCw size={14} className={isRefreshing || isLoadingData ? 'animate-spin text-black' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
          <button
            onClick={() => {
              setBulkImportText('');
              setBulkParsedRows([]);
              setBulkImportErrors([]);
              setIsBulkImportOpen(true);
            }}
            className="border border-gray-300 hover:bg-gray-50 text-gray-800 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all"
          >
            <Upload size={14} />
            <span>Bulk Import (CSV)</span>
          </button>
          <button
            onClick={handleOpenAddModal}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <UserPlus size={15} />
            <span>Add Student Account</span>
          </button>
        </div>
      </div>

      {/* 2. Search and Multi-Filter Controls */}
      <FilterToolbar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by student name, USN, email, or class..."
        inlineSearchOnDesktop
        filters={[
          {
            key: 'branch',
            label: 'Department',
            value: branchFilter,
            onChange: setBranchFilter,
            options: [
              { value: 'all', label: 'All Branches' },
              ...(availableBranches.length > 0 ? availableBranches : ['CSE', 'ISE', 'ECE', 'AIML']).map((b) => ({
                value: b,
                label: b,
              })),
            ],
          },
          {
            key: 'semester',
            label: 'Semester',
            value: semesterFilter,
            onChange: setSemesterFilter,
            options: [
              { value: 'all', label: 'All Semesters' },
              { value: 'unassigned', label: 'Semester: Not Available' },
              ...(availableSemesters.length > 0 ? availableSemesters : [1, 2, 3, 4, 5, 6, 7, 8]).map((sem) => ({
                value: sem.toString(),
                label: `Semester ${sem}`,
              })),
            ],
          },
          {
            key: 'section',
            label: 'Section',
            value: classFilter,
            onChange: setClassFilter,
            options: [
              { value: 'all', label: `All Class Sections (${classes.length})` },
              { value: 'unassigned', label: 'Unassigned / Not Enrolled' },
              ...classes.map((c) => ({
                value: c.id,
                label: `${c.name}${c.department ? ` (${c.department})` : ''}`,
              })),
            ],
          },
          {
            key: 'attendance',
            label: 'Attendance',
            value: attendanceFilter,
            onChange: setAttendanceFilter,
            options: [
              { value: 'all', label: 'All Attendance' },
              { value: 'safe', label: 'Safe (>= 75%)' },
              { value: 'warning', label: 'At Risk (< 75%)' },
              { value: 'unrecorded', label: 'Not Available (0 sessions)' },
            ],
          },
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearchQuery('');
          setSemesterFilter('all');
          setBranchFilter('all');
          setClassFilter('all');
          setStatusFilter('all');
          setAttendanceFilter('all');
        }}
        sortOptions={[
          { value: 'name_asc', label: 'Name (A–Z)' },
          { value: 'name_desc', label: 'Name (Z–A)' },
          { value: 'usn_asc', label: 'USN (Ascending)' },
          { value: 'attendance_desc', label: 'Attendance (High–Low)' },
          { value: 'attendance_asc', label: 'Attendance (Low–High)' },
          { value: 'ia_desc', label: 'Avg. IA (High–Low)' },
        ]}
        sortValue={sortBy}
        onSortChange={(val) => setSortBy(val as typeof sortBy)}
        rightSlot={
          <span className="hidden lg:inline text-xs text-gray-500 font-medium whitespace-nowrap">
            <strong className="text-gray-900">{filteredStudents.length}</strong> of {totalStudentsCount}
          </span>
        }
      />

      {/* 4. Students Directory Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto mb-3">
              <GraduationCap size={24} />
            </div>
            <h4 className="text-sm font-bold text-gray-900">No students match your criteria</h4>
            <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
              Try adjusting your search query, semester, or class section filter.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSemesterFilter('all');
                setBranchFilter('all');
                setClassFilter('all');
                setStatusFilter('all');
                setAttendanceFilter('all');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Student Cards */}
            <div className="md:hidden divide-y divide-gray-100">
          {filteredStudents.map((student) => {
            const isUnassigned = !student.classId || student.className === 'Unassigned';
            const displayEmail =
              (student.email && student.email.trim()) ||
              userAccounts.find((u) => u.id === student.id)?.email?.trim() ||
              '';

            return (
              <div key={student.id} className="p-4 space-y-3 bg-white">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <UserAvatar name={student.name} size="md" variant="amber" />
                    <div className="min-w-0 truncate">
                      <p className="font-bold text-xs text-gray-900 truncate cursor-pointer" onClick={() => setViewingStudent(student)}>
                        {student.name}
                      </p>
                      {student.usn ? (
                        <p className="font-mono text-[10.5px] text-gray-700 font-bold mt-0.5">{student.usn}</p>
                      ) : (
                        <p className="font-mono text-[10px] text-amber-700 italic font-medium mt-0.5">USN: Not Available</p>
                      )}
                      <p className="text-[10.5px] text-gray-400 truncate mt-0.5">
                        {displayEmail ? displayEmail : <span className="italic">Email Not Available</span>}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setStatusConfirmStudent(student)}
                    title="Click to toggle status"
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      student.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${student.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    <span className="capitalize">{student.status}</span>
                  </button>
                </div>

                <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-gray-500 shrink-0">Class & Sem:</span>
                    {isUnassigned ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        Unassigned
                      </span>
                    ) : (
                      <span className="font-semibold text-gray-800 truncate text-right">
                        {student.className} {student.semester > 0 ? `(Sem ${student.semester})` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    onClick={() => setViewingStudent(student)}
                    className="flex-1 min-h-[36px] py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold text-center flex items-center justify-center gap-1"
                  >
                    <Eye size={13} /> View
                  </button>
                  <button
                    onClick={() => handleOpenAssignClass(student)}
                    className="flex-1 min-h-[36px] py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold text-center"
                  >
                    Assign Class
                  </button>
                  <button
                    onClick={() => handleOpenEdit(student)}
                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-gray-600 hover:text-black hover:bg-gray-100 flex items-center justify-center"
                    title="Edit Record"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={() => setRemovingStudent(student)}
                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                    title="Remove Student"
                  >
                    <UserX size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Students Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200/80 text-gray-500 uppercase tracking-wider text-[10px] font-bold">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">USN</th>
                <th className="py-3 px-4">Class & Sem</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStudents.map((student) => {
                const isUnassigned = !student.classId || student.className === 'Unassigned';
                const displayEmail =
                  (student.email && student.email.trim()) ||
                  userAccounts.find((u) => u.id === student.id)?.email?.trim() ||
                  '';

                return (
                  <tr key={student.id} className="hover:bg-gray-50/60 transition-colors">
                    {/* Name & Contact */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar name={student.name} size="md" variant="amber" />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate hover:text-blue-600 cursor-pointer" onClick={() => setViewingStudent(student)}>
                            {student.name}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-gray-500 truncate mt-0.5">
                            <span>{displayEmail ? displayEmail : <span className="text-gray-400 italic">Email Not Available</span>}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* USN */}
                    <td className="py-3.5 px-4">
                      {student.usn ? (
                        <span className="font-mono font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded-md text-[11px]">
                          {student.usn}
                        </span>
                      ) : (
                        <span className="font-mono font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md text-[10.5px] italic">
                          Not Available
                        </span>
                      )}
                    </td>

                    {/* Class & Semester */}
                    <td className="py-3.5 px-4">
                      {isUnassigned ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          Unassigned
                        </span>
                      ) : (
                        <>
                          <p className="font-semibold text-gray-800">{student.className}</p>
                          <p className="text-[10px] text-gray-500">
                            {student.branch || 'Dept Not Assigned'} • {student.semester > 0 ? `Semester ${student.semester}` : 'Semester: Not Available'}
                          </p>
                        </>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => setStatusConfirmStudent(student)}
                        title="Click to toggle status"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-all border ${
                          student.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${student.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        <span className="capitalize">{student.status}</span>
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setViewingStudent(student)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                          title="View Student Profile"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => handleOpenAssignClass(student)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            isUnassigned
                              ? 'bg-black hover:bg-gray-800 text-white shadow-xs'
                              : 'bg-gray-100 hover:bg-blue-100 hover:text-blue-800 text-gray-700'
                          }`}
                          title="Assign Branch, Semester & Class Section"
                        >
                          Assign Class
                        </button>
                        <button
                          onClick={() => handleOpenEdit(student)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                          title="Edit Student Record"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => setRemovingStudent(student)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Remove Student from Directory"
                        >
                          <UserX size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
        )}
      </div>

      {/* =========================================================================
          MODALS
      ========================================================================= */}

      {/* 1. Add Student Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center font-bold">
                  <UserPlus size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Add Student Account</h3>
                  <p className="text-[10px] text-gray-400">Enroll new student into academic records</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateStudent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Kumar"
                    value={addForm.name}
                    onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">USN (University Seat No) *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={25}
                    pattern="[0-9A-Za-z]{3,25}"
                    title="3 to 25 uppercase alphanumeric characters without spaces or symbols"
                    placeholder="e.g. 2JH22CS095"
                    value={addForm.usn}
                    onChange={(e) => setAddForm({ ...addForm, usn: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '') })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. ramesh.cs22@jcet.edu.in"
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Department *</label>
                  <DepartmentSelectField
                    value={addForm.branch}
                    onChange={(val) => {
                      const matching = filterClassroomsByBranchAndSemester(classes, val, addForm.semester);
                      setAddForm({ ...addForm, branch: val, classId: matching[0]?.id || '' });
                    }}
                    required
                    selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                    inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">Semester *</label>
                  <select
                    required
                    value={addForm.semester}
                    onChange={(e) => {
                      const nextSem = Number(e.target.value);
                      const matching = filterClassroomsByBranchAndSemester(classes, addForm.branch, nextSem);
                      setAddForm({ ...addForm, semester: nextSem, classId: matching[0]?.id || '' });
                    }}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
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
                  <label className="font-bold text-gray-700 block mb-1">Class Section *</label>
                  <select
                    required
                    disabled={filteredAddClassrooms.length === 0}
                    value={selectedAddClass ? selectedAddClass.id : ''}
                    onChange={(e) => setAddForm({ ...addForm, classId: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white disabled:opacity-60"
                  >
                    {filteredAddClassrooms.length === 0 ? (
                      <option value="">No active classroom available</option>
                    ) : (
                      filteredAddClassrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.section ? `Section ${c.section} — ${c.name}` : c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {filteredAddClassrooms.length === 0 ? (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                  No active classroom exists for <strong>{addForm.branch || 'selected department'}</strong> in <strong>Semester {addForm.semester}</strong>. Please choose a valid Department & Semester or create the classroom first.
                </div>
              ) : selectedAddClass ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-700">
                  <span>
                    Linked Class Teacher:{' '}
                    <strong className="text-slate-900">
                      {selectedAddClass.classTeacherName || 'Unassigned'}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                    Active Account by Default
                  </span>
                </div>
              ) : null}

              {/* Auto-Generated Temporary Password */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-gray-800">
                  <Lock size={13} className="text-blue-600" />
                  <span>Auto-Generated Temporary Password</span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 rounded-xl bg-white border border-gray-200 font-mono text-xs font-bold text-slate-900 select-all">
                    {addForm.password}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(addForm.password);
                        setCopiedTempPassword(true);
                        showToast('Temporary password copied to clipboard', 'success');
                        setTimeout(() => setCopiedTempPassword(false), 2000);
                      } catch {
                        showToast('Could not access clipboard; please copy manually', 'warning');
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedTempPassword ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedTempPassword ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCopiedTempPassword(false);
                      setAddForm({ ...addForm, password: generateStrongTempPassword() });
                    }}
                    title="Regenerate temporary password"
                    className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 shrink-0 transition-colors"
                  >
                    <RefreshCw size={13} />
                  </button>
                </div>
                <p className="text-[10px] text-gray-500 leading-relaxed">
                  Share this temporary password with the student. Initial attendance and IA default to 0, and account status defaults to Active.
                </p>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !selectedAddClass}
                  className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold transition-all shadow-xs disabled:opacity-50"
                >
                  {isActionLoading ? 'Creating...' : 'Create Student Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. View Student Profile Modal */}
      {viewingStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-3">
                <UserAvatar name={viewingStudent.name} size="lg" variant="amber" />
                <div>
                  <h3 className="text-base font-black text-gray-900">{viewingStudent.name}</h3>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    {viewingStudent.usn ? (
                      <span className="font-mono text-xs font-bold bg-gray-100 text-gray-800 px-2 py-0.5 rounded-md">
                        {viewingStudent.usn}
                      </span>
                    ) : (
                      <span className="font-mono text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md italic">
                        USN: Not Available
                      </span>
                    )}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      viewingStudent.status === 'active' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}>
                      {viewingStudent.status.toUpperCase()}
                    </span>
                    <span className="text-[10px] font-mono text-gray-500 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded">
                      ID: {viewingStudent.id.slice(0, 8)}...
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingStudent(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* Academic & Personal Overview */}
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Class Section</div>
                  <div className="font-bold text-gray-900 text-xs mt-0.5 truncate">
                    {viewingStudent.className === 'Unassigned' ? 'Not Enrolled' : viewingStudent.className}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Semester & Dept</div>
                  <div className="font-bold text-gray-900 text-xs mt-0.5">
                    {viewingStudent.semester > 0 ? `Sem ${viewingStudent.semester}` : 'Sem: Not Available'} • {viewingStudent.branch || 'Dept Not Assigned'}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Overall Attendance</div>
                  {viewingStudent.totalClassesHeld > 0 ? (
                    <div className={`font-black text-xs mt-0.5 ${viewingStudent.overallAttendance >= 75 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {viewingStudent.overallAttendance}%
                    </div>
                  ) : (
                    <div className="font-medium text-gray-400 text-xs mt-0.5 italic">Not Available</div>
                  )}
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">Avg. IA Marks</div>
                  {viewingStudent.totalIATestsTaken && viewingStudent.totalIATestsTaken > 0 ? (
                    <div className="font-black text-gray-900 text-xs mt-0.5">{viewingStudent.avgIA} / 30</div>
                  ) : (
                    <div className="font-medium text-gray-400 text-xs mt-0.5 italic">Not Available</div>
                  )}
                </div>
              </div>

              {/* Attendance Breakdown Bar */}
              {viewingStudent.totalClassesHeld > 0 ? (
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-gray-800">Attendance Compliance</span>
                    <span className={`font-black ${viewingStudent.overallAttendance >= 75 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {viewingStudent.overallAttendance}% ({viewingStudent.totalClassesAttended} / {viewingStudent.totalClassesHeld} sessions)
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${viewingStudent.overallAttendance >= 75 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      style={{ width: `${Math.min(100, viewingStudent.overallAttendance)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-gray-500">
                    VTU minimum threshold is 75.0%. {viewingStudent.overallAttendance >= 75 ? 'Student is eligible for examinations.' : 'Student is in the attendance deficit zone.'}
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-gray-800">Attendance Compliance</span>
                    <span className="font-medium text-gray-500 bg-gray-200/80 px-2 py-0.5 rounded text-[10px]">
                      Not Available
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    No attendance sessions have been conducted or recorded yet for this student.
                  </p>
                </div>
              )}

              {/* Contact Information */}
              <div className="p-4 rounded-2xl bg-white border border-gray-200 space-y-2">
                <h4 className="font-bold text-gray-900 text-xs mb-2">Account & Academic Records</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Mail size={14} className="text-gray-400" />
                    <div>
                      <span className="text-[10px] text-gray-400 block">Email Address</span>
                      <span className="font-medium text-gray-800">
                        {viewingStudent.email && viewingStudent.email.trim() ? viewingStudent.email : <span className="text-gray-400 italic">Not Available</span>}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone size={14} className="text-gray-400" />
                    <div>
                      <span className="text-[10px] text-gray-400 block">Mobile Phone</span>
                      <span className="font-medium text-gray-800">{viewingStudent.phone || 'Not Available'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Award size={14} className="text-gray-400" />
                    <div>
                      <span className="text-[10px] text-gray-400 block">Faculty Mentor</span>
                      <span className="font-medium text-gray-800">{viewingStudent.mentorName || 'Not Assigned'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <FolderTree size={14} className="text-gray-400" />
                    <div>
                      <span className="text-[10px] text-gray-400 block">Affiliated College</span>
                      <span className="font-medium text-gray-800">{viewingStudent.collegeName || 'Not Assigned'}</span>
                    </div>
                  </div>
                  {viewingStudent.section && (
                    <div className="flex items-center gap-2">
                      <BookOpen size={14} className="text-gray-400" />
                      <div>
                        <span className="text-[10px] text-gray-400 block">Registered Section</span>
                        <span className="font-medium text-gray-800">Section {viewingStudent.section}</span>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Users size={14} className="text-gray-400" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-gray-400 block">Supabase User ID</span>
                      <span className="font-mono text-[10px] text-gray-600 truncate block">{viewingStudent.id}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Guardian & Emergency Communications */}
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <h4 className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-amber-700" />
                    <span>Guardian & Emergency Communications</span>
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/60 text-amber-900 uppercase">
                    Preference: {viewingStudent.preferredContactMethod || 'In-App'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-500 block">Guardian Name & Relation</span>
                    <span className="font-bold text-gray-900">
                      {viewingStudent.guardianName || 'Not Set'} {viewingStudent.guardianRelation ? `(${viewingStudent.guardianRelation})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block">Guardian Phone</span>
                    <span className="font-mono text-gray-900 font-semibold">{viewingStudent.guardianPhone || 'Not Set'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block">Guardian Email</span>
                    <span className="text-gray-800">{viewingStudent.guardianEmail || 'Not Set'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-500 block">Shortage Alert Threshold</span>
                    <span className="font-semibold text-rose-700">Notify below {viewingStudent.guardianAlertThreshold ?? 75}% attendance</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    const stu = viewingStudent;
                    setViewingStudent(null);
                    handleOpenEdit(stu);
                  }}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs transition-colors flex items-center gap-1.5"
                >
                  <Edit2 size={13} />
                  <span>Edit Student Record</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewingStudent(null)}
                  className="px-5 py-2 rounded-xl bg-black text-white font-bold text-xs"
                >
                  Close Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Edit Student Record Modal */}
      {editingStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                  <Edit2 size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Edit Student Record</h3>
                  <p className="text-[10px] text-gray-400">Update academic details and student metadata</p>
                </div>
              </div>
              <button
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">USN *</label>
                  <input
                    type="text"
                    required
                    value={editForm.usn}
                    onChange={(e) => setEditForm({ ...editForm, usn: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Department / Branch</label>
                  <DepartmentSelectField
                    value={editForm.branch}
                    onChange={(val) => setEditForm({ ...editForm, branch: val })}
                    required
                    selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                    inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Semester</label>
                  <select
                    value={editForm.semester}
                    onChange={(e) => setEditForm({ ...editForm, semester: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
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
                  <label className="font-bold text-gray-700 block mb-1">Class Section</label>
                  <select
                    value={editForm.classId}
                    onChange={(e) => setEditForm({ ...editForm, classId: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Overall Attendance %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.overallAttendance}
                    onChange={(e) => setEditForm({ ...editForm, overallAttendance: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Avg. IA Score (Max 30)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={editForm.avgIA}
                    onChange={(e) => setEditForm({ ...editForm, avgIA: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Mentor Name</label>
                  <input
                    type="text"
                    value={editForm.mentorName}
                    onChange={(e) => setEditForm({ ...editForm, mentorName: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Account Activation Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'inactive' })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                >
                  <option value="active">Active (Full Access)</option>
                  <option value="inactive">Inactive (Suspended)</option>
                </select>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold transition-all shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Assign Class Modal */}
      {assigningClassStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                  <FolderTree size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Assign Classroom</h3>
                  <p className="text-[10px] text-gray-400">Move student to a new section</p>
                </div>
              </div>
              <button
                onClick={() => setAssigningClassStudent(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-black"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                <div className="text-[10px] font-bold text-gray-400 uppercase">Selected Student</div>
                <div className="text-sm font-black text-gray-900 mt-0.5">{assigningClassStudent.name}</div>
                <p className="text-[11px] text-gray-500 font-mono mt-0.5">
                  USN: {assigningClassStudent.usn} • Current Class: {assigningClassStudent.className}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Branch / Department *</label>
                  <DepartmentSelectField
                    value={assignBranch}
                    onChange={(val) => {
                      setAssignBranch(val);
                      const matching = filterClassroomsByBranchAndSemester(classes, val, assignSemester);
                      setTargetClassId(matching[0]?.id || 'unassigned');
                    }}
                    required
                    selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                    inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Semester *</label>
                  <select
                    value={assignSemester}
                    onChange={(e) => {
                      const nextSem = Number(e.target.value);
                      setAssignSemester(nextSem);
                      const matching = filterClassroomsByBranchAndSemester(classes, assignBranch, nextSem);
                      setTargetClassId(matching[0]?.id || 'unassigned');
                    }}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1.5">Select Class Section *</label>
                <select
                  value={targetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                >
                  <option value="unassigned">— Unassigned (Remove from classroom) —</option>
                  {filteredAssignClassrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.section ? `Section ${c.section} — ${c.name}` : c.name}
                    </option>
                  ))}
                </select>
                {filteredAssignClassrooms.length === 0 && (
                  <p className="text-[11px] text-amber-700 font-medium mt-1">
                    No active classroom found for {assignBranch} (Sem {assignSemester}).
                  </p>
                )}
                <p className="text-[11px] text-gray-400 mt-1">
                  Assigning a section updates the student&apos;s Branch, Semester, Class Section, and linked Class Teacher together.
                </p>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!isActionLoading) setAssigningClassStudent(null);
                  }}
                  disabled={isActionLoading}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAssignClass}
                  disabled={isActionLoading}
                  className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold transition-all shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isActionLoading && <RefreshCw size={12} className="animate-spin" />}
                  Confirm Reassignment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Status Toggle Confirmation Dialog */}
      {statusConfirmStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold mb-3 ${
              statusConfirmStudent.status === 'active' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              <AlertTriangle size={22} />
            </div>
            <h3 className="text-base font-black text-gray-900 mb-1">
              {statusConfirmStudent.status === 'active' ? 'Deactivate Student Account?' : 'Reactivate Student Account?'}
            </h3>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              Are you sure you want to {statusConfirmStudent.status === 'active' ? 'deactivate' : 'activate'} the account for{' '}
              <strong>{statusConfirmStudent.name}</strong> ({statusConfirmStudent.usn})?
              {statusConfirmStudent.status === 'active'
                ? ' This will suspend their portal access, preventing them from viewing marks and checking attendance.'
                : ' This will restore full portal access and permit the student to log in.'}
            </p>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  if (!isActionLoading) setStatusConfirmStudent(null);
                }}
                disabled={isActionLoading}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStatusToggle}
                disabled={isActionLoading}
                className={`px-4 py-2 rounded-xl font-bold text-white transition-all shadow-xs flex items-center gap-1.5 disabled:opacity-50 ${
                  statusConfirmStudent.status === 'active'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isActionLoading && <RefreshCw size={12} className="animate-spin" />}
                Yes, {statusConfirmStudent.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Remove Student Confirmation Dialog */}
      {removingStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold mb-3">
              <UserX size={22} />
            </div>
            <h3 className="text-base font-black text-gray-900 mb-1">
              Remove Student from Directory?
            </h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Are you sure you want to remove <strong>{removingStudent.name}</strong> ({removingStudent.usn})?
              {removingStudent.className !== 'Unassigned' && (
                <> This will unenroll them from <strong>{removingStudent.className}</strong>.</>
              )}{' '}
              Their account status will be set to inactive.
            </p>
            <div className="p-2.5 mb-4 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              <span className="font-bold block text-slate-800">Security & Integrity Notice:</span>
              As per institutional policy, auth credentials are kept secure and student records are preserved safely without destructive deletion.
            </div>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  if (!isActionLoading) setRemovingStudent(null);
                }}
                disabled={isActionLoading}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoval}
                disabled={isActionLoading}
                className="px-4 py-2 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 transition-all shadow-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                {isActionLoading && <RefreshCw size={12} className="animate-spin" />}
                Confirm Removal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Bulk Student Import Modal (CSV/Excel) */}
      {isBulkImportOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  <Upload size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Bulk Import Students (CSV / Excel)</h3>
                  <p className="text-[10px] text-gray-400">Quickly upload or paste multiple student enrollment records</p>
                </div>
              </div>
              <button
                onClick={() => setIsBulkImportOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Instructions and Format Guide */}
              <div className="p-3 bg-purple-50/60 rounded-2xl border border-purple-100 text-purple-950 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <FileText size={13} className="text-purple-700" /> Expected Column Order (Comma-separated):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const template = `usn,name,email,department,semester,section,phone,guardian_name,guardian_phone\n2JH22CS101,Aarav Patel,aarav@college.edu.in,CSE,5,A,+91 98765 11111,Mahesh Patel,+91 98450 11111\n2JH22CS102,Diya Rao,diya@college.edu.in,CSE,5,A,+91 98765 22222,Kavitha Rao,+91 98450 22222`;
                      handleParseBulkCSV(template);
                    }}
                    className="text-[10px] text-purple-700 font-bold hover:underline flex items-center gap-1"
                  >
                    <Download size={11} /> Load Sample Template
                  </button>
                </div>
                <code className="block bg-white/80 p-2 rounded-xl text-[10.5px] font-mono text-purple-900 overflow-x-auto">
                  usn, name, email, department, semester, section, phone, guardian_name, guardian_phone
                </code>
              </div>

              {/* Paste or Upload Area */}
              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Paste CSV Content or Drag File:
                </label>
                <textarea
                  rows={6}
                  value={bulkImportText}
                  onChange={(e) => handleParseBulkCSV(e.target.value)}
                  placeholder="2JH22CS101, Aarav Patel, aarav@college.edu.in, CSE, 5, A, +91 98765 11111, Mahesh Patel, +91 98450 11111&#10;2JH22CS102, Diya Rao, diya@college.edu.in, CSE, 5, A, +91 98765 22222, Kavitha Rao, +91 98450 22222"
                  className="w-full p-3 font-mono text-xs bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:bg-white resize-y"
                />
              </div>

              {/* File upload input button */}
              <div className="flex items-center gap-3">
                <label className="cursor-pointer px-3 py-1.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 font-bold text-xs flex items-center gap-1.5">
                  <Upload size={13} />
                  <span>Choose .CSV File</span>
                  <input
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (evt) => {
                          const text = evt.target?.result as string;
                          if (text) handleParseBulkCSV(text);
                        };
                        reader.readAsText(file);
                      }
                    }}
                  />
                </label>
                {bulkParsedRows.length > 0 && (
                  <span className="text-gray-500 font-medium">
                    Parsed <strong className="text-gray-900">{bulkParsedRows.length}</strong> rows (
                    <span className="text-emerald-700 font-bold">{bulkParsedRows.filter(r => r.isValid).length} valid</span>)
                  </span>
                )}
              </div>

              {/* Row Preview Table */}
              {bulkParsedRows.length > 0 && (
                <div className="border border-gray-200 rounded-2xl overflow-hidden max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-gray-100 text-gray-600 font-bold sticky top-0">
                      <tr>
                        <th className="py-2 px-3">USN</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Dept & Sem</th>
                        <th className="py-2 px-3">Guardian</th>
                        <th className="py-2 px-3 text-right">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {bulkParsedRows.map((r, idx) => (
                        <tr key={idx} className={r.isValid ? 'hover:bg-gray-50' : 'bg-rose-50/50'}>
                          <td className="py-2 px-3 font-mono font-bold text-gray-900">{r.usn || '-'}</td>
                          <td className="py-2 px-3">{r.name || '-'}</td>
                          <td className="py-2 px-3">{r.department} • Sem {r.semester} ({r.section})</td>
                          <td className="py-2 px-3">{r.guardianName ? `${r.guardianName} (${r.guardianPhone})` : 'None'}</td>
                          <td className="py-2 px-3 text-right">
                            {r.isValid ? (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                Ready
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                                Invalid
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {bulkImportErrors.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                  <span className="font-bold flex items-center gap-1"><AlertTriangle size={12} /> Warnings:</span>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {bulkImportErrors.slice(0, 3).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                    {bulkImportErrors.length > 3 && <li>...and {bulkImportErrors.length - 3} more</li>}
                  </ul>
                </div>
              )}

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkImportOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteBulkImport}
                  disabled={isBulkImporting || bulkParsedRows.filter(r => r.isValid).length === 0}
                  className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                >
                  {isBulkImporting && <RefreshCw size={13} className="animate-spin" />}
                  <span>Import {bulkParsedRows.filter(r => r.isValid).length} Valid Students</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
