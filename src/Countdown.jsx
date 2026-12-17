import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import { Plus, X, PartyPopper } from 'lucide-react'
import { PERSONS, label, personColor, personInk, personTint } from './theme'

function localDay(value) {
  if (!value) return value
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function daysUntil(dateStr) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  // Date-only strings are calendar days, so read them as local days
  const target = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? new Date(...dateStr.split('-').map((v, i) => (i === 1 ? Number(v) - 1 : Number(v))))
    : new Date(dateStr)
  target.setHours(0, 0, 0, 0)
  const diff = Math.ceil((target - today) / (1000 * 60 * 60 * 24))
  return diff
}

export default function Countdown({ session, calendarEvents }) {
  const [countdowns, setCountdowns] = useState([])
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    title: '', target_date: '', person: 'family'
  })

  const fetchCountdowns = async () => {
    const { data } = await supabase
      .from('countdowns')
      .select('*')
      .order('target_date', { ascending: true })
    setCountdowns(data || [])
  }

  useEffect(() => {
    fetchCountdowns()
    const channel = supabase.channel('countdowns-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'countdowns' }, fetchCountdowns)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [])

  const saveCountdown = async () => {
    if (!form.title.trim() || !form.target_date) return
    await supabase.from('countdowns').insert({
      title: form.title.trim(),
      target_date: form.target_date,
      person: form.person,
      emoji: form.emoji,
      user_id: session.user.id,
    })
    setModalOpen(false)
    setForm({ title: '', target_date: '', person: 'family', emoji: '🎉' })
    fetchCountdowns()
  }

  const deleteCountdown = async (id) => {
    await supabase.from('countdowns').delete().eq('id', id)
    fetchCountdowns()
  }

  // Merge manual countdowns with upcoming calendar events marked as countdowns
  const calendarCountdowns = (calendarEvents || [])
    .filter(e => {
      const days = daysUntil(e.start)
      return days > 0 && days <= 365 && e.extendedProps?.show_countdown === true
    })
    .map(e => ({
      id: `cal-${e.id}`,
      calendarId: e.id,
      title: e.extendedProps?.rawTitle || e.title,
      // All-day events carry their calendar date; timed events use the local date
      target_date: e.allDay ? e.start?.slice(0, 10) : localDay(e.start),
      person: e.extendedProps?.person || 'family',
      emoji: '📅',
      fromCalendar: true,
    }))

  const allCountdowns = [
    ...countdowns.filter(c => daysUntil(c.target_date) > 0),
    ...calendarCountdowns.filter(c =>
      !countdowns.find(m => m.title.toLowerCase() === c.title.toLowerCase())
    )
  ].sort((a, b) => new Date(a.target_date) - new Date(b.target_date))

  const removeCalendarCountdown = async (eventId) => {
    await supabase.from('events').update({ show_countdown: false }).eq('id', eventId)
  }

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-4xl w-full mx-auto px-5 md:px-8 pt-6">
        {/* Header */}
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className="page-title">Countdowns</h2>
            <p className="text-sm font-medium mt-1" style={{ color: 'var(--muted)' }}>
              {allCountdowns.length === 0 ? 'Nothing coming up' : `${allCountdowns.length} to look forward to`}
            </p>
          </div>
          <button onClick={() => setModalOpen(true)} className="btn btn-primary">
            <Plus size={18} strokeWidth={3} /> Add
          </button>
        </div>

        {/* Countdown cards */}
        {allCountdowns.length === 0 && (
          <p className="text-center text-sm font-medium pt-10" style={{ color: 'var(--faint)' }}>No upcoming countdowns</p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {allCountdowns.map(c => {
            const days = daysUntil(c.target_date)
            const color = personColor(c.person)
            return (
              <div key={c.id} className="card flex items-center gap-4 p-4">
                {/* Big day counter */}
                <div className="flex flex-col items-center justify-center rounded-[20px] w-[76px] h-[76px] shrink-0"
                  style={{ background: personTint(c.person, 0.7) }}>
                  {days === 0 ? (
                    <PartyPopper size={30} style={{ color: personInk(c.person) }} />
                  ) : (
                    <>
                      <span className="text-[30px] font-semibold leading-none" style={{ color: personInk(c.person) }}>
                        {days}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-wide mt-0.5" style={{ color: personInk(c.person) }}>
                        {days === 1 ? 'day' : 'days'}
                      </span>
                    </>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[17px] leading-snug break-words">{c.title}</p>
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1 mt-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: personInk(c.person) }}>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                      {label(c.person)}
                    </span>
                    <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                      {new Date(c.target_date).toLocaleDateString('en-US', {
                        month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
                      })}
                    </span>
                    {c.fromCalendar && (
                      <span className="text-xs font-medium" style={{ color: 'var(--faint)' }}>from calendar</span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => c.fromCalendar ? removeCalendarCountdown(c.calendarId) : deleteCountdown(c.id)}
                  aria-label="Remove countdown"
                  className="p-2 rounded-full shrink-0" style={{ color: 'var(--faint)' }}>
                  <X size={18} />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-sheet space-y-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">New countdown</h2>
              <button onClick={() => setModalOpen(false)} aria-label="Close" className="icon-btn !shadow-none" style={{ background: 'var(--soft)' }}>
                <X size={20} />
              </button>
            </div>

            <input
              className="field"
              placeholder="What are you counting down to?"
              value={form.title}
              onChange={e => setForm({...form, title: e.target.value})} />

            <div>
              <label className="lbl">Date</label>
              <input type="date" className="field"
                value={form.target_date}
                onChange={e => setForm({...form, target_date: e.target.value})} />
            </div>

            <div>
              <label className="lbl">Who is it for?</label>
              <div className="flex flex-wrap gap-2">
                {PERSONS.map(p => {
                  const active = form.person === p
                  return (
                    <button key={p} onClick={() => setForm({...form, person: p})} className="chip"
                      style={active ? { background: personTint(p), color: personInk(p), boxShadow: `inset 0 0 0 2px ${personColor(p)}` } : undefined}>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: personColor(p) }} />
                      {label(p)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={saveCountdown} className="btn btn-primary flex-1">Save</button>
              <button onClick={() => setModalOpen(false)} className="btn btn-soft flex-1">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
