import React, { useState, useEffect, useCallback } from 'react';
import {
  IconUserPlus as UserPlus,
  IconSearch as Search,
  IconRefresh as RefreshCw,
  IconCircleCheck as CheckCircle2,
  IconUsers as Users,
} from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import {
  listCollegeStudentsForEnrollment,
  EnrollableStudentSummary,
} from '../../lib/supabase/api';
import { isSupabaseConfigured } from '../../lib/supabase';

interface EnrollExistingStudentPanelProps {
  classroomId: string;
  classroomName: string;
  onEnrolled?: () => void;
}

export function EnrollExistingStudentPanel({
  classroomId,
  classroomName,
  onEnrolled,
}: EnrollExistingStudentPanelProps) {
  const { enrollExistingStudent } = useApp();
  const [search, setSearch] = useState('');
  const [candidates, setCandidates] = useState<EnrollableStudentSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCandidates = useCallback(async () => {
    if (!isSupabaseConfigured || !classroomId) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await listCollegeStudentsForEnrollment(classroomId, search);
      if (res.error) {
        setErrorMsg(res.error);
        setCandidates([]);
      } else {
        setCandidates(res.data || []);
      }
    } finally {
      setIsLoading(false);
    }
  }, [classroomId, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCandidates();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCandidates]);

  const handleEnroll = async (studentId: string) => {
    setEnrollingId(studentId);
    try {
      const ok = await enrollExistingStudent(classroomId, studentId);
      if (ok) {
        setCandidates((prev) => prev.filter((s) => s.id !== studentId));
        onEnrolled?.();
      }
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserPlus size={18} className="text-emerald-600" />
          <h3 className="text-sm font-black text-gray-900">
            Enroll Existing Self-Registered Student
          </h3>
        </div>
        {isSupabaseConfigured && (
          <button
            type="button"
            onClick={loadCandidates}
            disabled={isLoading}
            className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:text-black hover:bg-gray-50 transition-colors"
            title="Refresh student list"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
          </button>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Search self-registered students in your college who are not yet enrolled in{' '}
        <strong className="text-gray-800">{classroomName}</strong>.
      </p>

      {!isSupabaseConfigured ? (
        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
          Connect a live institution workspace to search and enroll self-registered students.
        </div>
      ) : (
        <>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name or USN..."
              className="w-full pl-8 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:bg-white"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-xl">
            {isLoading && candidates.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-400">Loading students...</div>
            ) : candidates.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-400 space-y-1">
                <Users size={20} className="mx-auto text-gray-300" />
                <p>No unassigned students found matching your search.</p>
              </div>
            ) : (
              candidates.map((stu) => (
                <div
                  key={stu.id}
                  className="p-3 flex items-center justify-between gap-3 hover:bg-gray-50/70"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 truncate">{stu.display_name}</p>
                    <p className="text-[11px] text-gray-500 font-mono truncate">
                      {stu.usn || 'No USN'} {stu.department ? `• ${stu.department}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={enrollingId === stu.id}
                    onClick={() => handleEnroll(stu.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 size={12} />
                    <span>{enrollingId === stu.id ? 'Enrolling...' : 'Enroll'}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
