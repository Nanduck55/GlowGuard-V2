import { auth, db } from './client'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { CATEGORIES, SKIN_TYPES } from './constants'
import { DEFAULT_INGREDIENTS } from './seed'

/* ------------------------------------------------------------------ */
/*  INTERNAL HELPERS                                                   */
/* ------------------------------------------------------------------ */
function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be signed in to perform this action.')
  return uid
}

function ruleDocId(a, b) {
  const [first, second] = [String(a).trim(), String(b).trim()].sort((x, y) =>
    x.localeCompare(y)
  )
  return `${first}__${second}`
}

async function fetchUserProfile(uid, fallbackEmail = '') {
  const snap = await getDoc(doc(db, 'users', uid))
  const data = snap.exists() ? snap.data() : {}
  return normalizeUser({ id: uid, uid, email: fallbackEmail, ...data })
}

/* ------------------------------------------------------------------ */
/*  AUTH                                                               */
/* ------------------------------------------------------------------ */
export async function loginUser({ email, password }) {
  const credential = await signInWithEmailAndPassword(auth, email, password)
  return fetchUserProfile(credential.user.uid, credential.user.email)
}

export async function registerUser({
  name,
  email,
  password,
  skinType = null,
  skinGoal = null,
  role = 'user',
}) {
  const credential = await createUserWithEmailAndPassword(auth, email, password)
  const uid = credential.user.uid
  const profile = {
    id: uid,
    name,
    email,
    role: String(role || 'user').toLowerCase(),
    status: role === 'user' ? 'active' : 'pending',
    skinType,
    skinGoal,
    createdAt: serverTimestamp(),
  }

  await setDoc(doc(db, 'users', uid), profile)

  // Match v1 behavior: registration does not leave an active session
  await signOut(auth)
  return normalizeUser({ ...profile, createdAt: new Date().toISOString() })
}

export async function logoutUser() {
  await signOut(auth)
}

/**
 * Restores the session on page load via Firebase Auth.
 * Returns the normalized user profile, or null if signed out.
 */
export function restoreSession() {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      unsubscribe()
      if (!user) {
        resolve(null)
        return
      }
      try {
        resolve(await fetchUserProfile(user.uid, user.email))
      } catch {
        resolve(null)
      }
    })
  })
}

export async function updateProfile(patch) {
  const uid = requireUid()
  const ref = doc(db, 'users', uid)
  await setDoc(ref, {
    ...patch,email: auth.currentUser?.email || patch.email || '', 
  }, { merge: true })
  return fetchUserProfile(uid, auth.currentUser?.email)
}

/**
 * Password reset via Firebase Auth emailed link.
 */
export async function requestPasswordReset(email) {
  await sendPasswordResetEmail(auth, email)
  return { ok: true }
}

export async function verifyResetToken() {
  // Firebase Auth handles token verification on its hosted reset link.
  throw new Error('Password resets are handled via the emailed Firebase link.')
}

export async function resetPassword() {
  throw new Error('Password resets are handled via the emailed Firebase link.')
}

/* ------------------------------------------------------------------ */
/*  PRODUCTS  (users/{uid}/shelf)                                      */
/* ------------------------------------------------------------------ */
export async function fetchProducts() {
  const uid = requireUid()
  const snap = await getDocs(collection(db, 'users', uid, 'shelf'))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function saveProduct(product) {
  const uid = requireUid()
  const colRef = collection(db, 'users', uid, 'shelf')

  if (product.id) {
    const { id, ...fields } = product
    const ref = doc(colRef, String(id))
    await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() })
    return { id, ...fields }
  }

  const docRef = await addDoc(colRef, {
    ...product,
    createdAt: serverTimestamp(),
  })
  return { id: docRef.id, ...product }
}

export async function deleteProduct(id) {
  const uid = requireUid()
  await deleteDoc(doc(db, 'users', uid, 'shelf', String(id)))
}

/* ------------------------------------------------------------------ */
/*  ROUTINES  (users/{uid}/routines/{YYYY-MM-DD})                      */
/* ------------------------------------------------------------------ */
async function readRoutineItems(uid, date) {
  const snap = await getDoc(doc(db, 'users', uid, 'routines', date))
  if (!snap.exists()) return []
  const data = snap.data()
  return Array.isArray(data.items) ? data.items : []
}

async function writeRoutineItems(uid, date, items) {
  await setDoc(
    doc(db, 'users', uid, 'routines', date),
    { date, items, updatedAt: serverTimestamp() },
    { merge: true }
  )
  return items
}

export async function fetchRoutine(date) {
  const uid = requireUid()
  return readRoutineItems(uid, date)
}

