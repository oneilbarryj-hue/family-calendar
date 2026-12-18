import { useEffect } from 'react'
import { Delete } from 'lucide-react'
import { useGame } from './gameKit'
import { wordFor } from './wordGuessLogic'
import { fmtTime } from './playData'
import GameFrame, { DonePanel } from './GameFrame'

function grade(guess, answer) {
  const out = Array(5).fill('x')
  const left = [...answer]
  for (let i = 0; i < 5; i++) if (guess[i] === answer[i]) { out[i] = 'g'; left[i] = null }
  for (let i = 0; i < 5; i++) {
    if (out[i] === 'g') continue
    const k = left.indexOf(guess[i])
    if (k >= 0) { out[i] = 'y'; left[k] = null }
  }
  return out
}

const PAINT = { g: '#3F6B57', y: '#D89B2B', x: '#8A8F86' }
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']

export default function WordGuess({ day, person, onBack, onSolved }) {
  const answer = wordFor(day)
  const [game, setGame, ref] = useGame(`wordguess-${day}-${person}`, () => ({ guesses: [], current: '', elapsed: 0, started: false, done: false, won: false }))

  useEffect(() => {
    if (ref.current.done && ref.current.won) onSolved({ seconds: ref.current.elapsed, mistakes: ref.current.guesses.length - 1 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const type = (ch) => {
    if (game.done || game.current.length >= 5) return
    setGame({ ...game, current: game.current + ch, started: true })
  }
  const back = () => { if (!game.done) setGame({ ...game, current: game.current.slice(0, -1) }) }
  const enter = () => {
    if (game.done || game.current.length < 5) return
    const guesses = [...game.guesses, game.current]
    const won = game.current === answer
    const done = won || guesses.length === 6
    setGame({ ...game, guesses, current: '', done, won })
    if (won) onSolved({ seconds: Math.max(1, game.elapsed), mistakes: guesses.length - 1 })
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[a-z]$/i.test(e.key)) type(e.key.toUpperCase())
      else if (e.key === 'Backspace') back()
      else if (e.key === 'Enter') enter()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const status = {}
  game.guesses.forEach(g => grade(g, answer).forEach((s, i) => {
    const prev = status[g[i]]
    if (prev === 'g' || (prev === 'y' && s !== 'g')) return
    status[g[i]] = s
  }))

  const rows = Array.from({ length: 6 }, (_, r) => {
    const guess = r < game.guesses.length ? game.guesses[r] : r === game.guesses.length ? game.current : ''
    const graded = r < game.guesses.length ? grade(guess, answer) : null
    return { guess, graded }
  })

  return (
    <GameFrame title="Daily Word Guess" sub="Five letters, six tries" elapsed={game.elapsed}
      extra={`Try ${Math.min(game.guesses.length + 1, 6)} of 6`} onBack={onBack}>
      <div className="grid gap-1.5 mx-auto" style={{ maxWidth: 300 }}>
        {rows.map((row, r) => (
          <div key={r} className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 5 }, (_, i) => {
              const ch = row.guess[i] || ''
              const s = row.graded?.[i]
              return (
                <div key={i} className="flex items-center justify-center text-2xl font-extrabold"
                  style={{
                    aspectRatio: '1', borderRadius: 12,
                    background: s ? PAINT[s] : '#fff',
                    color: s ? '#fff' : 'var(--ink)',
                    boxShadow: s ? 'none' : `inset 0 0 0 2px ${ch ? 'var(--ink)' : 'var(--line)'}`,
                  }}>
                  {ch}
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {game.done ? (
        <DonePanel
          title={game.won ? `Got it in ${fmtTime(game.elapsed)}` : 'Not this time'}
          text={game.won ? `${game.guesses.length} ${game.guesses.length === 1 ? 'try' : 'tries'}. Come back tomorrow for a new word.` : `The word was ${answer}. Try again tomorrow.`}
          onBack={onBack} />
      ) : (
        <div className="mt-5 grid gap-1.5">
          {ROWS.map((row, ri) => (
            <div key={row} className="flex gap-1 justify-center">
              {ri === 2 && <button className="btn !px-3 !py-0 h-11 text-xs flex-[1.5] bg-white" style={{ boxShadow: 'var(--shadow-sm)' }} onClick={enter}>Enter</button>}
              {[...row].map(ch => (
                <button key={ch} onClick={() => type(ch)} aria-label={ch}
                  className="h-11 flex-1 rounded-lg font-bold text-sm"
                  style={{ background: status[ch] ? PAINT[status[ch]] : '#fff', color: status[ch] ? '#fff' : 'var(--ink)', boxShadow: 'var(--shadow-sm)', maxWidth: 38 }}>
                  {ch}
                </button>
              ))}
              {ri === 2 && <button className="btn !px-3 !py-0 h-11 flex-[1.5] bg-white" style={{ boxShadow: 'var(--shadow-sm)' }} onClick={back} aria-label="Delete"><Delete size={18} /></button>}
            </div>
          ))}
        </div>
      )}
    </GameFrame>
  )
}
