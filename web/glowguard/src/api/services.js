import { supabase, toApiError } from './client'
import { CATEGORIES, SKIN_TYPES } from './constants'

/* ------------------------------------------------------------------ */
/*  HELPERS                                                            */
/* ------------------------------------------------------------------ */
async function requireUser() {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) throw toApiError(error, 'Please sign in to continue.')
  return user
}

function normalizeUser(u) {
  if (!u) return null
  const status = String(u.status ?? 'active').toLowerCase()
  return {
    id: u.user_id ?? u.id,
    name: u.full_name ?? u.name ?? '',
    email: u.email ?? '',
    role: String(u.role ?? 'user').toLowerCase(),
    status,
    active: status === 'active',
    skinType: u.skin_type ?? u.skinType ?? null,
    skinGoal: u.routine_goal ?? u.skinGoal ?? null,
    routineGoal: u.routine_goal ?? u.skinGoal ?? null,
    createdAt: u.date_joined ?? u.createdAt ?? null,
  }
}

/* ------------------------------------------------------------------ */
/*  AUTH                                                               */
/* ------------------------------------------------------------------ */
export async function loginUser({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email || '').trim().toLowerCase(),
    password,
  })
  if (error) throw toApiError(error, 'Invalid email or password.')

  const { data: profile, error: pErr } = await supabase
    .from('users')
    .select('*')
    .eq('user_id', data.user.id)
    .single()

  if (pErr) throw toApiError(pErr, 'Could not load user profile.')
  if (String(profile.status).toLowerCase() !== 'active') {
    await supabase.auth.signOut()
    throw toApiError(null, 'This account is not active.')
  }
  return normalizeUser(profile)
}

export async function registerUser({
  name,
  email,
  password,
  skinType = null,
  skinGoal = null,
  role = 'user',
}) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const requestedRole = ['user', 'consultant', 'admin'].includes(role) ? role : 'user'
  // Security: staff sign-ups start as 'pending' until an admin approves them.
  const initialRole = requestedRole === 'user' ? 'user' : requestedRole
  const initialStatus = requestedRole === 'user' ? 'active' : 'pending'

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: { data: { full_name: name } },
  })
  if (error) throw toApiError(error)

  const userId = data.user?.id
  if (!userId) throw toApiError(null, 'Account created — please verify your email.')

  const { data: profile, error: pErr } = await supabase
    .from('users')
    .insert({
      user_id: userId,
      full_name: String(name || '').trim(),
      email: cleanEmail,
      role: initialRole,
      status: initialStatus,
      skin_type: skinType,
      routine_goal: skinGoal,
    })
    .select()
    .single()

  if (pErr) throw toApiError(pErr)
  // Sign out immediately to match v1 behavior (registration does not auto-login)
  await supabase.auth.signOut()
  return normalizeUser(profile)
}

export async function logoutUser() {
  await supabase.auth.signOut()
}

export async function restoreSession() {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null

  const { data: profile, error: pErr } = await supabase
    .from('users')
    .select('*')
    .eq('user_id', user.id)
    .single()

  if (pErr || !profile || String(profile.status).toLowerCase() !== 'active') {
    return null
  }
  return normalizeUser(profile)
}

export async function updateProfile(patch) {
  const user = await requireUser()
  // Whitelist allowed self-editable fields (never allow changing role/status here)
  const updates = {}
  if (patch.name !== undefined) updates.full_name = String(patch.name).trim()
  if (patch.skinType !== undefined || patch.skin_type !== undefined) {
    updates.skin_type = patch.skinType ?? patch.skin_type
  }
  if (patch.skinGoal !== undefined || patch.skin_goal !== undefined || patch.routineGoal !== undefined) {
    updates.routine_goal = patch.skinGoal ?? patch.skin_goal ?? patch.routineGoal
  }

  const { data, error } = await supabase
    .from('users')
    .update(updates)
    .eq('user_id', user.id)
    .select()
    .single()

  if (error) throw toApiError(error)
  return normalizeUser(data)
}

export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(
    String(email || '').trim().toLowerCase(),
    { redirectTo: `${window.location.origin}/reset-password` }
  )
  // Always return a generic message to prevent email enumeration
  if (error) console.warn('Password reset request error:', error.message)
  return { ok: true, message: 'If that email exists, a reset link has been sent.' }
}

export async function verifyResetToken() {
  // Supabase handles reset token verification via the URL hash on /reset-password
  const { data: { user } } = await supabase.auth.getUser()
  return { email: user?.email ?? '' }
}

