import { useState } from 'react'
import { Flame, Trophy, Timer, ChevronLeft, ChevronRight, Grid3x3, Check } from 'lucide-react'
import { label, personColor, personInk, personTint } from './theme'
import { PLAYERS, dayKey, fmtTime, saveScore, statsFor, useScores } from './playData'
import { difficultyFor } from './sudokuGen'
import { celebrate } from './celebrate'
import Sudoku from './Sudoku'

const getMe = () => { try { return localStorage.getItem('playPerson') || '' } catch { return '' } }

function Chip({ person, children }) {
  return (
    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
      style={{ background: personTint(person), color: personInk(person) }}>{children}</span>
  )
}

// One month, with a dot in each person's color on the days they finished.
function StreakCalendar({ scores, today }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [picked, setPicked] = useState(null)
  const first = month.getDay()
  const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const key = (n) => dayKey(new Date(month.getFullYear(), month.getMonth(), n))
  const shown = picked || today
  const ranked = scores.filter(s => s.day === shown).sort((a, b) => a.seconds - b.seconds)

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <button className="icon-btn !w-9 !h-9" aria-label="Previous month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={18} /></button>
        <p className="font-bold">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
        <button className="icon-btn !w-9 !h-9" aria-label="Next month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase" style={{ color: 'var(--muted)' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1 mt-1">
        {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const k = key(i + 1)
          const who = scores.filter(s => s.day === k)
          const isToday = k === today
          const future = k > today
          return (
            <button key={k} type="button" disabled={future} onClick={() => setPicked(k)}
              className="flex flex-col items-center gap-0.5 py-1 rounded-xl"
              aria-label={`${k}, ${who.length} finished`}
              style={{
                opacity: future ? 0.35 : 1,
                background: k === shown ? 'var(--soft)' : 'transparent',
                boxShadow: isToday ? 'inset 0 0 0 2px var(--hi)' : 'none',
              }}>
              <span className="text-xs font-semibold">{i + 1}</span>
              <span className="flex gap-0.5 h-2">
                {who.slice(0, 4).map(s => <i key={s.person} className="block w-2 h-2 rounded-full" style={{ background: personColor(s.person) }} />)}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
        <p className="lbl !mb-2">{shown === today ? 'Today' : new Date(`${shown}T12:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p>
        {ranked.length === 0
          ? <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>No one has finished a puzzle {shown === today ? 'yet' : 'this day'}.</p>
          : ranked.map((s, i) => (
            <div key={s.person} className="flex items-center gap-3 py-1.5">
              <span className="w-5 text-center font-bold" style={{ color: i === 0 ? 'var(--hi)' : 'var(--muted)' }}>{i + 1}</span>
              <Chip person={s.person}>{label(s.person)}</Chip>
              <span className="flex-1" />
              <span className="font-bold tabular-nums">{fmtTime(s.seconds)}</span>
              {s.mistakes > 0 && <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>{s.mistakes} miss{s.mistakes === 1 ? '' : 'es'}</span>}
            </div>
          ))}
      </div>
    </div>
  )
}

export default function Playroom() {
  const today = dayKey()
  const [{ scores, error, ready }, reload] = useScores()
  const [me, setMe] = useState(getMe)
  const [playing, setPlaying] = useState(false)
  const [saveError, setSaveError] = useState('')

  const pick = (p) => { setMe(p); try { localStorage.setItem('playPerson', p) } catch { /* private mode */ } }
  const [level] = difficultyFor(today)
  const mine = scores.find(s => s.day === today && s.person === me)

  const solved = async ({ seconds, mistakes }) => {
    celebrate(null, true)
    const err = await saveScore({ day: today, person: me, seconds, mistakes })
    setSaveError(err ? 'Your time did not save. Check your connection, then open the puzzle again to retry.' : '')
    reload()
  }

  if (playing && me) {
    return (
      <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
        {saveError && <p className="text-center text-sm font-semibold px-5 pt-3" style={{ color: 'var(--danger)' }}>{saveError}</p>}
        <Sudoku day={today} person={me} onBack={() => setPlaying(false)} onSolved={solved} />
      </div>
    )
  }

  const table = PLAYERS.map(p => ({ p, ...statsFor(scores, p, today) })).sort((a, b) => b.streak - a.streak || a.p.localeCompare(b.p))
  const todayRanked = scores.filter(s => s.day === today).sort((a, b) => a.seconds - b.seconds)

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-3xl w-full mx-auto px-5 md:px-8 pt-6">
        <h2 className="page-title">Playroom</h2>
        <p className="text-sm font-medium mt-1 mb-5" style={{ color: 'var(--muted)' }}>
          {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · one puzzle a day
        </p>

        {ready && error && (
          <div className="card p-4 mb-5 text-sm font-medium" style={{ background: 'var(--hi-soft)' }}>
            Scores aren’t set up yet. Run <b>supabase/playroom.sql</b> once in Supabase, then reload.
          </div>
        )}

        <p className="lbl">Who’s playing?</p>
        <div className="flex gap-2 flex-wrap mb-5">
          {PLAYERS.map(p => (
            <button key={p} onClick={() => pick(p)} className="chip" aria-pressed={me === p}
              style={me === p ? { background: personTint(p), color: personInk(p), boxShadow: `inset 0 0 0 2px ${personColor(p)}` } : undefined}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: personColor(p) }} />{label(p)}
            </button>
          ))}
        </div>

        {/* Today's puzzle */}
        <div className="card p-4 mb-5">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}>
              <Grid3x3 size={24} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-bold">Daily Sudoku</p>
              <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>{level} today · same puzzle for everyone</p>
            </div>
            {mine ? (
              <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color: 'var(--accent-ink)' }}>
                <Check size={18} strokeWidth={3} />{fmtTime(mine.seconds)}
              </span>
            ) : (
              <button className="btn btn-primary !py-2.5" disabled={!me} onClick={() => setPlaying(true)}
                style={{ opacity: me ? 1 : 0.5 }}>Play</button>
            )}
          </div>
          {!me && <p className="text-xs font-medium mt-3" style={{ color: 'var(--muted)' }}>Pick who’s playing to start.</p>}
          {todayRanked.length > 0 && (
            <div className="mt-3 pt-3 space-y-1.5" style={{ borderTop: '1px solid var(--line)' }}>
              {todayRanked.map((s, i) => (
                <div key={s.person} className="flex items-center gap-3">
                  <span className="w-5 text-center font-bold" style={{ color: i === 0 ? 'var(--hi)' : 'var(--muted)' }}>{i === 0 ? <Trophy size={16} className="inline" /> : i + 1}</span>
                  <Chip person={s.person}>{label(s.person)}</Chip>
                  <span className="flex-1" />
                  <span className="font-bold tabular-nums">{fmtTime(s.seconds)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Streaks */}
        <p className="lbl">Streaks</p>
        <div className="grid grid-cols-2 gap-3 mb-5">
          {table.map(r => (
            <div key={r.p} className="card p-3.5">
              <div className="flex items-center justify-between">
                <Chip person={r.p}>{label(r.p)}</Chip>
                <span className="flex items-center gap-1 font-bold" style={{ color: r.streak ? 'var(--hi)' : 'var(--faint)' }}>
                  <Flame size={18} />{r.streak}
                </span>
              </div>
              <div className="mt-2.5 text-xs font-medium space-y-0.5" style={{ color: 'var(--muted)' }}>
                <p className="flex justify-between"><span>Best streak</span><b style={{ color: 'var(--ink)' }}>{r.bestStreak}</b></p>
                <p className="flex justify-between"><span className="flex items-center gap-1"><Timer size={12} />Best time</span><b style={{ color: 'var(--ink)' }}>{r.bestTime ? fmtTime(r.bestTime) : '–'}</b></p>
                <p className="flex justify-between"><span>Average</span><b style={{ color: 'var(--ink)' }}>{r.avgTime ? fmtTime(r.avgTime) : '–'}</b></p>
                <p className="flex justify-between"><span>Fastest days</span><b style={{ color: 'var(--ink)' }}>{r.wins}</b></p>
              </div>
            </div>
          ))}
        </div>

        <p className="lbl">Calendar</p>
        <StreakCalendar scores={scores} today={today} />
      </div>
    </div>
  )
}
