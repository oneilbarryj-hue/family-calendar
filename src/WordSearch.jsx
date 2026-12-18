import { useState, useEffect, useMemo } from 'react'
import { makeWordSearch, SIZE } from './wordSearchGen'
import { useGame } from './gameKit'
import { fmtTime } from './playData'
import GameFrame, { DonePanel } from './GameFrame'

const COLORS = ['#CFE0F4', '#F4CFE0', '#F6E1B0', '#DAD3F0', '#C9E8E4', '#DDE8C4', '#F3D2C4', '#D8DCD2']
const DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]

// The straight line (any of 8 directions) from where you started to where your finger is.
function lineBetween(start, now) {
  const r0 = Math.floor(start / SIZE), c0 = start % SIZE
  const dr = Math.floor(now / SIZE) - r0, dc = (now % SIZE) - c0
  if (!dr && !dc) return [start]
  const [sr, sc] = DIRS[(Math.round(Math.atan2(dr, dc) / (Math.PI / 4)) + 8) % 8]
  const len = sr && sc ? Math.round((Math.abs(dr) + Math.abs(dc)) / 2) : Math.max(Math.abs(dr), Math.abs(dc))
  const cells = []
  for (let k = 0; k <= len; k++) {
    const r = r0 + sr * k, c = c0 + sc * k
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) break
    cells.push(r * SIZE + c)
  }
  return cells
}

export default function WordSearch({ day, person, onBack, onSolved }) {
  const puzzle = useMemo(() => makeWordSearch(day), [day])
  const words = puzzle.placements.map(p => p.word)
  const [game, setGame, ref] = useGame(`wordsearch-${day}-${person}`, () => ({ found: [], elapsed: 0, started: false, done: false }))
  const [drag, setDrag] = useState(null) // { start, cells }

  useEffect(() => {
    if (ref.current.done) onSolved({ seconds: ref.current.elapsed, mistakes: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const cellAt = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]')
    return el ? Number(el.dataset.i) : null
  }

  const down = (e) => {
    if (game.done) return
    const i = cellAt(e)
    if (i === null) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDrag({ start: i, cells: [i] })
    if (!game.started) setGame({ ...game, started: true })
  }
  const move = (e) => {
    if (!drag) return
    const i = cellAt(e)
    if (i !== null) setDrag({ start: drag.start, cells: lineBetween(drag.start, i) })
  }
  const up = () => {
    if (!drag) return
    const text = drag.cells.map(i => puzzle.grid[i]).join('')
    const hit = words.find(w => !game.found.some(f => f.word === w) && (w === text || [...w].reverse().join('') === text))
    setDrag(null)
    if (!hit) return
    const found = [...game.found, { word: hit, cells: drag.cells }]
    const done = found.length === words.length
    setGame({ ...game, found, done })
    if (done) onSolved({ seconds: Math.max(1, game.elapsed), mistakes: 0 })
  }

  const colorOf = new Map()
  game.found.forEach((f, k) => f.cells.forEach(i => colorOf.set(i, COLORS[k % COLORS.length])))
  const picking = new Set(drag?.cells || [])

  return (
    <GameFrame title="Daily Word Search" sub={`${puzzle.theme} · ${puzzle.hard ? 'words run every direction' : 'words run right, down or diagonal'}`}
      elapsed={game.elapsed} extra={`${game.found.length} of ${words.length} found`} onBack={onBack}>
      <div className="grid bg-white select-none" role="grid" aria-label="Word search grid"
        style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)`, borderRadius: 14, padding: 4, touchAction: 'none', boxShadow: 'var(--shadow-sm)' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
        {puzzle.grid.map((ch, i) => (
          <div key={i} data-i={i} role="gridcell"
            className="flex items-center justify-center font-bold text-[clamp(14px,4.4vw,19px)]"
            style={{
              aspectRatio: '1', borderRadius: 10, margin: 1,
              background: picking.has(i) ? 'var(--meal)' : colorOf.get(i) || 'transparent',
              color: picking.has(i) ? 'var(--meal-ink)' : 'var(--ink)',
            }}>
            {ch}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mt-4">
        {words.slice().sort().map(w => {
          const k = game.found.findIndex(f => f.word === w)
          return (
            <span key={w} className="text-sm font-bold px-3 py-1 rounded-full"
              style={k >= 0 ? { background: COLORS[k % COLORS.length], color: 'var(--ink)', textDecoration: 'line-through', opacity: 0.8 } : { background: '#fff', boxShadow: 'var(--shadow-sm)' }}>
              {w}
            </span>
          )
        })}
      </div>
      {game.done && <DonePanel title={`All found in ${fmtTime(game.elapsed)}`} text="Come back tomorrow for a new theme." onBack={onBack} />}
    </GameFrame>
  )
}
