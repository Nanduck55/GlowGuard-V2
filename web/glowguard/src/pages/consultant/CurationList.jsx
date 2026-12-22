import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/AppContext'
import { CATEGORIES, SKIN_TYPES } from '../../api/constants'
import { PageTitle, Loading } from '../admin/adminUi'
import { inputCls, btnPrimary, btnSoft, btnDanger, btnOutline, VisibilityDot } from './consultantUi'
import ExportButton from '../../components/ExportButton'
import { buildCurationExport } from '../../api/exportData'
import { TimeTag, recTime } from '../../components/PeriodToggle'

// Remember where you were in the list when you open a recommendation (View or
// Edit), so coming back puts you on the same card instead of at the top.
const RETURN_KEY = 'gg_curation_return'

function readReturn() {
  try {
    return JSON.parse(sessionStorage.getItem(RETURN_KEY) || 'null')
  } catch {
    return null
  }
}

function saveReturn(value) {
  try {
    sessionStorage.setItem(RETURN_KEY, JSON.stringify(value))
  } catch {
    // Storage blocked: the list just opens at the top, as before.
  }
}

function RecommendationCard({ rec, onView, onEdit, onDelete, busy }) {
  return (
    <article data-rec-id={rec.id} className="bg-white rounded-xl shadow-[0_2px_5px_rgba(0,0,0,.2)] p-4 flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-medium text-black break-words">{rec.name}</h3>
        <VisibilityDot visible={rec.visible} />
      </div>

      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {rec.starIngredient && (
          <span className="rounded-md bg-[#dc9bc8] px-2 py-0.5 text-[10px] font-medium text-[#3a1030]">
            {rec.starIngredient}
          </span>
        )}
        <TimeTag rec={rec} />
      </div>

      <p className="mt-2 text-xs text-black">
        Recommended Skin Type: <b className="font-semibold">{rec.skinType}</b>
      </p>
      <p className="mt-1.5 text-xs text-[#3d3d3d] leading-relaxed line-clamp-3 flex-1">{rec.description}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnSoft} onClick={onView}>View</button>
        <button type="button" className={btnSoft} onClick={onEdit}>Edit Product</button>
        <button type="button" className={`${btnDanger} !px-3 !py-1 !text-xs !shadow-none`} onClick={onDelete} disabled={busy}>
          Delete Product
        </button>
      </div>
    </article>
  )
}

