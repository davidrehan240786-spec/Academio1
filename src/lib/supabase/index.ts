/**
 * Barrel export for the Supabase integration layer.
 *
 * Example usage: import { supabase, signIn } from '@/lib/supabase';
 */

export { supabase, isSupabaseConfigured, validateProductionConfig, type ProductionDiagnostics } from './client';
export * from './types';
export * from './auth';
export * from './api';