export async function resetPassword({ password }) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw toApiError(error)
  return { ok: true }
}

/* ------------------------------------------------------------------ */
/*  PRODUCTS                                                           */
/* ------------------------------------------------------------------ */
export async function fetchProducts() {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('user_products')
    .select(`
      product_id,
      products (
        product_id,
        product_name,
        brand,
        category,
        is_custom,
        image_url,
        source,
        verification_status,
        product_ingredients (
          active_ingredients ( ingredient_name )
        )
      )
    `)
    .eq('user_id', user.id)

  if (error) throw toApiError(error)

  return (data ?? [])
    .map((row) => row.products)
    .filter(Boolean)
    .map((p) => ({
      id: p.product_id,
      name: p.product_name,
      brand: p.brand || '',
      category: p.category || 'Other',
      timeOfDay: 'Both',
      imageUrl: p.image_url || null,
      source: p.source || 'manual',
      verificationStatus: p.verification_status || 'verified',
      actives: (p.product_ingredients ?? [])
        .map((pi) => pi.active_ingredients?.ingredient_name)
        .filter(Boolean),
    }))
}

export async function saveProduct(product) {
  const user = await requireUser()
  const payload = {
    product_name: String(product.name || '').trim(),
    brand: product.brand ? String(product.brand).trim() : null,
    category: product.category || 'Other',
    is_custom: true,
    user_id: user.id,
  }

  let saved
  if (product.id) {
    const { data, error } = await supabase
      .from('products')
      .update(payload)
      .eq('product_id', product.id)
      .eq('user_id', user.id)
      .select()
      .single()
    if (error) throw toApiError(error)
    saved = data
  } else {
    const { data, error } = await supabase
      .from('products')
      .insert(payload)
      .select()
      .single()
    if (error) throw toApiError(error)
    saved = data

    await supabase
      .from('user_products')
      .upsert({ user_id: user.id, product_id: saved.product_id })
  }

  // Sync active ingredients if provided
  if (Array.isArray(product.actives)) {
    await supabase.from('product_ingredients').delete().eq('product_id', saved.product_id)
    if (product.actives.length > 0) {
      const { data: ingRows } = await supabase
        .from('active_ingredients')
        .select('ingredient_id, ingredient_name')
        .in('ingredient_name', product.actives)

      if (ingRows?.length) {
        await supabase.from('product_ingredients').insert(
          ingRows.map((i) => ({ product_id: saved.product_id, ingredient_id: i.ingredient_id }))
        )
      }
    }
  }

  return {
    id: saved.product_id,
    name: saved.product_name,
    brand: saved.brand || '',
    category: saved.category,
    timeOfDay: product.timeOfDay || 'Both',
    actives: product.actives ?? [],
  }
}

export async function deleteProduct(id) {
  const user = await requireUser()
  const { error } = await supabase
    .from('user_products')
    .delete()
    .eq('user_id', user.id)
    .eq('product_id', id)
  if (error) throw toApiError(error)
}

/* ------------------------------------------------------------------ */
/*  ROUTINES  (keyed by date: 'YYYY-MM-DD')                            */
/* ------------------------------------------------------------------ */
async function ensureRoutineId(userId, period = 'AM') {
  const type = period === 'PM' ? 'PM' : 'AM'
  const { data: existing } = await supabase
    .from('routines')
    .select('routine_id')
    .eq('user_id', userId)
    .eq('routine_type', type)
    .limit(1)
    .maybeSingle()

  if (existing?.routine_id) return existing.routine_id

  const { data: created, error } = await supabase
    .from('routines')
    .insert({ user_id: userId, routine_name: `${type} Routine`, routine_type: type })
    .select('routine_id')
    .single()
  if (error) throw toApiError(error)
  return created.routine_id
}

export async function fetchRoutine(date) {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('routine_products')
    .select(`
      routine_product_id,
      product_id,
      step_order,
      start_date,
      status,
      routines!inner ( user_id, routine_type ),
      routine_logs ( log_id, completed_at )
    `)
    .eq('routines.user_id', user.id)
    .eq('start_date', date)
    .order('step_order', { ascending: true })

  if (error) throw toApiError(error)
  return (data ?? []).map((row) => ({
    id: row.routine_product_id,
    productId: row.product_id,
    period: row.routines?.routine_type || 'AM',
    order: row.step_order,
    done: (row.routine_logs ?? []).length > 0,
    status: row.status,
  }))
}

