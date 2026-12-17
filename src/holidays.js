// US holidays and observances, worked out from their rules so no service is needed.

const SUN = 0, MON = 1, THU = 4

// Months are 1-12 here.
const day = (year, month, date) => new Date(year, month - 1, date)
const nth = (year, month, weekday, n) =>
  day(year, month, 1 + ((weekday - day(year, month, 1).getDay() + 7) % 7) + (n - 1) * 7)
const last = (year, month, weekday) => {
  const end = day(year, month + 1, 0)
  return day(year, month, end.getDate() - ((end.getDay() - weekday + 7) % 7))
}
const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)

// Gregorian Easter (anonymous algorithm)
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return day(year, Math.floor(n / 31), (n % 31) + 1)
}

// A federal holiday on a weekend is taken on the nearest weekday.
function withObserved(name, date) {
  const weekday = date.getDay()
  if (weekday !== 0 && weekday !== 6) return [[name, date]]
  return [[name, date], [`${name} (observed)`, shift(date, weekday === 6 ? -1 : 1)]]
}

function holidaysIn(year) {
  return [
    ...withObserved("New Year's Day", day(year, 1, 1)),
    ['Martin Luther King Jr. Day', nth(year, 1, MON, 3)],
    ['Groundhog Day', day(year, 2, 2)],
    ["Valentine's Day", day(year, 2, 14)],
    ["Presidents' Day", nth(year, 2, MON, 3)],
    ['Daylight saving time starts', nth(year, 3, SUN, 2)],
    ["St. Patrick's Day", day(year, 3, 17)],
    ['Easter', easter(year)],
    ["Mother's Day", nth(year, 5, SUN, 2)],
    ['Memorial Day', last(year, 5, MON)],
    ...withObserved('Juneteenth', day(year, 6, 19)),
    ["Father's Day", nth(year, 6, SUN, 3)],
    ...withObserved('Independence Day', day(year, 7, 4)),
    ['Labor Day', nth(year, 9, MON, 1)],
    ["Columbus Day / Indigenous Peoples' Day", nth(year, 10, MON, 2)],
    ['Halloween', day(year, 10, 31)],
    ['Daylight saving time ends', nth(year, 11, SUN, 1)],
    ['Election Day', shift(nth(year, 11, MON, 1), 1)],
    ...withObserved('Veterans Day', day(year, 11, 11)),
    ['Thanksgiving', nth(year, 11, THU, 4)],
    ['Christmas Eve', day(year, 12, 24)],
    ...withObserved('Christmas Day', day(year, 12, 25)),
    ["New Year's Eve", day(year, 12, 31)],
  ]
}

const pad2 = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

// [{ name, date: 'YYYY-MM-DD' }] for the years from..to, including both.
export function usHolidays(from, to) {
  const list = []
  for (let year = from; year <= to; year++) {
    for (const [name, date] of holidaysIn(year)) list.push({ name, date: iso(date) })
  }
  return list
}