export async function addToRoutine(date, productId, schedule) {
  const uid = requireUid()
  const items = await readRoutineItems(uid, date)
  const exists = items.some((i) => String(i.productId) === String(productId))
  if (!exists) {
    items.push({ productId, ...(schedule ?? {}) })
    await writeRoutineItems(uid, date, items)
  }
  return items
}

export async function addToRoutineDates(dates, productId, period, schedule) {
  const uid = requireUid()
  const results = await Promise.all(
    (dates ?? []).map(async (date) => {
      const items = await readRoutineItems(uid, date)
      const exists = items.some((i) => String(i.productId) === String(productId))
      if (!exists) {
        items.push({
          productId,
          ...(period ? { period } : {}),
          ...(schedule ?? {}),
        })
        await writeRoutineItems(uid, date, items)
      }
      return { date, items }
    })
  )
  return results
}

export async function updateRoutineItem(date, productId, patch) {
  const uid = requireUid()
  const items = await readRoutineItems(uid, date)
  const idx = items.findIndex((item) => String(item.productId) === String(productId))

  const next =
    idx >= 0
      ? items.map((item, i) => (i === idx ? { ...item, ...patch } : item))
      : [...items, { productId: String(productId), ...patch }]

  return writeRoutineItems(uid, date, next)
}

export async function removeFromRoutine(date, productId, scope) {
  const uid = requireUid()
  if (scope === 'future' || scope === 'all') {
    const snap = await getDocs(collection(db, 'users', uid, 'routines'))
    await Promise.all(
      snap.docs
        .filter((d) => (scope === 'all' ? true : d.id >= date))
        .map(async (d) => {
          const items = Array.isArray(d.data().items) ? d.data().items : []
          const next = items.filter((i) => String(i.productId) !== String(productId))
          if (next.length !== items.length) {
            await writeRoutineItems(uid, d.id, next)
          }
        })
    )
    return
  }

  const items = await readRoutineItems(uid, date)
  const next = items.filter((i) => String(i.productId) !== String(productId))
  await writeRoutineItems(uid, date, next)
}

export async function countFollowingDays(date, productId) {
  const uid = requireUid()
  const snap = await getDocs(collection(db, 'users', uid, 'routines'))
  return snap.docs.filter((d) => {
    if (d.id <= date) return false
    const items = Array.isArray(d.data().items) ? d.data().items : []
    return items.some((i) => String(i.productId) === String(productId))
  }).length
}

export async function setRoutinePeriodRemoved(date, productId, period, removed) {
  const field = period === 'PM' ? 'removedPM' : 'removedAM'
  return updateRoutineItem(date, productId, { [field]: Boolean(removed) })
}

export async function reorderRoutine(date, order) {
  const uid = requireUid()
  const items = await readRoutineItems(uid, date)
  const byId = new Map(items.map((i) => [String(i.productId), i]))
  const reordered = (order ?? []).map((id) => byId.get(String(id))).filter(Boolean)
  const leftover = items.filter((i) => !order?.some((id) => String(id) === String(i.productId)))
  return writeRoutineItems(uid, date, [...reordered, ...leftover])
}

