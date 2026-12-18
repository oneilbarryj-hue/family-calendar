import { useState, useEffect, useMemo, useRef } from 'react'
import { ChevronLeft, Undo2, Eraser, Pencil } from 'lucide-react'
import { makePuzzle, difficultyFor, ROW, COL, BOX } from './sudokuGen'
import { fmtTime } from './playData'

const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private mode */ } }
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }

// One day's puzzle for one person. Progress and the clock are kept on this phone,
// so leaving and coming back picks up where you were.
export default function Sudoku({ day, person, onBack, onSolved }) {
  const { puzzle, solution } = useMemo(() => makePuzzle(day), [day])
  const [level] = difficultyFor(day)
  const storeKey = `sudoku-${day}-${person}`

  const [game, setGame] = useState(() => {
    const saved = load(storeKey)
    if (saved?.cells?.length === 81) return saved
    return { cells: puzzle.slice(), notes: Array(81).fill(0), mistakes: 0, elapsed: 0, done: false }
  })
  const [sel, setSel] = useState(null)
  const [noteMode, setNoteMode] = useState(false)
  const [history, setHistory] = useState([])
  const gameRef = useRef(game)
  useEffect(() => { gameRef.current = game; save(storeKey, game) }, [game, storeKey])

  // Clock: only runs while the puzzle is on screen and unsolved
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible' || gameRef.current.done) return
      setGame(g => ({ ...g, elapsed: g.elapsed + 1 }))
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // A solved puzzle whose score never got saved (offline, say) is sent again on return
  useEffect(() => {
    if (gameRef.current.done) onSolved({ seconds: gameRef.current.elapsed, mistakes: gameRef.current.mistakes })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const given = (i) => puzzle[i] !== 0
  const wrong = (i) => game.cells[i] !== 0 && game.cells[i] !== solution[i]
  const selValue = sel !== null ? game.cells[sel] : 0

  const counts = useMemo(() => {
    const c = Array(10).fill(0)
    game.cells.forEach((v, i) => { if (v && v === solution[i]) c[v]++ })
    return c
  }, [game.cells, solution])

  const remember = () => setHistory(h => [...h.slice(-30), { cells: game.cells, notes: game.notes, mistakes: game.mistakes }])

  const place = (n) => {
    if (sel === null || given(sel) || game.done) return
    remember()
    const cells = game.cells.slice()
    const notes = game.notes.slice()
    let mistakes = game.mistakes
    if (noteMode) {
      if (cells[sel]) return
      notes[sel] ^= 1 << (n - 1)
    } else {
      cells[sel] = n
      notes[sel] = 0
      if (n !== solution[sel]) mistakes++
      else for (let i = 0; i < 81; i++) {
        if (i !== sel && (ROW[i] === ROW[sel] || COL[i] === COL[sel] || BOX[i] === BOX[sel])) notes[i] &= ~(1 << (n - 1))
      }
    }
    const done = cells.every((v, i) => v === solution[i])
    setGame({ ...game, cells, notes, mistakes, done })
    if (done) onSolved({ seconds: Math.max(1, game.elapsed), mistakes })
  }

  const erase = () => {
    if (sel === null || given(sel) || game.done) return
    remember()
    const cells = game.cells.slice(); const notes = game.notes.slice()
    cells[sel] = 0; notes[sel] = 0
    setGame({ ...game, cells, notes })
  }

  const undo = () => {
    const last = history[history.length - 1]
    if (!last || game.done) return
    setHistory(history.slice(0, -1))
    setGame({ ...game, ...last })
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key >= '1' && e.key <= '9') place(Number(e.key))
      else if (e.key === 'Backspace' || e.key === 'Delete') erase()
      else if (sel !== null && e.key.startsWith('Arrow')) {
        e.preventDefault()
        const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
        setSel(Math.min(8, Math.max(0, ROW[sel] + dr)) * 9 + Math.min(8, Math.max(0, COL[sel] + dc)))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const cellStyle = (i) => {
    const peer = sel !== null && (ROW[i] === ROW[sel] || COL[i] === COL[sel] || BOX[i] === BOX[sel])
    const same = selValue && game.cells[i] === selValue
    return {
      background: i === sel ? 'var(--meal)' : same ? 'var(--accent-soft)' : peer ? 'var(--soft)' : '#fff',
      color: wrong(i) ? '#B3243B' : given(i) ? 'var(--ink)' : 'var(--accent-ink)',
      fontWeight: given(i) ? 800 : 600,
      borderRight: COL[i] % 3 === 2 && COL[i] < 8 ? '2px solid var(--ink)' : '1px solid var(--line)',
      borderBottom: ROW[i] % 3 === 2 && ROW[i] < 8 ? '2px solid var(--ink)' : '1px solid var(--line)',
    }
  }

  return (
    <div className="max-w-md w-full mx-auto px-5 pt-6">
      <div className="flex items-center gap-2 mb-1">
        <button className="icon-btn" onClick={onBack} aria-label="Back to Playroom"><ChevronLeft size={22} /></button>
        <div className="flex-1">
          <h2 className="text-xl font-bold leading-tight">Daily Sudoku</h2>
          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>{level} · same puzzle for everyone today</p>
        </div>
      </div>

      <div className="flex justify-between text-sm font-semibold my-3 px-1" style={{ color: 'var(--muted)' }}>
        <span>Time <b style={{ color: 'var(--ink)' }}>{fmtTime(game.elapsed)}</b></span>
        <span>Mistakes <b style={{ color: game.mistakes ? '#B3243B' : 'var(--ink)' }}>{game.mistakes}</b></span>
      </div>

      <div className="grid grid-cols-9 overflow-hidden bg-white" role="grid" aria-label="Sudoku board"
        style={{ border: '2px solid var(--ink)', borderRadius: 10, aspectRatio: '1' }}>
        {game.cells.map((v, i) => (
          <button key={i} type="button" role="gridcell" onClick={() => setSel(i)}
            aria-label={`Row ${ROW[i] + 1} column ${COL[i] + 1}${v ? `, ${v}` : ', empty'}`}
            className="relative flex items-center justify-center text-[clamp(15px,5vw,22px)] leading-none"
            style={cellStyle(i)}>
            {v ? v : game.notes[i] ? (
              <span className="grid grid-cols-3 w-full h-full p-[2px] text-[clamp(7px,2.2vw,10px)] font-semibold" style={{ color: 'var(--muted)' }}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                  <span key={n} className="flex items-center justify-center">{game.notes[i] & (1 << (n - 1)) ? n : ''}</span>
                ))}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {game.done ? (
        <div className="card p-4 mt-4 text-center">
          <p className="text-lg font-bold">Solved in {fmtTime(game.elapsed)}</p>
          <p className="text-sm font-medium mt-1" style={{ color: 'var(--muted)' }}>
            {game.mistakes === 0 ? 'No mistakes.' : `${game.mistakes} mistake${game.mistakes === 1 ? '' : 's'}.`} Come back tomorrow for a new one.
          </p>
          <button className="btn btn-primary mt-3" onClick={onBack}>Back to Playroom</button>
        </div>
      ) : (
        <>
          <div className="flex gap-2 mt-3">
            <button className="btn btn-soft flex-1 !py-2.5 !text-sm" onClick={undo} disabled={!history.length} style={{ opacity: history.length ? 1 : 0.5 }}>
              <Undo2 size={16} />Undo
            </button>
            <button className="btn flex-1 !py-2.5 !text-sm" aria-pressed={noteMode} onClick={() => setNoteMode(!noteMode)}
              style={noteMode ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--soft)', color: 'var(--soft-ink)' }}>
              <Pencil size={16} />Notes
            </button>
            <button className="btn btn-soft flex-1 !py-2.5 !text-sm" onClick={erase}><Eraser size={16} />Erase</button>
          </div>
          <div className="grid grid-cols-9 gap-1.5 mt-3">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
              <button key={n} type="button" onClick={() => place(n)} disabled={counts[n] >= 9}
                className="h-11 rounded-xl text-lg font-bold bg-white"
                style={{ boxShadow: 'var(--shadow-sm)', opacity: counts[n] >= 9 ? 0.3 : 1 }}>
                {n}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
