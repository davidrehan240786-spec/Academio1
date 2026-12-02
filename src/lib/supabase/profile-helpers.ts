import type { ProfileRow } from './types';

/**
 * Base profile fields guaranteed by migrations 001–008.
 * Does NOT include `status` which is introduced in Migration 009.
 */
export const PROFILE_SELECT_FIELDS_CORE =
  'id, display_name, avatar_url, role, department, usn, phone, college, semester, section, created_at, updated_at';

/**
 * Full profile fields including `status` (Migration 009+) and `must_change_password` (Migration 019+).
 */
export const PROFILE_SELECT_FIELDS_FULL =
  'id, display_name, avatar_url, role, department, usn, phone, college, semester, section, status, must_change_password, created_at, updated_at';

/**
 * Safe static fallback for general queries.
 */
export const PROFILE_SELECT_FIELDS = PROFILE_SELECT_FIELDS_CORE;

// Runtime probe tracking database support for `profiles.status` column
let _statusColumnAvailable: boolean | null = null;

// Initialize from sessionStorage if available in browser
if (typeof window !== 'undefined' && window.sessionStorage) {
  try {
    const cached = window.sessionStorage.getItem('academio_has_status_col');
    if (cached === 'true') _statusColumnAvailable = true;
    else if (cached === 'false') _statusColumnAvailable = false;
  } catch {
    // Ignore restricted storage contexts
  }
}

/**
 * Retrieve the current optimal profile select fields.
 * If status column presence is unknown, defaults to FULL to test capability.
 * If known to be unsupported, falls back to CORE.
 */
export function getProfileSelectFields(): string {
  if (_statusColumnAvailable === false) {
    return PROFILE_SELECT_FIELDS_CORE;
  }
  return PROFILE_SELECT_FIELDS_FULL;
}

export function checkSupportsProfileStatus(): boolean | null {
  return _statusColumnAvailable;
}

export function markProfileStatusUnsupported(): void {
  if (_statusColumnAvailable !== false) {
    console.info(
      '[Academio Schema Notice] Database profiles.status column not detected (Migration 009 pending). Using "active" status fallback.'
    );
  }
  _statusColumnAvailable = false;
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem('academio_has_status_col', 'false');
    } catch {
      // Ignore
    }
  }
}

export function markProfileStatusSupported(): void {
  _statusColumnAvailable = true;
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem('academio_has_status_col', 'true');
    } catch {
      // Ignore
    }
  }
}

/**
 * Detect whether a PostgREST error was caused by the missing profiles.status column.
 */
export function isStatusColumnMissingError(error: any): boolean {
  if (!error) return false;
  const msg = typeof error === 'string' ? error : (error.message || '');
  const code = error.code || '';
  const lowerMsg = msg.toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (lowerMsg.includes('status') && (
      lowerMsg.includes('does not exist') ||
      lowerMsg.includes('schema cache') ||
      lowerMsg.includes('not found')
    ))
  );
}

/**
 * Normalize a raw database profile row so `status` is guaranteed to be non-empty.
 * If status is missing (migrations 001–008), gracefully falls back to 'active'.
 */
export function normalizeProfileRow(raw: any): ProfileRow {
  if (!raw) return raw;
  return {
    ...raw,
    status: raw.status || 'active',
    must_change_password: Boolean(raw.must_change_password),
  } as ProfileRow;
}

/**
 * Ensure `status` is never dispatched in client UPDATE operations.
 */
export function stripStatusField<T extends Record<string, any>>(updates: T): Omit<T, 'status'> {
  const { status, ...rest } = updates as any;
  return rest;
}

