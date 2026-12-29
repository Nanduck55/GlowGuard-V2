import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

// Error helper so UI catch blocks reading err.response.data.error keep working
export function toApiError(error, fallback = 'Request failed.') {
  const err = new Error(error?.message || fallback)
  err.response = {
    status: error?.status ?? 400,
    data: { error: error?.message || fallback },
  }
  return err
}