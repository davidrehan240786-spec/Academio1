/// <reference types="vite/client" />
/**
 * Supabase client singleton for Academio.
 *
 * Usage:
 *   import { supabase, isSupabaseConfigured } from '@/lib/supabase';
 *
 * Required .env variables (create a `.env.local` file):
 *   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<anon/public key>
 *
 * Never put the service_role key here — it must remain server-side only.
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string) || '';
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || '';

export const isSupabaseConfigured = Boolean(
  envUrl &&
  envKey &&
  !envUrl.includes('<project-ref>') &&
  !envKey.includes('<your-anon-public-key>') &&
  !envUrl.includes('placeholder')
);

// Fallback to placeholder in local dev if env vars are not set,
// preventing createClient from throwing an unhandled exception on module import.
const resolvedUrl = isSupabaseConfigured ? envUrl : 'https://placeholder.supabase.co';
const resolvedKey = isSupabaseConfigured ? envKey : 'placeholder-anon-key';

if (!isSupabaseConfigured) {
  console.info(
    '[Academio] Supabase credentials not detected or using placeholders. App running in offline/demo mode.\n' +
    'To connect live Supabase Cloud, provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.'
  );
}

export const supabase = createClient<Database>(
  resolvedUrl,
  resolvedKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

/**
 * Validates production environment configuration and returns system diagnostic metrics.
 */
export interface ProductionDiagnostics {
  isConfigured: boolean;
  urlValid: boolean;
  keyValid: boolean;
  authPersistence: boolean;
  environment: 'production' | 'development';
  timestamp: string;
}

export function validateProductionConfig(): ProductionDiagnostics {
  const url = (import.meta.env.VITE_SUPABASE_URL as string) || '';
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || '';
  const urlValid = Boolean(url.startsWith('https://') && url.includes('.supabase.co'));
  const keyValid = Boolean(key.length > 20 && !key.includes('placeholder'));

  return {
    isConfigured: isSupabaseConfigured,
    urlValid,
    keyValid,
    authPersistence: true,
    environment: import.meta.env.PROD ? 'production' : 'development',
    timestamp: new Date().toISOString(),
  };
}
