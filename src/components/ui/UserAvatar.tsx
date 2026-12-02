import React from 'react';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type UserAvatarVariant = 'default' | 'dark' | 'blue' | 'emerald' | 'indigo' | 'amber' | 'rose';

export interface UserAvatarProps {
  name?: string | null;
  size?: UserAvatarSize;
  variant?: UserAvatarVariant;
  className?: string;
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-9 h-9 sm:w-10 sm:h-10 text-xs',
  lg: 'w-12 h-12 text-sm',
  xl: 'w-14 h-14 text-base',
};

const VARIANT_CLASSES: Record<UserAvatarVariant, string> = {
  default: 'bg-gray-100 text-gray-800 border-gray-200',
  dark: 'bg-gray-900 text-white border-gray-900',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
};

/**
 * Extracts 1–2 uppercase initials from a user's full name,
 * ignoring common academic/honorific prefixes when multiple words are present.
 */
export function getUserInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'U';

  const words = cleaned
    .split(/\s+/)
    .filter(Boolean);

  const withoutTitles =
    words.length > 1
      ? words.filter((w) => !/^(dr|prof|mr|mrs|ms)\.?$/i.test(w))
      : words;

  const effective = withoutTitles.length > 0 ? withoutTitles : words;
  if (effective.length === 1) {
    return effective[0].charAt(0).toUpperCase();
  }
  const first = effective[0].charAt(0).toUpperCase();
  const last = effective[effective.length - 1].charAt(0).toUpperCase();
  return `${first}${last}`;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  size = 'sm',
  variant = 'default',
  className = '',
}) => {
  const initials = getUserInitials(name);

  return (
    <div
      aria-label={name ? `${name} avatar` : 'User avatar'}
      className={`rounded-full border flex items-center justify-center font-bold select-none shrink-0 tracking-tight ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {initials}
    </div>
  );
};
