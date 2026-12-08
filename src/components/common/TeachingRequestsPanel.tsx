import React, { useState } from 'react';
import { IconBell as Bell, IconCheck as Check, IconX as X } from '@tabler/icons-react';
import { TeachingAssignmentRequest } from '../../types/academic';

interface TeachingRequestsPanelProps {
  requests: TeachingAssignmentRequest[];
  onRespond: (
    classroomId: string,
    subjectId: string,
    decision: 'accepted' | 'rejected'
  ) => Promise<{ success: boolean; error?: string }>;
}

export const TeachingRequestsPanel: React.FC<TeachingRequestsPanelProps> = ({
  requests,
  onRespond,
}) => {
  const [processingKey, setProcessingKey] = useState<string | null>(null);

  if (requests.length === 0) return null;

  const handleAction = async (
    req: TeachingAssignmentRequest,
    decision: 'accepted' | 'rejected'
  ) => {
    const key = `${req.classroomId}_${req.subjectId}`;
    setProcessingKey(key);
    try {
      await onRespond(req.classroomId, req.subjectId, decision);
    } finally {
      setProcessingKey(null);
    }
  };

  return (
    <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <Bell size={15} />
          </div>
          <div>
            <h3 className="text-sm font-black text-amber-950">
              Pending Teaching Assignment Requests ({requests.length})
            </h3>
            <p className="text-[11px] text-amber-800/80">
              Accept to activate classroom, attendance, IA marks, and student access. Rejecting keeps your other assignments unchanged.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {requests.map((req) => {
          const key = `${req.classroomId}_${req.subjectId}`;
          const isBusy = processingKey === key;
          return (
            <div
              key={req.id}
              className="bg-white rounded-xl border border-amber-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                    {req.subjectCode}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                    Pending Approval
                  </span>
                </div>
                <p className="text-xs font-black text-gray-900 mt-1 truncate">{req.subjectName}</p>
                <p className="text-[11px] text-gray-500">
                  Section: <span className="font-bold text-gray-700">{req.classroomName || 'Classroom'}</span>
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(req, 'accepted')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Check size={13} />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(req, 'rejected')}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <X size={13} />
                  <span>Reject</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
