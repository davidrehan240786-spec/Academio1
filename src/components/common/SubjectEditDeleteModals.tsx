import React, { useEffect, useState } from 'react';
import { IconAlertTriangle as AlertTriangle, IconBook as BookOpen, IconTrash as Trash2, IconX as X } from '@tabler/icons-react';

export interface SubjectEditTarget {
  id: string;
  code: string;
  name: string;
}

interface EditSubjectModalProps {
  subject: SubjectEditTarget | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSave: (subjectId: string, params: { name: string; code: string }) => Promise<{ success: boolean; error?: string }>;
}

export const EditSubjectModal: React.FC<EditSubjectModalProps> = ({
  subject,
  isSubmitting = false,
  onClose,
  onSave,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (subject) {
      setCode(subject.code);
      setName(subject.name);
      setLocalError(null);
    }
  }, [subject]);

  if (!subject) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    if (!trimmedCode || !trimmedName) {
      setLocalError('Subject Code and Subject Name are required.');
      return;
    }
    if (!/^[0-9A-Z\-]{2,20}$/.test(trimmedCode)) {
      setLocalError('Subject code must be 2–20 uppercase alphanumeric characters or hyphens (e.g. BCS401).');
      return;
    }
    const res = await onSave(subject.id, { name: trimmedName, code: trimmedCode });
    if (res.success) {
      onClose();
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200">
        <div className="flex items-start justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <BookOpen size={16} />
            </div>
            <div>
              <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider">Edit Subject</span>
              <h3 className="text-base font-black text-gray-900">Update Subject Details</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-4 text-xs">
          {localError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
              {localError}
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">
              Subject Code * (Free Text, e.g. BCS401)
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. BCS401"
              className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-mono font-bold uppercase focus:outline-hidden focus:border-black"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">
              Subject Name * (Free Text)
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Operating Systems"
              className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-slate-900 font-bold focus:outline-hidden focus:border-black"
            />
          </div>

          <p className="text-[11px] text-gray-500">
            Updating the subject name or code automatically reflects across timetable periods, allocations, attendance, and assessments.
          </p>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface DeleteSubjectModalProps {
  subject: SubjectEditTarget | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: (subjectId: string) => Promise<{ success: boolean; error?: string }>;
}

export const DeleteSubjectModal: React.FC<DeleteSubjectModalProps> = ({
  subject,
  isSubmitting = false,
  onClose,
  onConfirm,
}) => {
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setLocalError(null);
  }, [subject]);

  if (!subject) return null;

  const handleConfirm = async () => {
    setLocalError(null);
    const res = await onConfirm(subject.id);
    if (res.success) {
      onClose();
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-gray-200 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900">Delete Subject?</h3>
              <p className="text-xs text-gray-500">
                <span className="font-mono font-bold text-gray-800">{subject.code}</span> — {subject.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          This permanently removes the subject from the curriculum. Deletion is blocked if the subject is linked to timetable periods, attendance records, IA marks, or assignments.
        </p>

        {localError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {localError}
          </div>
        )}

        <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Trash2 size={14} />
            {isSubmitting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
};
