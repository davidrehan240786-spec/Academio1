/**
 * Supabase Auth helpers for Academio.
 *
 * All auth interactions go through these wrappers so that
 * error handling and session shape stay consistent.
 */

import { supabase, isSupabaseConfigured } from './client';
import type { ProfileRow, UserRole, ProfileUpdates, StudentProfileUpdates } from './types';
import {
  getProfileSelectFields,
  isStatusColumnMissingError,
  markProfileStatusUnsupported,
  markProfileStatusSupported,
  checkSupportsProfileStatus,
  normalizeProfileRow,
  stripStatusField,
} from './profile-helpers';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string | undefined;
  profile: ProfileRow | null;
}

export interface AuthErrorDetails {
  message: string;
  code?: string;
  status?: number;
}

export interface AuthResult<T = void> {
  data: T | null;
  error: string | null;
  errorDetails?: AuthErrorDetails | null;
  requiresEmailConfirmation?: boolean;
}

// ─── Sign-up ──────────────────────────────────────────────────────────────────

export interface SignUpExtraFields {
  phone?: string;
  semester?: number;
  section?: string;
  college?: string;
  usn?: string;
}

/**
 * Register a new user.
 *
 * The trigger `on_auth_user_created` automatically creates a `profiles` row
 * with role = 'student'. An admin must later promote the role if needed.
 */
export async function signUp(
  email: string,
  password: string,
  displayName: string,
  department?: string,
  identifier?: string,
  extra?: SignUpExtraFields
): Promise<AuthResult<AuthUser>> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local',
    };
  }

  const cleanEmail = email.trim();
  const cleanUsn = (extra?.usn || identifier || '').trim().toUpperCase();
  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}` : undefined;

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        display_name: displayName.trim(),
        full_name: displayName.trim(),
        department: (department || '').trim(),
        identifier: cleanUsn,
        usn: cleanUsn,
        phone: (extra?.phone || '').trim(),
        semester: extra?.semester ?? null,
        section: (extra?.section || '').trim().toUpperCase(),
        college: (extra?.college || '').trim(),
      },
    },
  });

  if (error) {
    console.warn('[Academio Auth] Sign-up failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });
    return {
      data: null,
      error: error.message,
      errorDetails: {
        message: error.message,
        code: error.code,
        status: error.status,
      },
    };
  }

  if (!data.user) return { data: null, error: 'Sign-up succeeded but no user was returned.' };

  const requiresEmailConfirmation = !data.session;
  console.info('[Academio Auth] Sign-up completed:', {
    userId: data.user.id,
    hasSession: Boolean(data.session),
    emailConfirmed: Boolean(data.user.confirmed_at || data.user.email_confirmed_at),
    requiresEmailConfirmation,
  });

  // Profile is created by DB trigger. If session is active, fetch it.
  const profile = data.session ? await fetchProfile(data.user.id) : null;

  return {
    data: { id: data.user.id, email: data.user.email, profile },
    error: null,
    requiresEmailConfirmation,
  };
}

// ─── Resend Verification Email ────────────────────────────────────────────────

/**
 * Resend the confirmation/verification email for a pending user signup.
 */
export async function resendVerificationEmail(email: string): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local',
    };
  }

  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return {
      data: null,
      error: 'Please provide a valid email address to resend confirmation.',
      errorDetails: {
        message: 'Email address cannot be empty.',
        code: 'validation_failed',
        status: 400,
      },
    };
  }

  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}` : undefined;

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: {
      emailRedirectTo: redirectTo,
    },
  });

  if (error) {
    console.warn('[Academio Auth] Resend verification failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });

    let friendlyMessage = error.message;
    if (
      error.status === 429 ||
      error.message?.toLowerCase().includes('rate limit') ||
      error.message?.toLowerCase().includes('security purposes')
    ) {
      friendlyMessage =
        'For security purposes, you can only request a confirmation email once every 60 seconds. Please wait before trying again.';
    }

    return {
      data: null,
      error: friendlyMessage,
      errorDetails: {
        message: error.message,
        code: error.code,
        status: error.status,
      },
    };
  }

  return { data: null, error: null };
}

