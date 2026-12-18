import { rngFor, shuffle, weekdayOf } from './seed.js'
import { THEMES } from './wordLists.js'

export const SIZE = 10
const FORWARD = [[0, 1], [1, 0], [1, 1]]
const ALL = [...FORWARD, [0, -1], [-1, 0], [-1, -1], [-1, 1], [1, -1]]

// A themed grid for the day. Early in the week words only run right and down;
// from Friday they can run backwards and up too.
export function makeWordSearch(dateKey) {
  const rng = rngFor('word-search', dateKey)
  const names = Object.keys(THEMES)
  const theme = names[Math.floor(rng() * names.length)]
  const day = weekdayOf(dateKey)
  const hard = day === 5 || day === 6 || day === 0
  const dirs = hard ? ALL : FORWARD
  const words = shuffle(THEMES[theme].slice(), rng).slice(0, 8).sort((a, b) => b.length - a.length)

  for (let attempt = 0; attempt < 50; attempt++) {
    const grid = Array(SIZE * SIZE).fill('')
    const placements = []
    let ok = true
    for (const word of words) {
      let placed = false
      for (let t = 0; t < 300 && !placed; t++) {
        const [dr, dc] = dirs[Math.floor(rng() * dirs.length)]
        const r = Math.floor(rng() * SIZE), c = Math.floor(rng() * SIZE)
        const er = r + dr * (word.length - 1), ec = c + dc * (word.length - 1)
        if (er < 0 || er >= SIZE || ec < 0 || ec >= SIZE) continue
        const fits = [...word].every((ch, k) => {
          const cell = grid[(r + dr * k) * SIZE + c + dc * k]
          return cell === '' || cell === ch
        })
        if (!fits) continue
        ;[...word].forEach((ch, k) => { grid[(r + dr * k) * SIZE + c + dc * k] = ch })
        placements.push({ word, r, c, dr, dc })
        placed = true
      }
      if (!placed) { ok = false; break }
    }
    if (!ok) continue
    const letters = 'ABCDEFGHIJKLMNOPRSTUVWY'
    for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = letters[Math.floor(rng() * letters.length)]
    return { theme, grid, placements, hard }
  }
  throw new Error('could not build word search')
}
