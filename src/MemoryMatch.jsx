import { useEffect } from 'react'
import { Heart, Star, Sun, Moon, Cloud, Flower2, Leaf, Cat, Dog, Fish, Bird, Apple, Cookie, Gift, Snowflake, TreePine, Rocket, Bike } from 'lucide-react'
import { makeBoard } from './memoryBoard'
import { useGame } from './gameKit'
import { fmtTime } from './playData'
import GameFrame, { DonePanel } from './GameFrame'

const ICONS = [Heart, Star, Sun, Moon, Cloud, Flower2, Leaf, Cat, Dog, Fish, Bird, Apple, Cookie, Gift, Snowflake, TreePine, Rocket, Bike]
const COLORS = ['#B3243B', '#D89B2B', '#E8923F', '#7D6BB8', '#4F78B0', '#C4608A', '#3F6B57', '#B5533C', '#2F928F', '#8E4A6B']

export default function MemoryMatch({ day, person, onBack, onSolved }) {
  const board = makeBoard(day)
  const [game, setGame, ref] = useGame(`memory-${day}-${person}`, () => ({ matched: [], flipped: [], misses: 0, elapsed: 0, started: false, done: false }))

  useEffect(() => {
    if (ref.current.done) onSolved({ seconds: ref.current.elapsed, mistakes: ref.current.misses })
    else if (ref.current.flipped.length) setGame(g => ({ ...g, flipped: [] }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const flip = (i) => {
    const g = ref.current
    if (g.done || g.flipped.length >= 2 || g.flipped.includes(i) || g.matched.includes(i)) return
    const flipped = [...g.flipped, i]
    setGame({ ...g, flipped, started: true })
    if (flipped.length < 2) return
    const [a, b] = flipped
    const same = board.tiles[a] === board.tiles[b]
    setTimeout(() => {
      const cur = ref.current
      if (same) {
        const matched = [...cur.matched, a, b]
        const done = matched.length === board.tiles.length
        setGame({ ...cur, matched, flipped: [], done })
        if (done) onSolved({ seconds: Math.max(1, cur.elapsed), mistakes: cur.misses })
      } else {
        setGame({ ...cur, flipped: [], misses: cur.misses + 1 })
      }
    }, same ? 350 : 800)
  }

  return (
    <GameFrame title="Daily Memory Match" sub={`${board.pairs} pairs · find every match`}
      elapsed={game.elapsed} extra={`${game.matched.length / 2} of ${board.pairs} · ${game.misses} miss${game.misses === 1 ? '' : 'es'}`} onBack={onBack}>
      <div className="grid grid-cols-4 gap-2">
        {board.tiles.map((t, i) => {
          const open = game.flipped.includes(i) || game.matched.includes(i)
          const Icon = ICONS[t]
          return (
            <button key={i} type="button" onClick={() => flip(i)} aria-label={open ? 'Card' : 'Hidden card'}
              className="flex items-center justify-center transition-transform active:scale-95"
              style={{
                aspectRatio: '1', borderRadius: 16,
                background: open ? '#fff' : 'var(--accent)',
                boxShadow: open ? 'inset 0 0 0 2px var(--line)' : 'var(--shadow-sm)',
                opacity: game.matched.includes(i) ? 0.55 : 1,
              }}>
              {open ? <Icon size={30} color={COLORS[t % COLORS.length]} strokeWidth={2.4} /> : <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'rgba(255,255,255,.45)' }} />}
            </button>
          )
        })}
      </div>
      {game.done && <DonePanel title={`Matched in ${fmtTime(game.elapsed)}`} text={`${game.misses === 0 ? 'No misses.' : `${game.misses} miss${game.misses === 1 ? '' : 'es'}.`} Come back tomorrow for a new board.`} onBack={onBack} />}
    </GameFrame>
  )
}
