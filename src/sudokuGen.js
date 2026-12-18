// Daily sudoku. The puzzle for a date is built from the date alone, so every
// phone gets the same one with nothing stored anywhere.

const ROW = Array.from({ length: 81 }, (_, i) => Math.floor(i / 9))
const COL = Array.from({ length: 81 }, (_, i) => i % 9)
const BOX = Array.from({ length: 81 }, (_, i) => Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3))
const POP = Array.from({ length: 512 }, (_, m) => { let n = 0; for (let x = m; x; x &= x - 1) n++; return n })

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashString(s) {
  let h = 1779033703 ^ s.length
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return h >>> 0
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function masksFor(board) {
  const rows = Array(9).fill(0), cols = Array(9).fill(0), boxes = Array(9).fill(0)
  board.forEach((v, i) => {
    if (v) { const bit = 1 << (v - 1); rows[ROW[i]] |= bit; cols[COL[i]] |= bit; boxes[BOX[i]] |= bit }
  })
  return { rows, cols, boxes }
}

// Counts solutions up to `limit`. With `rng` it fills an empty grid at random and keeps the result.
function search(board, m, limit, rng) {
  let best = -1, bestMask = 0, bestCount = 10
  for (let i = 0; i < 81; i++) {
    if (board[i]) continue
    const mask = ~(m.rows[ROW[i]] | m.cols[COL[i]] | m.boxes[BOX[i]]) & 511
    const n = POP[mask]
    if (n === 0) return 0
    if (n < bestCount) { best = i; bestMask = mask; bestCount = n; if (n === 1) break }
  }
  if (best === -1) return 1
  const digits = []
  for (let d = 1; d <= 9; d++) if (bestMask & (1 << (d - 1))) digits.push(d)
  if (rng) shuffle(digits, rng)
  let total = 0
  for (const d of digits) {
    const bit = 1 << (d - 1)
    board[best] = d; m.rows[ROW[best]] |= bit; m.cols[COL[best]] |= bit; m.boxes[BOX[best]] |= bit
    total += search(board, m, limit - total, rng)
    if (rng && total) return total // keep the filled grid
    board[best] = 0; m.rows[ROW[best]] &= ~bit; m.cols[COL[best]] &= ~bit; m.boxes[BOX[best]] &= ~bit
    if (total >= limit) return total
  }
  return total
}

const countSolutions = (board, limit = 2) => search(board.slice(), masksFor(board), limit)

// Easier early in the week, harder at the weekend.
const BY_WEEKDAY = { 1: ['Easy', 42], 2: ['Easy', 40], 3: ['Medium', 36], 4: ['Medium', 34], 5: ['Hard', 31], 6: ['Hard', 30], 0: ['Hard', 30] }

export function difficultyFor(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number)
  return BY_WEEKDAY[new Date(y, m - 1, d).getDay()]
}

export function makePuzzle(dateKey) {
  const rng = mulberry32(hashString(`daily-sudoku-${dateKey}`))
  const solution = Array(81).fill(0)
  search(solution, masksFor(solution), 1, rng)

  const [, target] = difficultyFor(dateKey)
  const puzzle = solution.slice()
  let givens = 81
  for (const i of shuffle(Array.from({ length: 81 }, (_, k) => k), rng)) {
    if (givens <= target) break
    const keep = puzzle[i]
    puzzle[i] = 0
    if (countSolutions(puzzle) === 1) givens--
    else puzzle[i] = keep
  }
  return { puzzle, solution }
}

export { ROW, COL, BOX }
