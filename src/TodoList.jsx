import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import { Plus, X, Trash2, RotateCcw } from 'lucide-react'
import { PERSONS, label, personColor, personInk, personTint } from './theme'
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy, sortableKeyboardCoordinates, arrayMove } from '@dnd-kit/sortable'
import SortableRow from './SortableRow'
import { celebrate } from './celebrate'

// High-priority first, then in your own order; finished ones with the most recent first.
const byPriority = (a, b) =>
  Number(!!b.urgent) - Number(!!a.urgent) ||
  (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity) || a.created_at.localeCompare(b.created_at)
const byCompleted = (a, b) =>
  (b.completed_at || b.created_at).localeCompare(a.completed_at || a.created_at)

export default function TodoList({ session }) {
  const [todos, setTodos] = useState([])
  const [newText, setNewText] = useState('')
  const [newPerson, setNewPerson] = useState('family')
  const [newDue, setNewDue] = useState('')
  const [newUrgent, setNewUrgent] = useState(false)
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null) // the to-do being changed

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
      ...(canFlag ? { urgent: newUrgent } : {}),
    })
    setNewText('')
    setNewDue('')
    setNewUrgent(false)
    fetchTodos()
  }

  const toggleTodo = async (todo, el) => {
    if (!todo.completed) celebrate(el, openCount === 1)
    await supabase.from('todos').update({ completed: !todo.completed }).eq('id', todo.id)
    fetchTodos()
  }

  const deleteTodo = async (id) => {
    await supabase.from('todos').delete().eq('id', id)
    fetchTodos()
  }

  const saveEdit = async (completed = editing.completed) => {
    if (!editing.title.trim()) return
    await supabase.from('todos').update({
      title: editing.title.trim(),
      person: editing.person,
      due_date: editing.due_date || null,
      completed,
      ...(canFlag ? { urgent: !!editing.urgent } : {}),
    }).eq('id', editing.id)
    setEditing(null)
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
  const open = filtered.filter(t => !t.completed).sort(byPriority)
  const done = filtered.filter(t => t.completed).sort(byCompleted)
  // Dragging needs the columns added by supabase/todo-order.sql
  const canSort = todos.length > 0 && 'sort_order' in todos[0]
  // The "!" flag needs the column added by supabase/todo-urgent.sql
  const canFlag = todos.length > 0 && 'urgent' in todos[0]

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const reorder = async ({ active, over }) => {
    if (!over || active.id === over.id) return
    // High-priority items stay above the rest, so they only reorder among themselves
    const dragged = todos.find(t => t.id === active.id)
    if (!!dragged?.urgent !== !!todos.find(t => t.id === over.id)?.urgent) return
    // Move within the whole open list, so a person filter doesn't scramble the others
    const all = todos.filter(t => !t.completed).sort(byPriority)
    const slots = all.map(t => t.sort_order)
    const moved = arrayMove(all, all.findIndex(t => t.id === active.id), all.findIndex(t => t.id === over.id))
    const changed = new Map(moved.map((t, i) => [t.id, slots[i]]).filter(([, order], i) => moved[i].sort_order !== order))
    setTodos(todos.map(t => changed.has(t.id) ? { ...t, sort_order: changed.get(t.id) } : t))
    await Promise.all([...changed].map(([id, sort_order]) => supabase.from('todos').update({ sort_order }).eq('id', id)))
    fetchTodos()
  }

  const rowContents = (todo) => (
    <>
        <input type="checkbox" className="checkbox"
          checked={todo.completed} onChange={(e) => toggleTodo(todo, e.target)} />
        <button type="button" className="flex-1 min-w-0 text-left" aria-label={`Edit ${todo.title}`}
          onClick={() => setEditing({ ...todo, due_date: todo.due_date ? todo.due_date.slice(0, 10) : '' })}>
          <p className="text-[15px] font-medium break-words"
            style={{ color: todo.completed ? 'var(--faint)' : 'var(--ink)', textDecoration: todo.completed ? 'line-through' : 'none' }}>
            {todo.title}
          </p>
          <div className="flex items-center gap-2 mt-1">
            {todo.urgent && !todo.completed && (
              <span className="text-xs font-bold w-5 h-5 inline-flex items-center justify-center rounded-full" role="img" aria-label="High priority"
                style={{ background: 'var(--hi)', color: '#fff' }}>!</span>
            )}
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
              style={{ background: personTint(todo.person), color: personInk(todo.person) }}>
              {label(todo.person)}
            </span>
            {todo.due_date && (
              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                Due {new Date(todo.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
              </span>
            )}
          </div>
        </button>
        {todo.completed && (
          <button onClick={() => toggleTodo(todo)} aria-label="Move back to the list" title="Move back to the list"
            className="p-2 rounded-full" style={{ color: 'var(--accent-ink)' }}>
            <RotateCcw size={18} />
          </button>
        )}
        <button onClick={() => deleteTodo(todo.id)} aria-label="Delete"
          className="p-2 rounded-full" style={{ color: 'var(--faint)' }}>
          <X size={18} />
        </button>
    </>
  )

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-3xl w-full mx-auto px-5 md:px-8 pt-6">
        {/* Header */}
        <h2 className="page-title">To-Do</h2>
        <p className="text-sm font-medium mt-1 mb-5" style={{ color: 'var(--muted)' }}>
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
            {canFlag && (
              <button type="button" onClick={() => setNewUrgent(!newUrgent)} aria-pressed={newUrgent}
                aria-label="Mark as high priority" title="High priority"
                className="btn shrink-0 !px-4 !text-lg"
                style={newUrgent ? { background: 'var(--hi)', color: '#fff' } : { background: 'var(--soft)', color: 'var(--muted)' }}>
                !
              </button>
            )}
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
            <p className="text-center text-sm font-medium pt-10" style={{ color: 'var(--faint)' }}>Nothing here</p>
          )}
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
            <SortableContext items={open.map(t => t.id)} strategy={verticalListSortingStrategy}>
              {open.map(todo => canSort
                ? <SortableRow key={todo.id} id={todo.id} label={todo.title}>{rowContents(todo)}</SortableRow>
                : <div key={todo.id} className="card flex items-center gap-3 pl-4 pr-3 py-3.5">{rowContents(todo)}</div>
              )}
            </SortableContext>
          </DndContext>

          {done.length > 0 && <p className="lbl !mb-0 pt-4 pl-1">Completed</p>}
          {done.map(todo => (
            <div key={todo.id} className="card flex items-center gap-3 pl-4 pr-3 py-3.5">{rowContents(todo)}</div>
          ))}
        </div>

        {/* Clear completed */}
        {todos.some(t => t.completed) && (
          <button onClick={clearCompleted} className="btn btn-danger w-full mt-5">
            <Trash2 size={16} /> Clear completed
          </button>
        )}
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setEditing(null)}>
          <div className="modal-sheet" role="dialog" aria-modal="true" aria-label="Edit to-do">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xl font-bold">Edit to-do</h3>
              <button className="icon-btn" onClick={() => setEditing(null)} aria-label="Close"><X size={20} /></button>
            </div>
            <label className="lbl" htmlFor="todo-title">To-do</label>
            <input id="todo-title" className="field" value={editing.title}
              onChange={e => setEditing({ ...editing, title: e.target.value })}
              onKeyDown={e => e.key === 'Enter' && saveEdit()} />
            <label className="lbl mt-4" htmlFor="todo-person">Assigned to</label>
            <select id="todo-person" className="field" value={editing.person}
              onChange={e => setEditing({ ...editing, person: e.target.value })}>
              {PERSONS.map(p => <option key={p} value={p}>{label(p)}</option>)}
            </select>
            <label className="lbl mt-4" htmlFor="todo-due">Due date (optional)</label>
            <input id="todo-due" type="date" className="field" value={editing.due_date}
              onChange={e => setEditing({ ...editing, due_date: e.target.value })} />
            {canFlag && (
              <button type="button" className="btn w-full mt-4" aria-pressed={!!editing.urgent}
                onClick={() => setEditing({ ...editing, urgent: !editing.urgent })}
                style={editing.urgent ? { background: 'var(--hi)', color: '#fff' } : { background: 'var(--soft)', color: 'var(--soft-ink)' }}>
                ! {editing.urgent ? 'High priority' : 'Mark as high priority'}
              </button>
            )}
            <div className="flex flex-wrap gap-2 mt-5">
              <button className="btn btn-primary" onClick={() => saveEdit()}>Save</button>
              {editing.completed && (
                <button className="btn btn-soft" onClick={() => saveEdit(false)}><RotateCcw size={16} />Move back to list</button>
              )}
              <button className="btn btn-danger" onClick={() => { deleteTodo(editing.id); setEditing(null) }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
