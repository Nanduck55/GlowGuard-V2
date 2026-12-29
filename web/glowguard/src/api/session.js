// Supabase Auth now manages sessions and JWT refresh automatically.
// These exports remain only for compatibility with any leftover imports.
export function getToken() {
  return null
}

export function setToken() {
  // No-op: handled by Supabase Auth
}

export function clearToken() {
  // No-op: handled by supabase.auth.signOut()
}