// ─── Password Recovery ────────────────────────────────────────────────────────

/**
 * Sends a password recovery/reset email to the specified address using Supabase Auth.
 * The redirect URL brings the user back to Academio with a recovery token.
 */
export async function resetPasswordForEmail(email: string): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local',
    };
  }

  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return {
      data: null,
      error: 'Please enter your college email address.',
      errorDetails: {
        message: 'Email address cannot be empty.',
        code: 'validation_failed',
        status: 400,
      },
    };
  }

  if (!cleanEmail.includes('@')) {
    return {
      data: null,
      error: 'Please enter a valid email address (e.g. name@college.edu).',
      errorDetails: {
        message: 'Invalid email format.',
        code: 'validation_failed',
        status: 400,
      },
    };
  }

  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });

  if (error) {
    console.warn('[Academio Auth] Reset password request failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });

    let friendlyMessage = error.message;
    if (
      error.status === 429 ||
      error.message?.toLowerCase().includes('rate limit') ||
      error.message?.toLowerCase().includes('security purposes')
    ) {
      friendlyMessage =
        'For security purposes, you can only request a password reset email once every 60 seconds. Please wait before trying again.';
    }

    return {
      data: null,
      error: friendlyMessage,
      errorDetails: {
        message: error.message,
        code: error.code,
        status: error.status,
      },
    };
  }

  return { data: null, error: null };
}

/**
 * Validate password complexity for Academio accounts.
 * Requires >= 8 chars with uppercase, lowercase, digit, and special character.
 */
export function validateStrongPassword(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character (e.g. @, #, $, !).';
  }
  return null;
}

/**
 * Generates a compliant 12-character strong temporary password for provisioned accounts.
 */
export function generateStrongTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const specials = '@#$%!&*?';
  const all = upper + lower + digits + specials;
  const pick = (chars: string) => chars[Math.floor(Math.random() * chars.length)];
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(specials),
    pick(specials),
    pick(all),
    pick(all),
    pick(all),
    pick(all),
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/**
 * Updates the password for the currently authenticated user in GoTrue.
 * Must be executed while an active recovery or authenticated session exists.
 * Clears the mandatory first-login password change flag upon success.
 */
export async function updatePassword(newPassword: string): Promise<AuthResult<AuthUser>> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local',
    };
  }

  const strengthError = validateStrongPassword(newPassword);
  if (strengthError) {
    return {
      data: null,
      error: strengthError,
      errorDetails: {
        message: strengthError,
        code: 'validation_failed',
        status: 400,
      },
    };
  }

  const { data: sessionCheck } = await supabase.auth.getSession();
  if (!sessionCheck.session) {
    return {
      data: null,
      error: 'Your invitation or password reset session has expired or is invalid. Please request a new link.',
      errorDetails: {
        message: 'No active authentication session for password update.',
        code: 'session_missing',
        status: 401,
      },
    };
  }

  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    console.warn('[Academio Auth] Password update failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });

    const lowerMsg = (error.message || '').toLowerCase();
    const friendlyMessage =
      lowerMsg.includes('session') || lowerMsg.includes('expired') || lowerMsg.includes('jwt')
        ? 'Your invitation or password reset link has expired or is invalid. Please request a new link.'
        : error.message;

    return {
      data: null,
      error: friendlyMessage,
      errorDetails: {
        message: error.message,
        code: error.code,
        status: error.status,
      },
    };
  }

  if (!data.user) {
    return { data: null, error: 'Password update succeeded but user profile was not returned.' };
  }

  // Database trigger on auth.users clears must_change_password when encrypted_password changes;
  // refresh profile to reflect the updated flag.
  const profile = await fetchProfile(data.user.id);
  return {
    data: { id: data.user.id, email: data.user.email, profile },
    error: null,
  };
}