export default function CurationList() {
  const navigate = useNavigate()
  const { recommendations, recsLoaded, deleteRecommendation, notify } = useApp()
  // If we are coming back from a View / Edit page, start with the same filters.
  const [saved] = useState(readReturn)
  const [search, setSearch] = useState(saved?.filters?.search ?? '')
  const [skinType, setSkinType] = useState(saved?.filters?.skinType ?? '')
  const [category, setCategory] = useState(saved?.filters?.category ?? '')
  const [time, setTime] = useState(saved?.filters?.time ?? '')
  const [busyId, setBusyId] = useState(null)

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = recommendations.filter((r) => {
      if (skinType && r.skinType !== skinType) return false
      if (category && r.category !== category) return false
      if (time && recTime(r) !== time && recTime(r) !== 'Both') return false
      if (q && !`${r.name} ${r.starIngredient} ${r.description}`.toLowerCase().includes(q)) return false
      return true
    })
    // Follow the order of CATEGORIES; anything unexpected lands at the end.
    const order = [...CATEGORIES, ...new Set(filtered.map((r) => r.category).filter((c) => !CATEGORIES.includes(c)))]
    return order
      .map((c) => ({ category: c, items: filtered.filter((r) => r.category === c) }))
      .filter((g) => g.items.length > 0)
  }, [recommendations, search, skinType, category, time])

  const rememberSpot = (recId) =>
    saveReturn({ id: recId, y: window.scrollY, filters: { search, skinType, category, time } })

  // Jump back to the card you were on. This runs before the page is painted and
  // scrolls instantly (the site has smooth scrolling on, which would otherwise
  // show the page sliding down from the top).
  const restored = useRef(false)
  useLayoutEffect(() => {
    if (restored.current || !saved || !recsLoaded || groups.length === 0) return
    restored.current = true

    const card = document.querySelector(`[data-rec-id="${saved.id}"]`)
    if (card) {
      const top = card.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2 + card.offsetHeight / 2
      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' })
    } else if (typeof saved.y === 'number') {
      window.scrollTo({ top: saved.y, behavior: 'instant' })
    }

    try {
      sessionStorage.removeItem(RETURN_KEY)
    } catch {
      // ignore
    }
  }, [saved, recsLoaded, groups.length])

  const remove = async (rec) => {
    if (!confirm(`Delete "${rec.name}"? It will no longer be recommended to anyone.`)) return
    setBusyId(rec.id)
    try {
      await deleteRecommendation(rec.id)
      notify('Recommendation deleted.', false)
    } catch (err) {
      notify(err.response?.data?.error || 'Could not delete the recommendation.', false)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="max-w-4xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[90rem]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle sub="Create and manage recommendations by skin type.">GlowCouncil Curation</PageTitle>

        <button
          className={`${btnPrimary} rounded-xl !px-6 !py-3 mb-5 whitespace-nowrap sm:!text-base sm:!px-7 sm:!py-3 sm:mt-14 sm:mb-6`}
          onClick={() => navigate('/consultant/curation/new')}
        >
          Add Recommendation
        </button>
      </div>

      <div className="grid grid-cols-2 sm:flex gap-3 mb-5 sm:mb-6">
        <input className={`${inputCls} col-span-2 sm:flex-1`} placeholder="Search recommendation"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={`${inputCls} sm:!w-[170px]`} value={skinType} onChange={(e) => setSkinType(e.target.value)}>
          <option value="">Skin Type</option>
          {SKIN_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className={`${inputCls} sm:!w-[170px]`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Category</option>
          {CATEGORIES.filter((c) => c !== 'Other').map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className={`${inputCls} sm:!w-[150px]`} value={time} onChange={(e) => setTime(e.target.value)} aria-label="Filter by time of day">
          <option value="">AM / PM</option>
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
        <div className="col-span-2 sm:col-span-1">
          <ExportButton
            className={`${btnOutline} !py-2 w-full sm:w-auto`}
            filename="glowguard-curation"
            disabled={!recsLoaded}
            getData={() => buildCurationExport(groups.flatMap((g) => g.items))}
          />
        </div>
      </div>

      {!recsLoaded && <Loading />}

      <div className="space-y-6">
        {groups.map(({ category: c, items }) => (
          <section key={c} className="rounded-2xl bg-[#e8cddf] px-4 sm:px-6 py-5 shadow-[0_2px_4px_rgba(0,0,0,.18)]">
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1f4d36]">{c}</h2>
            <p className="mt-1 mb-4 text-base sm:text-lg font-medium text-black">
              {items.length} Recommendation{items.length === 1 ? '' : 's'}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((rec) => (
                <RecommendationCard
                  key={rec.id}
                  rec={rec}
                  busy={busyId === rec.id}
                  onView={() => { rememberSpot(rec.id); navigate(`/consultant/curation/${rec.id}`) }}
                  onEdit={() => { rememberSpot(rec.id); navigate(`/consultant/curation/${rec.id}/edit`) }}
                  onDelete={() => remove(rec)}
                />
              ))}
            </div>
          </section>
        ))}

        {recsLoaded && groups.length === 0 && (
          <p className="text-sm text-[#59645d] py-6 text-center">
            {recommendations.length === 0
              ? 'No recommendations yet. Use "Add Recommendation" to create the first one.'
              : 'No recommendations match your filters.'}
          </p>
        )}
      </div>
    </div>
  )
}