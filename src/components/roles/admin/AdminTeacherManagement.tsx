import React, { useState, useMemo } from 'react';
import {
  Users,
  UserCheck,
  BookOpen,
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
  Shield,
  ArrowRight,
  UserPlus,
  Trash2,
  FolderTree,
  Upload,
  Download,
  FileText,
  Award,
  Lock,
  Copy
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { FilterToolbar } from '../../ui/FilterToolbar';
import { UserAvatar } from '../../ui/UserAvatar';
import { DepartmentSelectField } from '../../common/DepartmentSelectField';
import {
  DEPARTMENTS,
  doesDepartmentMatch,
  getDepartmentFilterOptions,
  getDepartmentShortCode,
  isValidUsn,
} from '../../../constants/departments';
import { UserAccount, SubjectTeacher, ClassTeacher, UserRole } from '../../../types/academic';
import { isSupabaseConfigured } from '../../../lib/supabase';
import { generateStrongTempPassword, validateStrongPassword } from '../../../lib/supabase/auth';

function getDepartmentPrefix(department: string): string {
  const match = (department || '').match(/\(([^)]+)\)/);
  if (match && match[1]) {
    const cleaned = match[1].replace(/[^0-9A-Za-z]/g, '').toUpperCase();
    if (cleaned) return cleaned.slice(0, 6);
  }
  const letters = (department || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 4);
  return letters || 'FAC';
}

