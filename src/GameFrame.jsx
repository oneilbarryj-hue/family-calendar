import { ChevronLeft } from 'lucide-react'
import { fmtTime } from './playData'

// Header and clock shared by the daily games.
export default function GameFrame({ title, sub, elapsed, extra, onBack, children }) {
  return (
    <div className="max-w-md w-full mx-auto px-5 pt-6">
      <div className="flex items-center gap-2 mb-1">
        <button className="icon-btn" onClick={onBack} aria-label="Back to Playroom"><ChevronLeft size={22} /></button>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold leading-tight">{title}</h2>
          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>{sub}</p>
        </div>
      </div>
      <div className="flex justify-between text-sm font-semibold my-3 px-1" style={{ color: 'var(--muted)' }}>
        <span>Time <b className="tabular-nums" style={{ color: 'var(--ink)' }}>{fmtTime(elapsed)}</b></span>
        <span>{extra}</span>
      </div>
      {children}
    </div>
  )
}

export function DonePanel({ title, text, onBack }) {
  return (
    <div className="card p-4 mt-4 text-center">
      <p className="text-lg font-bold">{title}</p>
      <p className="text-sm font-medium mt-1" style={{ color: 'var(--muted)' }}>{text}</p>
      <button className="btn btn-primary mt-3" onClick={onBack}>Back to Playroom</button>
    </div>
  )
}
