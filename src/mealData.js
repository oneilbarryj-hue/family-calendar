import { useState, useEffect, useCallback } from 'react'
import { supabase } from './supabaseClient'

export const TYPES = ['Meals', 'Sides', 'Desserts', 'Drinks']
export const mealKey = (name) => name.trim().toLowerCase()

const EMPTY = { meals: [], plan: {}, menus: [], ready: false, error: null }

async function loadAll() {
  const [meals, plan, menus, items] = await Promise.all([
    supabase.from('meals').select('*').order('name'),
    supabase.from('meal_plan').select('*').order('date', { ascending: false }),
    supabase.from('menus').select('*').order('date'),
    supabase.from('menu_items').select('*').order('created_at'),
  ])
  const error = meals.error || plan.error || menus.error || items.error
  if (error) return { ...EMPTY, ready: true, error }
  return {
    meals: meals.data,
    plan: Object.fromEntries(plan.data.map(p => [p.date, p.name])),
    menus: menus.data.map(m => ({ ...m, items: items.data.filter(i => i.menu_id === m.id) })),
    ready: true,
    error: null,
  }
}

// Saved meals, the dinner plan and special menus, kept live across devices.
export function useMealData() {
  const [data, setData] = useState(EMPTY)
  const reload = useCallback(() => loadAll().then(setData), [])

  useEffect(() => {
    reload()
    let channel = supabase.channel(`meal-changes-${Math.random().toString(36).slice(2)}`)
    for (const table of ['meals', 'meal_plan', 'menus', 'menu_items']) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload)
    }
    channel.subscribe()
    return () => supabase.removeChannel(channel)
  }, [reload])

  return [data, reload]
}
