import confetti from 'canvas-confetti'

const HOLIDAY = ['#B3243B', '#1F5C45', '#F2B84B', '#FAF6F0']
const PEOPLE = ['#4F78B0', '#C4608A', '#D89B2B', '#7D6BB8', '#2F928F', '#3F6B57', '#B5533C']

// A small burst from the thing you just ticked; a big one when it was the last.
// Does nothing when the phone asks for reduced motion.
export function celebrate(el, big = false) {
  const r = el?.getBoundingClientRect?.()
  const origin = r
    ? { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight }
    : { x: 0.5, y: 0.6 }
  const colors = document.documentElement.dataset.season === 'christmas' ? HOLIDAY : PEOPLE
  const base = { colors, zIndex: 200, disableForReducedMotion: true, gravity: 1.1, ticks: 110, scalar: 0.9 }
  confetti({ ...base, origin, particleCount: big ? 90 : 34, spread: big ? 90 : 62, startVelocity: big ? 42 : 30 })
  if (big) {
    confetti({ ...base, origin: { x: 0.15, y: 0.75 }, angle: 60, particleCount: 60, spread: 70, startVelocity: 55 })
    confetti({ ...base, origin: { x: 0.85, y: 0.75 }, angle: 120, particleCount: 60, spread: 70, startVelocity: 55 })
  }
  navigator.vibrate?.(big ? [20, 40, 20] : 12)
}
