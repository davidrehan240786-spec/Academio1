/**
 * Barrel export for the Supabase integration layer.
 *
 * Example usage: import { supabase, signIn } from '@/lib/supabase';
 */

export { supabase, isSupabaseConfigured } from './client';
export * from './types';
export * from './auth';
export * from './api';
