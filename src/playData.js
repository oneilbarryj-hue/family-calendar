import { useState, useEffect, useCallback } from 'react'
import { supabase } from './supabaseClient'

export const PLAYERS = ['chip', 'cristina', 'lucia', 'bennett']

const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const addDays = (key, n) => {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + n))
}
export const fmtTime = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`

async function loadScores() {
  const { data, error } = await supabase.from('game_scores').select('*').order('day', { ascending: false })
  return { scores: data || [], ready: true, error }
}

// Scores for every game and day, kept live across phones.
export function useScores() {
  const [state, setState] = useState({ scores: [], ready: false, error: null })
  const reload = useCallback(() => loadScores().then(setState), [])

  useEffect(() => {
    reload()
    const channel = supabase.channel(`score-changes-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_scores' }, reload)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [reload])

  return [state, reload]
}

export async function saveScore({ game = 'sudoku', day, person, seconds, mistakes }) {
  const { error } = await supabase.from('game_scores').insert({ game, day, person, seconds, mistakes })
  // 23505: this person already has a score for the day, which is fine
  return error && error.code !== '23505' ? error : null
}

// Streak, best time and wins for one person.
export function statsFor(scores, person, today = dayKey()) {
  const mine = scores.filter(s => s.person === person)
  const days = new Set(mine.map(s => s.day))
  let cursor = days.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(cursor)) { streak++; cursor = addDays(cursor, -1) }

  let best = 0, run = 0, prev = null
  for (const d of [...days].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }

  const fastest = (day) => Math.min(...scores.filter(s => s.day === day).map(s => s.seconds))
  const wins = mine.filter(s => scores.filter(x => x.day === s.day).length > 1 && s.seconds === fastest(s.day)).length
  const times = mine.map(s => s.seconds)
  return {
    streak,
    bestStreak: best,
    played: mine.length,
    wins,
    bestTime: times.length ? Math.min(...times) : null,
    avgTime: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null,
    doneToday: days.has(today),
  }
}
