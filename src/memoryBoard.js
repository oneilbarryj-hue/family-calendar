import { rngFor, shuffle, weekdayOf } from './seed.js'

// Number of pictures to choose from
export const ICON_COUNT = 18

// Which pictures, and where, for a given day. More pairs at the weekend.
export function makeBoard(dateKey) {
  const rng = rngFor('memory', dateKey)
  const day = weekdayOf(dateKey)
  const pairs = day === 5 || day === 6 || day === 0 ? 10 : 8
  const picks = shuffle(Array.from({ length: ICON_COUNT }, (_, i) => i), rng).slice(0, pairs)
  return { tiles: shuffle([...picks, ...picks], rng), pairs }
}