/**
 * Verify a Supabase Auth token_hash callback (used by invite, recovery, and email links).
 * Never logs token values.
 */
export async function verifyAuthTokenHash(
  tokenHash: string,
  type: 'invite' | 'recovery' | 'signup' | 'magiclink' | 'email'
): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: 'Supabase is not configured.',
    };
  }

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  });

  if (error) {
    console.warn('[Academio Auth] Token verification failed:', {
      type,
      status: error.status,
      code: error.code,
    });
    const lowerMsg = (error.message || '').toLowerCase();
    const friendlyMessage =
      error.code === 'otp_expired' || lowerMsg.includes('expired') || lowerMsg.includes('invalid')
        ? 'This invitation or password reset link has expired, is invalid, or has already been used.'
        : error.message;
    return {
      data: null,
      error: friendlyMessage,
      errorDetails: {
        message: error.message,
        code: error.code,
        status: error.status,
      },
    };
  }

  return { data: null, error: null };
}

// ─── Sign-in ──────────────────────────────────────────────────────────────────

export async function signIn(
  email: string,
  password: string
): Promise<AuthResult<AuthUser>> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local',
    };
  }

  const cleanEmail = email.trim();

  if (!cleanEmail) {
    return {
      data: null,
      error: 'Please enter your college email address.',
      errorDetails: {
        message: 'Email address cannot be empty.',
        code: 'validation_failed',
        status: 400,
      },
    };
  }

  if (!cleanEmail.includes('@')) {
    return {
      data: null,
      error: 'Please enter a valid college email address (e.g. name@college.edu). USN cannot be used for password authentication.',
      errorDetails: {
        message: 'Invalid email format.',
        code: 'validation_failed',
        status: 400,
      },
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    console.warn('[Academio Auth] Sign-in failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });

    let friendlyMessage = error.message;

    if (
      error.code === 'email_not_confirmed' ||
      error.message?.toLowerCase().includes('email not confirmed')
    ) {
      friendlyMessage =
        'Email not confirmed (HTTP 400). Supabase requires email verification before signing in. ' +
        'Please check your inbox for the confirmation link, or disable "Confirm email" in Supabase Auth settings.';
    } else if (
      error.code === 'invalid_credentials' ||
      error.message?.toLowerCase().includes('invalid login credentials')
    ) {
      friendlyMessage =
        'Invalid email or password (HTTP 400). Please verify your email and password, or make sure your account email has been confirmed.';
    }

    return {
      data: null,
      error: friendlyMessage,
      errorDetails: {
        message: error.message,
        code: error.code,
        status: error.status,
      },
    };
  }

  if (!data.user) return { data: null, error: 'Sign-in succeeded but no user was returned.' };

  const profile = await fetchProfile(data.user.id);

  return {
    data: { id: data.user.id, email: data.user.email, profile },
    error: null,
  };
}

// ─── Sign-out ─────────────────────────────────────────────────────────────────

export async function signOut(options?: { scope?: 'global' | 'local' | 'others' }): Promise<AuthResult> {
  if (!isSupabaseConfigured) {
    return { data: null, error: null };
  }
  const { error } = await supabase.auth.signOut(options);
  return { data: null, error: error?.message ?? null };
}

// ─── Current session ──────────────────────────────────────────────────────────

/**
 * Returns the currently authenticated user with their profile,
 * or null if the user is not signed in.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!isSupabaseConfigured) return null;

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const profile = await fetchProfile(session.user.id);
    return { id: session.user.id, email: session.user.email, profile };
  } catch (err) {
    console.warn('[Academio] Failed to get session:', err);
    return null;
  }
}

// ─── Profile helpers ──────────────────────────────────────────────────────────

/**
 * Fetch a profile row by auth user UUID.
 * Returns null if not found (e.g. profile trigger hasn't run yet).
 * Gracefully adapts to pre-Migration-009 schemas if `status` column does not exist.
 */
export async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  if (!isSupabaseConfigured) return null;

  try {
    let selectFields = getProfileSelectFields();
    let { data, error } = await supabase
      .from('profiles')
      .select(selectFields)
      .eq('id', userId)
      .maybeSingle();

    // Fallback if profiles.status does not exist (pre-Migration-009)
    if (error && isStatusColumnMissingError(error)) {
      markProfileStatusUnsupported();
      selectFields = getProfileSelectFields();
      const retry = await supabase
        .from('profiles')
        .select(selectFields)
        .eq('id', userId)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    } else if (!error && data && checkSupportsProfileStatus() === null) {
      markProfileStatusSupported();
    }

    if (!data && !error) {
      // Short delay and retry in case trigger creation was concurrent
      await new Promise((resolve) => setTimeout(resolve, 350));
      const retry = await supabase
        .from('profiles')
        .select(selectFields)
        .eq('id', userId)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.warn('[Academio] fetchProfile error:', error.message);
      return null;
    }
    return data ? normalizeProfileRow(data) : null;
  } catch (err) {
    console.warn('[Academio] fetchProfile error:', err);
    return null;
  }
}

