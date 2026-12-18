import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import Login from './Login'
import Calendar from './Calendar'
import TodoList from './TodoList'
import BuyList from './BuyList'
import Countdown from './Countdown'
import Meals from './Meals'
import Playroom from './Playroom'
import { Calendar as CalendarIcon, CheckSquare, ShoppingCart, Timer, Utensils, Gamepad2 } from 'lucide-react'

const NAV_ITEMS = [
  { key: 'calendar', label: 'Calendar', icon: CalendarIcon },
  { key: 'todo', label: 'To-Do', icon: CheckSquare },
  { key: 'buylist', label: 'Buy List', icon: ShoppingCart },
  { key: 'meals', label: 'Meals', icon: Utensils },
  { key: 'countdown', label: 'Countdown', icon: Timer },
  { key: 'play', label: 'Playroom', icon: Gamepad2 },
]

export default function App() {
  const [session, setSession] = useState(null)
  const [activeNav, setActiveNav] = useState('calendar')
  const [calendarEvents, setCalendarEvents] = useState([])
  const [mealTarget, setMealTarget] = useState(null) // the night or menu tapped on the calendar

  const goTo = (key) => { setMealTarget(null); setActiveNav(key) }
  const openMeal = (target) => { setMealTarget(target); setActiveNav('meals') }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (!session) return <Login />

  return (
    <div className="flex overflow-hidden" style={{ height: '100dvh', background: 'var(--bg)' }}>

      {/* Side rail: tablets and desktop */}
      <nav className="hidden md:flex flex-col w-24 shrink-0 items-center py-6 gap-2">
        <div className="mb-4 w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-xl"
          style={{ background: 'linear-gradient(135deg, var(--grad), var(--accent))', boxShadow: '0 8px 20px var(--glow)' }}>
          O
        </div>
        {NAV_ITEMS.map(item => {
          const active = activeNav === item.key
          return (
            <button key={item.key}
              onClick={() => goTo(item.key)}
              className="w-[72px] flex flex-col items-center gap-1 py-3 rounded-2xl transition"
              style={{
                background: active ? 'var(--surface)' : 'transparent',
                color: active ? 'var(--accent-ink)' : 'var(--muted)',
                boxShadow: active ? 'var(--shadow-sm)' : 'none',
              }}>
              <item.icon size={22} strokeWidth={active ? 2.5 : 2} />
              <span className="text-[11px] font-semibold">{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {activeNav === 'calendar' && <Calendar session={session} onEventsLoaded={setCalendarEvents} onOpenMeal={openMeal} />}
        {activeNav === 'todo' && <TodoList session={session} />}
        {activeNav === 'buylist' && <BuyList session={session} />}
        {activeNav === 'meals' && <Meals session={session} target={mealTarget} />}
        {activeNav === 'countdown' && <Countdown session={session} calendarEvents={calendarEvents} />}
        {activeNav === 'play' && <Playroom />}
      </main>

      {/* Floating bottom bar: phones */}
      <nav className="md:hidden fixed left-3 right-3 z-50 flex p-1.5 rounded-[28px]"
        style={{
          bottom: 'calc(env(safe-area-inset-bottom) + 10px)',
          background: 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(14px)',
          boxShadow: '0 10px 30px rgba(42,46,41,0.14), 0 1px 2px rgba(42,46,41,0.06)',
        }}>
        {NAV_ITEMS.map(item => {
          const active = activeNav === item.key
          return (
            <button key={item.key}
              onClick={() => goTo(item.key)}
              className="flex-1 flex flex-col items-center gap-0.5 py-2 rounded-[22px] transition"
              style={{
                background: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-ink)' : 'var(--muted)',
              }}>
              <item.icon size={21} strokeWidth={active ? 2.5 : 2} />
              <span className="text-[11px] font-semibold">{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
