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
  BookOpen
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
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
    isLoadingData
  } = useApp();

  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [attendanceFilter, setAttendanceFilter] = useState('all'); // all | safe | warning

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

  // Add Student Form
  const [addForm, setAddForm] = useState({
    name: '',
    usn: '',
    email: '',
    phone: '',
    branch: 'CSE',
    semester: 1,
    classId: classes[0]?.id || '',
    mentorName: '',
    overallAttendance: 0,
    avgIA: 0,
    status: 'active' as 'active' | 'inactive'
  });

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
    status: 'active' as 'active' | 'inactive'
  });

  // Assign Class Form
  const [targetClassId, setTargetClassId] = useState('');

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
    const branches = new Set<string>();
    departments.forEach((d) => {
      if (d.code) branches.add(d.code);
      if (d.name) branches.add(d.name);
    });
    classes.forEach((c) => {
      if (c.department) branches.add(c.department);
    });
    students.forEach((s) => {
      if (s.branch) branches.add(s.branch);
    });
    return Array.from(branches).filter(Boolean).sort();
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
    });
  }, [students, semesterFilter, branchFilter, classFilter, statusFilter, attendanceFilter, searchQuery, minAttendanceThreshold]);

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
    setAddForm({
      name: '',
      usn: '',
      email: '',
      phone: '',
      branch: 'CSE',
      semester: 1,
      classId: classes[0]?.id || '',
      mentorName: '',
      overallAttendance: 0,
      avgIA: 0,
      status: 'active'
    });
    setIsAddModalOpen(true);
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.name || !addForm.usn) {
      showToast('Please fill all required student details', 'error');
      return;
    }

    const exists = students.some(
      (s) => s.usn.toLowerCase() === addForm.usn.toLowerCase() ||
             (addForm.email && s.email && s.email.toLowerCase() === addForm.email.toLowerCase())
    );
    if (exists) {
      showToast(`Student with USN "${addForm.usn}" or email already exists`, 'error');
      return;
    }

    const selectedCls = classes.find((c) => c.id === addForm.classId) || classes[0];

    setIsActionLoading(true);
    try {
      await addStudent({
        usn: addForm.usn.toUpperCase(),
        name: addForm.name,
        email: addForm.email,
        phone: addForm.phone,
        collegeId: 'col-1',
        collegeName: 'RV College of Engineering',
        classId: selectedCls ? selectedCls.id : '',
        className: selectedCls ? selectedCls.name : 'Unassigned',
        semester: Number(addForm.semester) || 1,
        branch: addForm.branch,
        overallAttendance: 0,
        totalClassesAttended: 0,
        totalClassesHeld: 0,
        avgIA: 0,
        alertsCount: 0,
        status: addForm.status,
        mentorName: addForm.mentorName,
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'
      });

      setIsAddModalOpen(false);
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
      status: student.status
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
        status: editForm.status
      });

      setEditingStudent(null);
    } catch (err) {
      showToast('Failed to update student profile', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenAssignClass = (student: Student) => {
    setAssigningClassStudent(student);
    setTargetClassId(student.classId || 'unassigned');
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
            onClick={handleOpenAddModal}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <UserPlus size={15} />
            <span>Add Student Account</span>
          </button>
        </div>
      </div>

      {/* 2. Stat Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Total Enrolled</span>
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
              <GraduationCap size={15} />
            </div>
          </div>
          <div className="text-2xl font-black text-gray-900">{totalStudentsCount}</div>
          <p className="text-[11px] text-gray-500 mt-0.5">Students in directory</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Active Status</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={15} />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700">{activeStudentsCount}</div>
          <p className="text-[11px] text-emerald-600 font-medium mt-0.5">Active accounts</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Classes Covered</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <FolderTree size={15} />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-700">{classesCoveredCount}</div>
          <p className="text-[11px] text-blue-600 font-medium mt-0.5">Active class sections</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Avg. Attendance</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Award size={15} />
            </div>
          </div>
          <div className={`text-2xl font-black ${avgAttendanceAll !== null ? 'text-gray-900' : 'text-gray-400 text-lg'}`}>
            {avgAttendanceAll !== null ? `${avgAttendanceAll}%` : 'Not Available'}
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {avgAttendanceAll !== null ? 'Institute average' : 'No attendance data'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Below {minAttendanceThreshold}% (At Risk)</span>
            <div className={`p-2 rounded-xl ${atRiskCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-gray-100 text-gray-500'}`}>
              <AlertTriangle size={15} />
            </div>
          </div>
          <div className={`text-2xl font-black ${atRiskCount > 0 ? 'text-rose-600' : 'text-gray-900'}`}>
            {atRiskCount}
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5">Attendance critical</p>
        </div>
      </div>

      {/* 3. Search and Multi-Filter Controls */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Search bar */}
          <div className="lg:col-span-4 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search by student name, USN, email, or class..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-black/10 focus:bg-white transition-all"
            />
          </div>

          {/* Semester Filter */}
          <div className="lg:col-span-2">
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
            >
              <option value="all">All Semesters</option>
              <option value="unassigned">Semester: Not Available</option>
              {availableSemesters.length > 0 ? (
                availableSemesters.map((sem) => (
                  <option key={sem} value={sem.toString()}>
                    Semester {sem}
                  </option>
                ))
              ) : (
                [1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem.toString()}>
                    Semester {sem}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Department / Branch */}
          <div className="lg:col-span-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
            >
              <option value="all">All Branches</option>
              {availableBranches.length > 0 ? (
                availableBranches.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))
              ) : (
                ['CSE', 'ISE', 'ECE', 'AIML'].map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))
              )}
            </select>
          </div>

          {/* Class Section */}
          <div className="lg:col-span-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
            >
              <option value="all">All Class Sections ({classes.length})</option>
              <option value="unassigned">Unassigned / Not Enrolled</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.department ? `(${c.department})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Attendance Health / Status */}
          <div className="lg:col-span-2">
            <select
              value={attendanceFilter}
              onChange={(e) => setAttendanceFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
            >
              <option value="all">All Attendance</option>
              <option value="safe">Safe (≥ 75%)</option>
              <option value="warning">At Risk (&lt; 75%)</option>
              <option value="unrecorded">Not Available (0 sessions)</option>
            </select>
          </div>
        </div>

        {/* Active Filters Summary & Reset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
          <div className="text-gray-500 font-medium">
            Showing <strong className="text-gray-900">{filteredStudents.length}</strong> of {totalStudentsCount} registered students
          </div>

          {(searchQuery || semesterFilter !== 'all' || branchFilter !== 'all' || classFilter !== 'all' || statusFilter !== 'all' || attendanceFilter !== 'all') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSemesterFilter('all');
                setBranchFilter('all');
                setClassFilter('all');
                setStatusFilter('all');
                setAttendanceFilter('all');
              }}
              className="text-xs font-bold text-gray-600 hover:text-black flex items-center gap-1.5 self-start sm:self-auto"
            >
              <RefreshCw size={12} />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>
      </div>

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
            const isSafeAttendance = student.overallAttendance >= minAttendanceThreshold;

            return (
              <div key={student.id} className="p-3.5 space-y-3 bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0">
                      {student.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 truncate">
                      <p className="font-bold text-xs text-gray-900 truncate" onClick={() => setViewingStudent(student)}>
                        {student.name}
                      </p>
                      {student.usn ? (
                        <p className="font-mono text-[10.5px] text-gray-600 font-semibold">{student.usn}</p>
                      ) : (
                        <p className="font-mono text-[10px] text-amber-700 italic font-medium">USN: Not Available</p>
                      )}
                      <p className="text-[10px] text-gray-400 truncate">
                        {student.email && student.email.trim() ? student.email : <span className="italic">Email Not Available</span>}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setStatusConfirmStudent(student)}
                    title="Click to toggle status"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      student.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${student.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    <span className="capitalize">{student.status}</span>
                  </button>
                </div>

                <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500">Enrolled Class:</span>
                    <span className="font-semibold text-gray-800 truncate max-w-[190px]">
                      {student.className === 'Unassigned' ? (
                        <span className="text-gray-400 italic">Not Enrolled</span>
                      ) : (
                        student.className
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500">Semester & Dept:</span>
                    <span className="font-medium text-gray-700 truncate max-w-[190px]">
                      {student.semester > 0 ? `Sem ${student.semester}` : 'Sem: Not Available'} • {student.branch || 'Not Assigned'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500">Attendance:</span>
                    {student.totalClassesHeld > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.2 rounded-full text-[10px] font-bold ${
                          isSafeAttendance
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {!isSafeAttendance && <AlertCircle size={10} />}
                        {student.overallAttendance}% ({student.totalClassesAttended}/{student.totalClassesHeld})
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500">
                        Not Available
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500">Avg. IA Score:</span>
                    {student.totalIATestsTaken && student.totalIATestsTaken > 0 ? (
                      <span className="font-bold text-gray-900">{student.avgIA} / 30</span>
                    ) : (
                      <span className="text-gray-400 font-medium italic">Not Available</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-0.5">
                  <button
                    onClick={() => setViewingStudent(student)}
                    className="flex-1 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold text-center flex items-center justify-center gap-1"
                  >
                    <Eye size={13} /> Profile
                  </button>
                  <button
                    onClick={() => handleOpenAssignClass(student)}
                    className="flex-1 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold text-center"
                  >
                    Assign Class
                  </button>
                  <button
                    onClick={() => handleOpenEdit(student)}
                    className="p-1.5 rounded-lg text-gray-600 hover:text-black hover:bg-gray-100"
                    title="Edit Record"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={() => setRemovingStudent(student)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50"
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
                <th className="py-3 px-4">Overall Attendance</th>
                <th className="py-3 px-4">Avg. IA Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStudents.map((student) => {
                const isSafeAttendance = student.totalClassesHeld > 0 && student.overallAttendance >= minAttendanceThreshold;

                return (
                  <tr key={student.id} className="hover:bg-gray-50/60 transition-colors">
                    {/* Name & Contact */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0">
                          {student.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate hover:text-blue-600 cursor-pointer" onClick={() => setViewingStudent(student)}>
                            {student.name}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-gray-500 truncate mt-0.5">
                            <span>{student.email && student.email.trim() ? student.email : <span className="text-gray-400 italic">Email Not Available</span>}</span>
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
                      <p className="font-semibold text-gray-800">
                        {student.className === 'Unassigned' ? (
                          <span className="text-gray-400 italic">Not Enrolled</span>
                        ) : (
                          student.className
                        )}
                      </p>
                      <p className="text-[10px] text-gray-500">
                        {student.branch || 'Dept Not Assigned'} • {student.semester > 0 ? `Semester ${student.semester}` : 'Semester: Not Available'}
                      </p>
                    </td>

                    {/* Attendance % */}
                    <td className="py-3.5 px-4">
                      {student.totalClassesHeld > 0 ? (
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isSafeAttendance
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {!isSafeAttendance && <AlertCircle size={10} />}
                            {student.overallAttendance}%
                          </span>
                          <span className="text-[10px] text-gray-400">
                            ({student.totalClassesAttended}/{student.totalClassesHeld})
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500 border border-gray-200">
                            Not Available
                          </span>
                          <span className="text-[10px] text-gray-400">(0 sessions)</span>
                        </div>
                      )}
                    </td>

                    {/* Avg IA Score */}
                    <td className="py-3.5 px-4">
                      {student.totalIATestsTaken && student.totalIATestsTaken > 0 ? (
                        <span className="font-bold text-gray-900">{student.avgIA} / 30</span>
                      ) : (
                        <span className="text-gray-400 font-medium italic">Not Available</span>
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
                          className="px-2 py-1 rounded-lg bg-gray-100 hover:bg-blue-100 hover:text-blue-800 text-gray-700 text-[11px] font-bold transition-colors"
                          title="Assign to another class"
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
                    placeholder="e.g. 1RV22CS095"
                    value={addForm.usn}
                    onChange={(e) => setAddForm({ ...addForm, usn: e.target.value })}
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
                    placeholder="e.g. ramesh.cs22@rvce.edu.in"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+91 98765 00000"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Branch / Dept *</label>
                  <select
                    value={addForm.branch}
                    onChange={(e) => setAddForm({ ...addForm, branch: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    <option value="CSE">CSE</option>
                    <option value="ISE">ISE</option>
                    <option value="ECE">ECE</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">Semester *</label>
                  <select
                    value={addForm.semester}
                    onChange={(e) => setAddForm({ ...addForm, semester: Number(e.target.value) })}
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
                    value={addForm.classId}
                    onChange={(e) => setAddForm({ ...addForm, classId: e.target.value })}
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
                  <label className="font-bold text-gray-700 block mb-1">Initial Attendance %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={addForm.overallAttendance}
                    onChange={(e) => setAddForm({ ...addForm, overallAttendance: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Initial Avg IA (Max 30)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={addForm.avgIA}
                    onChange={(e) => setAddForm({ ...addForm, avgIA: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Assigned Mentor</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. K. Srinivas"
                    value={addForm.mentorName}
                    onChange={(e) => setAddForm({ ...addForm, mentorName: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Account Activation Status</label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700">
                    <input
                      type="radio"
                      name="status"
                      checked={addForm.status === 'active'}
                      onChange={() => setAddForm({ ...addForm, status: 'active' })}
                      className="text-black focus:ring-black"
                    />
                    <span>Active (Permit Portal Access)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700">
                    <input
                      type="radio"
                      name="status"
                      checked={addForm.status === 'inactive'}
                      onChange={() => setAddForm({ ...addForm, status: 'inactive' })}
                      className="text-black focus:ring-black"
                    />
                    <span>Inactive (Suspended)</span>
                  </label>
                </div>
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
                  className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold transition-all shadow-xs"
                >
                  Create Student Account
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
                <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-sm">
                  {viewingStudent.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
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
                  <select
                    value={editForm.branch}
                    onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    <option value="CSE">CSE</option>
                    <option value="ISE">ISE</option>
                    <option value="ECE">ECE</option>
                  </select>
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

              <div>
                <label className="font-bold text-gray-700 block mb-1.5">Select New Class Section *</label>
                <select
                  value={targetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                >
                  <option value="unassigned">— Unassigned (Remove from classroom) —</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.department} - Sem {c.semester})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Reallocating the student will update their attendance and IA evaluation tracking to the appointed Class Teacher of that section.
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
    </div>
  );
};
