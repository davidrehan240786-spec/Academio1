import type { TimetableEntry } from '../types/academic';

export type CalendarWeekday =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

const WEEKDAYS: readonly CalendarWeekday[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Derive local calendar weekday from an ISO-8601 date string ("YYYY-MM-DD")
 * without UTC midnight timezone shift.
 */
export function getWeekdayFromIsoDate(isoDate: string): CalendarWeekday | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const localDate = new Date(year, month - 1, day);
  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day
  ) {
    return null;
  }
  return WEEKDAYS[localDate.getDay()];
}

export function formatSlotTimeRange(
  startTime?: string | null,
  endTime?: string | null
): string {
  const start = (startTime || '').trim();
  const end = (endTime || '').trim();
  if (start && end) return `${start}–${end}`;
  if (start) return start;
  return 'Time not set';
}

export function getTimetableSlotsForDate(
  timetables: TimetableEntry[],
  classroomId: string,
  isoDate: string
): TimetableEntry[] {
  if (!classroomId || !isoDate) return [];
  const weekday = getWeekdayFromIsoDate(isoDate);
  if (!weekday || weekday === 'Sunday') return [];
  return timetables
    .filter((t) => t.classroomId === classroomId && t.dayOfWeek === weekday)
    .sort((a, b) => a.periodNumber - b.periodNumber);
}

export function buildAttendanceSessionKey(params: {
  sessionId?: string | null;
  timetableSlotId?: string | null;
  date: string;
  periodNumber?: number | null;
}): string {
  if (params.sessionId) return `session:${params.sessionId}`;
  if (params.timetableSlotId) return `slot:${params.date}:${params.timetableSlotId}`;
  return `period:${params.date}:${params.periodNumber || 1}`;
}
