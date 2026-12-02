import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  CalendarCheck,
  Award,
  ClipboardList,
  User,
  AlertTriangle,
  Clock,
  HelpCircle,
  X,
  Upload,
  ChevronRight,
  ShieldCheck,
  LogOut,
  CheckCircle2,
  AlertCircle,
  UserPlus,
  Loader2,
  Download,
  RefreshCw,
  Lock,
  MessageSquare,
  Check,
  RotateCcw,
  Megaphone,
  Calendar,
  FileText,
  Mail
} from 'lucide-react';
import { AnnouncementsView } from '../../announcements/AnnouncementsView';
import { useApp } from '../../../context/AppContext';
import { studentRahulAttendance, studentRahulIAMarks } from '../../../data/mockData';
import { CorrectionRequest } from '../../../types/academic';
import { printStudentReportCardPDF } from '../../../lib/vtu-exporter';
import {
  requestClassroomJoin,
  isSupabaseConfigured,
  listMyEnrollments,
  listMyJoinRequests,
  listMyAllAttendance,
  listMyAllIAMarks,
  updateMyProfile,
  submitCorrectionRequest,
  listStudentCorrectionRequests,
  listClassroomSubjectsForStudent,
  getClassroom
} from '../../../lib/supabase';
import { dbCorrectionRequestToFrontend } from '../../../lib/mappers';
import { UserAvatar } from '../../ui/UserAvatar';

interface StudentViewsProps {
  onLogout?: () => void;
}

