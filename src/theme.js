export const PERSONS = ['chip', 'cristina', 'lucia', 'bennett', 'family']

export const PERSON_COLORS = {
  chip: '#7C9EE8',
  cristina: '#E88FAD',
  lucia: '#E8A87C',
  bennett: '#7CC4E8',
  family: '#7CCFB8',
}

// Darker shade of each person's color, for text on top of the pastel fills.
export const PERSON_INK = {
  chip: '#2F4C8C',
  cristina: '#8A2F55',
  lucia: '#85471A',
  bennett: '#1D6384',
  family: '#1D6B57',
}

export const label = (str) => (str ? str.charAt(0).toUpperCase() + str.slice(1) : '')

export const personColor = (p) => PERSON_COLORS[p] || PERSON_COLORS.family
export const personInk = (p) => PERSON_INK[p] || PERSON_INK.family

// Mix a hex color with white. amount 0 = original, 1 = white.
export function tint(hex, amount = 0.75) {
  const n = parseInt(hex.replace('#', ''), 16)
  const mix = (c) => Math.round(c + (255 - c) * amount)
  const r = mix((n >> 16) & 255)
  const g = mix((n >> 8) & 255)
  const b = mix(n & 255)
  return `rgb(${r}, ${g}, ${b})`
}

export const personTint = (p, amount = 0.72) => tint(personColor(p), amount)
