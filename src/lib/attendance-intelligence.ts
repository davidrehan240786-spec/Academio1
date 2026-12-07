/**
 * Academio Attendance & IA Intelligence Engine (Phase 3)
 *
 * Provides real-time calculation and notification dispatch for:
 * 1. Automated Attendance Shortage Alerts (<75% warning, <65% critical)
 * 2. IA Performance Decline Detection (Drop >= 15% between IA-1 and IA-2, or failing IA-2)
 * 3. Classroom-level shortage analytics for teachers and coordinators
 */

import { Student, Subject, InAppNotification } from '../types/academic';
import { AttendanceRecordRow, IAMarkRow } from './supabase/types';

export interface StudentAttendanceMetric {
  studentId: string;
  studentName: string;
  studentUsn: string;
  attended: number;
  conducted: number;
  percentage: number;
  status: 'safe' | 'warning' | 'critical';
}

export interface SubjectShortageMetric {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  totalConducted: number;
  classAveragePercentage: number;
  warningCount: number; // 65% - 74.9%
  criticalCount: number; // < 65%
  studentMetrics: StudentAttendanceMetric[];
}

export interface IAPerformanceInsight {
  studentId: string;
  studentName: string;
  studentUsn: string;
  subjectCode: string;
  subjectName: string;
  ia1Score: number;
  ia1Max: number;
  ia1Percentage: number;
  ia2Score: number;
  ia2Max: number;
  ia2Percentage: number;
  percentageDrop: number;
  isDecline: boolean;
  remarks: string;
}

/**
 * Compute student attendance metrics across a course / classroom
 */
export function computeClassroomAttendanceMetrics(
  students: Student[],
  records: AttendanceRecordRow[],
  subject?: Subject
): {
  metrics: StudentAttendanceMetric[];
  totalWarning: number;
  totalCritical: number;
  classAverage: number;
} {
  const conductedPerStudent = new Map<string, { attended: number; total: number }>();

  records.forEach((r) => {
    const curr = conductedPerStudent.get(r.student_id) || { attended: 0, total: 0 };
    curr.total += 1;
    if (r.present) curr.attended += 1;
    conductedPerStudent.set(r.student_id, curr);
  });

  let totalPctSum = 0;
  let activeCount = 0;
  let warningCount = 0;
  let criticalCount = 0;

  const metrics: StudentAttendanceMetric[] = students.map((s) => {
    const stats = conductedPerStudent.get(s.id);
    const attended = stats ? stats.attended : s.totalClassesAttended || 0;
    const conducted = stats ? stats.total : s.totalClassesHeld || 0;
    const percentage = conducted > 0 ? Math.round((attended / conducted) * 1000) / 10 : 100;

    let status: 'safe' | 'warning' | 'critical' = 'safe';
    if (conducted >= 3) {
      if (percentage < 65) {
        status = 'critical';
        criticalCount++;
      } else if (percentage < 75) {
        status = 'warning';
        warningCount++;
      }
    }

    if (conducted > 0) {
      totalPctSum += percentage;
      activeCount++;
    }

    return {
      studentId: s.id,
      studentName: s.name,
      studentUsn: s.usn || 'Pending USN',
      attended,
      conducted,
      percentage,
      status,
    };
  });

  const classAverage = activeCount > 0 ? Math.round((totalPctSum / activeCount) * 10) / 10 : 85.0;

  return {
    metrics,
    totalWarning: warningCount,
    totalCritical: criticalCount,
    classAverage,
  };
}

/**
 * Detect declining IA performance between IA-1 and IA-2
 */