/* ------------------------------------------------------------------ */
/*  TRACKER  (users/{uid}/routineLogs)                                 */
/* ------------------------------------------------------------------ */
export async function fetchTracker() {
  const uid = requireUid()
  const snap = await getDocs(collection(db, 'users', uid, 'routineLogs'))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/* ------------------------------------------------------------------ */
/*  Ingredients dictionary & Safety Clash Rules                        */
/* ------------------------------------------------------------------ */
export async function fetchAdminData() {
  const [ingSnap, ruleSnap] = await Promise.all([
    getDocs(collection(db, 'activeIngredients')),
    getDocs(collection(db, 'clashRules')),
  ])

  // Convert Firestore docs into plain strings so ProductForm doesn't crash on objects.
  const rawIngredients = ingSnap.docs
    .map((d) => {
      const data = d.data()
      return typeof data?.name === 'string' ? data.name.trim() : ''
    })
    .filter(Boolean)

  // Use Firestore ingredients when available; fall back to seed.js if the collection is empty.
  const ingredients = rawIngredients.length > 0 ? rawIngredients : DEFAULT_INGREDIENTS
  const rules = ruleSnap.docs.map((d) => ({ id: d.id, ...d.data() }))

  return { ingredients, rules }
}
export async function fetchIngredientDescriptions() {
  const snap = await getDocs(collection(db, 'activeIngredients'))
  const map = {}
  snap.docs.forEach((d) => {
    const i = d.data()
    if (i.name) map[i.name] = i.description || ''
  })
  return map
}

export async function addIngredient(name) {
  const id = String(name).trim().toLowerCase().replace(/\s+/g, '-')
  const payload = { name: String(name).trim(), description: '' }
  await setDoc(doc(db, 'activeIngredients', id), payload, { merge: true })
  return { id, ...payload }
}

export async function deleteIngredient(name) {
  const id = String(name).trim().toLowerCase().replace(/\s+/g, '-')
  await deleteDoc(doc(db, 'activeIngredients', id))
}

export async function addClashRule(rule) {
  const id = ruleDocId(rule.a, rule.b)
  await setDoc(doc(db, 'clashRules', id), { ...rule, id })
  return { ...rule, id }
}

export async function updateClashRule(rule) {
  const id = rule.id || ruleDocId(rule.a, rule.b)
  await updateDoc(doc(db, 'clashRules', id), rule)
  return { ...rule, id }
}

export async function deleteClashRule(id) {
  await deleteDoc(doc(db, 'clashRules', String(id)))
}

/* ------------------------------------------------------------------ */
/*  GLOWCOUNCIL CURATION — product recommendations by skin type        */
/* ------------------------------------------------------------------ */
export async function fetchRecommendations() {
  const snap = await getDocs(collection(db, 'recommendations'))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function addRecommendation(rec) {
  const docRef = await addDoc(collection(db, 'recommendations'), {
    ...rec,
    createdAt: serverTimestamp(),
  })
  return { id: docRef.id, ...rec }
}

export async function updateRecommendation(rec) {
  const { id, ...fields } = rec
  await updateDoc(doc(db, 'recommendations', String(id)), fields)
  return rec
}

export async function deleteRecommendation(id) {
  await deleteDoc(doc(db, 'recommendations', String(id)))
}

export function skinTypeKey(value) {
  const base = String(value ?? '').replace(/\s*skin\s*$/i, '').trim().toLowerCase()
  if (base === 'normal') return 'Normal'
  return SKIN_TYPES.find((t) => t.toLowerCase() === base) ?? ''
}

/* ------------------------------------------------------------------ */
/*  ADMIN — user management                                            */
/* ------------------------------------------------------------------ */
function normalizeUser(u) {
  const status = String(
    u.status ??
      (u.isActive === false || u.is_active === 0 || u.is_active === '0'
        ? 'deactivated'
        : 'active')
  ).toLowerCase()
  return {
    ...u,
    role: String(u.role ?? 'user').toLowerCase(),
    createdAt: u.createdAt ?? u.created_at,
    skinType: u.skinType ?? u.skin_type,
    routineGoal: u.routineGoal ?? u.skinGoal ?? u.skin_goal,
    active: status === 'active',
  }
}

export async function fetchUsers() {
  const snap = await getDocs(collection(db, 'users'))
  return snap.docs.map((d) => normalizeUser({ id: d.id, ...d.data() }))
}

export async function fetchUser(id) {
  const snap = await getDoc(doc(db, 'users', String(id)))
  if (!snap.exists()) return null
  return normalizeUser({ id: snap.id, ...snap.data() })
}

export async function setUserActive(id, active) {
  const status = active ? 'active' : 'deactivated'
  const ref = doc(db, 'users', String(id))
  await updateDoc(ref, { status })
  const snap = await getDoc(ref)
  return normalizeUser({ id: snap.id, ...snap.data() })
}

export async function fetchAdminStats() {
  const [usersCount, ingredientsCount, rulesCount, recsCount] = await Promise.all([
    getCountFromServer(collection(db, 'users')),
    getCountFromServer(collection(db, 'activeIngredients')),
    getCountFromServer(collection(db, 'clashRules')),
    getCountFromServer(collection(db, 'recommendations')),
  ])
  return {
    users: usersCount.data().count,
    ingredients: ingredientsCount.data().count,
    clashRules: rulesCount.data().count,
    recommendations: recsCount.data().count,
  }
}

export async function fetchConsultantStats() {
  const [rulesCount, recsCount] = await Promise.all([
    getCountFromServer(collection(db, 'clashRules')),
    getCountFromServer(collection(db, 'recommendations')),
  ])
  return {
    clashRules: rulesCount.data().count,
    recommendations: recsCount.data().count,
  }
}

export async function fetchRequests() {
  const q = query(
    collection(db, 'users'),
    where('status', 'in', ['pending', 'rejected'])
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => normalizeUser({ id: d.id, ...d.data() }))
}

export async function decideRequest(id, action) {
  const status = action === 'approve' ? 'active' : 'rejected'
  const ref = doc(db, 'users', String(id))
  await updateDoc(ref, { status })
  const snap = await getDoc(ref)
  return normalizeUser({ id: snap.id, ...snap.data() })
}

/* ------------------------------------------------------------------ */
/*  SAFETY ENGINE — pure functions (unchanged)                         */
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