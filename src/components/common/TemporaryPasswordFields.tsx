import React, { useState } from 'react';
import { IconLock as Lock, IconEye as Eye, IconEyeOff as EyeOff } from '@tabler/icons-react';

interface TemporaryPasswordFieldsProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  hintText?: string;
}

/**
 * Reusable Temporary Password + Confirm Password input group with show/hide toggles.
 */
export function TemporaryPasswordFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmPasswordChange,
  hintText = 'Must be at least 8 characters with uppercase, lowercase, a number, and a special character. The user will be required to change this password on first login.',
}: TemporaryPasswordFieldsProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  return (
    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
      <div className="flex items-center gap-1.5 text-[11px] font-black text-gray-800">
        <Lock size={13} className="text-blue-600" />
        <span>Temporary Initial Password (Required for First Login)</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="font-bold text-gray-700 block mb-1">Temporary Password *</label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Min 8 chars (Aa1@...)"
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              className="w-full px-3 py-2 pr-9 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-black"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide temporary password' : 'Show temporary password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
            >
              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>
        <div>
          <label className="font-bold text-gray-700 block mb-1">Confirm Password *</label>
          <div className="relative">
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              required
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => onConfirmPasswordChange(e.target.value)}
              className="w-full px-3 py-2 pr-9 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-black"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
            >
              {showConfirmPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>
      </div>
      <p className="text-[10px] text-gray-500 leading-relaxed">{hintText}</p>
    </div>
  );
}
