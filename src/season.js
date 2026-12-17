// Seasonal looks. Each one is a set of color overrides in index.css,
// switched on by date. Months are 1-12 and both ends are included.
const SEASONS = [
  { name: 'christmas', from: [12, 1], to: [12, 26] },
]

export function seasonFor(date = new Date()) {
  const day = (date.getMonth() + 1) * 100 + date.getDate()
  const hit = SEASONS.find(s => day >= s.from[0] * 100 + s.from[1] && day <= s.to[0] * 100 + s.to[1])
  return hit ? hit.name : ''
}

export function applySeason() {
  document.documentElement.dataset.season = seasonFor()
}
