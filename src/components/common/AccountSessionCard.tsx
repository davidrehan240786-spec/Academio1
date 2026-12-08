import React from 'react';
import { IconLogout as LogOut } from '@tabler/icons-react';

interface AccountSessionCardProps {
  onSignOut: () => void;
}

/**
 * Shared Sign Out / Account Session card rendered at the bottom of Settings
 * across Admin, Class Teacher, Subject Teacher, and Student portals.
 */
export const AccountSessionCard: React.FC<AccountSessionCardProps> = ({ onSignOut }) => {
  return (
    <div className="bg-white border border-rose-100 rounded-2xl px-5 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="p-2 rounded-xl bg-rose-50 text-rose-600 shrink-0">
          <LogOut size={15} />
        </span>
        <div>
          <h4 className="text-sm font-bold text-gray-900">Account Session &amp; Logout</h4>
          <p className="text-xs text-gray-500">Sign out of your Academio session on this device.</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onSignOut}
        className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-1.5 transition-colors border border-rose-200 shrink-0 self-start sm:self-auto cursor-pointer"
      >
        <LogOut size={14} />
        <span>Sign Out</span>
      </button>
    </div>
  );
};