export const StudentViews: React.FC<StudentViewsProps> = ({ onLogout }) => {
  const {
    currentPage,
    setCurrentPage,
    alerts,
    assignments,
    assignmentsLoading,
    assignmentsError,
    fetchAssignments,
    submitAssignmentSolution,
    downloadAssignmentFile,
    announcements,
    correctionRequests,
    showToast,
    logActivity,
    currentUser,
    classes,
    subjects,
    students,
    allSubjectAllocations,
    refreshCurrentUserProfile,
    timetables,
    updateStudentGuardian,
  } = useApp();

  const isLive = isSupabaseConfigured && Boolean(currentUser?.id);

  // Live Mode State
  const [isLoadingLive, setIsLoadingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [liveEnrollment, setLiveEnrollment] = useState<{
    classroomId: string;
    classroomName: string;
    semester: string;
    section: string;
    academicYear: string;
    classTeacherName?: string;
  } | null>(null);

  const [livePendingRequest, setLivePendingRequest] = useState<{
    id: string;
    classroomId: string;
    classroomName?: string;
    requestedAt: string;
  } | null>(null);

  const [liveAttendanceList, setLiveAttendanceList] = useState<{
    subjectCode: string;
    subjectName: string;
    attended: number;
    total: number;
    percentage: number;
    teacherName: string;
    status: 'safe' | 'warning' | 'critical';
  }[]>([]);

  const [liveIAMarksList, setLiveIAMarksList] = useState<{
    subjectCode: string;
    subjectName: string;
    ia1: number | string;
    ia1Max: number | string;
    ia2: number | string;
    ia2Max: number | string;
    ia3?: number | string;
    ia3Max?: number | string;
    totalMarks: number;
    maxTotal: number;
    percentage: number;
    grade: string;
    classAverage: number | string;
    assignmentScore: number | string;
  }[]>([]);

  const [liveOverallAttendance, setLiveOverallAttendance] = useState<number>(0);
  const [liveAttendedLectures, setLiveAttendedLectures] = useState<number>(0);
  const [liveTotalLectures, setLiveTotalLectures] = useState<number>(0);
  const [liveAvgIA, setLiveAvgIA] = useState<number>(0);

  // Student Persona (Demo Mode): Rahul Sharma (2JH22CS084, 5th Sem CSE-A, JCET)
  const [studentProfile, setStudentProfile] = useState({
    name: 'Rahul Sharma',
    usn: '2JH22CS084',
    college: 'Jain College of Engineering and Technology, Hubli (JCET)',
    branch: 'Computer Science & Engineering',
    semester: 5,
    section: 'A',
    classroom: 'CR-304 (Alan Turing Block)',
    email: 'rahul.cs22@jcet.edu.in',
    phone: '+91 98450 12345',
    bloodGroup: 'O+ve',
    dob: '14 August 2004',
    overallAttendance: 82.4,
    attendedClasses: 151,
    totalClasses: 184,
    avgIA: 78.5,
    cgpa: '8.43',
    mentorName: 'Dr. K. Srinivas',
    mentorDesignation: 'Assoc. Professor, Dept. of CSE',
    mentorEmail: 'srinivas.k@jcet.edu.in',
    academicYear: '2025-2026'
  });

  // Track context props via refs to prevent unnecessary re-fetch storms on auth/context initialization
  const classesRef = useRef(classes);
  classesRef.current = classes;
  const subjectsRef = useRef(subjects);
  subjectsRef.current = subjects;
  const isFetchingRecordsRef = useRef(false);
  const hasQueuedFetchRef = useRef(false);
  const loadStudentLiveRecordsRef = useRef<(() => Promise<void>) | null>(null);

  // Load student records from Supabase in Live mode
  const loadStudentLiveRecords = useCallback(async () => {
    if (!isLive || !currentUser?.id) return;
    if (isFetchingRecordsRef.current) {
      hasQueuedFetchRef.current = true;
      return;
    }
    isFetchingRecordsRef.current = true;
    setIsLoadingLive(true);
    setLiveError(null);

    try {
      const currentClasses = classesRef.current.length > 0 ? classesRef.current : classes;
      const currentSubjects = subjectsRef.current.length > 0 ? subjectsRef.current : subjects;

      // 1. Fetch Student Enrollments
      const { data: enrollments, error: enrollErr } = await listMyEnrollments(currentUser.id);
      if (enrollErr) {
        console.warn('[Academio] Enrollments fetch warning:', enrollErr);
        setLiveError(enrollErr);
      }

      let activeEnrollment: {
        classroomId: string;
        classroomName: string;
        semester: string;
        section: string;
        academicYear: string;
        classTeacherName?: string;
      } | null = null;

      if (enrollments && enrollments.length > 0) {
        const enr = enrollments[0];
        const matchedClass = currentClasses.find((c) => c.id === enr.classroom_id);
        if (matchedClass) {
          activeEnrollment = {
            classroomId: enr.classroom_id,
            classroomName: matchedClass.name,
            semester: String(matchedClass.semester || ''),
            section: matchedClass.section || '',
            academicYear: matchedClass.academicYear || '2025-2026',
            classTeacherName: matchedClass.classTeacherName,
          };
        } else {
          // Direct RLS-protected classroom fallback if AppContext classes haven't finished loading
          const { data: directClass } = await getClassroom(enr.classroom_id);
          activeEnrollment = {
            classroomId: enr.classroom_id,
            classroomName: directClass?.name || 'Class Section',
            semester: directClass?.semester ? String(directClass.semester) : '',
            section: directClass?.section || '',
            academicYear: directClass?.academic_year || '2025-2026',
          };
        }
      }
      setLiveEnrollment(activeEnrollment);

      // 2. Fetch Classroom Subjects (for student course selection and dispute validation)
      if (activeEnrollment?.classroomId) {
        const { data: classSubs } = await listClassroomSubjectsForStudent(activeEnrollment.classroomId);
        if (classSubs && classSubs.length > 0) {
          const validSubs = classSubs
            .map((cs: any) => ({
              id: cs.subject_id,
              code: cs.subjects?.code || cs.subject_id.slice(0, 7).toUpperCase(),
              name: cs.subjects?.name || 'Assigned Course',
            }))
            .filter((s: any) => Boolean(s.id));
          setClassroomAssignedSubjects(validSubs);
        }
      }

      // 3. Fetch Student Correction Requests / Disputes
      const { data: corrData } = await listStudentCorrectionRequests(currentUser.id);
      if (corrData) {
        setLiveCorrectionRequests(corrData.map((row: any) => dbCorrectionRequestToFrontend(row)));
      }

      // 4. Fetch Pending Join Requests
      const { data: joinReqs, error: reqErr } = await listMyJoinRequests();
      if (!reqErr && joinReqs && joinReqs.length > 0) {
        const pending = joinReqs.find((r) => r.status === 'pending');
        if (pending) {
          const matchedClass = currentClasses.find((c) => c.id === pending.classroom_id);
          setLivePendingRequest({
            id: pending.id,
            classroomId: pending.classroom_id,
            classroomName: matchedClass?.name || 'Class Section',
            requestedAt: pending.requested_at,
          });
        } else {
          setLivePendingRequest(null);
        }
      } else {
        setLivePendingRequest(null);
      }

      // 5. Fetch Attendance Records for this student
      const { data: rawAtt, error: attErr } = await listMyAllAttendance(currentUser.id);
      if (attErr) {
        console.warn('[Academio] Attendance fetch warning:', attErr);
      }

      const attendanceRecords = rawAtt || [];
      const totalAttended = attendanceRecords.filter((r) => r.present).length;
      const totalLectures = attendanceRecords.length;
      const overallPct = totalLectures === 0 ? 0 : Math.round((totalAttended / totalLectures) * 1000) / 10;

      setLiveTotalLectures(totalLectures);
      setLiveAttendedLectures(totalAttended);
      setLiveOverallAttendance(overallPct);

      // Group attendance by subject
      const attBySubject = new Map<string, { attended: number; total: number }>();
      for (const rec of attendanceRecords) {
        const cur = attBySubject.get(rec.subject_id) || { attended: 0, total: 0 };
        cur.total += 1;
        if (rec.present) cur.attended += 1;
        attBySubject.set(rec.subject_id, cur);
      }

      const compiledAttendance = Array.from(attBySubject.entries()).map(([subjId, stats]) => {
        const matchedSub = currentSubjects.find((s) => s.id === subjId);
        const pct = stats.total === 0 ? 0 : Math.round((stats.attended / stats.total) * 1000) / 10;
        return {
          subjectCode: matchedSub?.code || subjId.slice(0, 7).toUpperCase(),
          subjectName: matchedSub?.name || 'Course Subject',
          attended: stats.attended,
          total: stats.total,
          percentage: pct,
          teacherName: matchedSub?.assignedTeacherName || 'Course Instructor',
          status: (pct >= 85 ? 'safe' : pct >= 75 ? 'warning' : 'critical') as 'safe' | 'warning' | 'critical',
        };
      });
      setLiveAttendanceList(compiledAttendance);

      // 6. Fetch IA Marks for this student
      const { data: rawIA, error: iaErr } = await listMyAllIAMarks(currentUser.id);
      if (iaErr) {
        console.warn('[Academio] IA marks fetch warning:', iaErr);
      }

      const iaRows = rawIA || [];
      const iaBySubject = new Map<string, { ia1?: number; ia1Max?: number; ia2?: number; ia2Max?: number; ia3?: number; ia3Max?: number }>();
      for (const row of iaRows) {
        const cur = iaBySubject.get(row.subject_id) || {};
        if (row.ia_number === 1) {
          cur.ia1 = row.marks_obtained;
          cur.ia1Max = row.max_marks;
        } else if (row.ia_number === 2) {
          cur.ia2 = row.marks_obtained;
          cur.ia2Max = row.max_marks;
        } else if (row.ia_number === 3) {
          cur.ia3 = row.marks_obtained;
          cur.ia3Max = row.max_marks;
        }
        iaBySubject.set(row.subject_id, cur);
      }

      let sumPercentages = 0;
      let subjectCount = 0;

      const compiledIA = Array.from(iaBySubject.entries()).map(([subjId, marks]) => {
        const matchedSub = currentSubjects.find((s) => s.id === subjId);
        const ia1Val = marks.ia1 !== undefined ? marks.ia1 : '-';
        const ia1MaxVal = marks.ia1Max !== undefined ? marks.ia1Max : '-';
        const ia2Val = marks.ia2 !== undefined ? marks.ia2 : '-';
        const ia2MaxVal = marks.ia2Max !== undefined ? marks.ia2Max : '-';

        const totalObtained = (marks.ia1 || 0) + (marks.ia2 || 0) + (marks.ia3 || 0);
        const totalPossible = (marks.ia1Max || 0) + (marks.ia2Max || 0) + (marks.ia3Max || 0);
        const pct = totalPossible > 0 ? Math.round((totalObtained / totalPossible) * 1000) / 10 : 0;

        if (totalPossible > 0) {
          sumPercentages += pct;
          subjectCount += 1;
        }

        let grade = 'F';
        if (pct >= 90) grade = 'O';
        else if (pct >= 80) grade = 'A+';
        else if (pct >= 70) grade = 'A';
        else if (pct >= 60) grade = 'B+';
        else if (pct >= 50) grade = 'B';
        else if (pct >= 40) grade = 'C';

        return {
          subjectCode: matchedSub?.code || subjId.slice(0, 7).toUpperCase(),
          subjectName: matchedSub?.name || 'Course Subject',
          ia1: ia1Val,
          ia1Max: ia1MaxVal,
          ia2: ia2Val,
          ia2Max: ia2MaxVal,
          ia3: marks.ia3,
          ia3Max: marks.ia3Max,
          totalMarks: totalObtained,
          maxTotal: totalPossible,
          percentage: pct,
          grade,
          classAverage: '—',
          assignmentScore: '—',
        };
      });

      setLiveIAMarksList(compiledIA);
      setLiveAvgIA(subjectCount > 0 ? Math.round((sumPercentages / subjectCount) * 10) / 10 : 0);

    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error loading student records';
      setLiveError(msg);
    } finally {
      setIsLoadingLive(false);
      isFetchingRecordsRef.current = false;
      if (hasQueuedFetchRef.current) {
        hasQueuedFetchRef.current = false;
        loadStudentLiveRecordsRef.current?.();
      }
    }
  }, [isLive, currentUser?.id, classes, subjects]);

  loadStudentLiveRecordsRef.current = loadStudentLiveRecords;

  // Trigger live loading on mount and when dependencies change
  useEffect(() => {
    if (isLive) {
      loadStudentLiveRecords();
    } else {
      const demoClassId = students[0]?.classId || 'cls-1';
      const demoSubs = allSubjectAllocations
        .filter((a) => a.classroomId === demoClassId && a.status === 'accepted')
        .map((a) => ({ id: a.subjectId, code: a.subjectCode, name: a.subjectName }));
      setClassroomAssignedSubjects(demoSubs);
    }
  }, [isLive, loadStudentLiveRecords, allSubjectAllocations, students]);

  // Derived Effective Profile: Uses real Supabase profile in Live Mode, fallback in Demo Mode
  const effectiveProfile = isLive
    ? {
        name: currentUser?.profile?.display_name || currentUser?.email?.split('@')[0] || 'Student',
        usn: currentUser?.profile?.usn || (currentUser?.profile?.display_name?.match(/\((.*?)\)/)?.[1] || ''),
        college: currentUser?.profile?.college || 'Affiliation Pending',
        branch: currentUser?.profile?.department || 'Department Unassigned',
        semester:
          currentUser?.profile?.semester && currentUser.profile.semester > 0
            ? currentUser.profile.semester
            : liveEnrollment?.semester
            ? Number(liveEnrollment.semester)
            : 0,
        section:
          currentUser?.profile?.section && currentUser.profile.section !== 'Unassigned'
            ? currentUser.profile.section
            : liveEnrollment?.section || 'Unassigned',
        classroom: liveEnrollment
          ? liveEnrollment.semester || liveEnrollment.section
            ? `${liveEnrollment.classroomName} (Sem ${liveEnrollment.semester || '—'}-${liveEnrollment.section || '—'})`
            : liveEnrollment.classroomName
          : livePendingRequest
          ? `Pending Approval (${livePendingRequest.classroomName})`
          : 'Not Enrolled · Section Unassigned',
        email: currentUser?.email || '',
        phone: currentUser?.profile?.phone || '—',
        bloodGroup: '—',
        dob: '—',
        overallAttendance: liveOverallAttendance,
        attendedClasses: liveAttendedLectures,
        totalClasses: liveTotalLectures,
        avgIA: liveAvgIA,
        cgpa: '—',
        mentorName:
          liveEnrollment?.classTeacherName && liveEnrollment.classTeacherName !== 'Unassigned'
            ? liveEnrollment.classTeacherName
            : 'Not Assigned',
        mentorDesignation: 'Contact Department Office',
        mentorEmail: '',
        academicYear: liveEnrollment?.academicYear || '2025-2026',
      }
    : studentProfile;

  // Attendance & Correction State
  const [subjectAttendance] = useState(studentRahulAttendance);
  const effectiveAttendance = isLive ? liveAttendanceList : subjectAttendance;
  const effectiveIAMarks = isLive ? liveIAMarksList : studentRahulIAMarks;
  const effectiveAssignments = assignments;

  // Derived Alerts: computed strictly from actual attendance in Live Mode
  const effectiveAlerts = isLive
    ? liveAttendanceList
        .filter((sub) => sub.percentage < 75 && sub.total > 0)
        .map((sub) => ({
          id: `alert-${sub.subjectCode}`,
          studentId: currentUser?.id || '',
          studentUsn: effectiveProfile.usn,
          studentName: effectiveProfile.name,
          collegeId: 'col-1',
          classId: '',
          className: effectiveProfile.classroom,
          subjectCode: sub.subjectCode,
          subjectName: sub.subjectName,
          type: 'attendance_critical' as const,
          severity: 'critical' as const,
          title: `Attendance Shortage in ${sub.subjectCode} (${sub.percentage}%)`,
          reason: `Current attendance is below the mandatory VTU 75% cutoff (${sub.attended}/${sub.total} classes attended).`,
          thresholdValue: 75,
          currentValue: sub.percentage,
          recommendedAction: 'Attend upcoming lectures consecutively to restore exam eligibility',
          status: 'open' as const,
          date: new Date().toISOString().split('T')[0],
        }))
    : alerts.filter((a) => a.studentUsn === '2JH22CS084');

  const [academicsTab, setAcademicsTab] = useState<'attendance' | 'ia-marks' | 'assignments' | 'corrections' | 'timetable'>('attendance');
  const [studentTimetableDayFilter, setStudentTimetableDayFilter] = useState<'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'>('Monday');
  const [correctionsStatusFilter, setCorrectionsStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  
  // Correction Requests State
  const [liveCorrectionRequests, setLiveCorrectionRequests] = useState<CorrectionRequest[]>([]);
  const [isLoadingCorrections, setIsLoadingCorrections] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [classroomAssignedSubjects, setClassroomAssignedSubjects] = useState<{ id: string; code: string; name: string }[]>([]);
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeForm, setDisputeForm] = useState({
    subjectId: '',
    subjectCode: '21CS52',
    subjectName: 'Computer Networks',
    type: 'attendance' as 'attendance' | 'ia_marks' | 'assignment_marks',
    itemReference: '',
    originalValue: 'Absent on Oct 11, Period 2',
    requestedValue: 'Present (Attended Lecture)',
    details: ''
  });

  const loadStudentCorrections = useCallback(async () => {
    if (!isLive || !currentUser?.id) return;
    setIsLoadingCorrections(true);
    setCorrectionError(null);
    try {
      const { data, error } = await listStudentCorrectionRequests(currentUser.id);
      if (error) {
        setCorrectionError(error);
      } else {
        setLiveCorrectionRequests((data || []).map((row: any) => dbCorrectionRequestToFrontend(row)));
      }
    } catch (err: any) {
      setCorrectionError(err.message || 'Failed to refresh correction requests');
    } finally {
      setIsLoadingCorrections(false);
    }
  }, [isLive, currentUser?.id]);

  const effectiveStudentCorrectionRequests = useMemo(() => {
    if (isLive) {
      return liveCorrectionRequests;
    }
    return correctionRequests.filter(r => r.studentUsn === '2JH22CS084' || r.studentName === 'Rahul Sharma');
  }, [isLive, liveCorrectionRequests, correctionRequests]);

  // Assignment Submission State
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'pending' | 'submitted' | 'graded'>('all');
  const [selectedAssignmentToSubmit, setSelectedAssignmentToSubmit] = useState<any | null>(null);
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [submissionFile, setSubmissionFile] = useState<File | null>(null);
  const [isSubmittingAssignment, setIsSubmittingAssignment] = useState(false);

  // Session & Logout Dialog State
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  // Profile Edit Modal State
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [profileEditForm, setProfileEditForm] = useState({
    name: '',
    usn: '',
    phone: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    guardianRelation: 'Parent',
    preferredContactMethod: 'in_app' as 'in_app' | 'email' | 'sms' | 'whatsapp',
  });

  const openEditProfileModal = () => {
    setProfileSaveError(null);
    setProfileEditForm({
      name: effectiveProfile.name,
      usn: currentUser?.profile?.usn || (currentUser?.profile?.display_name?.match(/\((.*?)\)/)?.[1] || ''),
      phone: currentUser?.profile?.phone === '—' ? '' : (currentUser?.profile?.phone || ''),
      guardianName: (currentUser?.profile as any)?.guardian_name || (effectiveProfile as any).guardianName || '',
      guardianPhone: (currentUser?.profile as any)?.guardian_phone || (effectiveProfile as any).guardianPhone || '',
      guardianEmail: (currentUser?.profile as any)?.guardian_email || (effectiveProfile as any).guardianEmail || '',
      guardianRelation: (currentUser?.profile as any)?.guardian_relation || (effectiveProfile as any).guardianRelation || 'Parent',
      preferredContactMethod: (currentUser?.profile as any)?.preferred_contact_method || (effectiveProfile as any).preferredContactMethod || 'in_app',
    });
    setIsEditProfileOpen(true);
  };

  // Join Classroom State (via Supabase RPC request_classroom_join)
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  const handleJoinClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) {
      showToast('Please enter a valid classroom join code', 'warning');
      return;
    }

    setIsJoining(true);
    try {
      if (isSupabaseConfigured) {
        const { error } = await requestClassroomJoin(joinCodeInput.trim());
        if (error) {
          showToast(`Join Request Failed: ${error}`, 'error');
          setIsJoining(false);
          return;
        }
        await loadStudentLiveRecords();
      }
      showToast(`Join request submitted for code "${joinCodeInput.trim().toUpperCase()}". Awaiting Class Teacher approval.`, 'success');
      logActivity('Classroom Join Requested', effectiveProfile.name, 'Student', `Requested admission using code ${joinCodeInput.trim()}`);
      setJoinCodeInput('');
      setIsJoinModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error submitting join request', 'error');
    } finally {
      setIsJoining(false);
    }
  };

  // Submit dispute handler (Live Mode via Supabase + Demo Mode fallback)
  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeForm.details.trim()) {
      showToast('Please describe your correction reason and justification', 'error');
      return;
    }
    if (!disputeForm.originalValue.trim() || !disputeForm.requestedValue.trim()) {
      showToast('Please specify both the recorded portal value and your claimed value', 'error');
      return;
    }

    if (isLive) {
      if (!liveEnrollment?.classroomId) {
        showToast('You must be enrolled in an active classroom to submit correction requests', 'error');
        return;
      }
      if (!currentUser?.id) {
        showToast('Authentication session required', 'error');
        return;
      }

      // Resolve target subject id
      const targetSubjectId =
        disputeForm.subjectId ||
        classroomAssignedSubjects.find(s => s.code === disputeForm.subjectCode)?.id ||
        subjects.find(s => s.code === disputeForm.subjectCode)?.id;

      if (!targetSubjectId) {
        showToast('Please select a valid enrolled course subject', 'error');
        return;
      }

      setIsSubmittingDispute(true);
      try {
        const { error } = await submitCorrectionRequest({
          classroom_id: liveEnrollment.classroomId,
          subject_id: targetSubjectId,
          student_id: currentUser.id,
          request_type: disputeForm.type,
          item_reference: disputeForm.itemReference.trim() || null,
          original_value: disputeForm.originalValue.trim(),
          requested_value: disputeForm.requestedValue.trim(),
          reason: disputeForm.details.trim(),
        });

        if (error) {
          showToast(`Correction Submission Failed: ${error}`, 'error');
          setIsSubmittingDispute(false);
          return;
        }

        showToast(`Correction ticket submitted successfully to faculty for ${disputeForm.subjectName || disputeForm.subjectCode}.`, 'success');
        logActivity('Correction Request Filed', effectiveProfile.name, 'Student', `Disputed ${disputeForm.type} in ${disputeForm.subjectCode}`);
        setIsDisputeModalOpen(false);
        setDisputeForm({
          subjectId: '',
          subjectCode: '',
          subjectName: '',
          type: 'attendance',
          itemReference: '',
          originalValue: '',
          requestedValue: '',
          details: ''
        });
        await loadStudentCorrections();
      } catch (err: any) {
        showToast(err.message || 'Error submitting correction request', 'error');
      } finally {
        setIsSubmittingDispute(false);
      }
    } else {
      // Demo Mode
      const ticketId = Math.floor(1000 + Math.random() * 9000);
      showToast(`Correction ticket #${ticketId} submitted to faculty for ${disputeForm.subjectName}.`, 'success');
      logActivity('Correction Request Filed', studentProfile.name, 'Student', `Disputed ${disputeForm.type} in ${disputeForm.subjectCode}`);
      setIsDisputeModalOpen(false);
      setDisputeForm({
        subjectId: '',
        subjectCode: '21CS52',
        subjectName: 'Computer Networks',
        type: 'attendance',
        itemReference: '',
        originalValue: 'Absent on Oct 11, Period 2',
        requestedValue: 'Present (Attended Lecture)',
        details: ''
      });
    }
  };

  // Submit assignment handler
  const handleAssignmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadedFileName && !submissionFile) {
      showToast('Please choose or upload a solution file', 'error');
      return;
    }
    if (!selectedAssignmentToSubmit) return;

    setIsSubmittingAssignment(true);
    try {
      if (isLive && submissionFile) {
        const success = await submitAssignmentSolution(
          selectedAssignmentToSubmit.id,
          submissionFile,
          submissionNotes
        );
        if (success) {
          setSelectedAssignmentToSubmit(null);
          setUploadedFileName('');
          setSubmissionFile(null);
          setSubmissionNotes('');
        }
      } else {
        showToast(`Successfully submitted "${selectedAssignmentToSubmit.title}" to ${selectedAssignmentToSubmit.teacherName}!`, 'success');
        logActivity('Assignment Submitted', studentProfile.name, 'Student', `Submitted solution for ${selectedAssignmentToSubmit.title}`);
        setSelectedAssignmentToSubmit(null);
        setUploadedFileName('');
        setSubmissionFile(null);
        setSubmissionNotes('');
      }
    } finally {
      setIsSubmittingAssignment(false);
    }
  };

  // Save profile edits
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaveError(null);

    const trimmedName = profileEditForm.name.trim();
    const trimmedUsn = profileEditForm.usn.trim().toUpperCase();
    const trimmedPhone = profileEditForm.phone.trim();

    if (!trimmedName) {
      setProfileSaveError('Full name cannot be empty.');
      return;
    }

    // USN Validation: 3 to 25 alphanumeric characters
    if (trimmedUsn && !/^[0-9A-Z]{3,25}$/.test(trimmedUsn)) {
      setProfileSaveError('Invalid USN format. Please enter a valid University Seat Number (e.g. 2JH22CS084).');
      return;
    }

    // Mobile Validation: 7 to 20 chars with digits
    if (trimmedPhone && !/^[0-9+\-\s]{7,20}$/.test(trimmedPhone)) {
      setProfileSaveError('Invalid mobile number. Please enter a valid contact phone number (at least 7 digits).');
      return;
    }

    setIsSavingProfile(true);

    try {
      if (isLive) {
        // Students can only update personal fields: display_name, phone, and first-time USN.
        // Institutional fields (college, department, semester, section) and roles are strictly admin-controlled.
        const isUsnAlreadySet = Boolean(currentUser?.profile?.usn && currentUser.profile.usn.trim() !== '');

        const payload: {
          display_name: string;
          phone: string | null;
          usn?: string;
        } = {
          display_name: trimmedName,
          phone: trimmedPhone || null,
        };

        // Only include USN if not already registered in database
        if (!isUsnAlreadySet && trimmedUsn) {
          payload.usn = trimmedUsn;
        }

        const { error } = await updateMyProfile(payload);
        if (error) {
          if (error.includes('duplicate key') || error.includes('profiles_usn_unique_idx')) {
            setProfileSaveError('This USN is already registered to another student account.');
          } else {
            setProfileSaveError(error);
          }
          setIsSavingProfile(false);
          return;
        }

        if (currentUser?.id) {
          await updateStudentGuardian(currentUser.id, {
            guardianName: profileEditForm.guardianName,
            guardianPhone: profileEditForm.guardianPhone,
            guardianEmail: profileEditForm.guardianEmail,
            guardianRelation: profileEditForm.guardianRelation,
            preferredContactMethod: profileEditForm.preferredContactMethod,
          });
        }

        await refreshCurrentUserProfile();
        await loadStudentLiveRecords();
        showToast('Profile and guardian preferences successfully saved', 'success');
        logActivity('Profile Updated', trimmedName, 'Student', 'Updated student contact and emergency guardian details');
      } else {
        // Offline Demo Mode
        setStudentProfile(prev => ({
          ...prev,
          name: trimmedName,
          usn: trimmedUsn || prev.usn,
          phone: trimmedPhone || prev.phone,
        }));
        showToast('Profile details updated locally (Demo Mode)', 'success');
        logActivity('Profile Updated', trimmedName, 'Student', 'Updated student contact details');
      }

      setIsEditProfileOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save profile';
      setProfileSaveError(msg);
    } finally {
      setIsSavingProfile(false);
    }
  };

  /* =========================================================================================
     1. DASHBOARD VIEW (Clean, Information-Dense SaaS ERP)
  ========================================================================================= */
  const renderDashboard = () => (
    <div className="space-y-4">
      {/* Live Sync Banner if loading or error */}
      {isLive && isLoadingLive && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-medium">
          <div className="flex items-center gap-2">
            <RefreshCw size={14} className="animate-spin text-blue-600" />
            <span>Synchronizing live academic records from Supabase...</span>
          </div>
        </div>
      )}

      {isLive && liveError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-medium">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-rose-600 shrink-0" />
            <span>Live records sync issue: {liveError}</span>
          </div>
          <button
            onClick={() => loadStudentLiveRecords()}
            className="px-2.5 py-1 bg-rose-600 text-white rounded text-[11px] font-semibold hover:bg-rose-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Student Profile Header Bar */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="font-semibold text-slate-900">{effectiveProfile.college}</span>
            <span aria-hidden="true">·</span>
            <span>{effectiveProfile.classroom}</span>
            <span aria-hidden="true">·</span>
            {effectiveProfile.usn ? (
              <span className="font-mono text-slate-700">{effectiveProfile.usn}</span>
            ) : (
              <button
                onClick={openEditProfileModal}
                className="font-mono text-amber-700 hover:text-amber-800 underline font-semibold cursor-pointer"
                title="Set your official University Seat Number"
              >
                + Enter USN
              </button>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {effectiveProfile.name}
          </h1>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            {isLive ? (
              effectiveAttendance.length > 0 ? (
                effectiveProfile.overallAttendance >= 75 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <span className="size-1.5 rounded-full bg-emerald-500" /> VTU Exam Eligible
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                    <span className="size-1.5 rounded-full bg-rose-500" /> Attendance Shortage
                  </span>
                )
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                  <span className="size-1.5 rounded-full bg-slate-400" /> Exam Standing Pending
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <span className="size-1.5 rounded-full bg-emerald-500" /> VTU Exam Eligible
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span>{effectiveProfile.branch}</span>
            <span aria-hidden="true">·</span>
            <span>CGPA: <strong className="font-mono text-slate-900">{effectiveProfile.cgpa}</strong></span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 pt-1 md:pt-0">
          {isLive && (
            <button
              onClick={() => loadStudentLiveRecords()}
              disabled={isLoadingLive}
              className="p-2 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center transition-colors cursor-pointer"
              title="Refresh academic data from Supabase"
            >
              <RefreshCw size={14} className={isLoadingLive ? 'animate-spin' : ''} />
            </button>
          )}
          <button
            onClick={() => setIsJoinModalOpen(true)}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            title="Join classroom with access code"
          >
            <UserPlus size={14} />
            <span>Join Class</span>
          </button>
          <div className="px-3.5 py-1.5 bg-slate-50 border border-slate-200/80 rounded-lg text-center min-w-[90px]">
            <span className="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wider block">Attendance</span>
            <span className="text-base font-bold font-mono tabular-nums text-emerald-600">
              {effectiveProfile.overallAttendance}%
            </span>
          </div>
          <div className="px-3.5 py-1.5 bg-slate-50 border border-slate-200/80 rounded-lg text-center min-w-[90px]">
            <span className="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wider block">Avg CIE</span>
            <span className="text-base font-bold font-mono tabular-nums text-blue-600">
              {effectiveProfile.avgIA}%
            </span>
          </div>
        </div>
      </div>

      {/* Early Alert Notification Strip (if any alert) */}
      {effectiveAlerts.length > 0 && (
        <div className="bg-rose-50/80 border border-rose-200 rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1 rounded bg-rose-600 text-white shrink-0">
              <AlertTriangle size={14} />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-rose-950 font-mono mr-1.5">{effectiveAlerts[0].subjectCode}</span>
              <span className="text-rose-900 font-medium">{effectiveAlerts[0].title}</span>
              <span className="text-rose-600 text-[11px] ml-1.5">({effectiveAlerts[0].recommendedAction})</span>
            </div>
          </div>
          <button
            onClick={() => {
              setCurrentPage('my-academics');
              setAcademicsTab('attendance');
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1 rounded-lg transition-colors shrink-0 self-start sm:self-auto flex items-center gap-1 shadow-2xs"
          >
            <span>What-If Plan</span> <ChevronRight size={12} />
          </button>
        </div>
      )}

      {/* 4 Compact Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div
          onClick={() => {
            setCurrentPage('my-academics');
            setAcademicsTab('attendance');
          }}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Attendance</span>
            <div className="p-1 rounded bg-emerald-50 text-emerald-600">
              <CalendarCheck size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{effectiveProfile.overallAttendance}%</div>
          <div className="text-[10px] text-slate-400 font-medium mt-0.5">
            <span className="font-mono">{effectiveProfile.attendedClasses}/{effectiveProfile.totalClasses}</span> lectures
          </div>
          <div className="w-full bg-slate-100 h-1 rounded-full mt-2 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${effectiveProfile.overallAttendance}%` }} />
          </div>
        </div>

        <div
          onClick={() => {
            setCurrentPage('my-academics');
            setAcademicsTab('ia-marks');
          }}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">IA Average</span>
            <div className="p-1 rounded bg-blue-50 text-blue-600">
              <Award size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">{effectiveProfile.avgIA}%</div>
          <div className="text-[10px] text-emerald-600 font-medium mt-0.5">
            {isLive && effectiveIAMarks.length === 0 ? 'No marks recorded' : 'Passing: Above 40%'}
          </div>
          <div className="w-full bg-slate-100 h-1 rounded-full mt-2 overflow-hidden">
            <div className="bg-blue-600 h-full rounded-full" style={{ width: `${effectiveProfile.avgIA}%` }} />
          </div>
        </div>

        <div
          onClick={() => {
            setCurrentPage('my-academics');
            setAcademicsTab('assignments');
          }}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Assignments</span>
            <div className="p-1 rounded bg-purple-50 text-purple-600">
              <ClipboardList size={13} />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
            {effectiveAssignments.length === 0 ? '0 Pending' : `${effectiveAssignments.length} Tasks`}
          </div>
          <div className="text-[10px] text-amber-600 font-medium mt-0.5">
            {effectiveAssignments.length === 0 ? 'No pending tasks' : 'Coursework items'}
          </div>
          <div className="w-full bg-slate-100 h-1 rounded-full mt-2 overflow-hidden">
            <div className="bg-purple-600 h-full rounded-full" style={{ width: effectiveAssignments.length === 0 ? '0%' : '66%' }} />
          </div>
        </div>

        <div
          onClick={() => setCurrentPage('profile')}
          className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Mentor</span>
            <div className="p-1 rounded bg-slate-100 text-slate-700">
              <User size={13} />
            </div>
          </div>
          <div className="text-sm font-bold text-slate-900 line-clamp-1">{effectiveProfile.mentorName}</div>
          <div className="text-[10px] text-slate-400 font-medium mt-0.5">
            {isLive ? 'Contact Department' : 'Cabin CS-304 · Wed 3–4 PM'}
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[10px] text-blue-600 font-semibold">
            <span>View Profile</span> <ChevronRight size={10} />
          </div>
        </div>
      </div>

      {/* Course-Wise Attendance Grid */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h2 className="font-bold text-slate-900 uppercase tracking-wider text-xs">
            Course-Wise Attendance Status
          </h2>
          {effectiveAttendance.length > 0 && (
            <button
              onClick={() => setIsDisputeModalOpen(true)}
              className="font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <HelpCircle size={12} />
              <span>Dispute Record</span>
            </button>
          )}
        </div>

        {effectiveAttendance.length === 0 ? (
          <div className="p-8 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <CalendarCheck size={20} />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm text-slate-800">No Attendance Records Found</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {isLive
                  ? liveEnrollment
                    ? 'Your classroom enrollment is active, but your instructors have not yet entered attendance for your subjects.'
                    : livePendingRequest
                    ? `Your enrollment request for "${livePendingRequest.classroomName}" is awaiting Class Teacher approval.`
                    : 'You are not yet enrolled in any classroom. Join your class using the access code provided by your Class Teacher to see course attendance.'
                  : 'No attendance records are currently configured for this view.'}
              </p>
            </div>
            {isLive && !liveEnrollment && (
              <button
                onClick={() => setIsJoinModalOpen(true)}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors shadow-2xs"
              >
                <UserPlus size={13} />
                <span>Join Classroom</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {effectiveAttendance.map((sub) => {
              const isCritical = sub.percentage < 75;
              const isWarning = sub.percentage >= 75 && sub.percentage < 80;

              return (
                <div
                  key={sub.subjectCode}
                  className="p-3 rounded-lg border border-slate-200/80 bg-slate-50/40 hover:bg-white hover:border-slate-300 transition-colors space-y-2 flex flex-col justify-between text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.2 rounded">
                        {sub.subjectCode}
                      </span>
                      <span
                        className={`text-[11px] font-bold font-mono tabular-nums px-1.5 py-0.2 rounded ${
                          isCritical
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : isWarning
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {sub.percentage}%
                      </span>
                    </div>
                    <h3 className="font-bold text-xs text-slate-900 line-clamp-1">{sub.subjectName}</h3>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                      <span className="font-mono">{sub.attended} / {sub.total} classes</span>
                      <span className="truncate max-w-[110px]">{sub.teacherName}</span>
                    </div>

                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCritical ? 'bg-rose-500' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${sub.percentage}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Latest Announcements & Notices Preview */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Megaphone size={14} className="text-blue-600" />
            <span>Campus Announcements & Circulars</span>
            <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.2 rounded-full border border-blue-200">
              {announcements.length}
            </span>
          </div>
          <button
            onClick={() => setCurrentPage('announcements')}
            className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-0.5 hover:underline"
          >
            <span>View All</span>
            <ChevronRight size={12} />
          </button>
        </div>

        {announcements.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400 bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
            No active announcements or circulars for your department.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {announcements.slice(0, 2).map((ann) => (
              <div
                key={ann.id}
                onClick={() => setCurrentPage('announcements')}
                className="p-3 rounded-lg border border-slate-200/80 bg-slate-50/40 hover:bg-blue-50/30 hover:border-blue-200 transition-all cursor-pointer space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded border ${
                    ann.priority === 'urgent'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : ann.priority === 'high'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {ann.priority}
                  </span>
                  <span className="text-[10px] text-slate-400">{ann.date || ann.createdAt?.split('T')[0]}</span>
                </div>
                <h4 className="font-bold text-xs text-slate-900 line-clamp-1">{ann.title}</h4>
                <p className="text-[11px] text-slate-600 line-clamp-2">{ann.content}</p>
                <p className="text-[10px] text-slate-400 font-medium pt-1 border-t border-slate-100">
                  By {ann.authorName} ({ann.authorRole})
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  /* =========================================================================================
     2. MY PROFILE VIEW (CONSOLIDATED)
     - Consolidates all student information into one complete profile
     - Removed Admission Category option
     - Removed Guardian Details, Address, and Campus ID fields
  ========================================================================================= */
  const renderProfile = () => (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-xs space-y-6">
        {/* Profile Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <UserAvatar name={effectiveProfile.name} size="xl" variant="dark" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                  Undergraduate Student
                </span>
                <span className="text-xs text-slate-500 font-mono flex items-center gap-1.5">
                  <span>USN:</span>
                  {effectiveProfile.usn ? (
                    <strong className="text-slate-800 font-bold bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                      {effectiveProfile.usn}
                    </strong>
                  ) : (
                    <button
                      onClick={openEditProfileModal}
                      className="text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded font-bold transition-colors cursor-pointer"
                      title="Set your official University Seat Number"
                    >
                      + Set Official USN
                    </button>
                  )}
                </span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-1">{effectiveProfile.name}</h2>
              <p className="text-xs text-slate-500 font-medium">
                Bachelor of Engineering in {effectiveProfile.branch} · {effectiveProfile.classroom}
              </p>
            </div>
          </div>
          <button
            onClick={openEditProfileModal}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-md transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <User size={13} />
            <span>Edit Profile</span>
          </button>
        </div>

        {/* Section 1: Academic & University Registration */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Academic & University Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">College Affiliation</span>
              <p className="text-slate-900 font-semibold">{effectiveProfile.college}</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">University Scheme</span>
              <p className="text-slate-900 font-semibold">VTU Belagavi (2022 Scheme)</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">Classroom Assigned</span>
              <p className="text-slate-900 font-semibold">{effectiveProfile.classroom}</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">Student Email</span>
              <p className="text-slate-900 font-semibold truncate">{effectiveProfile.email || '—'}</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">Contact Mobile</span>
              <p className="text-slate-900 font-mono font-semibold">{effectiveProfile.phone}</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">Department / Branch</span>
              <p className="text-slate-900 font-semibold truncate">{effectiveProfile.branch}</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-0.5">
              <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider">Semester & Section</span>
              <p className="text-slate-900 font-semibold">
                {effectiveProfile.semester ? `Semester ${effectiveProfile.semester}` : 'Semester Unassigned'} · {effectiveProfile.section && effectiveProfile.section !== 'Unassigned' ? `Section ${effectiveProfile.section}` : 'Section Unassigned'}
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Assigned Faculty Mentor */}
        <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
              <User size={16} />
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">Assigned Faculty Mentor</span>
              <p className="text-sm font-bold text-slate-900">{effectiveProfile.mentorName}</p>
              <p className="text-xs text-slate-500">
                {effectiveProfile.mentorDesignation}
                {effectiveProfile.mentorEmail ? ` · ${effectiveProfile.mentorEmail}` : ''}
              </p>
            </div>
          </div>
          {effectiveProfile.mentorEmail ? (
            <a
              href={`mailto:${effectiveProfile.mentorEmail}?subject=Academio%20Academic%20Mentorship%20Query`}
              onClick={() => showToast(`Opening mail client for mentor: ${effectiveProfile.mentorEmail}`, 'info')}
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-md text-xs font-semibold hover:bg-slate-50 transition-colors self-start sm:self-auto shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
              title={`Compose email to mentor (${effectiveProfile.mentorEmail})`}
            >
              <Mail size={13} /> Message Mentor
            </a>
          ) : (
            <span className="text-[11px] text-slate-400 font-medium">Faculty allocation in progress</span>
          )}
        </div>

        {/* Section 3: VTU CGPA & Academic History */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Academic Record & Standing</h3>
            <span className="text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2.5 py-0.5 rounded">
              Cumulative CGPA: {effectiveProfile.cgpa}
            </span>
          </div>

          {isLive ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">Aggregate Attendance</span>
                <span className="text-slate-900 font-mono font-bold text-sm mt-0.5 block">{effectiveProfile.overallAttendance}%</span>
                <span className={`text-[10px] font-medium ${effectiveProfile.overallAttendance >= 75 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {effectiveAttendance.length > 0 ? (effectiveProfile.overallAttendance >= 75 ? 'Cutoff Satisfied' : 'Shortage') : 'Pending'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">Lectures Count</span>
                <span className="text-slate-900 font-mono font-bold text-sm mt-0.5 block">
                  {effectiveProfile.attendedClasses} / {effectiveProfile.totalClasses}
                </span>
                <span className="text-[10px] text-slate-500 font-medium">Attended/Held</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">CIE Performance</span>
                <span className="text-slate-900 font-mono font-bold text-sm mt-0.5 block">{effectiveProfile.avgIA}%</span>
                <span className="text-[10px] text-blue-700 font-medium">Continuous Eval</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">Enrollment</span>
                <span className="text-slate-900 font-bold text-xs mt-1 block truncate">
                  {liveEnrollment ? 'Active' : livePendingRequest ? 'Pending' : 'Unenrolled'}
                </span>
                <span className="text-[10px] text-emerald-700 font-medium">Regular Standing</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">Sem 1 SGPA</span>
                <span className="text-slate-900 font-mono font-bold text-sm mt-0.5 block">8.42</span>
                <span className="text-[10px] text-emerald-700 font-medium">Distinction</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">Sem 2 SGPA</span>
                <span className="text-slate-900 font-mono font-bold text-sm mt-0.5 block">8.65</span>
                <span className="text-[10px] text-emerald-700 font-medium">Distinction</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">Sem 3 SGPA</span>
                <span className="text-slate-900 font-mono font-bold text-sm mt-0.5 block">8.15</span>
                <span className="text-[10px] text-emerald-700 font-medium">Distinction</span>
              </div>
              <div className="p-3 bg-blue-50 text-blue-900 rounded-lg border border-blue-200">
                <span className="text-blue-600 block text-[10px] font-semibold uppercase">Sem 4 SGPA</span>
                <span className="text-blue-950 font-mono font-bold text-sm mt-0.5 block">8.50</span>
                <span className="text-[10px] text-blue-700 font-medium">Distinction</span>
              </div>
            </div>
          )}

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200/80 text-xs space-y-1">
            <h4 className="font-semibold text-slate-900">University Examination Standing</h4>
            <p className="text-slate-600 leading-relaxed">
              {isLive ? (
                effectiveAttendance.length > 0 ? (
                  <>
                    VTU regulations require a minimum 75% aggregate attendance and passing CIE score to generate the Hall Ticket for Semester End Examinations (SEE). Current verified portal attendance stands at <strong className="text-slate-900">{effectiveProfile.overallAttendance}%</strong>.
                  </>
                ) : (
                  <>
                    Student is registered under <strong className="text-slate-900">{effectiveProfile.branch}</strong>. Official university semester grade transcripts are synchronized upon publication by the Registrar (Evaluation).
                  </>
                )
              ) : (
                <>
                  VTU Belagavi criteria mandates zero active backlogs to remain eligible for 7th-semester campus placements. Current record shows <strong className="text-emerald-700">0 backlogs</strong> with 100% credit completion (88/88 earned credits).
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Account Session & Sign Out Card */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-md bg-slate-100 text-slate-600">
              <LogOut size={14} />
            </span>
            <h4 className="text-xs font-bold text-slate-900">Account Session & Logout</h4>
          </div>
          <p className="text-xs text-slate-500 max-w-xl">
            Sign out of the Academio Student Portal on this device.
          </p>
        </div>
        <button
          onClick={() => setIsLogoutModalOpen(true)}
          className="px-3.5 py-1.5 rounded-md bg-white hover:bg-rose-50 text-rose-700 font-semibold text-xs flex items-center gap-1.5 transition-colors border border-rose-200 shrink-0 cursor-pointer shadow-2xs"
        >
          <LogOut size={13} />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Edit Profile Modal */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                  <User size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Student Profile & Settings</h3>
                  <p className="text-[10px] text-slate-500">Update permitted student information and contact details</p>
                </div>
              </div>
              <button
                onClick={() => setIsEditProfileOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {profileSaveError && (
              <div className="mt-3 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 text-rose-600 mt-0.5" />
                <span className="leading-relaxed">{profileSaveError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4 py-3 text-xs">
              {/* Section A: Personal Information (Student Editable) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                  <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                    Personal Information
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">Editable by Student</span>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={profileEditForm.name}
                    onChange={e => setProfileEditForm({ ...profileEditForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white"
                    placeholder="e.g. Rahul Sharma"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-semibold">
                      University Seat Number (USN)
                    </label>
                    {currentUser?.profile?.usn ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                        <ShieldCheck size={10} />
                        Verified & Immutable
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                        One-Time Submission
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    disabled={Boolean(isLive && currentUser?.profile?.usn && currentUser.profile.usn.trim() !== '')}
                    value={profileEditForm.usn}
                    onChange={e => setProfileEditForm({ ...profileEditForm, usn: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold uppercase focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    placeholder="e.g. 2JH22CS084"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {currentUser?.profile?.usn
                      ? 'USN is permanently registered in university records. Contact the administration for official corrections.'
                      : 'Enter your official university registration number. Once saved, it cannot be modified.'}
                  </p>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Contact Mobile</label>
                  <input
                    type="tel"
                    value={profileEditForm.phone}
                    onChange={e => setProfileEditForm({ ...profileEditForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white"
                    placeholder="e.g. +91 9876543210"
                  />
                </div>

                {/* Guardian Details & Notification Preferences (Phase 6) */}
                <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[11px] text-blue-900 uppercase tracking-wider">
                      Guardian & Emergency Contact
                    </span>
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                      Communication Settings
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-700 font-semibold text-[10.5px] mb-0.5">Guardian Name</label>
                      <input
                        type="text"
                        value={profileEditForm.guardianName}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianName: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        placeholder="e.g. Ramesh Sharma"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold text-[10.5px] mb-0.5">Relationship</label>
                      <input
                        type="text"
                        value={profileEditForm.guardianRelation}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianRelation: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        placeholder="e.g. Father, Mother"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-700 font-semibold text-[10.5px] mb-0.5">Guardian Phone</label>
                      <input
                        type="tel"
                        value={profileEditForm.guardianPhone}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianPhone: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        placeholder="+91 98765 00000"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold text-[10.5px] mb-0.5">Guardian Email</label>
                      <input
                        type="email"
                        value={profileEditForm.guardianEmail}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianEmail: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        placeholder="guardian@example.com"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold text-[10.5px] mb-1">Preferred Alert Channel</label>
                    <select
                      value={profileEditForm.preferredContactMethod}
                      onChange={e => setProfileEditForm({ ...profileEditForm, preferredContactMethod: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                    >
                      <option value="in_app">In-App Notifications (Default)</option>
                      <option value="email">Direct Email Summaries</option>
                      <option value="sms">SMS Alerts</option>
                      <option value="whatsapp">WhatsApp Notifications</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section B: Institutional Record (Admin Controlled) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <Lock size={12} className="text-slate-500" />
                    <span className="font-bold text-[11px] uppercase tracking-wider">
                      Institutional Record
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                    Admin Managed
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200/80 text-[11px]">
                  <div>
                    <span className="text-slate-400 font-medium block text-[9.5px] uppercase">College Affiliation</span>
                    <span className="text-slate-700 font-semibold">{effectiveProfile.college}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block text-[9.5px] uppercase">Department / Branch</span>
                    <span className="text-slate-700 font-semibold truncate block">{effectiveProfile.branch}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block text-[9.5px] uppercase">Enrolled Semester</span>
                    <span className="text-slate-700 font-semibold">
                      {effectiveProfile.semester ? `Semester ${effectiveProfile.semester}` : 'Unassigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block text-[9.5px] uppercase">Section / Classroom</span>
                    <span className="text-slate-700 font-semibold">{effectiveProfile.section || 'Unassigned'}</span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Institutional affiliations and semester allocations are managed by your department administration. Contact the Academic Section for enrollment adjustments.
                </p>
              </div>

              {/* Academic Security Guarantee */}
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-lg text-[11px] text-blue-800 space-y-1">
                <p className="font-semibold flex items-center gap-1">
                  <ShieldCheck size={13} className="text-blue-600 shrink-0" />
                  Academic Security Guarantee
                </p>
                <p className="text-blue-700/80 leading-relaxed">
                  Role assignments and verified academic marks remain read-only. Updates are persisted securely to your Supabase profile row under Row Level Security.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={() => setIsEditProfileOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {isSavingProfile ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  /* =========================================================================================
     3. MY ACADEMICS (Attendance, IA Marks, Assignments)
     - Assignments display ONLY the assignment deadline in the relevant section
  ========================================================================================= */
  const renderMyAcademics = () => (
    <div className="space-y-6">
      {/* Header and Sub-Tab Navigation */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-gray-900">My Academics</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage attendance records, internal assessments, coursework assignments, and correction disputes.
          </p>
        </div>

        {/* Action Button depending on active tab */}
        {academicsTab === 'attendance' && effectiveAttendance.length > 0 && (
          <button
            onClick={() => {
              const defaultSub = isLive
                ? (classroomAssignedSubjects[0] || { id: '', code: effectiveAttendance[0]?.subjectCode, name: effectiveAttendance[0]?.subjectName })
                : { id: '', code: effectiveAttendance[0]?.subjectCode || '21CS52', name: effectiveAttendance[0]?.subjectName || 'Computer Networks' };
              setDisputeForm({
                subjectId: defaultSub.id || '',
                subjectCode: defaultSub.code || '21CS52',
                subjectName: defaultSub.name || 'Computer Networks',
                type: 'attendance',
                itemReference: '',
                originalValue: 'Absent',
                requestedValue: 'Present',
                details: ''
              });
              setIsDisputeModalOpen(true);
            }}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 self-start sm:self-auto"
          >
            <HelpCircle size={14} /> Raise Attendance Dispute
          </button>
        )}
        {academicsTab === 'ia-marks' && effectiveIAMarks.length > 0 && (
          <button
            onClick={() => {
              const defaultSub = isLive
                ? (classroomAssignedSubjects[0] || { id: '', code: effectiveIAMarks[0]?.subjectCode, name: effectiveIAMarks[0]?.subjectName })
                : { id: '', code: effectiveIAMarks[0]?.subjectCode || '21CS52', name: effectiveIAMarks[0]?.subjectName || 'Computer Networks' };
              setDisputeForm({
                subjectId: defaultSub.id || '',
                subjectCode: defaultSub.code || '21CS52',
                subjectName: defaultSub.name || 'Computer Networks',
                type: 'ia_marks',
                itemReference: 'IA-1',
                originalValue: 'CIE Score discrepancy',
                requestedValue: 'Recalculated Marks',
                details: ''
              });
              setIsDisputeModalOpen(true);
            }}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 self-start sm:self-auto"
          >
            <HelpCircle size={14} /> Dispute IA Score
          </button>
        )}
        {academicsTab === 'assignments' && (
          <button
            onClick={() => {
              const defaultSub = isLive
                ? (classroomAssignedSubjects[0] || { id: '', code: '21CS52', name: 'Computer Networks' })
                : { id: '', code: '21CS52', name: 'Computer Networks' };
              setDisputeForm({
                subjectId: defaultSub.id || '',
                subjectCode: defaultSub.code || '21CS52',
                subjectName: defaultSub.name || 'Computer Networks',
                type: 'assignment_marks',
                itemReference: 'Assignment 1',
                originalValue: '0/20',
                requestedValue: '18/20',
                details: ''
              });
              setIsDisputeModalOpen(true);
            }}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 self-start sm:self-auto"
          >
            <HelpCircle size={14} /> Dispute Assignment Mark
          </button>
        )}
        {academicsTab === 'corrections' && (
          <button
            onClick={() => {
              const defaultSub = isLive
                ? (classroomAssignedSubjects[0] || { id: '', code: '21CS52', name: 'Computer Networks' })
                : { id: '', code: '21CS52', name: 'Computer Networks' };
              setDisputeForm({
                subjectId: defaultSub.id || '',
                subjectCode: defaultSub.code || '21CS52',
                subjectName: defaultSub.name || 'Computer Networks',
                type: 'attendance',
                itemReference: '',
                originalValue: '',
                requestedValue: '',
                details: ''
              });
              setIsDisputeModalOpen(true);
            }}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 self-start sm:self-auto"
          >
            <HelpCircle size={14} /> Raise New Dispute
          </button>
        )}
        <button
          onClick={() => {
            const subjectsList = effectiveAttendance.map(a => {
              const matchedIA = effectiveIAMarks.find(m => m.subjectCode === a.subjectCode);
              return {
                code: a.subjectCode,
                name: a.subjectName,
                attendancePercent: a.percentage,
                classesAttended: a.attended,
                classesHeld: a.total,
                ia1Marks: matchedIA?.ia1,
                ia2Marks: matchedIA?.ia2,
                totalMarks: matchedIA?.totalMarks,
                maxMarks: matchedIA?.maxTotal,
              };
            });
            printStudentReportCardPDF({
              studentName: effectiveProfile.name,
              usn: effectiveProfile.usn,
              collegeName: effectiveProfile.college,
              department: effectiveProfile.branch,
              semester: effectiveProfile.semester,
              section: effectiveProfile.section,
              academicYear: effectiveProfile.academicYear,
              overallAttendance: effectiveProfile.overallAttendance,
              totalAttended: effectiveProfile.attendedClasses,
              totalHeld: effectiveProfile.totalClasses,
              avgIA: Number(effectiveProfile.avgIA),
              subjects: subjectsList,
            });
          }}
          className="border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs active:scale-95 self-start sm:self-auto"
          title="Print official VTU format term report card"
        >
          <FileText size={14} className="text-emerald-700" /> Print Report Card
        </button>
      </div>

      {/* Sub-Tabs: Attendance, IA Marks, Assignments, Corrections */}
      <div className="flex border-b border-gray-200 bg-white px-3 sm:px-6 rounded-2xl shadow-sm gap-3 sm:gap-6 text-xs font-bold overflow-x-auto no-scrollbar whitespace-nowrap">
        <button
          onClick={() => setAcademicsTab('attendance')}
          className={`py-3.5 sm:py-4 border-b-2 transition-all flex items-center gap-1.5 sm:gap-2 shrink-0 ${
            academicsTab === 'attendance'
              ? 'border-black text-black'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <CalendarCheck size={16} />
          <span>Attendance Ledger</span>
        </button>
        <button
          onClick={() => setAcademicsTab('ia-marks')}
          className={`py-4 border-b-2 transition-all flex items-center gap-2 ${
            academicsTab === 'ia-marks'
              ? 'border-black text-black'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <Award size={16} />
          <span>Internal Assessment (CIE) Marks</span>
          {effectiveIAMarks.length > 0 && (
            <span className="bg-blue-100 text-blue-800 text-[10px] font-black px-1.5 py-0.2 rounded-full">
              {effectiveIAMarks.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setAcademicsTab('assignments')}
          className={`py-4 border-b-2 transition-all flex items-center gap-2 ${
            academicsTab === 'assignments'
              ? 'border-black text-black'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <ClipboardList size={16} />
          <span>Assignments & Deadlines</span>
          <span className="bg-purple-100 text-purple-800 text-[10px] font-black px-1.5 py-0.2 rounded-full">
            {effectiveAssignments.length} Due
          </span>
        </button>
        <button
          onClick={() => setAcademicsTab('corrections')}
          className={`py-4 border-b-2 transition-all flex items-center gap-2 ${
            academicsTab === 'corrections'
              ? 'border-black text-black'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <MessageSquare size={16} />
          <span>Disputes & Correction Tickets</span>
          {effectiveStudentCorrectionRequests.length > 0 && (
            <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-1.5 py-0.2 rounded-full">
              {effectiveStudentCorrectionRequests.filter(r => r.status === 'pending').length} Open
            </span>
          )}
        </button>
        <button
          onClick={() => setAcademicsTab('timetable')}
          className={`py-4 border-b-2 transition-all flex items-center gap-2 ${
            academicsTab === 'timetable'
              ? 'border-black text-black'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <Calendar size={16} />
          <span>Weekly Timetable</span>
        </button>
      </div>

      {/* TAB 1: ATTENDANCE LEDGER */}
      {academicsTab === 'attendance' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="size-16 rounded-2xl bg-emerald-500 text-white flex flex-col items-center justify-center font-black">
                <span className="text-lg leading-tight">{effectiveProfile.overallAttendance}%</span>
                <span className="text-[9px] uppercase font-bold text-emerald-100">Overall</span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-gray-900">Cumulative Attendance Record</h3>
                <p className="text-xs text-gray-500">
                  {effectiveProfile.attendedClasses} attended out of {effectiveProfile.totalClasses} total lectures held
                </p>
                <div className="flex items-center gap-2 mt-1">
                  {effectiveAttendance.length > 0 ? (
                    effectiveProfile.overallAttendance >= 75 ? (
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                        Above 75.0% Mandatory Cutoff
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md">
                        Below 75.0% Mandatory Cutoff
                      </span>
                    )
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                      Attendance Ledger Pending
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="p-3 bg-blue-50 text-blue-900 rounded-xl border border-blue-100 text-xs font-medium max-w-sm">
              <ShieldCheck size={16} className="text-blue-600 mb-1" />
              VTU regulations mandate minimum 75% attendance in theory and 85% in laboratory subjects to sit for SEE.
            </div>
          </div>

          {effectiveAttendance.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-gray-100 shadow-sm text-center space-y-3">
              <div className="size-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <CalendarCheck size={24} />
              </div>
              <h4 className="font-bold text-sm text-gray-900">No Attendance Records Found</h4>
              <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
                {isLive
                  ? 'No subject attendance records have been registered for your account in the current term.'
                  : 'No attendance records are currently configured for this view.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {effectiveAttendance.map((sub) => {
                const isShortage = sub.percentage < 75;
                const isBorderline = sub.percentage >= 75 && sub.percentage < 80;

                return (
                  <div
                    key={sub.subjectCode}
                    className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-black bg-gray-900 text-white px-2 py-0.5 rounded">
                          {sub.subjectCode}
                        </span>
                        <span
                          className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                            isShortage
                              ? 'bg-rose-100 text-rose-800'
                              : isBorderline
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {sub.percentage}%
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-sm text-gray-900 line-clamp-1">{sub.subjectName}</h4>
                        <p className="text-xs text-gray-400 font-medium mt-0.5">Faculty: {sub.teacherName}</p>
                      </div>

                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-xs text-gray-600 font-semibold">
                          <span>Attendance Count:</span>
                          <span>{sub.attended} / {sub.total} classes</span>
                        </div>
                        <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isShortage ? 'bg-rose-500' : isBorderline ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${sub.percentage}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-gray-400">Ledger: Live</span>
                      <button
                        onClick={() => {
                          setDisputeForm({
                            subjectCode: sub.subjectCode,
                            subjectName: sub.subjectName,
                            type: 'attendance',
                            originalValue: `Attendance: ${sub.percentage}% (${sub.attended}/${sub.total})`,
                            requestedValue: 'Attendance re-check requested',
                            details: ''
                          });
                          setIsDisputeModalOpen(true);
                        }}
                        className="text-blue-600 font-bold hover:underline"
                      >
                        Dispute Record
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERNAL ASSESSMENT (CIE) MARKS */}
      {academicsTab === 'ia-marks' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-base text-gray-900">Continuous Internal Evaluation (CIE) Record</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Evaluations conducted in accordance with VTU 2022 Scheme (Out of 50 per course).
              </p>
            </div>
            <div className="text-xs font-bold text-gray-500">
              {isLive ? (
                effectiveIAMarks.length > 0 ? (
                  <>Average Score: <strong className="text-gray-900">{effectiveProfile.avgIA}%</strong></>
                ) : (
                  <span className="text-slate-400">Institutional Ledger</span>
                )
              ) : (
                <>Department Average: <strong className="text-gray-900">37.1 / 50</strong></>
              )}
            </div>
          </div>

          {effectiveIAMarks.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-gray-100 shadow-sm text-center space-y-3">
              <div className="size-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Award size={24} />
              </div>
              <h4 className="font-bold text-sm text-gray-900">No CIE Records Published</h4>
              <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
                {isLive
                  ? 'Continuous Internal Evaluation marks will be displayed here once your subject teachers grade and publish assessments in Supabase.'
                  : 'No internal assessment marks available.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {effectiveIAMarks.map((ia) => (
                <div key={ia.subjectCode} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                    <div>
                      <span className="font-mono text-xs font-black bg-gray-900 text-white px-2 py-0.5 rounded">
                        {ia.subjectCode}
                      </span>
                      <h4 className="font-bold text-sm text-gray-900 mt-1">{ia.subjectName}</h4>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black text-blue-600">
                        {ia.totalMarks} <span className="text-xs text-gray-400 font-normal">/ {ia.maxTotal}</span>
                      </span>
                      <span className="block text-[10px] font-bold text-emerald-600">
                        {ia.percentage}% • Grade {ia.grade}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                    <div className="p-2.5 bg-gray-50 rounded-xl">
                      <span className="text-gray-400 text-[10px] font-bold block">IA-1 ({ia.ia1Max})</span>
                      <span className="font-black text-gray-900 text-sm">{ia.ia1}</span>
                    </div>
                    <div className="p-2.5 bg-gray-50 rounded-xl">
                      <span className="text-gray-400 text-[10px] font-bold block">IA-2 ({ia.ia2Max})</span>
                      <span className="font-black text-gray-900 text-sm">{ia.ia2}</span>
                    </div>
                    <div className="p-2.5 bg-gray-50 rounded-xl">
                      <span className="text-gray-400 text-[10px] font-bold block">Assignment</span>
                      <span className="font-black text-gray-900 text-sm">{ia.assignmentScore}</span>
                    </div>
                    <div className="p-2.5 bg-gray-50 rounded-xl">
                      <span className="text-gray-400 text-[10px] font-bold block">Class Avg</span>
                      <span className="font-black text-gray-900 text-sm">{ia.classAverage}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ASSIGNMENTS & DEADLINES (ONLY DEADLINE DISPLAYED) */}
      {academicsTab === 'assignments' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-500">Filter By Status:</span>
              {(['all', 'pending', 'submitted', 'graded'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setAssignmentFilter(f)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold capitalize transition-all ${
                    assignmentFilter === f
                      ? 'bg-black text-white'
                      : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {isLive && (
                <button
                  onClick={() => fetchAssignments()}
                  disabled={assignmentsLoading}
                  className="px-3 py-1 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  title="Refresh coursework assignments"
                >
                  <RefreshCw size={12} className={assignmentsLoading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              )}
              <span className="text-xs text-gray-400 font-medium">
                Showing {effectiveAssignments.length} Total Coursework Tasks
              </span>
            </div>
          </div>

          {assignmentsError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center justify-between gap-3">
              <span>Error loading assignments: {assignmentsError}</span>
              <button
                onClick={() => fetchAssignments()}
                className="px-3 py-1 bg-rose-600 text-white rounded-lg font-bold hover:bg-rose-700 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {assignmentsLoading ? (
            <div className="bg-white p-12 rounded-2xl border border-gray-100 shadow-sm text-center space-y-3">
              <Loader2 size={24} className="animate-spin mx-auto text-gray-400" />
              <p className="text-xs text-gray-500">Loading assignments and coursework deadlines...</p>
            </div>
          ) : effectiveAssignments.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-gray-100 shadow-sm text-center space-y-3">
              <div className="size-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ClipboardList size={24} />
              </div>
              <h4 className="font-bold text-sm text-gray-900">No Coursework Tasks Pending</h4>
              <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
                {isLive
                  ? 'There are currently no active assignment submissions or coursework deadlines assigned to your enrolled subjects.'
                  : 'No assignments found matching the filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {effectiveAssignments
                .filter(asg => {
                  if (assignmentFilter === 'all') return true;
                  if (assignmentFilter === 'pending') return asg.studentSubmissionStatus !== 'submitted' && asg.studentSubmissionStatus !== 'graded';
                  return asg.studentSubmissionStatus === assignmentFilter;
                })
                .map((asg) => {
                  const isSubmitted = asg.studentSubmissionStatus === 'submitted' || asg.studentSubmissionStatus === 'graded';
                  return (
                    <div key={asg.id} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-black bg-gray-900 text-white px-2 py-0.5 rounded">
                            {asg.subjectCode}
                          </span>
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                              asg.studentSubmissionStatus === 'graded'
                                ? 'bg-purple-100 text-purple-800'
                                : isSubmitted
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {asg.studentSubmissionStatus || 'Pending'}
                          </span>
                        </div>

                        <h3 className="font-bold text-sm text-gray-900">{asg.title}</h3>
                        <p className="text-xs text-gray-500 font-medium leading-relaxed">{asg.description}</p>
                      </div>

                      {/* Meta section: Displays ONLY the assignment deadline */}
                      <div className="space-y-3 pt-3 border-t border-gray-100 text-xs">
                        <div className="flex items-center justify-between font-semibold">
                          <span className="text-gray-400">Deadline:</span>
                          <span className="text-gray-900 font-bold flex items-center gap-1.5">
                            <Clock size={13} className="text-amber-600" />
                            {asg.dueDate}
                          </span>
                        </div>

                        {asg.attachmentPath && (
                          <button
                            type="button"
                            onClick={async () => {
                              const url = await downloadAssignmentFile(asg.attachmentPath!);
                              if (url) window.open(url, '_blank');
                            }}
                            className="w-full py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 font-bold text-[11px] rounded-xl border border-gray-200 transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Download size={12} /> View Assignment Brief / Attachment
                          </button>
                        )}

                        {!isSubmitted ? (
                          <button
                            onClick={() => setSelectedAssignmentToSubmit(asg)}
                            className="w-full py-2 bg-black hover:bg-gray-800 text-white font-bold text-xs rounded-xl transition-all shadow-sm active:scale-95"
                          >
                            Upload Solution
                          </button>
                        ) : (
                          <button
                            disabled
                            className="w-full py-2 bg-gray-100 text-gray-500 font-bold text-xs rounded-xl cursor-default"
                          >
                            Submitted ✓
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DISPUTES & CORRECTION TICKETS */}
      {academicsTab === 'corrections' && (
        <div className="space-y-6">
          {/* Header & Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-500">Filter By Status:</span>
              {(['all', 'pending', 'approved', 'rejected'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => setCorrectionsStatusFilter(st)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold capitalize transition-all ${
                    correctionsStatusFilter === st
                      ? 'bg-black text-white'
                      : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {st === 'all' ? 'All Tickets' : st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {isLive && (
                <button
                  onClick={loadStudentCorrections}
                  disabled={isLoadingCorrections}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold flex items-center gap-1.5"
                  title="Refresh tickets"
                >
                  <RefreshCw size={12} className={isLoadingCorrections ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              )}
              <button
                onClick={() => {
                  const defaultSub = isLive
                    ? (classroomAssignedSubjects[0] || { id: '', code: '21CS52', name: 'Computer Networks' })
                    : { id: '', code: '21CS52', name: 'Computer Networks' };
                  setDisputeForm({
                    subjectId: defaultSub.id || '',
                    subjectCode: defaultSub.code,
                    subjectName: defaultSub.name,
                    type: 'attendance',
                    itemReference: '',
                    originalValue: '',
                    requestedValue: '',
                    details: ''
                  });
                  setIsDisputeModalOpen(true);
                }}
                className="bg-black hover:bg-gray-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <HelpCircle size={13} /> Raise New Dispute
              </button>
            </div>
          </div>

          {/* Loading State */}
          {isLoadingCorrections && (
            <div className="bg-white p-12 rounded-2xl border border-gray-100 shadow-sm text-center">
              <RefreshCw size={24} className="animate-spin text-gray-400 mx-auto mb-2" />
              <p className="text-xs text-gray-500 font-medium">Loading correction tickets from cloud ledger...</p>
            </div>
          )}

          {/* Error State */}
          {!isLoadingCorrections && correctionError && (
            <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-800 font-medium">
              <div className="flex items-center gap-2">
                <AlertCircle size={16} className="text-rose-600 shrink-0" />
                <span>{correctionError}</span>
              </div>
              <button
                onClick={loadStudentCorrections}
                className="px-3 py-1 bg-white border border-rose-300 rounded-lg text-rose-700 hover:bg-rose-100 font-bold"
              >
                Retry
              </button>
            </div>
          )}

          {/* Tickets List */}
          {!isLoadingCorrections && !correctionError && (
            <>
              {effectiveStudentCorrectionRequests.filter(r => correctionsStatusFilter === 'all' || r.status === correctionsStatusFilter).length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border border-gray-100 shadow-sm text-center">
                  <div className="w-12 h-12 rounded-2xl bg-gray-50 text-gray-400 flex items-center justify-center mx-auto mb-3">
                    <MessageSquare size={24} />
                  </div>
                  <h3 className="font-bold text-sm text-gray-900">
                    {correctionsStatusFilter === 'all' ? 'No Correction Tickets Found' : `No ${correctionsStatusFilter} disputes`}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                    {correctionsStatusFilter === 'all'
                      ? 'If you notice discrepancies in your attendance, test scores, or assignments, submit a ticket for faculty verification.'
                      : `There are currently no correction tickets marked as ${correctionsStatusFilter}.`}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {effectiveStudentCorrectionRequests
                    .filter(r => correctionsStatusFilter === 'all' || r.status === correctionsStatusFilter)
                    .map(req => {
                      const typeLabel =
                        req.type === 'attendance'
                          ? 'Attendance Discrepancy'
                          : req.type === 'ia_marks'
                          ? 'Internal Assessment (CIE)'
                          : 'Coursework Assignment';

                      return (
                        <div key={req.id} className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
                          {/* Header row */}
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-gray-100">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-mono font-bold text-gray-500">
                                  #{req.id.slice(0, 8)}
                                </span>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200">
                                  {typeLabel}
                                </span>
                                {req.itemReference && (
                                  <span className="text-[11px] font-medium text-gray-500">
                                    • Ref: <strong className="text-gray-700">{req.itemReference}</strong>
                                  </span>
                                )}
                              </div>
                              <h3 className="font-bold text-sm text-gray-900 mt-1">
                                {req.subjectCode} — {req.subjectName}
                              </h3>
                            </div>

                            <div className="flex items-center gap-2 self-start sm:self-auto">
                              {req.status === 'pending' && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                  <Clock size={12} className="text-amber-600" />
                                  Awaiting Faculty Review
                                </span>
                              )}
                              {req.status === 'approved' && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  <CheckCircle2 size={12} className="text-emerald-600" />
                                  Approved by Faculty
                                </span>
                              )}
                              {req.status === 'rejected' && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                                  <AlertCircle size={12} className="text-rose-600" />
                                  Dispute Rejected
                                </span>
                              )}
                              <span className="text-[11px] text-gray-400 font-mono">
                                {req.date}
                              </span>
                            </div>
                          </div>

                          {/* Values comparison */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                            <div>
                              <span className="text-gray-400 block text-[10px] font-sans font-bold uppercase">Portal Record</span>
                              <span className="font-semibold text-gray-800">{req.originalValue}</span>
                            </div>
                            <div>
                              <span className="text-emerald-600 block text-[10px] font-sans font-bold uppercase">Claimed Correct Value</span>
                              <span className="font-bold text-emerald-700">{req.requestedValue}</span>
                            </div>
                          </div>

                          {/* Student explanation */}
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase text-gray-400">Student Explanation & Proof</span>
                            <p className="text-xs text-gray-700 font-medium leading-relaxed bg-white p-3 rounded-xl border border-gray-100">
                              {req.details}
                            </p>
                          </div>

                          {/* Faculty Adjudication Note (if reviewed) */}
                          {req.status !== 'pending' && req.resolutionNote && (
                            <div className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                              req.status === 'approved'
                                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                                : 'bg-rose-50/60 border-rose-200 text-rose-950'
                            }`}>
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                                  {req.status === 'approved' ? (
                                    <>
                                      <CheckCircle2 size={13} className="text-emerald-600" />
                                      Faculty Verification Note
                                    </>
                                  ) : (
                                    <>
                                      <AlertCircle size={13} className="text-rose-600" />
                                      Faculty Rejection Reason
                                    </>
                                  )}
                                </span>
                                {req.reviewedAt && (
                                  <span className="text-[10px] font-mono text-gray-500">
                                    Reviewed on {req.reviewedAt}
                                  </span>
                                )}
                              </div>
                              <p className="font-medium italic leading-relaxed">
                                "{req.resolutionNote}"
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 5: WEEKLY TIMETABLE (Phase 6) */}
      {academicsTab === 'timetable' && (
        <div className="space-y-4">
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-black text-gray-900">
                  Weekly Class Schedule — {effectiveProfile.classroom}
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Semester {effectiveProfile.semester} • Section {effectiveProfile.section} • Verified Academic Timetable
                </p>
              </div>
              <span className="text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 self-start sm:self-auto">
                Official Roster Timetable
              </span>
            </div>

            {/* Day Selector Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const).map((day) => {
                const count = timetables.filter(
                  (t) =>
                    t.dayOfWeek === day &&
                    (!isSupabaseConfigured ||
                      (Boolean(liveEnrollment?.classroomId) && t.classroomId === liveEnrollment?.classroomId))
                ).length;
                return (
                  <button
                    key={day}
                    onClick={() => setStudentTimetableDayFilter(day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                      studentTimetableDayFilter === day
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                    }`}
                  >
                    {day} ({count})
                  </button>
                );
              })}
            </div>

            {/* Day Slots Grid */}
            {(() => {
              const daySlots = timetables
                .filter(
                  (t) =>
                    t.dayOfWeek === studentTimetableDayFilter &&
                    (!isSupabaseConfigured ||
                      (Boolean(liveEnrollment?.classroomId) && t.classroomId === liveEnrollment?.classroomId))
                )
                .sort((a, b) => a.periodNumber - b.periodNumber);

              if (daySlots.length === 0) {
                return (
                  <div className="text-center py-12 text-gray-400">
                    <Clock size={32} className="mx-auto mb-2 text-gray-300" />
                    <p className="font-bold text-gray-700 text-sm">No Scheduled Lectures on {studentTimetableDayFilter}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      No classes scheduled by administration for this section on {studentTimetableDayFilter}.
                    </p>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {daySlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 text-xs font-black flex items-center justify-center">
                            {slot.periodNumber}
                          </span>
                          <div>
                            <div className="text-xs font-black text-gray-900">{slot.subjectName}</div>
                            <div className="text-[10px] font-mono font-bold text-indigo-600">{slot.subjectCode}</div>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-600">
                          {slot.startTime} – {slot.endTime}
                        </span>
                      </div>

                      <div className="text-[11px] space-y-1 text-gray-600 bg-white p-2.5 rounded-xl border border-gray-100">
                        <div className="flex items-center justify-between">
                          <span className="text-gray-400 font-semibold">Faculty:</span>
                          <span className="font-bold text-gray-800">{slot.teacherName}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-gray-400 font-semibold">Room:</span>
                          <span className="font-bold text-gray-800">{slot.roomNumber || 'L-201'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );

  // Top-Level Router based on currentPage
  const renderCurrentView = () => {
    switch (currentPage) {
      case 'dashboard':
        return renderDashboard();
      case 'announcements':
        return <AnnouncementsView onBack={() => setCurrentPage('dashboard')} />;
      case 'profile':
      case 'settings':
        return renderProfile();
      case 'my-academics':
      case 'attendance':
      case 'ia-marks':
      case 'assignments':
        return renderMyAcademics();
      default:
        return renderDashboard();
    }
  };

  return (
    <div>
      {renderCurrentView()}

      {/* Global Correction Dispute Modal */}
      {isDisputeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-black text-base text-gray-900">Raise Academic Correction / Dispute</h3>
                <p className="text-[11px] text-gray-500 mt-0.5">Submit a verification ticket to the course faculty with supporting evidence.</p>
              </div>
              <button
                onClick={() => setIsDisputeModalOpen(false)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-black"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDisputeSubmit} className="space-y-4 py-4 text-xs font-medium">
              <div>
                <label className="block text-gray-600 font-bold mb-1">Dispute Category</label>
                <select
                  value={disputeForm.type}
                  onChange={e => setDisputeForm({ ...disputeForm, type: e.target.value as any })}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-black"
                >
                  <option value="attendance">Attendance Ledger Discrepancy</option>
                  <option value="ia_marks">Internal Assessment (CIE) Marks Discrepancy</option>
                  <option value="assignment_marks">Coursework / Assignment Mark Discrepancy</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-1">Course Subject</label>
                <select
                  value={isLive ? (disputeForm.subjectId || disputeForm.subjectCode) : disputeForm.subjectCode}
                  onChange={e => {
                    const val = e.target.value;
                    if (isLive) {
                      const matched = classroomAssignedSubjects.find(s => s.id === val || s.code === val) || subjects.find(s => s.id === val || s.code === val);
                      setDisputeForm({
                        ...disputeForm,
                        subjectId: matched?.id || val,
                        subjectCode: matched?.code || '',
                        subjectName: matched?.name || ''
                      });
                    } else {
                      const sub = effectiveAttendance.find(s => s.subjectCode === val);
                      setDisputeForm({
                        ...disputeForm,
                        subjectId: '',
                        subjectCode: val,
                        subjectName: sub?.subjectName || ''
                      });
                    }
                  }}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-black"
                >
                  {isLive ? (
                    classroomAssignedSubjects.length > 0 ? (
                      classroomAssignedSubjects.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))
                    ) : (
                      subjects.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))
                    )
                  ) : (
                    effectiveAttendance.map(s => (
                      <option key={s.subjectCode} value={s.subjectCode}>
                        {s.subjectCode} — {s.subjectName}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-1">
                  Item / Session Reference <span className="text-gray-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder={
                    disputeForm.type === 'attendance'
                      ? 'e.g. 2026-10-14, Period 2'
                      : disputeForm.type === 'ia_marks'
                      ? 'e.g. IA-1, Question 3b'
                      : 'e.g. Assignment 1 (Module 2)'
                  }
                  value={disputeForm.itemReference}
                  onChange={e => setDisputeForm({ ...disputeForm, itemReference: e.target.value })}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-600 font-bold mb-1">Recorded Portal Value</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Absent or 14/30"
                    value={disputeForm.originalValue}
                    onChange={e => setDisputeForm({ ...disputeForm, originalValue: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-black"
                  />
                </div>
                <div>
                  <label className="block text-gray-600 font-bold mb-1">Claimed Correct Value</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Present or 22/30"
                    value={disputeForm.requestedValue}
                    onChange={e => setDisputeForm({ ...disputeForm, requestedValue: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-black"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-1">Reason & Supporting Details</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Provide detailed explanation: physical register date, medical slip reference, question paper total discrepancy..."
                  value={disputeForm.details}
                  onChange={e => setDisputeForm({ ...disputeForm, details: e.target.value })}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingDispute}
                  onClick={() => setIsDisputeModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 hover:bg-gray-100 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispute}
                  className="px-5 py-2 rounded-xl bg-black text-white hover:bg-gray-800 font-black text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSubmittingDispute ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit Dispute</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Assignment Submission Modal */}
      {selectedAssignmentToSubmit && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-gray-100 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-black text-base text-gray-900">Upload Assignment Solution</h3>
              <button
                onClick={() => setSelectedAssignmentToSubmit(null)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-black"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAssignmentSubmit} className="space-y-4 py-4 text-xs font-medium">
              <div>
                <label className="block text-gray-400 font-bold uppercase text-[10px]">Assignment</label>
                <p className="font-bold text-sm text-gray-900">{selectedAssignmentToSubmit.title}</p>
                <p className="text-gray-500">{selectedAssignmentToSubmit.subjectName}</p>
              </div>

              <div className="p-4 border-2 border-dashed border-gray-200 hover:border-black rounded-2xl text-center cursor-pointer transition-colors">
                <Upload size={24} className="mx-auto text-gray-400 mb-2" />
                <p className="font-bold text-gray-700">Click to choose or drag submission PDF / ZIP</p>
                <p className="text-[10px] text-gray-400 mt-0.5">Maximum file size: 25MB</p>
                <input
                  type="file"
                  className="hidden"
                  id="solution-upload"
                  onChange={e => {
                    if (e.target.files?.[0]) {
                      setSubmissionFile(e.target.files[0]);
                      setUploadedFileName(e.target.files[0].name);
                    }
                  }}
                />
                <label
                  htmlFor="solution-upload"
                  className="mt-3 inline-block px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-bold text-xs cursor-pointer"
                >
                  Select File
                </label>
                {uploadedFileName && (
                  <p className="mt-2 text-emerald-600 font-bold">Selected: {uploadedFileName}</p>
                )}
              </div>

              <div>
                <label className="block text-gray-600 font-bold mb-1">Student Comments (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Add GitHub repo link, test setup notes, or execution commands..."
                  value={submissionNotes}
                  onChange={e => setSubmissionNotes(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingAssignment}
                  onClick={() => setSelectedAssignmentToSubmit(null)}
                  className="px-4 py-2 rounded-xl text-gray-600 hover:bg-gray-100 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAssignment}
                  className="px-5 py-2 rounded-xl bg-black text-white hover:bg-gray-800 font-black text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSubmittingAssignment ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Confirm Submission</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Classroom with Code Modal (Supabase RPC) */}
      {isJoinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <UserPlus size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Join Academic Classroom</h3>
                  <p className="text-[10px] text-slate-400">Enter access code issued by your Class Teacher</p>
                </div>
              </div>
              <button
                onClick={() => setIsJoinModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleJoinClassroom} className="py-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Classroom Join Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CSE-5A-2026 or 6-digit code"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold tracking-wider text-slate-900 uppercase focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white transition-colors"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Protected admission: Your request will be securely submitted via Supabase RPC and approved by your Class Teacher.
                </p>
              </div>

              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-lg text-[11px] text-blue-800 space-y-1">
                <p className="font-semibold flex items-center gap-1">
                  <ShieldCheck size={13} className="text-blue-600 shrink-0" />
                  Institutional Admission Security
                </p>
                <p className="text-blue-700/80 leading-relaxed">
                  Join codes are strictly verified on the backend. Only authenticated student accounts can submit join requests.
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsJoinModalOpen(false)}
                  className="px-3.5 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isJoining}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {isJoining ? (
                    <span>Submitting...</span>
                  ) : (
                    <>
                      <UserPlus size={13} />
                      <span>Request Enrollment</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Logout Confirmation Dialog */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-gray-100 animate-in fade-in">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mb-4">
              <LogOut size={22} />
            </div>
            <h3 className="text-base font-bold text-gray-900 mb-1">Confirm Student Logout</h3>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              Are you sure you want to log out of your student portal session as <span className="font-semibold text-gray-800">{effectiveProfile.name} ({effectiveProfile.usn})</span>? You will be safely signed out and returned to the login screen.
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
                    showToast('Logged out of Academio Student Portal', 'info');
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
    </div>
  );
};
