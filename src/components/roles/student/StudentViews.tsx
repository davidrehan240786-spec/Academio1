import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AcademioSkeleton } from '../../common/AcademioSkeleton';
import {
  IconCalendarCheck as CalendarCheck,
  IconAward as Award,
  IconClipboardList as ClipboardList,
  IconUser as User,
  IconAlertTriangle as AlertTriangle,
  IconClock as Clock,
  IconHelpCircle as HelpCircle,
  IconX as X,
  IconUpload as Upload,
  IconChevronRight as ChevronRight,
  IconShieldCheck as ShieldCheck,
  IconLogout as LogOut,
  IconCircleCheck as CheckCircle2,
  IconAlertCircle as AlertCircle,
  IconUserPlus as UserPlus,
  IconLoader2 as Loader2,
  IconDownload as Download,
  IconRefresh as RefreshCw,
  IconLock as Lock,
  IconMessage as MessageSquare,
  IconCheck as Check,
  IconRotateClockwise as RotateCcw,
  IconSpeakerphone as Megaphone,
  IconCalendar as Calendar,
  IconFileText as FileText,
  IconMail as Mail,
} from '@tabler/icons-react';
import { AnnouncementsView } from '../../announcements/AnnouncementsView';
import { ChangePasswordCard } from '../../common/ChangePasswordCard';
import { AccountSessionCard } from '../../common/AccountSessionCard';
import { useApp } from '../../../context/AppContext';
import { studentRahulAttendance, studentRahulIAMarks } from '../../../data/mockData';
import { printStudentReportCardPDF } from '../../../lib/vtu-exporter';
import {
  requestClassroomJoin,
  isSupabaseConfigured,
  listMyEnrollments,
  listMyJoinRequests,
  listMyAllAttendance,
  listMyAllIAMarks,
  listMyAssignmentMarks,
  listAssignmentSubmissions,
  updateMyProfile,
  listClassroomSubjectsForStudent,
  listStudentClassroomFaculty,
  getClassroom
} from '../../../lib/supabase';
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
    showToast,
    logActivity,
    currentUser,
    classes,
    subjects,
    students,
    allSubjectAllocations,
    academicConfig,
    subjectConfigs,
    getSubjectConfig,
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
    latestDate?: string;
    latestAbsentDate?: string;
  }[]>([]);

  const [liveIAMarksList, setLiveIAMarksList] = useState<{
    subjectId?: string;
    subjectCode: string;
    subjectName: string;
    ia1: number | string;
    ia1Max: number | string;
    ia2: number | string;
    ia2Max: number | string;
    ia3?: number | string;
    ia3Max?: number | string;
    iaAvg: number | null;
    totalMarks: number;
    maxTotal: number;
    hasEvaluated?: boolean;
    percentage: number | null;
    grade: string;
    assignmentScore: number | string;
  }[]>([]);

  const [liveOverallAttendance, setLiveOverallAttendance] = useState<number>(0);
  const [liveAttendedLectures, setLiveAttendedLectures] = useState<number>(0);
  const [liveTotalLectures, setLiveTotalLectures] = useState<number>(0);
  const [liveAvgIA, setLiveAvgIA] = useState<number>(0);
  const [liveAttendanceSessions, setLiveAttendanceSessions] = useState<{
    id: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    date: string;
    periodNumber?: number;
    present: boolean;
  }[]>([]);
  const [liveClassroomFacultyMap, setLiveClassroomFacultyMap] = useState<Record<string, { teacherId: string; teacherName: string }>>({});

  // Student Persona (Demo Mode)
  const [studentProfile, setStudentProfile] = useState({
    name: 'Rahul Sharma',
    usn: '2JH22CS084',
    college: academicConfig?.collegeName || 'Institution',
    branch: 'Computer Science & Engineering',
    semester: 5,
    section: 'A',
    classroom: 'CR-304 (Alan Turing Block)',
    email: 'rahul.cs22@academio.edu',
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
    mentorEmail: 'srinivas.k@academio.edu',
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

      // 2. Fetch Classroom Subjects & Scoped Accepted Faculty Names
      let classSubsForCie: { id: string; code: string; name: string }[] = [];
      let facultyMapForRun: Record<string, { teacherId: string; teacherName: string }> = {};
      if (activeEnrollment?.classroomId) {
        const [{ data: classSubs }, { data: facultyRows }] = await Promise.all([
          listClassroomSubjectsForStudent(activeEnrollment.classroomId),
          listStudentClassroomFaculty(activeEnrollment.classroomId),
        ]);
        if (facultyRows && facultyRows.length > 0) {
          for (const f of facultyRows) {
            if (f.classroom_id && f.subject_id && f.teacher_name) {
              facultyMapForRun[`${f.classroom_id}::${f.subject_id}`] = {
                teacherId: f.teacher_id,
                teacherName: f.teacher_name,
              };
            }
          }
        }
        setLiveClassroomFacultyMap(facultyMapForRun);

        if (classSubs && classSubs.length > 0) {
          const validSubs = classSubs
            .map((cs: any) => ({
              id: cs.subject_id,
              code: cs.subjects?.code || cs.subject_id.slice(0, 7).toUpperCase(),
              name: cs.subjects?.name || 'Assigned Course',
            }))
            .filter((s: any) => Boolean(s.id));
          classSubsForCie = validSubs;
          setClassroomAssignedSubjects(validSubs);
        }
      } else {
        setLiveClassroomFacultyMap({});
      }

      // 3. Fetch Pending Join Requests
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

      const attendanceRecords = (rawAtt || []).filter(
        (rec) =>
          rec.student_id === currentUser.id &&
          (!activeEnrollment?.classroomId || rec.classroom_id === activeEnrollment.classroomId)
      );
      const totalAttended = attendanceRecords.filter((r) => r.present).length;
      const totalLectures = attendanceRecords.length;
      const overallPct = totalLectures === 0 ? 0 : Math.round((totalAttended / totalLectures) * 1000) / 10;

      setLiveTotalLectures(totalLectures);
      setLiveAttendedLectures(totalAttended);
      setLiveOverallAttendance(overallPct);
      setLiveAttendanceSessions(
        attendanceRecords.map((rec) => {
          const matchedSub = currentSubjects.find((s) => s.id === rec.subject_id);
          return {
            id: rec.id,
            subjectId: rec.subject_id,
            subjectCode: matchedSub?.code || rec.subject_id.slice(0, 7).toUpperCase(),
            subjectName: matchedSub?.name || 'Course Subject',
            date: rec.date_attended,
            periodNumber: rec.period_number || 1,
            present: rec.present,
          };
        })
      );

      // Group attendance by subject
      const attBySubject = new Map<string, { attended: number; total: number; latestDate?: string; latestAbsentDate?: string }>();
      for (const rec of attendanceRecords) {
        const cur = attBySubject.get(rec.subject_id) || { attended: 0, total: 0 };
        cur.total += 1;
        if (rec.present) cur.attended += 1;
        if (rec.date_attended) {
          if (!cur.latestDate || rec.date_attended > cur.latestDate) {
            cur.latestDate = rec.date_attended;
          }
          if (!rec.present && (!cur.latestAbsentDate || rec.date_attended > cur.latestAbsentDate)) {
            cur.latestAbsentDate = rec.date_attended;
          }
        }
        attBySubject.set(rec.subject_id, cur);
      }

      const compiledAttendance = Array.from(attBySubject.entries()).map(([subjId, stats]) => {
        const matchedSub = currentSubjects.find((s) => s.id === subjId);
        const scopedFaculty = activeEnrollment?.classroomId
          ? facultyMapForRun[`${activeEnrollment.classroomId}::${subjId}`]
          : undefined;
        const acceptedAlloc = activeEnrollment?.classroomId
          ? allSubjectAllocations.find(
              (a) =>
                a.classroomId === activeEnrollment.classroomId &&
                a.subjectId === subjId &&
                a.status === 'accepted'
            )
          : undefined;
        const validAllocTeacherName =
          acceptedAlloc?.teacherName &&
          acceptedAlloc.teacherName !== 'Assigned Teacher' &&
          acceptedAlloc.teacherName !== 'Assigned Faculty' &&
          acceptedAlloc.teacherName !== 'Unassigned'
            ? acceptedAlloc.teacherName
            : undefined;
        const pct = stats.total === 0 ? 0 : Math.round((stats.attended / stats.total) * 1000) / 10;
        const subCode = matchedSub?.code || subjId.slice(0, 7).toUpperCase();
        const minPct = getSubjectConfig(subCode, activeEnrollment?.classroomId).attendanceShortageThreshold ?? academicConfig.minAttendancePercent;
        const warnPct = Math.max(minPct, academicConfig.attendanceWarningPercent);
        return {
          subjectCode: subCode,
          subjectName: matchedSub?.name || 'Course Subject',
          attended: stats.attended,
          total: stats.total,
          percentage: pct,
          teacherName: scopedFaculty?.teacherName || validAllocTeacherName || 'Unassigned',
          status: (pct >= warnPct ? 'safe' : pct >= minPct ? 'warning' : 'critical') as 'safe' | 'warning' | 'critical',
          latestDate: stats.latestDate,
          latestAbsentDate: stats.latestAbsentDate,
        };
      });
      setLiveAttendanceList(compiledAttendance);

      // 6. Fetch IA Marks & Graded Assignments for this student (strictly scoped to classroom & student)
      const [iaRes, asgMarksRes, asgSubsRes] = await Promise.all([
        listMyAllIAMarks(currentUser.id),
        activeEnrollment?.classroomId
          ? listMyAssignmentMarks(activeEnrollment.classroomId)
          : Promise.resolve({ data: [], error: null }),
        listAssignmentSubmissions(undefined, currentUser.id),
      ]);
      if (iaRes.error) {
        console.warn('[Academio] IA marks fetch warning:', iaRes.error);
      }

      const iaRows = (iaRes.data || []).filter(
        (r) => !activeEnrollment?.classroomId || r.classroom_id === activeEnrollment.classroomId
      );
      const asgMarkRows = (asgMarksRes.data || []).filter(
        (r) =>
          r.student_id === currentUser.id &&
          (!activeEnrollment?.classroomId || r.classroom_id === activeEnrollment.classroomId)
      );
      const gradedSubmissions = (asgSubsRes.data || []).filter(
        (sub) =>
          sub.student_id === currentUser.id &&
          sub.marks_obtained !== null &&
          sub.marks_obtained !== undefined
      );

      // Build unified subject list for this classroom (accepted allocations + any evaluated records)
      const cieSubjectMap = new Map<string, { id: string; code: string; name: string }>();
      for (const cs of classSubsForCie) {
        if (cs.id && !cieSubjectMap.has(cs.id)) cieSubjectMap.set(cs.id, cs);
      }
      for (const row of iaRows) {
        if (!cieSubjectMap.has(row.subject_id)) {
          const matchedSub = currentSubjects.find((s) => s.id === row.subject_id);
          cieSubjectMap.set(row.subject_id, {
            id: row.subject_id,
            code: matchedSub?.code || row.subject_id.slice(0, 7).toUpperCase(),
            name: matchedSub?.name || 'Course Subject',
          });
        }
      }

      let sumPercentages = 0;
      let evaluatedSubjectCount = 0;

      const compiledIA = Array.from(cieSubjectMap.values()).map((subMeta) => {
        const subjId = subMeta.id;
        const cfg = getSubjectConfig(subMeta.code, activeEnrollment?.classroomId, subjId);
        const subIaRows = iaRows.filter((r) => r.subject_id === subjId);
        const ia1Row = subIaRows.find((r) => r.ia_number === 1);
        const ia2Row = subIaRows.find((r) => r.ia_number === 2);
        const ia3Row = subIaRows.find((r) => r.ia_number === 3);

        const configuredIaMax = cfg.iaMaxMarks;
        const ia1Val = ia1Row ? ia1Row.marks_obtained : null;
        const ia1MaxVal = configuredIaMax;
        const ia2Val = ia2Row ? ia2Row.marks_obtained : null;
        const ia2MaxVal = configuredIaMax;

        // Graded assignment marks from assignment_marks or graded assignment_submissions
        const subAsgMarks = asgMarkRows.filter(
          (r) => r.subject_id === subjId && r.marks_obtained !== null && r.marks_obtained !== undefined
        );
        let asgObtained: number | null = null;
        let asgMax = 0;
        if (subAsgMarks.length > 0) {
          asgObtained = subAsgMarks.reduce((sum, r) => sum + Number(r.marks_obtained), 0);
          asgMax = subAsgMarks.length * cfg.assignmentMaxMarks;
        } else if (gradedSubmissions.length > 0) {
          const matchingSubs = gradedSubmissions.filter((sub) => {
            const matchedAsg = assignments.find((a) => a.id === sub.assignment_id);
            return (
              matchedAsg &&
              Boolean(activeEnrollment?.classroomId) &&
              matchedAsg.classId === activeEnrollment?.classroomId &&
              (matchedAsg.subjectId === subjId || matchedAsg.subjectCode === subMeta.code)
            );
          });
          if (matchingSubs.length > 0) {
            asgObtained = matchingSubs.reduce((sum, sub) => sum + Number(sub.marks_obtained || 0), 0);
            asgMax = matchingSubs.reduce((sum, sub) => {
              const matchedAsg = assignments.find((a) => a.id === sub.assignment_id);
              return sum + Number(matchedAsg?.maxMarks || cfg.assignmentMaxMarks);
            }, 0);
          }
        }

        // IA Avg: average of evaluated IA scores against configured IA max marks, displayed as a percentage
        const activeIaCount = Math.max(1, cfg.iaTestCount || 2);
        const evaluatedIaRows = [ia1Row, ia2Row, ia3Row].filter(
          (r): r is NonNullable<typeof r> =>
            Boolean(r) &&
            r!.ia_number <= activeIaCount &&
            r!.marks_obtained !== null &&
            r!.marks_obtained !== undefined &&
            configuredIaMax > 0
        );
        const iaObtained = evaluatedIaRows.reduce((sum, r) => sum + Number(r.marks_obtained), 0);
        const iaPossible = evaluatedIaRows.length * configuredIaMax;
        const iaAvg = iaPossible > 0 ? Math.round((iaObtained / iaPossible) * 1000) / 10 : null;

        const hasEvaluated = iaAvg !== null || (asgObtained !== null && asgMax > 0);
        const pct = iaAvg;

        if (iaAvg !== null) {
          sumPercentages += iaAvg;
          evaluatedSubjectCount += 1;
        }

        let grade = '—';
        if (pct !== null) {
          if (pct >= 90) grade = 'O';
          else if (pct >= cfg.gradingRules.gradeAPlus) grade = 'A+';
          else if (pct >= cfg.gradingRules.gradeA) grade = 'A';
          else if (pct >= cfg.gradingRules.gradeB) grade = 'B+';
          else if (pct >= cfg.gradingRules.gradeC) grade = 'B';
          else if (pct >= cfg.gradingRules.gradeF) grade = 'C';
          else grade = 'F';
        }

        return {
          subjectId: subjId,
          subjectCode: subMeta.code,
          subjectName: subMeta.name,
          ia1: ia1Val !== null ? ia1Val : 'Pending',
          ia1Max: ia1MaxVal,
          ia2: ia2Val !== null ? ia2Val : 'Pending',
          ia2Max: ia2MaxVal,
          ia3: ia3Row ? ia3Row.marks_obtained : undefined,
          ia3Max: ia3Row ? configuredIaMax : undefined,
          iaAvg,
          totalMarks: iaObtained,
          maxTotal: iaPossible,
          hasEvaluated,
          percentage: pct,
          grade,
          assignmentScore: asgObtained !== null && asgMax > 0 ? `${asgObtained}/${asgMax}` : 'Pending',
        };
      });

      setLiveIAMarksList(compiledIA);
      setLiveAvgIA(evaluatedSubjectCount > 0 ? Math.round((sumPercentages / evaluatedSubjectCount) * 10) / 10 : 0);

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
  }, [isLive, currentUser?.id, classes, subjects, academicConfig, subjectConfigs, getSubjectConfig]);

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
        college: academicConfig?.collegeName?.trim() || currentUser?.profile?.college || 'Institution',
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
        .filter((sub) => {
          const minPct = getSubjectConfig(sub.subjectCode, liveEnrollment?.classroomId).attendanceShortageThreshold ?? academicConfig.minAttendancePercent;
          return sub.percentage < minPct && sub.total > 0;
        })
        .map((sub) => {
          const minPct = getSubjectConfig(sub.subjectCode, liveEnrollment?.classroomId).attendanceShortageThreshold ?? academicConfig.minAttendancePercent;
          return {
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
            reason: `Current attendance is below the mandatory ${minPct}% cutoff (${sub.attended}/${sub.total} classes attended).`,
            thresholdValue: minPct,
            currentValue: sub.percentage,
            recommendedAction: 'Attend upcoming lectures consecutively to restore exam eligibility',
            status: 'open' as const,
            date: new Date().toISOString().split('T')[0],
          };
        })
    : alerts.filter((a) => a.studentUsn === '2JH22CS084');

  const [academicsTab, setAcademicsTab] = useState<'attendance' | 'ia-marks' | 'assignments' | 'timetable'>('attendance');
  const [attendanceSubjectFilter, setAttendanceSubjectFilter] = useState<string>('all');
  const [studentTimetableDayFilter, setStudentTimetableDayFilter] = useState<'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'>('Monday');
  const [, setClassroomAssignedSubjects] = useState<{ id: string; code: string; name: string }[]>([]);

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
    const trimmedPhone = profileEditForm.phone.trim();

    if (!trimmedName) {
      setProfileSaveError('Full name cannot be empty.');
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
        // Students can only update personal fields: display_name and phone.
        // USN, email, classroom, scheme, and roles remain read-only.
        const payload: {
          display_name: string;
          phone: string | null;
        } = {
          display_name: trimmedName,
          phone: trimmedPhone || null,
        };

        const { error } = await updateMyProfile(payload);
        if (error) {
          setProfileSaveError(error);
          setIsSavingProfile(false);
          return;
        }

        if (currentUser?.id) {
          const gRes = await updateStudentGuardian(currentUser.id, {
            guardianName: profileEditForm.guardianName,
            guardianPhone: profileEditForm.guardianPhone,
            guardianEmail: profileEditForm.guardianEmail,
            guardianRelation: profileEditForm.guardianRelation,
            preferredContactMethod: profileEditForm.preferredContactMethod,
          });
          if (gRes && !gRes.success) {
            setProfileSaveError(gRes.error || 'Failed to update guardian preferences.');
            return;
          }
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
  const renderDashboard = () => {
    const totalTasks = effectiveAssignments.length;
    const completedTasks = effectiveAssignments.filter(
      (a) => a.studentSubmissionStatus === 'submitted' || a.studentSubmissionStatus === 'graded'
    ).length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);
    const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return (
      <div className="space-y-4">
        {/* Live Sync Banner during background refresh when content is already present */}
        {isLive && isLoadingLive && (liveAttendanceList.length > 0 || liveIAMarksList.length > 0 || Boolean(liveEnrollment)) && (
          <div className="bg-blue-50/70 border border-blue-200 text-blue-800 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-medium">
            <div className="flex items-center gap-2">
              <RefreshCw size={14} className="animate-spin text-blue-600" />
              <span>Synchronizing live academic records</span>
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
              className="px-3 py-1 bg-rose-600 text-white rounded-lg text-xs font-medium hover:bg-rose-700 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Student Profile Header Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-medium">
              <span className="font-semibold text-slate-800">{effectiveProfile.college}</span>
              <span aria-hidden="true">·</span>
              <span>{effectiveProfile.classroom}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700 tabular-nums">{effectiveProfile.usn || 'USN Unassigned'}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              {effectiveProfile.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
              {isLive ? (
                effectiveAttendance.length > 0 ? (
                  effectiveProfile.overallAttendance >= academicConfig.minAttendancePercent ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      <span>Exam Eligible</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
                      <span className="size-1.5 rounded-full bg-rose-500" />
                      <span>Attendance Shortage</span>
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                    <span className="size-1.5 rounded-full bg-slate-400" />
                    <span>Exam Standing Pending</span>
                  </span>
                )
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  <span>Exam Eligible</span>
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span>{effectiveProfile.branch}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 pt-1 md:pt-0">
            {isLive && (
              <button
                onClick={() => loadStudentLiveRecords()}
                disabled={isLoadingLive}
                className="p-2 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg text-xs font-medium flex items-center transition-colors cursor-pointer"
                title="Refresh academic data"
                aria-label="Refresh academic data"
              >
                <RefreshCw size={14} className={isLoadingLive ? 'animate-spin' : ''} />
              </button>
            )}
            {(!isLive || !liveEnrollment?.classroomId) && (
              <button
                onClick={() => setIsJoinModalOpen(true)}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Join classroom with access code"
              >
                <UserPlus size={14} />
                <span>Join Class</span>
              </button>
            )}
          </div>
        </div>

        {/* Early Alert Notification Strip */}
        {effectiveAlerts.length > 0 && (
          <div className="bg-rose-50/70 border border-rose-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle size={16} className="text-rose-600 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-rose-950 font-mono mr-1.5">{effectiveAlerts[0].subjectCode}</span>
                <span className="text-rose-900 font-medium">{effectiveAlerts[0].title}</span>
                <span className="text-rose-700 ml-1.5">({effectiveAlerts[0].recommendedAction})</span>
              </div>
            </div>
            <button
              onClick={() => {
                setCurrentPage('my-academics');
                setAcademicsTab('attendance');
              }}
              className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors shrink-0 self-start sm:self-auto flex items-center gap-1 cursor-pointer"
            >
              <span>Attendance Ledger</span>
              <ChevronRight size={14} />
            </button>
          </div>
        )}

        {/* Assignments & Class Teacher Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            onClick={() => {
              setCurrentPage('my-academics');
              setAcademicsTab('assignments');
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 cursor-pointer hover:border-slate-300 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-xs font-medium text-slate-600">Assignments</span>
              <ClipboardList size={16} className="text-slate-400" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-semibold tabular-nums text-slate-900">
                {totalTasks === 0 ? '0 tasks' : `${pendingTasks} pending`}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {totalTasks === 0 ? 'None assigned' : `${completedTasks}/${totalTasks} submitted`}
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div
                className="bg-blue-600 h-full rounded-full transition-[width]"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between text-slate-500 mb-1.5">
              <span className="text-xs font-medium text-slate-600">Class Teacher</span>
              <User size={16} className="text-slate-400" />
            </div>
            <div className="text-base font-semibold text-slate-900 line-clamp-1">
              {isLive ? (liveEnrollment?.classTeacherName || 'Not Assigned') : effectiveProfile.mentorName}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {effectiveProfile.classroom}
            </div>
          </div>
        </div>

        {/* Course-Wise Attendance Grid */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Course-Wise Attendance
            </h2>
            {effectiveAttendance.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCurrentPage('my-academics');
                  setAcademicsTab('attendance');
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-0.5 hover:underline cursor-pointer"
              >
                <span>Open Ledger</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          {effectiveAttendance.length === 0 ? (
            <div className="p-6 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 space-y-2.5">
              <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <CalendarCheck size={18} />
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-sm text-slate-800">No Attendance Records Found</h3>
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
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  <UserPlus size={14} />
                  <span>Join Classroom</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {effectiveAttendance.map((sub) => {
                const subCfg = getSubjectConfig(sub.subjectCode, liveEnrollment?.classroomId);
                const minPct = subCfg.attendanceShortageThreshold ?? academicConfig.minAttendancePercent;
                const warnPct = Math.max(minPct, academicConfig.attendanceWarningPercent);
                const isCritical = sub.percentage < minPct;
                const isWarning = sub.percentage >= minPct && sub.percentage < warnPct;

                return (
                  <div
                    key={sub.subjectCode}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/40 hover:bg-white transition-colors space-y-2.5 flex flex-col justify-between text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                          {sub.subjectCode}
                        </span>
                        <span
                          className={`text-xs font-semibold font-mono tabular-nums px-2 py-0.5 rounded border ${
                            isCritical
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isWarning
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {sub.percentage}%
                        </span>
                      </div>
                      <h3 className="font-semibold text-xs text-slate-900 line-clamp-1">{sub.subjectName}</h3>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 gap-2">
                        <span className="font-mono tabular-nums">{sub.attended}/{sub.total} classes</span>
                        <span className="truncate max-w-[130px]">{sub.teacherName}</span>
                      </div>

                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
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
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Megaphone size={16} className="text-slate-500" />
              <span className="text-sm">Campus Announcements</span>
              <span className="text-[11px] font-mono tabular-nums bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                {announcements.length}
              </span>
            </div>
            <button
              onClick={() => setCurrentPage('announcements')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-0.5 hover:underline cursor-pointer"
            >
              <span>View All</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {announcements.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
              No active announcements or circulars for your department.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {announcements.slice(0, 2).map((ann) => (
                <div
                  key={ann.id}
                  onClick={() => setCurrentPage('announcements')}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/40 hover:bg-white transition-colors cursor-pointer space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-medium capitalize px-2 py-0.5 rounded border ${
                      ann.priority === 'urgent'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : ann.priority === 'high'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      {ann.priority}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {ann.date || ann.createdAt?.split('T')[0]}
                    </span>
                  </div>
                  <h4 className="font-semibold text-xs text-slate-900 line-clamp-1">{ann.title}</h4>
                  <p className="text-xs text-slate-600 line-clamp-2">{ann.content}</p>
                  <p className="text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                    {ann.authorName} · {ann.authorRole}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  /* =========================================================================================
     2. MY PROFILE VIEW (CONSOLIDATED)
     - Consolidates all student information into one complete profile
     - Removed Admission Category option
     - Removed Guardian Details, Address, and Campus ID fields
  ========================================================================================= */
  const renderProfile = () => (
    <div className="max-w-4xl space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Settings</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your personal profile, account security, and active session.
          </p>
        </div>
        <span className="text-xs font-medium font-mono tabular-nums bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
          Student{effectiveProfile.usn ? ` · ${effectiveProfile.usn}` : ''}
        </span>
      </div>

      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 space-y-4">
        {/* Profile Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3.5">
            <UserAvatar name={effectiveProfile.name} size="xl" variant="dark" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  Undergraduate Student
                </span>
                <span className="text-xs text-slate-500 font-mono tabular-nums flex items-center gap-1.5">
                  <span>USN</span>
                  <strong className="text-slate-800 font-semibold bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                    {effectiveProfile.usn || 'Unassigned'}
                  </strong>
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 mt-1">{effectiveProfile.name}</h3>
              <p className="text-xs text-slate-500 font-medium">
                {effectiveProfile.branch} · {effectiveProfile.classroom}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openEditProfileModal}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <User size={14} />
            <span>Edit Profile</span>
          </button>
        </div>

        {/* Section 1: Academic & University Information */}
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Academic &amp; University Information</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">College Affiliation</span>
              <p className="text-slate-900 font-semibold">{effectiveProfile.college}</p>
            </div>
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">Affiliation / Program</span>
              <p className="text-slate-900 font-semibold">
                {academicConfig?.affiliation || academicConfig?.programLabel || 'Standard Academic Policy'}
              </p>
            </div>
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">Classroom Assigned</span>
              <p className="text-slate-900 font-semibold">{effectiveProfile.classroom}</p>
            </div>
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">Student Email</span>
              {effectiveProfile.email ? (
                <a href={`mailto:${effectiveProfile.email}`} className="text-blue-700 hover:underline font-medium truncate block">
                  {effectiveProfile.email}
                </a>
              ) : (
                <p className="text-slate-500 font-medium">—</p>
              )}
            </div>
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">Contact Mobile</span>
              {effectiveProfile.phone && effectiveProfile.phone !== 'Not Set' ? (
                <a href={`tel:${effectiveProfile.phone.replace(/[^\d+]/g, '')}`} className="text-blue-700 hover:underline font-mono font-medium block">
                  {effectiveProfile.phone}
                </a>
              ) : (
                <p className="text-slate-500 font-mono font-medium">{effectiveProfile.phone || 'Not Set'}</p>
              )}
            </div>
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">Department / Branch</span>
              <p className="text-slate-900 font-semibold truncate">{effectiveProfile.branch}</p>
            </div>
            <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-0.5">
              <span className="text-slate-500 font-medium text-[11px]">Semester &amp; Section</span>
              <p className="text-slate-900 font-semibold tabular-nums">
                {effectiveProfile.semester ? `Semester ${effectiveProfile.semester}` : 'Semester Unassigned'} · {effectiveProfile.section && effectiveProfile.section !== 'Unassigned' ? `Section ${effectiveProfile.section}` : 'Section Unassigned'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Change Password Card */}
      <ChangePasswordCard />

      {/* Account Session & Sign Out Card */}
      <AccountSessionCard onSignOut={() => setIsLogoutModalOpen(true)} />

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
                  <h3 className="font-semibold text-sm text-slate-900">Student Profile & Settings</h3>
                  <p className="text-[11px] text-slate-500">Update permitted student information and contact details</p>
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
                  <span className="font-semibold text-slate-800 text-xs">
                    Personal Information
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Editable by Student</span>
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
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                      <Lock size={10} />
                      Read-Only
                    </span>
                  </div>
                  <input
                    type="text"
                    disabled
                    readOnly
                    value={profileEditForm.usn || 'Unassigned'}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono font-bold uppercase text-slate-500 cursor-not-allowed"
                  />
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

                {/* Guardian Details & Notification Preferences */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-900">
                      Guardian & Emergency Contact
                    </span>
                    <span className="text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                      Communication
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-700 font-medium text-[11px] mb-1">Guardian Name</label>
                      <input
                        type="text"
                        value={profileEditForm.guardianName}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianName: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        placeholder="e.g. Ramesh Sharma"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium text-[11px] mb-1">Relationship</label>
                      <input
                        type="text"
                        value={profileEditForm.guardianRelation}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianRelation: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        placeholder="e.g. Father, Mother"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-700 font-medium text-[11px] mb-1">Guardian Phone</label>
                      <input
                        type="tel"
                        value={profileEditForm.guardianPhone}
                        onChange={e => setProfileEditForm({ ...profileEditForm, guardianPhone: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        placeholder="+91 98765 00000"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium text-[11px] mb-1">Guardian Email</label>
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
                    <label className="block text-slate-700 font-medium text-[11px] mb-1">Preferred Alert Channel</label>
                    <select
                      value={profileEditForm.preferredContactMethod}
                      onChange={e => setProfileEditForm({ ...profileEditForm, preferredContactMethod: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800"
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
                    <Lock size={14} className="text-slate-500" />
                    <span className="font-semibold text-xs">
                      Institutional Record
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                    Admin Managed
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 font-medium block text-[11px]">College Affiliation</span>
                    <span className="text-slate-800 font-semibold">{effectiveProfile.college}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium block text-[11px]">Department / Branch</span>
                    <span className="text-slate-800 font-semibold truncate block">{effectiveProfile.branch}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium block text-[11px]">Enrolled Semester</span>
                    <span className="text-slate-800 font-semibold tabular-nums">
                      {effectiveProfile.semester ? `Semester ${effectiveProfile.semester}` : 'Unassigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium block text-[11px]">Section / Classroom</span>
                    <span className="text-slate-800 font-semibold">{effectiveProfile.section || 'Unassigned'}</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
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
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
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
  const renderMyAcademics = () => {
    const overallMinPct = academicConfig.minAttendancePercent;
    const overallWarnPct = Math.max(overallMinPct, academicConfig.attendanceWarningPercent);
    const hasAttendance = effectiveAttendance.length > 0;
    const overallIsShortage = hasAttendance && effectiveProfile.overallAttendance < overallMinPct;
    const overallIsBorderline =
      hasAttendance &&
      effectiveProfile.overallAttendance >= overallMinPct &&
      effectiveProfile.overallAttendance < overallWarnPct;

    return (
      <div className="space-y-4">
        {/* Header */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">My Academics</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {effectiveProfile.classroom} · {effectiveProfile.branch}
            </p>
          </div>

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
            className="border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            title="Print official academic term report card"
          >
            <FileText size={14} className="text-blue-600" />
            <span>Print Report Card</span>
          </button>
        </div>

        {/* Sub-Tabs: Attendance, IA Marks, Assignments, Weekly Timetable */}
        <div className="flex border-b border-slate-200 bg-white px-3 sm:px-5 rounded-xl border border-slate-200 gap-4 sm:gap-6 text-xs font-medium overflow-x-auto no-scrollbar whitespace-nowrap">
          <button
            onClick={() => setAcademicsTab('attendance')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              academicsTab === 'attendance'
                ? 'border-blue-600 text-blue-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <CalendarCheck size={16} />
            <span>Attendance Ledger</span>
          </button>
          <button
            onClick={() => setAcademicsTab('ia-marks')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              academicsTab === 'ia-marks'
                ? 'border-blue-600 text-blue-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Award size={16} />
            <span>CIE Marks</span>
            {effectiveIAMarks.length > 0 && (
              <span className="bg-slate-100 text-slate-700 text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded">
                {effectiveIAMarks.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setAcademicsTab('assignments')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              academicsTab === 'assignments'
                ? 'border-blue-600 text-blue-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <ClipboardList size={16} />
            <span>Assignments</span>
            <span className="bg-slate-100 text-slate-700 text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded">
              {effectiveAssignments.length}
            </span>
          </button>
          <button
            onClick={() => setAcademicsTab('timetable')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              academicsTab === 'timetable'
                ? 'border-blue-600 text-blue-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Calendar size={16} />
            <span>Weekly Timetable</span>
          </button>
        </div>

        {/* TAB 1: ATTENDANCE LEDGER */}
        {academicsTab === 'attendance' && (
          <div className="space-y-4">
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`px-3.5 py-2.5 rounded-xl border flex flex-col items-center justify-center shrink-0 tabular-nums ${
                    !hasAttendance
                      ? 'bg-slate-100 border-slate-200 text-slate-700'
                      : overallIsShortage
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : overallIsBorderline
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  <span className="text-lg font-semibold leading-tight font-mono">
                    {effectiveProfile.overallAttendance}%
                  </span>
                  <span className="text-[11px] font-medium">Overall</span>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-900 font-mono tabular-nums">
                    {effectiveProfile.attendedClasses}/{effectiveProfile.totalClasses} lectures attended
                  </p>
                  {hasAttendance ? (
                    effectiveProfile.overallAttendance >= overallMinPct ? (
                      <span className="inline-block text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        Above {overallMinPct.toFixed(1)}% mandatory cutoff
                      </span>
                    ) : (
                      <span className="inline-block text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                        Below {overallMinPct.toFixed(1)}% mandatory cutoff
                      </span>
                    )
                  ) : (
                    <span className="inline-block text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                      Attendance ledger pending
                    </span>
                  )}
                </div>
              </div>

              {hasAttendance && (
                <div className="flex items-center gap-2 text-xs">
                  <label className="font-medium text-slate-600">Subject</label>
                  <select
                    value={attendanceSubjectFilter}
                    onChange={(e) => setAttendanceSubjectFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-medium text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="all">All Subjects</option>
                    {effectiveAttendance.map((sub) => (
                      <option key={sub.subjectCode} value={sub.subjectCode}>
                        {sub.subjectCode} — {sub.subjectName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {!hasAttendance ? (
              <div className="bg-white p-8 rounded-xl border border-slate-200 text-center space-y-2.5">
                <div className="size-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <CalendarCheck size={18} />
                </div>
                <h4 className="font-semibold text-sm text-slate-900">No Attendance Records Found</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {isLive
                    ? 'No subject attendance records have been registered for your account in the current term.'
                    : 'No attendance records are currently configured for this view.'}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {effectiveAttendance
                    .filter((sub) => attendanceSubjectFilter === 'all' || sub.subjectCode === attendanceSubjectFilter)
                    .map((sub) => {
                      const subCfg = getSubjectConfig(sub.subjectCode, liveEnrollment?.classroomId);
                      const minPct = subCfg.attendanceShortageThreshold ?? academicConfig.minAttendancePercent;
                      const warnPct = Math.max(minPct, academicConfig.attendanceWarningPercent);
                      const isShortage = sub.percentage < minPct;
                      const isBorderline = sub.percentage >= minPct && sub.percentage < warnPct;

                      return (
                        <div
                          key={sub.subjectCode}
                          className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3 flex flex-col justify-between"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                                {sub.subjectCode}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {isShortage && (
                                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                    Shortage
                                  </span>
                                )}
                                <span
                                  className={`text-xs font-semibold font-mono tabular-nums px-2 py-0.5 rounded border ${
                                    isShortage
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : isBorderline
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {sub.percentage}%
                                </span>
                              </div>
                            </div>

                            <div>
                              <h4 className="font-semibold text-sm text-slate-900 line-clamp-1">{sub.subjectName}</h4>
                              <p className="text-xs text-slate-500 mt-0.5">{sub.teacherName}</p>
                            </div>

                            <div className="space-y-1.5 pt-1">
                              <div className="flex justify-between text-xs text-slate-600 font-medium tabular-nums">
                                <span>Attended</span>
                                <span className="font-mono">{sub.attended}/{sub.total} sessions</span>
                              </div>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    isShortage ? 'bg-rose-500' : isBorderline ? 'bg-amber-500' : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${sub.percentage}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* Session-by-Session History */}
                {isLive && (
                  <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Session-by-Session History
                      </h4>
                      <span className="text-xs text-slate-500 font-medium font-mono">
                        {attendanceSubjectFilter === 'all' ? 'All Subjects' : attendanceSubjectFilter}
                      </span>
                    </div>
                    {(() => {
                      const filteredSessions = liveAttendanceSessions.filter(
                        (s) => attendanceSubjectFilter === 'all' || s.subjectCode === attendanceSubjectFilter
                      );
                      if (filteredSessions.length === 0) {
                        return (
                          <p className="text-xs text-slate-500 py-4 text-center">
                            No recorded sessions for this selection.
                          </p>
                        );
                      }
                      return (
                        <div className="divide-y divide-slate-100">
                          {filteredSessions.map((sess) => (
                            <div
                              key={sess.id}
                              className="py-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">{sess.date}</span>
                                {sess.periodNumber && (
                                  <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums shrink-0">
                                    P{sess.periodNumber}
                                  </span>
                                )}
                                <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                                  {sess.subjectCode}
                                </span>
                                <span className="text-slate-600 truncate">{sess.subjectName}</span>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium border shrink-0 ${
                                  sess.present
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                {sess.present ? 'Present' : 'Absent'}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: INTERNAL ASSESSMENT (CIE) MARKS */}
        {academicsTab === 'ia-marks' && (
          <div className="space-y-4">
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-semibold text-sm sm:text-base text-slate-900">Continuous Internal Evaluation (CIE)</h3>
              <div className="text-xs font-medium text-slate-600 tabular-nums">
                {isLive ? (
                  effectiveIAMarks.some((m: any) => m.hasEvaluated !== false && m.maxTotal > 0) ? (
                    <>Average score: <strong className="text-slate-900 font-semibold font-mono">{effectiveProfile.avgIA}%</strong></>
                  ) : (
                    <span className="text-slate-500">No evaluated marks yet</span>
                  )
                ) : (
                  <>Overall average: <strong className="text-slate-900 font-semibold font-mono">{effectiveProfile.avgIA}%</strong></>
                )}
              </div>
            </div>

            {effectiveIAMarks.length === 0 ? (
              <div className="bg-white p-8 rounded-xl border border-slate-200 text-center space-y-2.5">
                <div className="size-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Award size={18} />
                </div>
                <h4 className="font-semibold text-sm text-slate-900">No CIE Records Published</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {isLive
                    ? 'Continuous Internal Evaluation marks will be displayed here once your subject teachers grade and publish assessments.'
                    : 'No internal assessment marks available.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {effectiveIAMarks.map((ia: any) => {
                  const matchedAtt = effectiveAttendance.find(
                    (a) => a.subjectCode === ia.subjectCode
                  );
                  const attPct = matchedAtt && matchedAtt.total > 0 ? matchedAtt.percentage : null;

                  const ia1Display =
                    ia.ia1 === 'Pending' || ia.ia1 === null || ia.ia1 === undefined
                      ? 'Pending'
                      : `${ia.ia1}/${ia.ia1Max}`;
                  const ia2Display =
                    ia.ia2 === 'Pending' || ia.ia2 === null || ia.ia2 === undefined
                      ? 'Pending'
                      : `${ia.ia2}/${ia.ia2Max}`;

                  let computedIaAvg: number | null =
                    ia.iaAvg !== undefined ? ia.iaAvg : null;
                  if (computedIaAvg === null && !isLive) {
                    let ob = 0;
                    let mx = 0;
                    if (typeof ia.ia1 === 'number' && Number(ia.ia1Max) > 0) {
                      ob += ia.ia1;
                      mx += Number(ia.ia1Max);
                    }
                    if (typeof ia.ia2 === 'number' && Number(ia.ia2Max) > 0) {
                      ob += ia.ia2;
                      mx += Number(ia.ia2Max);
                    }
                    computedIaAvg = mx > 0 ? Math.round((ob / mx) * 1000) / 10 : null;
                  }
                  const iaAvgDisplay = computedIaAvg !== null ? `${computedIaAvg}%` : 'Pending';
                  const assignmentDisplay =
                    ia.assignmentScore && ia.assignmentScore !== '—'
                      ? ia.assignmentScore
                      : 'Pending';

                  const subjectCfg = getSubjectConfig(ia.subjectCode, liveEnrollment?.classroomId, ia.subjectId);
                  const attThreshold = subjectCfg.attendanceShortageThreshold ?? academicConfig.minAttendancePercent;
                  const isPassingIa = computedIaAvg !== null && computedIaAvg >= subjectCfg.passingMarksPercent;

                  return (
                    <div
                      key={ia.subjectCode}
                      className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                                {ia.subjectCode}
                              </span>
                              {attPct !== null ? (
                                <span
                                  className={`text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded border ${
                                    attPct >= attThreshold
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  Att: {attPct}%
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                  Att: No sessions
                                </span>
                              )}
                            </div>
                            <h4 className="font-semibold text-sm text-slate-900 mt-1.5">{ia.subjectName}</h4>
                          </div>
                          <div className="text-right shrink-0">
                            {computedIaAvg !== null ? (
                              <span
                                className={`inline-block text-[11px] font-medium px-2.5 py-1 rounded-lg border ${
                                  isPassingIa
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                Grade {ia.grade} · {isPassingIa ? 'Pass' : 'Below Passing'}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-slate-500">Pending</span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                          <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
                            <span className="text-slate-500 text-[11px] font-medium block">IA-1</span>
                            <span className={`font-semibold font-mono tabular-nums text-sm ${ia1Display === 'Pending' ? 'text-slate-400 font-medium text-xs font-sans' : 'text-slate-900'}`}>
                              {ia1Display}
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
                            <span className="text-slate-500 text-[11px] font-medium block">IA-2</span>
                            <span className={`font-semibold font-mono tabular-nums text-sm ${ia2Display === 'Pending' ? 'text-slate-400 font-medium text-xs font-sans' : 'text-slate-900'}`}>
                              {ia2Display}
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
                            <span className="text-slate-500 text-[11px] font-medium block">IA Avg</span>
                            <span className={`font-semibold font-mono tabular-nums text-sm ${iaAvgDisplay === 'Pending' ? 'text-slate-400 font-medium text-xs font-sans' : 'text-blue-700'}`}>
                              {iaAvgDisplay}
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
                            <span className="text-slate-500 text-[11px] font-medium block">Assignment</span>
                            <span className={`font-semibold font-mono tabular-nums text-sm ${assignmentDisplay === 'Pending' ? 'text-slate-400 font-medium text-xs font-sans' : 'text-slate-900'}`}>
                              {assignmentDisplay}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ASSIGNMENTS & DEADLINES (ONLY DEADLINE DISPLAYED) */}
        {academicsTab === 'assignments' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Status</span>
                {(['all', 'pending', 'submitted', 'graded'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setAssignmentFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                      assignmentFilter === f
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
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
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Refresh coursework assignments"
                  >
                    <RefreshCw size={12} className={assignmentsLoading ? 'animate-spin' : ''} />
                    <span>Refresh</span>
                  </button>
                )}
                <span className="text-xs text-slate-500 font-medium tabular-nums">
                  {effectiveAssignments.length} coursework tasks
                </span>
              </div>
            </div>

            {assignmentsError && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-3">
                <span>Error loading assignments: {assignmentsError}</span>
                <button
                  onClick={() => fetchAssignments()}
                  className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-medium hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {assignmentsLoading ? (
              <div className="bg-white p-8 rounded-xl border border-slate-200 text-center space-y-2.5">
                <Loader2 size={20} className="animate-spin mx-auto text-slate-400" />
                <p className="text-xs text-slate-500">Loading assignments and coursework deadlines</p>
              </div>
            ) : effectiveAssignments.length === 0 ? (
              <div className="bg-white p-8 rounded-xl border border-slate-200 text-center space-y-2.5">
                <div className="size-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <ClipboardList size={18} />
                </div>
                <h4 className="font-semibold text-sm text-slate-900">No Coursework Tasks Pending</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {isLive
                    ? 'There are currently no active assignment submissions or coursework deadlines assigned to your enrolled subjects.'
                    : 'No assignments found matching the filter.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {effectiveAssignments
                  .filter(asg => {
                    if (assignmentFilter === 'all') return true;
                    if (assignmentFilter === 'pending') return asg.studentSubmissionStatus !== 'submitted' && asg.studentSubmissionStatus !== 'graded';
                    return asg.studentSubmissionStatus === assignmentFilter;
                  })
                  .map((asg) => {
                    const isSubmitted = asg.studentSubmissionStatus === 'submitted' || asg.studentSubmissionStatus === 'graded';
                    return (
                      <div
                        key={asg.id}
                        className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 flex flex-col justify-between"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                              {asg.subjectCode}
                            </span>
                            <span
                              className={`text-[11px] font-medium capitalize px-2 py-0.5 rounded border ${
                                asg.studentSubmissionStatus === 'graded'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : isSubmitted
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {asg.studentSubmissionStatus || 'Pending'}
                            </span>
                          </div>

                          <h3 className="font-semibold text-sm text-slate-900">{asg.title}</h3>
                          <p className="text-xs text-slate-600 leading-relaxed">{asg.description}</p>
                        </div>

                        {/* Meta section: Displays ONLY the assignment deadline */}
                        <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
                          <div className="flex items-center justify-between font-medium">
                            <span className="text-slate-500">Deadline</span>
                            <span className="text-slate-900 font-semibold font-mono tabular-nums flex items-center gap-1.5">
                              <Clock size={14} className="text-slate-400" />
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
                              className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium text-xs rounded-lg border border-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download size={14} />
                              <span>View Assignment Brief</span>
                            </button>
                          )}

                          {!isSubmitted ? (
                            <button
                              onClick={() => setSelectedAssignmentToSubmit(asg)}
                              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                            >
                              Upload Solution
                            </button>
                          ) : (
                            <button
                              disabled
                              className="w-full py-2 bg-slate-100 text-slate-600 font-medium text-xs rounded-lg cursor-default flex items-center justify-center gap-1.5"
                            >
                              <CheckCircle2 size={14} className="text-emerald-600" />
                              <span>Submitted</span>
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

        {/* TAB 4: WEEKLY TIMETABLE */}
        {academicsTab === 'timetable' && (
          <div className="space-y-4">
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                  Weekly Class Schedule — {effectiveProfile.classroom}
                </h3>
                <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 self-start sm:self-auto">
                  Official Timetable
                </span>
              </div>

              {/* Day Selector Tabs */}
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap pb-1">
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
                      type="button"
                      onClick={() => setStudentTimetableDayFilter(day)}
                      className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors tabular-nums cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        studentTimetableDayFilter === day
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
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
                    <div className="text-center py-10 text-slate-500">
                      <Clock size={24} className="mx-auto mb-2 text-slate-400" />
                      <p className="font-semibold text-slate-800 text-sm">No Scheduled Lectures on {studentTimetableDayFilter}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        No classes scheduled by administration for this section on {studentTimetableDayFilter}.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {daySlots.map((slot) => {
                      const scopedFaculty = liveClassroomFacultyMap[`${slot.classroomId}::${slot.subjectId}`];
                      const acceptedSlotAlloc = allSubjectAllocations.find(
                        (a) =>
                          a.classroomId === slot.classroomId &&
                          a.subjectId === slot.subjectId &&
                          a.status === 'accepted'
                      );
                      const isGenericLabel = (name?: string | null) =>
                        !name ||
                        name === 'Assigned Faculty' ||
                        name === 'Assigned Teacher' ||
                        name === 'Unassigned';
                      const validAllocName = !isGenericLabel(acceptedSlotAlloc?.teacherName)
                        ? acceptedSlotAlloc!.teacherName
                        : undefined;
                      const validSlotName = !isGenericLabel(slot.teacherName) ? slot.teacherName : undefined;
                      const resolvedTeacher = scopedFaculty?.teacherName
                        ? scopedFaculty.teacherName
                        : validAllocName
                          ? validAllocName
                          : acceptedSlotAlloc || allSubjectAllocations.length > 0
                            ? 'Unassigned'
                            : validSlotName || 'Unassigned';
                      return (
                        <div
                          key={slot.id}
                          className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-slate-200/80 text-slate-800 text-xs font-semibold font-mono tabular-nums flex items-center justify-center shrink-0">
                                {slot.periodNumber}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 truncate">{slot.subjectName}</div>
                                <div className="text-[11px] font-mono font-medium text-blue-700">{slot.subjectCode}</div>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums font-medium px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                              {slot.startTime} – {slot.endTime}
                            </span>
                          </div>

                          <div className="text-xs space-y-1 text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200/80">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Faculty</span>
                              <span className="font-medium text-slate-900 truncate">{resolvedTeacher}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">Room</span>
                              <span className="font-medium font-mono text-slate-900">{slot.roomNumber || '—'}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    );
  };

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

  const showInitialSkeleton =
    isLive && isLoadingLive && liveAttendanceList.length === 0 && liveIAMarksList.length === 0 && !liveEnrollment;

  return (
    <div>
      <AcademioSkeleton loading={showInitialSkeleton}>
        {renderCurrentView()}
      </AcademioSkeleton>

      {/* Global Assignment Submission Modal */}
      {selectedAssignmentToSubmit && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-base text-slate-900">Upload Assignment Solution</h3>
              <button
                onClick={() => setSelectedAssignmentToSubmit(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAssignmentSubmit} className="space-y-4 py-4 text-xs font-medium">
              <div>
                <span className="block text-slate-500 font-medium text-[11px]">Assignment</span>
                <p className="font-semibold text-sm text-slate-900">{selectedAssignmentToSubmit.title}</p>
                <p className="text-slate-500">{selectedAssignmentToSubmit.subjectName}</p>
              </div>

              <div className="p-4 border-2 border-dashed border-slate-200 hover:border-blue-600 rounded-xl text-center cursor-pointer transition-colors">
                <Upload size={20} className="mx-auto text-slate-400 mb-2" />
                <p className="font-semibold text-slate-700">Choose submission PDF or ZIP</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Maximum file size: 25MB</p>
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
                  className="mt-3 inline-block px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-medium text-xs cursor-pointer transition-colors"
                >
                  Select File
                </label>
                {uploadedFileName && (
                  <p className="mt-2 text-emerald-700 font-medium">Selected: {uploadedFileName}</p>
                )}
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Student Comments (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Add repository link or execution notes"
                  value={submissionNotes}
                  onChange={e => setSubmissionNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingAssignment}
                  onClick={() => setSelectedAssignmentToSubmit(null)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAssignment}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-medium text-xs flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmittingAssignment ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Submitting</span>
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
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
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
