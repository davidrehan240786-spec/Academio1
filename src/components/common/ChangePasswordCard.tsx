import React, { useState } from 'react';
import {
  IconLock as Lock,
  IconEye as Eye,
  IconEyeOff as EyeOff,
  IconCircleCheck as CheckCircle2,
  IconAlertCircle as AlertCircle,
  IconRefresh as RefreshCw,
} from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import { validateStrongPassword } from '../../lib/supabase/auth';

export function ChangePasswordCard() {
  const { updatePassword, isSupabaseConfigured } = useApp();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const strengthError = validateStrongPassword(newPassword);
    if (strengthError) {
      setErrorMsg(strengthError);
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setIsUpdating(true);
    try {
      const res = await updatePassword(newPassword);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update password.');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg(
        isSupabaseConfigured
          ? 'Your account password has been updated successfully.'
          : 'Password change simulated in Demo Mode.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
      <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100">
        <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <Lock size={16} />
        </div>
        <div>
          <h3 className="text-sm font-black text-gray-900">Change Account Password</h3>
          <p className="text-[11px] text-gray-500">
            Update your login password anytime using a strong combination of characters.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2">
          <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="font-bold text-gray-700 block mb-1">New Password *</label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 chars (Aa1@...)"
                required
                className="w-full px-3 py-2 pr-10 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">Confirm New Password *</label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                required
                className="w-full px-3 py-2 pr-10 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-gray-500">
          Must be at least 8 characters and include uppercase, lowercase, a number, and a special character.
        </p>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isUpdating}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {isUpdating ? (
              <>
                <RefreshCw size={13} className="animate-spin" />
                <span>Updating...</span>
              </>
            ) : (
              <span>Update Password</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