function suggestEmployeeId(
  department: string,
  existingTeachers: { identifier: string; department: string }[]
): string {
  const prefix = getDepartmentPrefix(department);
  const usedIds = new Set(existingTeachers.map((t) => (t.identifier || '').toUpperCase()));
  let seq = existingTeachers.filter((t) => doesDepartmentMatch(t.department, department)).length + 1;
  while (usedIds.has(`${prefix}${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

interface UnifiedTeacher {
  id: string; // userAccount id or teacher id
  userAccountId?: string;
  name: string;
  email: string;
  identifier: string;
  phone: string;
  department: string;
  role: 'teacher' | 'class_teacher';
  status: 'active' | 'inactive';
  assignedClass?: string;
  assignedClassId?: string;
  assignedSubjects?: { code: string; name: string; classId?: string; className?: string }[];
  lastLogin?: string;
  createdAt?: string;
}

export const AdminTeacherManagement: React.FC = () => {
  const {
    userAccounts,
    subjectTeachers,
    classTeachers,
    classes,
    departments,
    subjects,
    allSubjectAllocations,
    adminAssignSubjectTeacher,
    adminRemoveSubjectTeacher,
    addUserAccount,
    updateUserAccount,
    toggleUserStatus,
    changeUserRole,
    addSubjectTeacher,
    addClassTeacher,
    assignClassTeacherToClass,
    removeClassTeacherAssignment,
    showToast,
    addAuditLog,
    bulkImportFaculty,
  } = useApp();

  // Local state for tabs, search, and filters
  const [activeTab, setActiveTab] = useState<'all' | 'subject' | 'class'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'dept_asc' | 'status'>('name_asc');

  // Bulk Import State
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [bulkImportText, setBulkImportText] = useState('');
  const [bulkParsedRows, setBulkParsedRows] = useState<any[]>([]);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [isBulkImporting, setIsBulkImporting] = useState(false);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<UnifiedTeacher | null>(null);
  const [roleChangeTeacher, setRoleChangeTeacher] = useState<UnifiedTeacher | null>(null);
  const [statusConfirmTeacher, setStatusConfirmTeacher] = useState<UnifiedTeacher | null>(null);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [isIdentifierEdited, setIsIdentifierEdited] = useState(false);
  const [copiedTempPassword, setCopiedTempPassword] = useState(false);

  // Add Teacher Form
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    identifier: '',
    department: 'Computer Science & Engineering (CSE)',
    role: 'teacher' as 'teacher' | 'class_teacher',
    assignedClassId: '',
    selectedSubjectIds: [] as string[],
    password: '',
  });

  // Edit Teacher Form
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    identifier: '',
    phone: '',
    department: '',
    status: 'active' as 'active' | 'inactive',
    assignedClassId: '',
    subjectCode: ''
  });

  // Role Change Form
  const [newRoleSelection, setNewRoleSelection] = useState<'teacher' | 'class_teacher'>('teacher');
  const [roleAssignedClassId, setRoleAssignedClassId] = useState('');
  const [roleSelectedSubjectIds, setRoleSelectedSubjectIds] = useState<string[]>([]);
  const [isRoleSaving, setIsRoleSaving] = useState(false);

  // Combine userAccounts (teachers) with subjectTeachers & classTeachers details
  const allTeachers: UnifiedTeacher[] = useMemo(() => {
    const list: UnifiedTeacher[] = [];
    const processedIds = new Set<string>();

    const dedupeAllotments = (
      items: { code: string; name: string; classId?: string; className?: string }[]
    ) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = `${(item.code || '').trim().toUpperCase()}::${item.classId || item.className || ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    // 1. Process from userAccounts where role === 'teacher' or 'class_teacher'
    userAccounts
      .filter((u) => u.role === 'teacher' || u.role === 'class_teacher')
      .forEach((u) => {
        processedIds.add(u.id);
        const ct = classTeachers.find((c) => c.id === u.id || (u.email && c.email && c.email.toLowerCase() === u.email.toLowerCase()));
        const st = subjectTeachers.find((s) => s.id === u.id || (u.email && s.email && s.email.toLowerCase() === u.email.toLowerCase()));
        const allocatedSubjects = dedupeAllotments(
          allSubjectAllocations
            .filter(
              (a) =>
                a.status === 'accepted' &&
                (a.teacherId === u.id || (ct && a.teacherId === ct.id) || (st && a.teacherId === st.id))
            )
            .map((a) => ({
              code: a.subjectCode,
              name: a.subjectName,
              classId: a.classroomId,
              className: a.classroomName,
            }))
        );
        const combinedSubjects = allocatedSubjects;

        list.push({
          id: u.id,
          userAccountId: u.id,
          name: u.name,
          email: u.email || '—',
          identifier: u.identifier,
          phone: u.phone || ct?.phone || st?.phone || '—',
          department: u.department || ct?.department || st?.department || 'Department Unassigned',
          role: u.role as 'teacher' | 'class_teacher',
          status: u.status,
          assignedClass: u.assignedClass || ct?.assignedClass || 'Unassigned',
          assignedClassId: u.assignedClassId || ct?.assignedClassId,
          assignedSubjects: combinedSubjects,
          lastLogin: u.lastLogin,
          createdAt: u.createdAt,
        });
      });

    // 2. Only in Offline Demo Mode, include any demo teachers not in userAccounts
    if (!isSupabaseConfigured) {
      classTeachers.forEach((ct) => {
        if (!processedIds.has(ct.id)) {
          processedIds.add(ct.id);
          const ctAllocated = dedupeAllotments(
            allSubjectAllocations
              .filter((a) => a.teacherId === ct.id && a.status === 'accepted')
              .map((a) => ({
                code: a.subjectCode,
                name: a.subjectName,
                classId: a.classroomId,
                className: a.classroomName,
              }))
          );
          list.push({
            id: ct.id,
            name: ct.name,
            email: ct.email,
            identifier: `EMP-CT-${ct.id.slice(-3)}`,
            phone: ct.phone,
            department: ct.department,
            role: 'class_teacher',
            status: ct.status,
            assignedClass: ct.assignedClass,
            assignedClassId: ct.assignedClassId,
            assignedSubjects: ctAllocated,
          });
        }
      });

      subjectTeachers.forEach((st) => {
        if (!processedIds.has(st.id)) {
          processedIds.add(st.id);
          const stAllocated = dedupeAllotments(
            allSubjectAllocations
              .filter((a) => a.teacherId === st.id && a.status === 'accepted')
              .map((a) => ({
                code: a.subjectCode,
                name: a.subjectName,
                classId: a.classroomId,
                className: a.classroomName,
              }))
          );
          list.push({
            id: st.id,
            name: st.name,
            email: st.email,
            identifier: `EMP-T-${st.id.slice(-3)}`,
            phone: st.phone,
            department: st.department,
            role: 'teacher',
            status: st.status,
            assignedSubjects: stAllocated,
          });
        }
      });
    }

    return list;
  }, [userAccounts, classTeachers, subjectTeachers, allSubjectAllocations]);

  const unassignedClasses = useMemo(
    () => classes.filter((c) => !c.classTeacherId),
    [classes]
  );

  const handleParseBulkCSV = (text: string) => {
    setBulkImportText(text);
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      setBulkParsedRows([]);
      setBulkErrors([]);
      return;
    }
    const rows: any[] = [];
    const errors: string[] = [];
    const startIndex = lines[0].toLowerCase().includes('email') || lines[0].toLowerCase().includes('name') ? 1 : 0;

    for (let i = startIndex; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim().replace(/^["']|["']$/g, ''));
      if (parts.length < 2) continue;
      const [name, email, identifier, department, role, phone] = parts;
      const isValidName = Boolean(name && name.length >= 2);
      const isValidEmail = Boolean(email && email.includes('@'));
      if (!isValidName || !isValidEmail) {
        errors.push(`Row ${i + 1}: Missing name or valid email (${lines[i]})`);
      }
      rows.push({
        name: name || '',
        email: email || '',
        identifier: identifier || '',
        department: department || 'Computer Science & Engineering',
        role: role?.toLowerCase().includes('class') ? 'class_teacher' : 'teacher',
        phone: phone || '+91 98450 00000',
        isValid: Boolean(isValidName && isValidEmail),
      });
    }
    setBulkParsedRows(rows);
    setBulkErrors(errors);
  };

  const handleExecuteBulkImport = async () => {
    const validRows = bulkParsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      showToast('No valid rows found to import', 'error');
      return;
    }
    setIsBulkImporting(true);
    try {
      const res = await bulkImportFaculty(validRows);
      if (res.imported > 0) {
        setIsBulkImportOpen(false);
        setBulkImportText('');
        setBulkParsedRows([]);
      }
    } finally {
      setIsBulkImporting(false);
    }
  };

  // Filtered teachers
  const filteredTeachers = useMemo(() => {
    return allTeachers.filter((t) => {
      // Tab filter
      if (activeTab === 'subject' && t.role !== 'teacher' && !(t.assignedSubjects && t.assignedSubjects.length > 0)) return false;
      if (activeTab === 'class' && t.role !== 'class_teacher') return false;

      // Department filter
      if (deptFilter !== 'all') {
        if (deptFilter === 'Others') {
          const isPreset = DEPARTMENTS.some(
            (d) => d !== 'Others' && doesDepartmentMatch(t.department, d)
          );
          if (isPreset) return false;
        } else if (!doesDepartmentMatch(t.department, deptFilter)) {
          return false;
        }
      }

      // Status filter
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = t.name.toLowerCase().includes(query);
        const matchesEmail = t.email.toLowerCase().includes(query);
        const matchesId = t.identifier.toLowerCase().includes(query);
        const matchesDept = t.department.toLowerCase().includes(query);
        const matchesClass = t.assignedClass?.toLowerCase().includes(query);
        const matchesSubject = t.assignedSubjects?.some((s) =>
          s.name.toLowerCase().includes(query) || s.code.toLowerCase().includes(query)
        );
        if (!matchesName && !matchesEmail && !matchesId && !matchesDept && !matchesClass && !matchesSubject) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (sortBy === 'dept_asc') return (a.department || '').localeCompare(b.department || '') || a.name.localeCompare(b.name);
      if (sortBy === 'status') return a.status.localeCompare(b.status) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
  }, [allTeachers, activeTab, deptFilter, statusFilter, searchQuery, sortBy]);

  // Summary counts
  const totalCount = allTeachers.length;
  const subjectCount = allTeachers.filter(
    (t) => t.role === 'teacher' || (t.assignedSubjects && t.assignedSubjects.length > 0)
  ).length;
  const classTeacherCount = allTeachers.filter((t) => t.role === 'class_teacher').length;
  const activeCount = allTeachers.filter((t) => t.status === 'active').length;
  const inactiveCount = allTeachers.filter((t) => t.status === 'inactive').length;

  // Handlers
  const handleOpenAddModal = () => {
    const defaultDept = 'Computer Science & Engineering (CSE)';
    setIsIdentifierEdited(false);
    setCopiedTempPassword(false);
    setAddForm({
      name: '',
      email: '',
      identifier: suggestEmployeeId(defaultDept, allTeachers),
      department: defaultDept,
      role: 'teacher',
      assignedClassId: '',
      selectedSubjectIds: [],
      password: generateStrongTempPassword(),
    });
    setIsAddModalOpen(true);
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = addForm.name.trim();
    const trimmedEmail = addForm.email.trim();
    const trimmedIdentifier = addForm.identifier.trim().toUpperCase();
    const trimmedDepartment = addForm.department.trim();

    if (!trimmedName || !trimmedEmail || !trimmedIdentifier || !trimmedDepartment) {
      showToast('Please fill all required fields', 'error');
      return;
    }

    if (!isValidUsn(trimmedIdentifier)) {
      showToast('Employee ID must be 3–25 uppercase alphanumeric characters (no spaces or symbols, e.g. CSE002)', 'error');
      return;
    }

    const exists = allTeachers.some(
      (t) =>
        t.email.toLowerCase() === trimmedEmail.toLowerCase() ||
        t.identifier.toUpperCase() === trimmedIdentifier
    );
    if (exists) {
      showToast('Teacher with email or employee ID already exists', 'error');
      return;
    }

    const pwError = validateStrongPassword(addForm.password);
    if (pwError) {
      showToast(pwError, 'error');
      return;
    }

    setIsProvisioning(true);
    try {
      const assignedCls = unassignedClasses.find((c) => c.id === addForm.assignedClassId);
      let ok = false;

      if (addForm.role === 'class_teacher') {
        const result = await addClassTeacher({
          name: trimmedName,
          email: trimmedEmail,
          phone: '',
          identifier: trimmedIdentifier,
          collegeId: 'col-1',
          collegeName: 'Jain College of Engineering and Technology, Hubli',
          department: trimmedDepartment,
          assignedClass: assignedCls ? assignedCls.name : 'Unassigned',
          assignedClassId: assignedCls ? assignedCls.id : '',
          totalStudents: assignedCls ? assignedCls.totalStudents : 0,
          status: 'active',
          password: addForm.password,
          subjectIds: addForm.selectedSubjectIds,
        });
        ok = result === true;
        if (ok && assignedCls && !isSupabaseConfigured) {
          assignClassTeacherToClass(`ct-${Date.now()}`, assignedCls.id);
        }
      } else {
        const selectedSubs = subjects.filter((s) => addForm.selectedSubjectIds.includes(s.id));
        const result = await addSubjectTeacher({
          name: trimmedName,
          email: trimmedEmail,
          phone: '',
          identifier: trimmedIdentifier,
          collegeId: 'col-1',
          collegeName: 'Jain College of Engineering and Technology, Hubli',
          department: trimmedDepartment,
          status: 'active',
          password: addForm.password,
          assignedSubjects: selectedSubs.map((s) => ({
            code: s.code,
            name: s.name,
            classId: 'cls-1',
            className: '5th Sem CSE-A'
          })),
        });
        ok = result === true;
      }

      if (ok) {
        setIsAddModalOpen(false);
        setCopiedTempPassword(false);
        setIsIdentifierEdited(false);
      }
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleOpenEdit = (teacher: UnifiedTeacher) => {
    setEditingTeacher(teacher);
    setEditForm({
      name: teacher.name,
      email: teacher.email,
      identifier: teacher.identifier,
      phone: teacher.phone,
      department: teacher.department,
      status: teacher.status,
      assignedClassId: teacher.assignedClassId || '',
      subjectCode: teacher.assignedSubjects?.[0]?.code || '21CS52'
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher) return;

    // Update corresponding userAccount if found
    if (editingTeacher.userAccountId) {
      const matchedUser = userAccounts.find((u) => u.id === editingTeacher.userAccountId);
      if (matchedUser) {
        const assignedCls = classes.find((c) => c.id === editForm.assignedClassId);
        updateUserAccount({
          ...matchedUser,
          name: editForm.name,
          email: editForm.email,
          identifier: editForm.identifier,
          phone: editForm.phone,
          department: editForm.department,
          status: editForm.status,
          assignedClass: assignedCls?.name,
          assignedClassId: editForm.assignedClassId
        });
      }
    }

    // If Class Teacher, update classroom assignment if changed
    if (editingTeacher.role === 'class_teacher' && editForm.assignedClassId) {
      assignClassTeacherToClass(editingTeacher.id, editForm.assignedClassId);
    }

    addAuditLog('Teacher Profile Updated', `${editForm.name} (${editForm.identifier})`, `Admin updated teacher details and assignment.`, 'info');
    showToast(`Updated profile for ${editForm.name}`, 'success');
    setEditingTeacher(null);
  };

  const handleOpenRoleChange = (teacher: UnifiedTeacher, preferredClassId?: string) => {
    setRoleChangeTeacher(teacher);
    setNewRoleSelection(teacher.role);
    const teacherAllocs = allSubjectAllocations.filter(
      (a) => a.teacherId === teacher.id || (teacher.userAccountId && a.teacherId === teacher.userAccountId)
    );
    const initialClassId = preferredClassId || teacher.assignedClassId || teacherAllocs[0]?.classroomId || '';
    setRoleAssignedClassId(initialClassId);
    const scopedAllocs = initialClassId
      ? teacherAllocs.filter((a) => a.classroomId === initialClassId)
      : teacherAllocs;
    const existingSubIds = Array.from(
      new Set([
        ...scopedAllocs.map((a) => a.subjectId),
        ...subjects
          .filter((s) =>
            teacher.assignedSubjects?.some(
              (as) =>
                as.code.toUpperCase() === s.code.toUpperCase() &&
                (!initialClassId || !as.classId || as.classId === initialClassId)
            )
          )
          .map((s) => s.id),
      ])
    );
    setRoleSelectedSubjectIds(existingSubIds);
  };

  const handleConfirmRoleChange = async () => {
    if (!roleChangeTeacher) return;

    const teacherUuid = roleChangeTeacher.userAccountId || roleChangeTeacher.id;
    const teacherAllocs = allSubjectAllocations.filter(
      (a) => a.teacherId === roleChangeTeacher.id || (roleChangeTeacher.userAccountId && a.teacherId === roleChangeTeacher.userAccountId)
    );
    const targetClassroomId =
      roleAssignedClassId || roleChangeTeacher.assignedClassId || teacherAllocs[0]?.classroomId || classes[0]?.id || '';

    if (roleSelectedSubjectIds.length > 0 && !targetClassroomId) {
      showToast('Please select or create a classroom before assigning subjects.', 'error');
      return;
    }

    setIsRoleSaving(true);
    try {
      if (roleChangeTeacher.userAccountId && newRoleSelection !== roleChangeTeacher.role) {
        await changeUserRole(roleChangeTeacher.userAccountId, newRoleSelection);
      }

      if (newRoleSelection === 'class_teacher') {
        if (roleAssignedClassId && roleAssignedClassId !== roleChangeTeacher.assignedClassId) {
          await assignClassTeacherToClass(teacherUuid, roleAssignedClassId);
        } else if (!roleAssignedClassId && roleChangeTeacher.assignedClassId) {
          await removeClassTeacherAssignment(teacherUuid, roleChangeTeacher.assignedClassId);
        }
      } else if (roleChangeTeacher.assignedClassId) {
        await removeClassTeacherAssignment(teacherUuid, roleChangeTeacher.assignedClassId);
      }

      let hasAssignmentError = false;
      if (targetClassroomId) {
        const existingAllocForTeacher = teacherAllocs.filter(
          (a) => a.classroomId === targetClassroomId
        );
        const existingIds = new Set(existingAllocForTeacher.map((a) => a.subjectId));
        const selectedSet = new Set(roleSelectedSubjectIds);

        for (const alloc of existingAllocForTeacher) {
          if (!selectedSet.has(alloc.subjectId)) {
            const remRes = await adminRemoveSubjectTeacher(targetClassroomId, alloc.subjectId, teacherUuid);
            if (!remRes.success) {
              hasAssignmentError = true;
            }
          }
        }
        for (const subId of roleSelectedSubjectIds) {
          if (!existingIds.has(subId)) {
            const assignRes = await adminAssignSubjectTeacher(targetClassroomId, subId, teacherUuid);
            if (!assignRes.success) {
              hasAssignmentError = true;
            }
          }
        }
      }

      if (hasAssignmentError) {
        return;
      }

      addAuditLog(
        'Faculty Role Reassigned',
        `${roleChangeTeacher.name}`,
        `Updated role (${newRoleSelection === 'class_teacher' ? 'Class Teacher' : 'Subject Teacher'}) and assignments.`,
        'success'
      );
      showToast(
        `${roleChangeTeacher.name} role & assignments updated`,
        'success'
      );
      setRoleChangeTeacher(null);
    } finally {
      setIsRoleSaving(false);
    }
  };

  const handleConfirmStatusToggle = () => {
    if (!statusConfirmTeacher) return;

    if (statusConfirmTeacher.userAccountId) {
      toggleUserStatus(statusConfirmTeacher.userAccountId);
    } else {
      // Direct toggle
      const newStatus = statusConfirmTeacher.status === 'active' ? 'inactive' : 'active';
      showToast(`${statusConfirmTeacher.name} status updated to ${newStatus.toUpperCase()}`, 'info');
      addAuditLog(
        newStatus === 'active' ? 'Account Activated' : 'Account Deactivated',
        statusConfirmTeacher.name,
        `Admin switched status to ${newStatus}.`
      );
    }
    setStatusConfirmTeacher(null);
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Teacher Management</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
              Admin Console
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => {
              setBulkImportText('');
              setBulkParsedRows([]);
              setBulkErrors([]);
              setIsBulkImportOpen(true);
            }}
            className="border border-gray-300 hover:bg-gray-50 text-gray-800 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all"
          >
            <Upload size={14} />
            <span>Bulk Import Faculty</span>
          </button>
          <button
            onClick={handleOpenAddModal}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <UserPlus size={15} />
            <span>Add Teacher Account</span>
          </button>
        </div>
      </div>

      {/* 2. Tab Navigation & Unified Filter Toolbar */}
      <FilterToolbar
        tabs={[
          { key: 'all', label: 'All Teachers', count: totalCount, icon: <Users size={13} /> },
          { key: 'subject', label: 'Subject Teachers', count: subjectCount, icon: <BookOpen size={13} /> },
          { key: 'class', label: 'Class Teachers', count: classTeacherCount, icon: <UserCheck size={13} /> },
        ]}
        activeTab={activeTab}
        onTabChange={(k) => setActiveTab(k as 'all' | 'subject' | 'class')}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search faculty by name, email, employee ID, or subject..."
        inlineSearchOnDesktop
        filters={[
          {
            key: 'department',
            label: 'Department',
            value: deptFilter,
            onChange: setDeptFilter,
            options: [
              { value: 'all', label: 'All Departments' },
              ...getDepartmentFilterOptions(allTeachers.map((t) => t.department)).map((deptName) => ({
                value: deptName,
                label: deptName,
              })),
              { value: 'Others', label: 'Others' },
            ],
          },
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active Accounts' },
              { value: 'inactive', label: 'Inactive / Suspended' },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearchQuery('');
          setDeptFilter('all');
          setStatusFilter('all');
        }}
        sortOptions={[
          { value: 'name_asc', label: 'Name (A–Z)' },
          { value: 'name_desc', label: 'Name (Z–A)' },
          { value: 'dept_asc', label: 'Department (A–Z)' },
          { value: 'status', label: 'Status (Active First)' },
        ]}
        sortValue={sortBy}
        onSortChange={(val) => setSortBy(val as typeof sortBy)}
        rightSlot={
          <span className="hidden lg:inline text-xs text-gray-500 font-medium whitespace-nowrap">
            <strong className="text-gray-900">{filteredTeachers.length}</strong> of {totalCount}
          </span>
        }
      />

      {/* 3. Teachers Directory Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {filteredTeachers.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto mb-3">
              <Users size={24} />
            </div>
            <h4 className="text-sm font-bold text-gray-900">No teachers found</h4>
            <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
              No faculty member matches your current search or filter parameters. Try clearing filters or creating a new teacher account.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setDeptFilter('all');
                setStatusFilter('all');
                setActiveTab('all');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Teacher Cards */}
            <div className="md:hidden divide-y divide-gray-100">
          {filteredTeachers.map((teacher) => {
            const isClassTeacher = teacher.role === 'class_teacher';

            return (
              <div key={teacher.id} className="p-3.5 space-y-3 bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <UserAvatar name={teacher.name} size="md" variant={isClassTeacher ? 'blue' : 'emerald'} />
                    <div className="min-w-0 truncate">
                      <p className="font-bold text-xs text-gray-900 truncate">{teacher.name}</p>
                      <p className="text-[10px] text-gray-400 font-mono truncate">{teacher.identifier}</p>
                      <p className="text-[10px] text-gray-500 truncate">{teacher.email}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setStatusConfirmTeacher(teacher)}
                    title="Click to toggle status"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      teacher.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${teacher.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    <span className="capitalize">{teacher.status}</span>
                  </button>
                </div>

                <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500">Department:</span>
                    <span
                      title={teacher.department}
                      className="font-semibold text-gray-800 truncate max-w-[180px]"
                    >
                      {getDepartmentShortCode(teacher.department)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-500">Role:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isClassTeacher ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {isClassTeacher ? 'Class Teacher' : 'Subject Teacher'}
                    </span>
                  </div>
                  <div className="pt-1 border-t border-gray-200/60 text-[11px] space-y-1">
                    <span className="text-gray-500 block">Allotment:</span>
                    {(isClassTeacher || (teacher.assignedClass && teacher.assignedClass !== 'Unassigned')) && (
                      <p className="font-semibold text-gray-900 flex items-center gap-1">
                        <FolderTree size={11} className="text-gray-400 shrink-0" />
                        <span>{teacher.assignedClass && teacher.assignedClass !== 'Unassigned' ? teacher.assignedClass : 'Classroom Unassigned'}</span>
                      </p>
                    )}
                    {teacher.assignedSubjects && teacher.assignedSubjects.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {teacher.assignedSubjects.map((sub) => (
                          <button
                            key={`${sub.code}-${sub.classId || sub.className || 'none'}`}
                            type="button"
                            onClick={() => handleOpenRoleChange(teacher, sub.classId)}
                            title={`${sub.code} — ${sub.name}${sub.className ? ` (${sub.className})` : ''}`}
                            className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-md font-semibold transition-colors cursor-pointer"
                          >
                            {sub.code}{sub.className ? ` · ${sub.className}` : ''}
                          </button>
                        ))}
                      </div>
                    ) : !isClassTeacher ? (
                      <span className="text-[10px] text-gray-400 italic">No assigned subjects</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    onClick={() => handleOpenRoleChange(teacher)}
                    className="flex-1 py-1.5 rounded-lg bg-gray-100 hover:bg-purple-100 hover:text-purple-800 text-gray-700 text-xs font-bold text-center transition-colors"
                  >
                    Role / Assign
                  </button>
                  <button
                    onClick={() => handleOpenEdit(teacher)}
                    className="px-3 py-1.5 rounded-lg bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1 transition-colors"
                  >
                    <Edit2 size={13} /> Edit
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Teachers Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200/80 text-gray-500 uppercase tracking-wider text-[10px] font-bold">
                <th className="py-3 px-4">Faculty Member</th>
                <th className="py-3 px-4">Employee ID</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Role & Allotment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredTeachers.map((teacher) => {
                const isClassTeacher = teacher.role === 'class_teacher';

                return (
                  <tr key={teacher.id} className="hover:bg-gray-50/60 transition-colors">
                    {/* Name & Contact */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar name={teacher.name} size="md" variant={isClassTeacher ? 'blue' : 'emerald'} />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate">{teacher.name}</p>
                          <p className="flex items-center gap-1 text-[11px] text-gray-500 truncate mt-0.5">
                            <Mail size={11} className="text-gray-400 shrink-0" />
                            <span className="truncate">{teacher.email}</span>
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Employee ID */}
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-800 text-[11px]">
                      {teacher.identifier}
                    </td>

                    {/* Department */}
                    <td className="py-3.5 px-4">
                      <span
                        title={teacher.department}
                        className="inline-block px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-semibold text-[11px]"
                      >
                        {getDepartmentShortCode(teacher.department)}
                      </span>
                    </td>

                    {/* Role & Allotment */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          {isClassTeacher ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              <UserCheck size={11} /> Class Teacher
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <BookOpen size={11} /> Subject Teacher
                            </span>
                          )}
                        </div>

                        {/* Specific Allotment Details (Classroom + Subjects shown independently) */}
                        {(isClassTeacher || (teacher.assignedClass && teacher.assignedClass !== 'Unassigned')) && (
                          <p className="text-[11px] font-medium text-gray-600 flex items-center gap-1">
                            <FolderTree size={11} className="text-gray-400 shrink-0" />
                            <span>{teacher.assignedClass && teacher.assignedClass !== 'Unassigned' ? teacher.assignedClass : 'Classroom Unassigned'}</span>
                          </p>
                        )}
                        {teacher.assignedSubjects && teacher.assignedSubjects.length > 0 ? (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {teacher.assignedSubjects.map((sub) => (
                              <button
                                key={`${sub.code}-${sub.classId || sub.className || 'none'}`}
                                type="button"
                                onClick={() => handleOpenRoleChange(teacher, sub.classId)}
                                title={`${sub.code} — ${sub.name}${sub.className ? ` (${sub.className})` : ''}`}
                                className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-md font-semibold transition-colors cursor-pointer"
                              >
                                {sub.code}{sub.className ? ` · ${sub.className}` : ''}
                              </button>
                            ))}
                          </div>
                        ) : !isClassTeacher ? (
                          <span className="text-[10px] text-gray-400 italic block">No assigned subjects</span>
                        ) : null}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => setStatusConfirmTeacher(teacher)}
                        title="Click to toggle account activation"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-all border ${
                          teacher.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${teacher.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        <span className="capitalize">{teacher.status}</span>
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenRoleChange(teacher)}
                          className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-purple-100 hover:text-purple-800 text-gray-700 text-[11px] font-bold transition-colors"
                          title="Assign or change role"
                        >
                          Role / Assign
                        </button>
                        <button
                          onClick={() => handleOpenEdit(teacher)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                          title="Edit Teacher Profile"
                        >
                          <Edit2 size={14} />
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

      {/* 1. Add Teacher Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center font-bold">
                  <UserPlus size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Add Teacher Account</h3>
                  <p className="text-[10px] text-gray-400">Register new faculty member and assign responsibilities</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTeacher} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Ramesh Rao"
                    value={addForm.name}
                    onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. ramesh.rao@jcet.edu.in"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Department *</label>
                  <DepartmentSelectField
                    value={addForm.department}
                    onChange={(val) => {
                      const nextId = isIdentifierEdited
                        ? addForm.identifier
                        : suggestEmployeeId(val, allTeachers);
                      setAddForm({ ...addForm, department: val, identifier: nextId });
                    }}
                    required
                    selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                    inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">Employee ID *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={25}
                    pattern="[0-9A-Za-z]{3,25}"
                    title="3 to 25 uppercase alphanumeric characters (e.g. CSE002)"
                    placeholder="e.g. CSE002"
                    value={addForm.identifier}
                    onChange={(e) => {
                      setIsIdentifierEdited(true);
                      setAddForm({
                        ...addForm,
                        identifier: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''),
                      });
                    }}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono uppercase"
                  />
                </div>
              </div>

              {/* Role Dropdown */}
              <div>
                <label className="font-bold text-gray-700 block mb-1">Teacher Role *</label>
                <select
                  required
                  value={addForm.role}
                  onChange={(e) =>
                    setAddForm({
                      ...addForm,
                      role: e.target.value as 'teacher' | 'class_teacher',
                      assignedClassId: '',
                    })
                  }
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-semibold"
                >
                  <option value="teacher">Subject Teacher</option>
                  <option value="class_teacher">Class Teacher</option>
                </select>
              </div>

              {/* Dynamic allotment based on role */}
              {addForm.role === 'class_teacher' && (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Assign Unassigned Section (Optional)</label>
                  <select
                    value={addForm.assignedClassId}
                    onChange={(e) => setAddForm({ ...addForm, assignedClassId: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    <option value="">Leave unassigned for now</option>
                    {unassignedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.department} - Sem {c.semester})
                      </option>
                    ))}
                  </select>
                  {unassignedClasses.length === 0 && (
                    <p className="mt-1 text-[10px] text-amber-700 font-medium">
                      All active sections currently have an assigned Class Teacher.
                    </p>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">
                    Assign Subjects ({addForm.role === 'class_teacher' ? 'Optional Multi-select' : 'Multi-select'})
                  </label>
                  <span className="text-[10px] font-semibold text-gray-500">
                    {addForm.selectedSubjectIds.length} selected
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto p-2 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  {subjects.length === 0 ? (
                    <p className="text-[11px] text-gray-400 italic p-1">No subjects registered in curriculum.</p>
                  ) : (
                    subjects.map((s) => {
                      const checked = addForm.selectedSubjectIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                            checked ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-white text-gray-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? addForm.selectedSubjectIds.filter((id) => id !== s.id)
                                : [...addForm.selectedSubjectIds, s.id];
                              setAddForm({ ...addForm, selectedSubjectIds: next });
                            }}
                            className="rounded border-gray-300 text-black focus:ring-black"
                          />
                          <span className="font-mono text-[11px] font-bold">{s.code}</span>
                          <span className="truncate">{s.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Auto-Generated Temporary Password */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-gray-800">
                    <Lock size={13} className="text-blue-600" />
                    <span>Auto-Generated Temporary Password</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active Account by Default
                  </span>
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
                  Share this temporary password with the teacher. They will be required to change it on their first login.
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
                  disabled={isProvisioning}
                  className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold transition-all shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isProvisioning ? 'Provisioning...' : 'Create Teacher Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Edit Teacher Profile Modal */}
      {editingTeacher && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                  <Edit2 size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Edit Teacher Profile</h3>
                  <p className="text-[10px] text-gray-400">Update faculty details and academic mapping</p>
                </div>
              </div>
              <button
                onClick={() => setEditingTeacher(null)}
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
                  <label className="font-bold text-gray-700 block mb-1">Employee ID *</label>
                  <input
                    type="text"
                    required
                    value={editForm.identifier}
                    onChange={(e) => setEditForm({ ...editForm, identifier: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white font-mono"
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

              <div>
                <label className="font-bold text-gray-700 block mb-1">Department</label>
                <DepartmentSelectField
                  value={editForm.department}
                  onChange={(val) => setEditForm({ ...editForm, department: val })}
                  required
                  selectClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                  inputClassName="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs"
                />
              </div>

              {editingTeacher.role === 'class_teacher' ? (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Assigned Classroom</label>
                  <select
                    value={editForm.assignedClassId}
                    onChange={(e) => setEditForm({ ...editForm, assignedClassId: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    <option value="">Unassigned</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label className="font-bold text-gray-700 block mb-1">Account Status</label>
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
                  onClick={() => setEditingTeacher(null)}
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

      {/* 3. Role / Allotment Assignment Modal */}
      {roleChangeTeacher && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
                  <Shield size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Assign / Switch Faculty Role</h3>
                  <p className="text-[10px] text-gray-400">Change authority for {roleChangeTeacher.name}</p>
                </div>
              </div>
              <button
                onClick={() => setRoleChangeTeacher(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-black"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Current Role</div>
                <div className="text-sm font-black text-gray-900 capitalize mt-0.5">
                  {roleChangeTeacher.role.replace('_', ' ')}
                </div>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Identifier: {roleChangeTeacher.identifier} • {roleChangeTeacher.department}
                </p>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1.5">Select New Role</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewRoleSelection('teacher')}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      newRoleSelection === 'teacher'
                        ? 'bg-emerald-50 border-emerald-500 font-bold text-emerald-900 ring-2 ring-emerald-500/20'
                        : 'bg-gray-50 border-gray-200 text-gray-700'
                    }`}
                  >
                    <BookOpen size={14} className="text-emerald-700 mb-1" />
                    <div className="font-bold text-xs">Subject Teacher</div>
                    <div className="text-[10px] text-gray-500">Subject syllabus & marks</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewRoleSelection('class_teacher')}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      newRoleSelection === 'class_teacher'
                        ? 'bg-blue-50 border-blue-500 font-bold text-blue-900 ring-2 ring-blue-500/20'
                        : 'bg-gray-50 border-gray-200 text-gray-700'
                    }`}
                  >
                    <UserCheck size={14} className="text-blue-700 mb-1" />
                    <div className="font-bold text-xs">Class Teacher</div>
                    <div className="text-[10px] text-gray-500">Classroom coordinator</div>
                  </button>
                </div>
              </div>

              {newRoleSelection === 'class_teacher' && (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Assign Class Section (Optional)</label>
                  <select
                    value={roleAssignedClassId}
                    onChange={(e) => setRoleAssignedClassId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
                  >
                    <option value="">Unassigned</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-700">
                    Assign Subjects ({newRoleSelection === 'class_teacher' ? 'Optional Multi-select' : 'Multi-select'})
                  </label>
                  <span className="text-[10px] font-semibold text-gray-500">
                    {roleSelectedSubjectIds.length} selected
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto p-2 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  {subjects.length === 0 ? (
                    <p className="text-[11px] text-gray-400 italic p-1">No subjects registered in curriculum.</p>
                  ) : (
                    subjects.map((s) => {
                      const checked = roleSelectedSubjectIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                            checked ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-white text-gray-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setRoleSelectedSubjectIds((prev) =>
                                prev.includes(s.id)
                                  ? prev.filter((id) => id !== s.id)
                                  : [...prev, s.id]
                              );
                            }}
                            className="rounded border-gray-300 text-black focus:ring-black"
                          />
                          <span className="font-mono text-[11px] font-bold">{s.code}</span>
                          <span className="truncate">{s.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRoleChangeTeacher(null)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRoleSaving}
                  onClick={handleConfirmRoleChange}
                  className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-bold disabled:opacity-50"
                >
                  {isRoleSaving ? 'Saving...' : 'Save Role & Assignments'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Status Toggle Confirmation Modal */}
      {statusConfirmTeacher && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-200">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold mb-3 ${
              statusConfirmTeacher.status === 'active' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              <AlertTriangle size={22} />
            </div>
            <h3 className="text-base font-black text-gray-900 mb-1">
              {statusConfirmTeacher.status === 'active' ? 'Deactivate Teacher Account?' : 'Reactivate Teacher Account?'}
            </h3>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              Are you sure you want to {statusConfirmTeacher.status === 'active' ? 'deactivate' : 'activate'} the account for{' '}
              <strong>{statusConfirmTeacher.name}</strong> ({statusConfirmTeacher.identifier})?
              {statusConfirmTeacher.status === 'active'
                ? ' This will immediately suspend their sign-in privileges and lock access to taking attendance and publishing marks.'
                : ' This will restore full portal access and permit the faculty member to log in.'}
            </p>
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setStatusConfirmTeacher(null)}
                className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmStatusToggle}
                className={`px-4 py-2 rounded-xl font-bold text-white transition-all shadow-xs ${
                  statusConfirmTeacher.status === 'active'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Yes, {statusConfirmTeacher.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Bulk Faculty Import Modal */}
      {isBulkImportOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  <Upload size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Bulk Import Faculty (CSV / Excel)</h3>
                  <p className="text-[10px] text-gray-400">Add multiple teaching faculty & coordinators in a single step</p>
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
              <div className="p-3 bg-purple-50/60 rounded-2xl border border-purple-100 text-purple-950 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <FileText size={13} className="text-purple-700" /> Expected CSV Format:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const template = `name,email,identifier,department,role,phone\nDr. Sneha Reddy,sneha.reddy@college.edu.in,FAC-088,Computer Science & Engineering,teacher,+91 98450 12345\nProf. Anand Joshi,anand.joshi@college.edu.in,FAC-089,Computer Science & Engineering,class_teacher,+91 98450 23456`;
                      handleParseBulkCSV(template);
                    }}
                    className="text-[10px] text-purple-700 font-bold hover:underline flex items-center gap-1"
                  >
                    <Download size={11} /> Load Sample Template
                  </button>
                </div>
                <code className="block bg-white/80 p-2 rounded-xl text-[10.5px] font-mono text-purple-900 overflow-x-auto">
                  name, email, identifier, department, role (teacher / class_teacher), phone
                </code>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Paste Faculty CSV Content:
                </label>
                <textarea
                  rows={6}
                  value={bulkImportText}
                  onChange={(e) => handleParseBulkCSV(e.target.value)}
                  placeholder="Dr. Sneha Reddy, sneha.reddy@college.edu.in, FAC-088, Computer Science & Engineering, teacher, +91 98450 12345&#10;Prof. Anand Joshi, anand.joshi@college.edu.in, FAC-089, Computer Science & Engineering, class_teacher, +91 98450 23456"
                  className="w-full p-3 font-mono text-xs bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:bg-white resize-y"
                />
              </div>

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

              {bulkParsedRows.length > 0 && (
                <div className="border border-gray-200 rounded-2xl overflow-hidden max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-gray-100 text-gray-600 font-bold sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Email & ID</th>
                        <th className="py-2 px-3">Dept & Role</th>
                        <th className="py-2 px-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {bulkParsedRows.map((r, idx) => (
                        <tr key={idx} className={r.isValid ? 'hover:bg-gray-50' : 'bg-rose-50/50'}>
                          <td className="py-2 px-3 font-bold text-gray-900">{r.name}</td>
                          <td className="py-2 px-3 text-gray-600">{r.email} ({r.identifier || 'Auto'})</td>
                          <td className="py-2 px-3">{r.department} • {r.role}</td>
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

              {bulkErrors.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                  <span className="font-bold flex items-center gap-1"><AlertTriangle size={12} /> Warnings:</span>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {bulkErrors.slice(0, 3).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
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
                  <span>Import {bulkParsedRows.filter(r => r.isValid).length} Faculty Accounts</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
