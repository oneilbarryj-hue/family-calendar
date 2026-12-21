import { useState } from 'react'
import { CheckSquare, ShoppingCart } from 'lucide-react'
import TodoList from './TodoList'
import BuyList from './BuyList'

const TABS = [
  { key: 'todo', label: 'To-Do', icon: CheckSquare, Component: TodoList },
  { key: 'buy', label: 'Buy', icon: ShoppingCart, Component: BuyList },
]

const lastTab = () => { try { return localStorage.getItem('listTab') } catch { return null } }

// To-dos and the buy list share one tab, which opens on whichever was used last.
export default function Lists({ session }) {
  const [tab, setTab] = useState(() => (lastTab() === 'buy' ? 'buy' : 'todo'))
  const { Component } = TABS.find(t => t.key === tab)
  const pick = (key) => {
    setTab(key)
    try { localStorage.setItem('listTab', key) } catch { /* private mode */ }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Solid fill so it doesn't blur into the Buy List's own tabs below */}
      <div className="w-full max-w-3xl mx-auto px-5 md:px-8 pt-5 shrink-0">
        <div className="flex gap-1 p-1 rounded-full" style={{ background: 'var(--surface)', boxShadow: 'var(--shadow-sm)' }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => pick(t.key)} aria-pressed={tab === t.key}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full font-bold transition"
              style={tab === t.key ? { background: 'var(--accent)', color: '#fff' } : { color: 'var(--muted)' }}>
              <t.icon size={18} />{t.label}
            </button>
          ))}
        </div>
      </div>
      <Component session={session} />
    </div>
  )
}