export async function addToRoutine(date, productId, schedule) {
  const user = await requireUser()
  const routineId = await ensureRoutineId(user.id, schedule?.period || 'AM')
  const { data, error } = await supabase
    .from('routine_products')
    .insert({
      routine_id: routineId,
      product_id: productId,
      start_date: date,
      step_order: schedule?.order ?? 1,
      status: 'active',
    })
    .select()
    .single()
  if (error) throw toApiError(error)
  return data
}

export async function addToRoutineDates(dates, productId, period, schedule) {
  const results = []
  for (const d of dates ?? []) {
    results.push(await addToRoutine(d, productId, { ...(schedule ?? {}), period }))
  }
  return results
}

export async function updateRoutineItem(date, productId, patch) {
  const user = await requireUser()
  const { data: row, error: findErr } = await supabase
    .from('routine_products')
    .select('routine_product_id, routines!inner ( user_id )')
    .eq('routines.user_id', user.id)
    .eq('start_date', date)
    .eq('product_id', productId)
    .limit(1)
    .maybeSingle()

  if (findErr || !row) throw toApiError(findErr, 'Routine item not found.')

  if (typeof patch.done === 'boolean') {
    if (patch.done) {
      await supabase.from('routine_logs').insert({ routine_product_id: row.routine_product_id })
    } else {
      await supabase.from('routine_logs').delete().eq('routine_product_id', row.routine_product_id)
    }
  }
  return { ok: true }
}

export async function removeFromRoutine(date, productId) {
  const user = await requireUser()
  const { data: rows } = await supabase
    .from('routine_products')
    .select('routine_product_id, routines!inner ( user_id )')
    .eq('routines.user_id', user.id)
    .eq('start_date', date)
    .eq('product_id', productId)

  const ids = (rows ?? []).map((r) => r.routine_product_id)
  if (ids.length) {
    const { error } = await supabase.from('routine_products').delete().in('routine_product_id', ids)
    if (error) throw toApiError(error)
  }
}

export async function countFollowingDays(date, productId) {
  const user = await requireUser()
  const { count, error } = await supabase
    .from('routine_products')
    .select('routine_product_id, routines!inner ( user_id )', { count: 'exact', head: true })
    .eq('routines.user_id', user.id)
    .eq('product_id', productId)
    .gt('start_date', date)
  if (error) throw toApiError(error)
  return Number(count) || 0
}

export async function setRoutinePeriodRemoved() {
  // Handled cleanly via routineHidden.js per-device or future column
  return { ok: true }
}

export async function reorderRoutine(date, order) {
  const user = await requireUser()
  for (let i = 0; i < (order ?? []).length; i++) {
    const { data: row } = await supabase
      .from('routine_products')
      .select('routine_product_id, routines!inner ( user_id )')
      .eq('routines.user_id', user.id)
      .eq('start_date', date)
      .eq('product_id', order[i])
      .maybeSingle()

    if (row?.routine_product_id) {
      await supabase
        .from('routine_products')
        .update({ step_order: i + 1 })
        .eq('routine_product_id', row.routine_product_id)
    }
  }
  return { ok: true }
}

/* ------------------------------------------------------------------ */
/*  TRACKER                                                            */
/* ------------------------------------------------------------------ */
export async function fetchTracker() {
  const user = await requireUser()
  const { data, error } = await supabase
    .from('routine_products')
    .select(`
      routine_product_id,
      product_id,
      start_date,
      routines!inner ( user_id, routine_type ),
      routine_logs ( completed_at )
    `)
    .eq('routines.user_id', user.id)
  if (error) throw toApiError(error)
  return data ?? []
}

/* ------------------------------------------------------------------ */
/*  INGREDIENTS & SAFETY CLASH RULES                                   */
/* ------------------------------------------------------------------ */
export async function fetchAdminData() {
  const [ingRes, ruleRes] = await Promise.all([
    supabase.from('active_ingredients').select('ingredient_id, ingredient_name').order('ingredient_name'),
    supabase
      .from('ingredient_clash_rules')
      .select(`
        rule_id,
        warning_text,
        severity_level,
        source_reference,
        ing1:active_ingredients!ingredient_clash_rules_ingredient_id_1_fkey ( ingredient_name ),
        ing2:active_ingredients!ingredient_clash_rules_ingredient_id_2_fkey ( ingredient_name )
      `),
  ])
  if (ingRes.error) throw toApiError(ingRes.error)
  if (ruleRes.error) throw toApiError(ruleRes.error)

  const ingredients = (ingRes.data ?? []).map((i) => i.ingredient_name)
  const rules = (ruleRes.data ?? []).map((r) => ({
    id: r.rule_id,
    a: r.ing1?.ingredient_name || '',
    b: r.ing2?.ingredient_name || '',
    message: r.warning_text,
    severity: r.severity_level,
    source: r.source_reference || '',
  }))
  return { ingredients, rules }
}