/**
 * Update permitted profile fields of the currently signed-in user.
 * Students can update display_name, avatar_url, phone, and submit initial USN.
 * Institutional fields and roles are protected by database grants and triggers.
 */
export async function updateMyProfile(
  updates: StudentProfileUpdates | ProfileUpdates
): Promise<AuthResult<ProfileRow>> {
  if (!isSupabaseConfigured) return { data: null, error: 'Supabase not configured' };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Not authenticated.' };

  // Strip status to ensure it is never dispatched in client updates
  const safeUpdates = stripStatusField(updates);

  let selectFields = getProfileSelectFields();
  let { data, error } = await supabase
    .from('profiles')
    .update(safeUpdates)
    .eq('id', user.id)
    .select(selectFields)
    .single();

  if (error && isStatusColumnMissingError(error)) {
    markProfileStatusUnsupported();
    selectFields = getProfileSelectFields();
    const retry = await supabase
      .from('profiles')
      .update(safeUpdates)
      .eq('id', user.id)
      .select(selectFields)
      .single();
    data = retry.data;
    error = retry.error;
  } else if (!error && data && checkSupportsProfileStatus() === null) {
    markProfileStatusSupported();
  }

  if (error) return { data: null, error: error.message };
  return { data: normalizeProfileRow(data), error: null };
}

// ─── Role helpers (read-only from DB) ────────────────────────────────────────

/**
 * Read the calling user's role directly from the profiles table via the
 * SECURITY DEFINER function. This is the authoritative source of truth —
 * not any client-side claim.
 */
export async function getMyRole(): Promise<UserRole | null> {
  if (!isSupabaseConfigured) return null;

  const { data, error } = await supabase.rpc('current_app_role');
  if (error) {
    console.warn('[Academio] getMyRole error:', error.message);
    return null;
  }
  return (data as UserRole) ?? null;
}

// ─── Auth state listener ──────────────────────────────────────────────────────

/**
 * Subscribe to auth state changes (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, …).
 * Returns an unsubscribe function — call it in a useEffect cleanup.
 *
 * @example
 * useEffect(() => {
 *   const unsub = onAuthStateChange((user) => setUser(user));
 *   return unsub;
 * }, []);
 */
export function onAuthStateChange(
  callback: (user: AuthUser | null, event?: string) => void
): () => void {
  if (!isSupabaseConfigured) {
    return () => {};
  }

  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    async (event, session) => {
      if (!session?.user) {
        callback(null, event);
        return;
      }
      const profile = await fetchProfile(session.user.id);
      callback({ id: session.user.id, email: session.user.email, profile }, event);
    }
  );

  return () => subscription.unsubscribe();
}
