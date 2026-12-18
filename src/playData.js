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

// Best time for one person in one game.
export const bestTime = (scores, person, game) => {
  const t = scores.filter(s => s.person === person && s.game === game).map(s => s.seconds)
  return t.length ? Math.min(...t) : null
}

// Streak (any daily game counts), games finished and fastest days for one person.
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

  const sameGame = (s) => scores.filter(x => x.day === s.day && x.game === s.game)
  const wins = mine.filter(s => sameGame(s).length > 1 && s.seconds === Math.min(...sameGame(s).map(x => x.seconds))).length
  return {
    streak,
    bestStreak: best,
    played: mine.length,
    wins,
    doneToday: days.has(today),
  }
}