export async function fetchIngredientDescriptions() {
  const { data, error } = await supabase
    .from('active_ingredients')
    .select('ingredient_name, description')
  if (error) throw toApiError(error)
  const map = {}
  ;(data ?? []).forEach((i) => { map[i.ingredient_name] = i.description || '' })
  return map
}

export async function addIngredient(name) {
  const { data, error } = await supabase
    .from('active_ingredients')
    .insert({ ingredient_name: String(name || '').trim() })
    .select()
    .single()
  if (error) throw toApiError(error)
  return data
}

export async function deleteIngredient(name) {
  const { error } = await supabase
    .from('active_ingredients')
    .delete()
    .eq('ingredient_name', name)
  if (error) throw toApiError(error)
}

export async function addClashRule(rule) {
  const { data: rows, error: findErr } = await supabase
    .from('active_ingredients')
    .select('ingredient_id, ingredient_name')
    .in('ingredient_name', [rule.a, rule.b])
  if (findErr || !rows || rows.length < 2) throw toApiError(findErr, 'Both ingredients must exist.')

  const [id1, id2] = rows.map((r) => r.ingredient_id).sort((x, y) => x - y)
  const { data, error } = await supabase
    .from('ingredient_clash_rules')
    .insert({
      ingredient_id_1: id1,
      ingredient_id_2: id2,
      warning_text: rule.message,
      severity_level: rule.severity || 'Potential Conflict',
      source_reference: rule.source || null,
    })
    .select()
    .single()
  if (error) throw toApiError(error)
  return { ...rule, id: data.rule_id }
}

export async function updateClashRule(rule) {
  const { error } = await supabase
    .from('ingredient_clash_rules')
    .update({
      warning_text: rule.message,
      severity_level: rule.severity,
      source_reference: rule.source || null,
      last_updated: new Date().toISOString(),
    })
    .eq('rule_id', rule.id)
  if (error) throw toApiError(error)
  return rule
}

export async function deleteClashRule(id) {
  const { error } = await supabase.from('ingredient_clash_rules').delete().eq('rule_id', id)
  if (error) throw toApiError(error)
}

/* ------------------------------------------------------------------ */
/*  GLOWCOUNCIL CURATION — product recommendations                     */
/* ------------------------------------------------------------------ */
export async function fetchRecommendations() {
  const { data, error } = await supabase
    .from('product_recommendations')
    .select(`
      recommendation_id,
      product_id,
      skin_type,
      star_ingredient,
      recommendation_note,
      is_visible,
      source,
      products ( product_name, category )
    `)
    .order('created_at', { ascending: false })
  if (error) throw toApiError(error)

  return (data ?? []).map((r) => ({
    id: r.recommendation_id,
    productId: r.product_id,
    name: r.products?.product_name || '',
    category: r.products?.category || 'Other',
    skinType: r.skin_type,
    starIngredient: r.star_ingredient || '',
    description: r.recommendation_note || '',
    visible: Boolean(r.is_visible),
    source: r.source || 'manual',
  }))
}

export async function addRecommendation(rec) {
  const { data, error } = await supabase
    .from('product_recommendations')
    .insert({
      product_id: rec.productId,
      skin_type: rec.skinType,
      star_ingredient: rec.starIngredient || null,
      recommendation_note: rec.description || null,
      is_visible: rec.visible !== false,
      source: 'manual',
    })
    .select()
    .single()
  if (error) throw toApiError(error)
  return { ...rec, id: data.recommendation_id }
}

export async function updateRecommendation(rec) {
  const { error } = await supabase
    .from('product_recommendations')
    .update({
      skin_type: rec.skinType,
      star_ingredient: rec.starIngredient || null,
      recommendation_note: rec.description || null,
      is_visible: rec.visible !== false,
    })
    .eq('recommendation_id', rec.id)
  if (error) throw toApiError(error)
  return rec
}

export async function deleteRecommendation(id) {
  const { error } = await supabase
    .from('product_recommendations')
    .delete()
    .eq('recommendation_id', id)
  if (error) throw toApiError(error)
}

