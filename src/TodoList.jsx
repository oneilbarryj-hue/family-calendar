import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import { Plus, X, Trash2 } from 'lucide-react'
import { PERSONS, label, personColor, personInk, personTint } from './theme'

export default function TodoList({ session }) {
  const [todos, setTodos] = useState([])
  const [newText, setNewText] = useState('')
  const [newPerson, setNewPerson] = useState('family')
  const [newDue, setNewDue] = useState('')
  const [filter, setFilter] = useState('all')

  const fetchTodos = async () => {
    const { data } = await supabase
      .from('todos')
      .select('*')
      .order('created_at', { ascending: true })
    setTodos(data || [])
  }

  useEffect(() => {
    fetchTodos()
    const channel = supabase.channel('todos-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, fetchTodos)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [])

  const addTodo = async () => {
    if (!newText.trim()) return
    await supabase.from('todos').insert({
      title: newText.trim(),
      person: newPerson,
      due_date: newDue || null,
      completed: false,
      user_id: session.user.id,
    })
    setNewText('')
    setNewDue('')
    fetchTodos()
  }

  const toggleTodo = async (todo) => {
    await supabase.from('todos').update({ completed: !todo.completed }).eq('id', todo.id)
    fetchTodos()
  }

  const deleteTodo = async (id) => {
    await supabase.from('todos').delete().eq('id', id)
    fetchTodos()
  }

  const clearCompleted = async () => {
    const completed = todos.filter(t => t.completed)
    for (const t of completed) {
      await supabase.from('todos').delete().eq('id', t.id)
    }
    fetchTodos()
  }

  const filtered = todos.filter(t => {
    if (filter === 'active') return !t.completed
    if (filter === 'completed') return t.completed
    if (PERSONS.includes(filter)) return t.person === filter
    return true
  })

  const openCount = todos.filter(t => !t.completed).length

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-3xl w-full mx-auto px-5 md:px-8 pt-6">
        {/* Header */}
        <h2 className="page-title">To-Do</h2>
        <p className="text-sm font-bold mt-1 mb-5" style={{ color: 'var(--muted)' }}>
          {openCount === 0 ? 'All caught up' : `${openCount} to do`}
        </p>

        {/* Add new */}
        <div className="card p-3 md:p-4 mb-5 space-y-2">
          <div className="flex gap-2">
            <input
              className="field"
              placeholder="Add a to-do..."
              value={newText}
              onChange={e => setNewText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addTodo()}
            />
            <button onClick={addTodo} aria-label="Add to-do"
              className="btn btn-primary shrink-0 !px-4">
              <Plus size={22} strokeWidth={3} />
            </button>
          </div>
          <div className="flex gap-2">
            <select className="field" value={newPerson} onChange={e => setNewPerson(e.target.value)}>
              {PERSONS.map(p => (
                <option key={p} value={p}>{label(p)}</option>
              ))}
            </select>
            <input type="date" className="field" value={newDue} onChange={e => setNewDue(e.target.value)} />
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex gap-2 overflow-x-auto pb-3 -mx-5 px-5 md:mx-0 md:px-0 md:flex-wrap">
          {['all', 'active', 'completed', ...PERSONS].map(f => {
            const isPerson = PERSONS.includes(f)
            const active = filter === f
            return (
              <button key={f} onClick={() => setFilter(f)} className="chip"
                style={active ? (isPerson
                  ? { background: personTint(f), color: personInk(f), boxShadow: `inset 0 0 0 2px ${personColor(f)}` }
                  : { background: 'var(--accent)', color: '#fff' }) : undefined}>
                {isPerson && <span className="w-2.5 h-2.5 rounded-full" style={{ background: personColor(f) }} />}
                {label(f)}
              </button>
            )
          })}
        </div>

        {/* List */}
        <div className="space-y-2.5 mt-2">
          {filtered.length === 0 && (
            <p className="text-center text-sm font-bold pt-10" style={{ color: 'var(--faint)' }}>Nothing here</p>
          )}
          {filtered.map(todo => (
            <div key={todo.id} className="card flex items-center gap-3 pl-4 pr-3 py-3.5">
              <input type="checkbox" className="checkbox"
                checked={todo.completed} onChange={() => toggleTodo(todo)} />
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-bold break-words"
                  style={{ color: todo.completed ? 'var(--faint)' : 'var(--ink)', textDecoration: todo.completed ? 'line-through' : 'none' }}>
                  {todo.title}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full"
                    style={{ background: personTint(todo.person), color: personInk(todo.person) }}>
                    {label(todo.person)}
                  </span>
                  {todo.due_date && (
                    <span className="text-xs font-bold" style={{ color: 'var(--muted)' }}>
                      Due {new Date(todo.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                    </span>
                  )}
                </div>
              </div>
              <button onClick={() => deleteTodo(todo.id)} aria-label="Delete"
                className="p-2 rounded-full" style={{ color: 'var(--faint)' }}>
                <X size={18} />
              </button>
            </div>
          ))}
        </div>

        {/* Clear completed */}
        {todos.some(t => t.completed) && (
          <button onClick={clearCompleted} className="btn btn-danger w-full mt-5">
            <Trash2 size={16} /> Clear completed
          </button>
        )}
      </div>
    </div>
  )
}
