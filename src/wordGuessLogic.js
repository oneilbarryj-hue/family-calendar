import { ANSWERS } from './wordLists.js'
import { rngFor, shuffle } from './seed.js'
import { loadSaved } from './gameKit.js'

const ORDER = shuffle(ANSWERS.slice(), rngFor('word-guess-order-1'))
const EPOCH = Date.UTC(2026, 0, 1)

export function wordFor(dayKey) {
  const [y, m, d] = dayKey.split('-').map(Number)
  const n = Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000)
  return ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length].toUpperCase()
}

// Did this person already use up today's guesses without finding the word?
export function missedWordGuess(day, person) {
  const g = loadSaved(`wordguess-${day}-${person}`)
  return !!(g && g.done && !g.won)
}
