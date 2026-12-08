import React, { useMemo, useState } from 'react';
import {
  IconCalendar as Calendar,
  IconClock as Clock,
  IconPencil as Pencil,
  IconPlus as Plus,
  IconTrash as Trash2,
  IconX as X,
} from '@tabler/icons-react';
import { ClassSection, ClassroomSubjectAllocation, Subject, TeachingAssignmentRequest, TimetableEntry } from '../../types/academic';

export function formatRoomLabel(room?: string | null, fallback = 'Room TBD'): string {
  const cleaned = (room || '').trim();
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().startsWith('room') ? cleaned : `Room ${cleaned}`;
}

export function formatTime12h(time24: string): string {
  const [hStr, mStr] = (time24 || '').split(':');
  const h = Number(hStr);
  if (!Number.isFinite(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

export interface TimetableFacultyOption {
  id: string;
  name: string;
  department: string;
}

interface ClassroomTimetableModalProps {
  classroom: ClassSection;
  timetables: TimetableEntry[];
  subjects: Subject[];
  facultyList?: TimetableFacultyOption[];
  allocations?: ClassroomSubjectAllocation[];
  teachingRequests?: TeachingAssignmentRequest[];
  onUpsertPeriod: (
    entry: Omit<TimetableEntry, 'id'> & { id?: string }
  ) => Promise<{ success: boolean; error?: string }>;
  onDeletePeriod: (id: string) => Promise<{ success: boolean; error?: string }>;
  onClose: () => void;
  onValidationError: (msg: string) => void;
  initialDay?: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const ClassroomTimetableModal: React.FC<ClassroomTimetableModalProps> = ({
  classroom,
  timetables,
  subjects,
  allocations = [],
  teachingRequests = [],
  onUpsertPeriod,
  onDeletePeriod,
  onClose,
  onValidationError,
  initialDay = 'Monday',
}) => {
  const [dayFilter, setDayFilter] = useState<(typeof WEEKDAYS)[number]>(initialDay);
  const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);
  const [isEditingPeriod, setIsEditingPeriod] = useState(false);
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);
  const [periodForm, setPeriodForm] = useState({
    dayOfWeek: initialDay as (typeof WEEKDAYS)[number],
    periodNumber: 1,
    subjectId: '',
    startTime: '09:00',
    endTime: '10:00',
    roomNumber: classroom.roomNumber || 'Room-A',
  });

  const resolveAcceptedFaculty = (subjectId: string) => {
    if (!subjectId) {
      return { status: 'unassigned' as const, matches: [] as ClassroomSubjectAllocation[], teacherId: undefined, teacherName: 'Unassigned' };
    }
    const matches = allocations.filter(
      (a) => a.classroomId === classroom.id && a.subjectId === subjectId && a.status === 'accepted'
    );
    if (matches.length > 1) {
      return {
        status: 'conflict' as const,
        matches,
        teacherId: undefined,
        teacherName: `Conflict (${matches.map((m) => m.teacherName).join(', ')})`,
      };
    }
    if (matches.length === 1) {
      return {
        status: 'assigned' as const,
        matches,
        teacherId: matches[0].teacherId,
        teacherName: matches[0].teacherName || 'Assigned Faculty',
      };
    }
    return { status: 'unassigned' as const, matches: [] as ClassroomSubjectAllocation[], teacherId: undefined, teacherName: 'Unassigned' };
  };

  // All available subjects belonging to the classroom's college, deduplicated by subject.id
  const collegeSubjects = useMemo(() => {
    const matched = new Map<string, Subject>();
    const allDeduplicated = new Map<string, Subject>();
    subjects.forEach((s) => {
      if (!allDeduplicated.has(s.id)) {
        allDeduplicated.set(s.id, s);
      }
      const sameCollege =
        !classroom.collegeId ||
        classroom.collegeId === 'all' ||
        !s.collegeId ||
        s.collegeId === 'all' ||
        s.collegeId === classroom.collegeId;
      if (sameCollege && !matched.has(s.id)) {
        matched.set(s.id, s);
      }
    });
    const list = matched.size > 0 ? Array.from(matched.values()) : Array.from(allDeduplicated.values());
    return list.sort((a, b) => a.code.localeCompare(b.code));
  }, [subjects, classroom.collegeId]);

  const daySlots = useMemo(
    () =>
      timetables
        .filter((t) => t.classroomId === classroom.id && t.dayOfWeek === dayFilter)
        .sort((a, b) => a.periodNumber - b.periodNumber),
    [timetables, classroom.id, dayFilter]
  );

  const selectedSub = collegeSubjects.find((s) => s.id === periodForm.subjectId);
  const resolvedPeriodFaculty = resolveAcceptedFaculty(periodForm.subjectId);

  const handleOpenAdd = () => {
    setIsEditingPeriod(false);
    setPeriodForm({
      dayOfWeek: dayFilter,
      periodNumber: daySlots.length > 0 ? Math.min(8, Math.max(...daySlots.map((s) => s.periodNumber)) + 1) : 1,
      subjectId: '',
      startTime: '09:00',
      endTime: '10:00',
      roomNumber: classroom.roomNumber || 'Room-A',
    });
    setIsPeriodModalOpen(true);
  };

  const handleOpenEdit = (slot: TimetableEntry) => {
    setIsEditingPeriod(true);
    setPeriodForm({
      dayOfWeek: slot.dayOfWeek,
      periodNumber: slot.periodNumber,
      subjectId: slot.subjectId,
      startTime: slot.startTime,
      endTime: slot.endTime,
      roomNumber: slot.roomNumber || classroom.roomNumber || 'Room-A',
    });
    setIsPeriodModalOpen(true);
  };

  const handleSavePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodForm.subjectId) {
      onValidationError('Please select a subject for this period.');
      return;
    }

    const resolved = resolveAcceptedFaculty(periodForm.subjectId);
    if (resolved.status === 'conflict') {
      onValidationError(
        `Multiple accepted teachers exist for this subject (${resolved.matches.map((m) => m.teacherName).join(', ')}). Resolve the allocation conflict in Classroom Allotments first.`
      );
      return;
    }

    setIsSavingPeriod(true);
    try {
      const sub = subjects.find((s) => s.id === periodForm.subjectId);

      const saveRes = await onUpsertPeriod({
        classroomId: classroom.id,
        dayOfWeek: periodForm.dayOfWeek,
        periodNumber: Number(periodForm.periodNumber),
        subjectId: periodForm.subjectId,
        subjectCode: sub?.code || 'COURSE',
        subjectName: sub?.name || 'Course',
        teacherId: resolved.teacherId,
        teacherName: resolved.teacherName,
        startTime: periodForm.startTime,
        endTime: periodForm.endTime,
        roomNumber: periodForm.roomNumber,
        collegeId: classroom.collegeId,
      });
      if (saveRes.success) {
        setIsPeriodModalOpen(false);
      }
    } finally {
      setIsSavingPeriod(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
        <div className="bg-white w-full max-w-3xl rounded-2xl p-5 sm:p-6 shadow-xl border border-slate-200 max-h-[90vh] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-semibold">
                <Calendar size={20} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Weekly Timetable: {classroom.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Semester {classroom.semester} • {formatRoomLabel(classroom.roomNumber)} • Weekly Timetable
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenAdd}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} /> Add Period
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Monday–Saturday Tabs */}
          <div className="flex flex-nowrap items-center gap-2 py-3 border-b border-gray-100 overflow-x-auto no-scrollbar whitespace-nowrap">
            {WEEKDAYS.map((day) => {
              const count = timetables.filter(
                (t) => t.classroomId === classroom.id && t.dayOfWeek === day
              ).length;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setDayFilter(day)}
                  className={`shrink-0 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    dayFilter === day
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {day} ({count})
                </button>
              );
            })}
          </div>

          {/* Period List for Selected Day */}
          <div className="flex-1 overflow-y-auto py-4 space-y-3">
            {daySlots.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <Clock size={32} className="mx-auto mb-2 text-gray-300" />
                <p className="font-bold text-gray-700 text-sm">No Periods Scheduled on {dayFilter}</p>
                <p className="text-xs text-gray-400 mt-1">
                  Click &ldquo;Add Period&rdquo; to assign subjects, teachers, and timings for this day.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {daySlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors flex flex-col justify-between space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-slate-200/80 text-slate-800 text-xs font-semibold font-mono tabular-nums flex items-center justify-center">
                          {slot.periodNumber}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{slot.subjectName}</div>
                          <div className="text-[11px] font-mono font-medium text-blue-700">
                            {slot.subjectCode}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(slot)}
                          className="text-slate-400 hover:text-blue-600 p-1 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                          title="Edit period"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm(`Remove Period ${slot.periodNumber} (${slot.subjectCode})?`)) {
                              await onDeletePeriod(slot.id);
                            }
                          }}
                          className="text-gray-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50"
                          title="Delete period"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] space-y-1 text-gray-600 bg-white p-2.5 rounded-xl border border-gray-100">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-400 font-semibold">Faculty:</span>
                          {(() => {
                            const resolved = resolveAcceptedFaculty(slot.subjectId);
                            if (resolved.status === 'conflict') {
                              return (
                                <span className="flex items-center gap-1.5">
                                  <span className="font-bold text-rose-700 truncate max-w-[140px]" title={resolved.teacherName}>
                                    {resolved.matches.map((m) => m.teacherName).join(' / ')}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border bg-rose-50 text-rose-700 border-rose-200">
                                    Conflict
                                  </span>
                                </span>
                              );
                            }
                            if (resolved.status === 'assigned') {
                              return (
                                <span className="flex items-center gap-1.5">
                                  <span className="font-bold text-gray-800">{resolved.teacherName}</span>
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border bg-emerald-50 text-emerald-700 border-emerald-200">
                                    Accepted
                                  </span>
                                </span>
                              );
                            }
                            const pendingReq = teachingRequests.find(
                              (r) =>
                                r.classroomId === classroom.id &&
                                r.subjectId === slot.subjectId &&
                                r.status === 'pending'
                            );
                            if (pendingReq) {
                              return (
                                <span className="flex items-center gap-1.5">
                                  <span className="font-bold text-amber-700 italic">Unassigned</span>
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border bg-amber-50 text-amber-700 border-amber-200">
                                    Pending
                                  </span>
                                </span>
                              );
                            }
                            return <span className="font-bold text-amber-700 italic">Unassigned</span>;
                          })()}
                        </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400 font-semibold">Time:</span>
                        <span className="font-bold text-gray-800 font-mono text-[10px]">
                          {slot.startTime} – {slot.endTime}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400 font-semibold">Room:</span>
                        <span className="font-bold text-gray-800">
                          {formatRoomLabel(slot.roomNumber || classroom.roomNumber)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
            <span className="text-gray-400 font-medium">
              Timetable changes sync live with student &amp; faculty views.
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold"
            >
              Done
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Period Sub-Modal */}
      {isPeriodModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-60 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-gray-200">
            <h4 className="text-sm font-black text-gray-900 mb-1">
              {isEditingPeriod ? 'Edit Class Period' : 'Add Class Period'}
            </h4>
            <p className="text-[11px] text-gray-400 mb-3">
              {classroom.name} • {periodForm.dayOfWeek}
            </p>

            <form onSubmit={handleSavePeriod} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 mb-0.5">Period # *</label>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    value={periodForm.periodNumber}
                    onChange={(e) => setPeriodForm({ ...periodForm, periodNumber: Number(e.target.value) })}
                    required
                    className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 mb-0.5">Room *</label>
                  <input
                    type="text"
                    value={periodForm.roomNumber}
                    onChange={(e) => setPeriodForm({ ...periodForm, roomNumber: e.target.value })}
                    required
                    className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-700 mb-0.5">Subject *</label>
                <select
                  value={periodForm.subjectId}
                  onChange={(e) =>
                    setPeriodForm({
                      ...periodForm,
                      subjectId: e.target.value,
                    })
                  }
                  required
                  className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                >
                  <option value="">
                    {collegeSubjects.length > 0 ? 'Select subject...' : 'No subjects available in curriculum'}
                  </option>
                  {collegeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                {selectedSub && (
                  <p className="mt-1 text-[10px] font-semibold text-indigo-700">
                    Selected: <span className="font-mono">{selectedSub.code}</span> — {selectedSub.name}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                  Assigned Faculty (From Classroom Allotments)
                </label>
                {resolvedPeriodFaculty.status === 'conflict' ? (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                    Conflict: Multiple accepted teachers ({resolvedPeriodFaculty.matches.map((m) => m.teacherName).join(', ')}). Resolve in Classroom Allotments before saving.
                  </div>
                ) : resolvedPeriodFaculty.status === 'assigned' ? (
                  <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center justify-between">
                    <span>{resolvedPeriodFaculty.teacherName}</span>
                    <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-700">
                      Accepted
                    </span>
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold italic">
                    Unassigned
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 mb-0.5">Start Time *</label>
                  <input
                    type="time"
                    value={periodForm.startTime}
                    onChange={(e) => setPeriodForm({ ...periodForm, startTime: e.target.value })}
                    required
                    className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-700 mb-0.5">End Time *</label>
                  <input
                    type="time"
                    value={periodForm.endTime}
                    onChange={(e) => setPeriodForm({ ...periodForm, endTime: e.target.value })}
                    required
                    className="w-full px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPeriodModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-600 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPeriod}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSavingPeriod ? 'Saving...' : 'Save Period'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
