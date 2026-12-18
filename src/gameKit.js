import { useState, useEffect, useRef } from 'react'

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private mode */ } }
export { read as loadSaved }

// A game's state, kept on this phone so leaving and returning picks up where you were.
// The clock starts at the first move and only runs while the game is on screen.
export function useGame(storeKey, makeInitial) {
  const [game, setGame] = useState(() => read(storeKey) ?? makeInitial())
  const ref = useRef(game)
  useEffect(() => { ref.current = game; write(storeKey, game) }, [game, storeKey])
  useEffect(() => {
    const id = setInterval(() => {
      const g = ref.current
      if (document.visibilityState !== 'visible' || g.done || !g.started) return
      setGame(x => ({ ...x, elapsed: x.elapsed + 1 }))
    }, 1000)
    return () => clearInterval(id)
  }, [])
  return [game, setGame, ref]
}