export function skinTypeKey(value) {
  const base = String(value ?? '').replace(/\s*skin\s*$/i, '').trim().toLowerCase()
  if (base === 'normal') return 'Normal'
  return SKIN_TYPES.find((t) => t.toLowerCase() === base) ?? ''
}

/* ------------------------------------------------------------------ */
/*  ADMIN — user management & requests                                 */
/* ------------------------------------------------------------------ */
export async function fetchUsers() {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .order('date_joined', { ascending: false })
  if (error) throw toApiError(error)
  return (data ?? []).map(normalizeUser)
}

export async function fetchUser(id) {
  const { data, error } = await supabase.from('users').select('*').eq('user_id', id).single()
  if (error) throw toApiError(error)
  return normalizeUser(data)
}

export async function setUserActive(id, active) {
  const { data, error } = await supabase
    .from('users')
    .update({ status: active ? 'active' : 'deactivated' })
    .eq('user_id', id)
    .select()
    .single()
  if (error) throw toApiError(error)
  return normalizeUser(data)
}

export async function fetchRequests() {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .in('status', ['pending', 'rejected'])
    .order('date_joined', { ascending: false })
  if (error) throw toApiError(error)
  return (data ?? []).map(normalizeUser)
}

export async function decideRequest(id, action) {
  const status = action === 'approve' ? 'active' : 'rejected'
  const { data, error } = await supabase
    .from('users')
    .update({ status })
    .eq('user_id', id)
    .select()
    .single()
  if (error) throw toApiError(error)
  return normalizeUser(data)
}

export async function fetchAdminStats(days = 30) {
  const { count: users } = await supabase.from('users').select('*', { count: 'exact', head: true })
  const { count: pendingRequests } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending')
  return {
    totals: { users: users || 0, newUsers: 0, activeUsers: 0, pendingRequests: pendingRequests || 0 },
    signups: [],
    skinTypes: [],
    topProducts: [],
    checkins: { am: 0, pm: 0 },
    days,
  }
}

export async function fetchConsultantStats() {
  const { count: rules } = await supabase
    .from('ingredient_clash_rules')
    .select('*', { count: 'exact', head: true })
  const { count: visibleRecs } = await supabase
    .from('product_recommendations')
    .select('*', { count: 'exact', head: true })
    .eq('is_visible', true)
  return {
    totals: { rules: rules || 0, visibleRecs: visibleRecs || 0, skinTypeCount: SKIN_TYPES.length, wellCovered: 0, usersWithClash: 0 },
    severities: [],
    topClashes: [],
    coverage: [],
  }
}

/* ------------------------------------------------------------------ */
/*  SAFETY ENGINE          */
/* ------------------------------------------------------------------ */
export function findClashes(routineItems, products, rules) {
  const inRoutine = routineItems
    .map((r) => products.find((p) => p.id === r.productId))
    .filter(Boolean)
  const alerts = []
  for (const rule of rules) {
    const hasA = inRoutine.some((p) => p.actives.includes(rule.a))
    const hasB = inRoutine.some((p) => p.actives.includes(rule.b))
    if (hasA && hasB) alerts.push(rule)
  }
  return alerts
}

export function findDraftClashes(draft, routineItems, products, rules) {
  const draftActives = draft.actives ?? []
  const periodsOf = (timeOfDay) => {
    const t = String(timeOfDay || '').toUpperCase()
    return t === 'AM' || t === 'PM' ? [t] : ['AM', 'PM']
  }
  const draftPeriods = periodsOf(draft.timeOfDay)

  const existing = []
  for (const item of routineItems ?? []) {
    const product = products.find((p) => String(p.id) === String(item.productId))
    if (!product || String(product.id) === String(draft.id)) continue
    const shared = periodsOf(product.timeOfDay).filter(
      (per) =>
        draftPeriods.includes(per) &&
        (per === 'PM' ? item.removedPM : item.removedAM) !== true
    )
    if (shared.length) existing.push({ product, periods: shared })
  }

  const alerts = []
  for (const rule of rules) {
    const within = draftActives.includes(rule.a) && draftActives.includes(rule.b)
    const matches = existing
      .filter(({ product }) => {
        const theirs = product.actives ?? []
        return (
          (draftActives.includes(rule.a) && theirs.includes(rule.b)) ||
          (draftActives.includes(rule.b) && theirs.includes(rule.a))
        )
      })
      .map(({ product, periods }) => ({ name: product.name, periods }))
    if (within || matches.length) alerts.push({ rule, within, matches })
  }
  return alerts
}

export { CATEGORIES }