export function detectIAPerformanceDeclines(
  students: Student[],
  iaMarks: IAMarkRow[],
  subject?: Subject
): IAPerformanceInsight[] {
  const marksByStudent = new Map<string, { ia1?: IAMarkRow; ia2?: IAMarkRow }>();

  iaMarks.forEach((m) => {
    const curr = marksByStudent.get(m.student_id) || {};
    if (m.ia_number === 1) curr.ia1 = m;
    if (m.ia_number === 2) curr.ia2 = m;
    marksByStudent.set(m.student_id, curr);
  });

  const insights: IAPerformanceInsight[] = [];

  students.forEach((student) => {
    const entry = marksByStudent.get(student.id);
    if (!entry || !entry.ia1 || !entry.ia2) return;

    const ia1Pct = Math.round((entry.ia1.marks_obtained / entry.ia1.max_marks) * 1000) / 10;
    const ia2Pct = Math.round((entry.ia2.marks_obtained / entry.ia2.max_marks) * 1000) / 10;
    const drop = Math.round((ia1Pct - ia2Pct) * 10) / 10;

    const isDecline = drop >= 15.0 || (ia2Pct < 40.0 && ia1Pct >= 40.0);

    let remarks = 'Consistent performance';
    if (drop >= 25.0) {
      remarks = 'Severe score decline (>25%)';
    } else if (drop >= 15.0) {
      remarks = 'Moderate score drop (≥15%)';
    } else if (ia2Pct < 40.0 && ia1Pct >= 40.0) {
      remarks = 'Fell below passing threshold (<40%)';
    }

    if (isDecline) {
      insights.push({
        studentId: student.id,
        studentName: student.name,
        studentUsn: student.usn || '',
        subjectCode: subject?.code || 'SUB',
        subjectName: subject?.name || 'Course',
        ia1Score: entry.ia1.marks_obtained,
        ia1Max: entry.ia1.max_marks,
        ia1Percentage: ia1Pct,
        ia2Score: entry.ia2.marks_obtained,
        ia2Max: entry.ia2.max_marks,
        ia2Percentage: ia2Pct,
        percentageDrop: drop,
        isDecline,
        remarks,
      });
    }
  });

  return insights;
}

/**
 * Generate in-memory notification payloads without duplicating active unread notifications
 */
export function buildAutomatedNotifications(
  students: Student[],
  attendanceMetrics: StudentAttendanceMetric[],
  iaDeclines: IAPerformanceInsight[],
  existingNotifications: InAppNotification[],
  subject?: Subject,
  classroomId?: string
): Array<{
  recipientId: string;
  title: string;
  message: string;
  type: InAppNotification['type'];
  severity: InAppNotification['severity'];
  classroomId?: string;
  subjectId?: string;
}> {
  const newNotifs: Array<{
    recipientId: string;
    title: string;
    message: string;
    type: InAppNotification['type'];
    severity: InAppNotification['severity'];
    classroomId?: string;
    subjectId?: string;
  }> = [];

  // Helper to check existing active unread notification
  const hasActiveNotification = (recipientId: string, type: InAppNotification['type']) => {
    return existingNotifications.some(
      (n) => n.recipientId === recipientId && n.type === type && !n.isRead
    );
  };

  // 1. Process Attendance Warnings & Critical Alerts
  attendanceMetrics.forEach((metric) => {
    if (metric.status === 'critical') {
      if (!hasActiveNotification(metric.studentId, 'attendance_critical')) {
        newNotifs.push({
          recipientId: metric.studentId,
          title: `Critical Attendance Shortage: ${subject?.code || 'Course'}`,
          message: `Your current attendance is ${metric.percentage}% (${metric.attended}/${metric.conducted} classes). This is below the mandatory 65% condonation threshold.`,
          type: 'attendance_critical',
          severity: 'critical',
          classroomId,
          subjectId: subject?.id,
        });
      }
    } else if (metric.status === 'warning') {
      if (!hasActiveNotification(metric.studentId, 'attendance_warning')) {
        newNotifs.push({
          recipientId: metric.studentId,
          title: `Attendance Warning: ${subject?.code || 'Course'}`,
          message: `Your current attendance is ${metric.percentage}% (${metric.attended}/${metric.conducted} classes). Attend upcoming lectures to stay above the 75% minimum attendance threshold.`,
          type: 'attendance_warning',
          severity: 'high',
          classroomId,
          subjectId: subject?.id,
        });
      }
    }
  });

  // 2. Process IA Performance Declines
  iaDeclines.forEach((insight) => {
    if (!hasActiveNotification(insight.studentId, 'ia_decline')) {
      newNotifs.push({
        recipientId: insight.studentId,
        title: `IA Performance Decline: ${insight.subjectCode}`,
        message: `Your score dropped from IA-1 (${insight.ia1Percentage}%) to IA-2 (${insight.ia2Percentage}%). Contact your instructor for academic remediation.`,
        type: 'ia_decline',
        severity: 'high',
        classroomId,
        subjectId: subject?.id,
      });
    }
  });

  return newNotifs;
}
