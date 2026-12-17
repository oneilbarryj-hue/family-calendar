import { useState, useEffect, useRef } from 'react'
import { supabase } from './supabaseClient'
import { useMealData, mealKey, TYPES } from './mealData'
import { Plus, X, ChevronLeft, ChevronRight, ShoppingCart, Star, Pencil } from 'lucide-react'

const MENU_STYLE = { background: 'var(--meal)', color: 'var(--meal-ink)' }

const pad2 = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const toDate = (s) => new Date(`${s}T12:00:00`)
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d) }
const weekOf = (s) => addDays(s, -toDate(s).getDay()) // weeks start on Sunday
const format = (s, options) => toDate(s).toLocaleDateString('en-US', options)
const short = (s) => format(s, { month: 'short', day: 'numeric' })
const long = (s) => format(s, { weekday: 'long', month: 'short', day: 'numeric' })

const toForm = (m) => ({ ingredients: (m?.ingredients || []).join('\n'), link: m?.link || '', notes: m?.notes || '' })
const fromForm = (f) => {
  const link = f.link.trim()
  return {
    ingredients: f.ingredients.split('\n').map(x => x.trim()).filter(Boolean),
    link: !link || /^https?:\/\//i.test(link) ? link : `https://${link}`,
    notes: f.notes.trim(),
  }
}

// Throws so that a failed save is reported instead of silently lost.
async function run(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}

function Sheet({ title, note, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-start gap-3 mb-2">
          <div className="flex-1 min-w-0">
            <h3 className="text-xl font-bold break-words">{title}</h3>
            {note && <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>{note}</p>}
          </div>
          <button className="icon-btn shrink-0" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function DetailFields({ form, onChange }) {
  const set = (field) => (e) => onChange({ ...form, [field]: e.target.value })
  return (
    <>
      <label className="lbl mt-4" htmlFor="meal-ingredients">Ingredients, one per line (optional)</label>
      <textarea id="meal-ingredients" className="field" rows={5} placeholder={'Tortillas\nGround beef'}
        value={form.ingredients} onChange={set('ingredients')} />
      <label className="lbl mt-4" htmlFor="meal-link">Recipe link (optional)</label>
      <input id="meal-link" className="field" inputMode="url" placeholder="Paste a web address"
        value={form.link} onChange={set('link')} />
      {/^https?:\/\//i.test(form.link) && (
        <a href={form.link} target="_blank" rel="noopener noreferrer"
          className="inline-block mt-2 text-sm font-semibold" style={{ color: 'var(--accent-ink)' }}>
          Open recipe
        </a>
      )}
      <label className="lbl mt-4" htmlFor="meal-notes">Notes (optional)</label>
      <input id="meal-notes" className="field" value={form.notes} onChange={set('notes')} />
    </>
  )
}

function NightSheet({ date, data, onClose, onSave, onShop, onClear }) {
  const current = data.plan[date] || ''
  const find = (name) => data.meals.find(m => mealKey(m.name) === mealKey(name))
  const [name, setName] = useState(current)
  const [night, setNight] = useState(date)
  const [form, setForm] = useState(() => toForm(find(current)))
  const [loaded, setLoaded] = useState(() => !!find(current)) // fields came from a saved meal

  const changeName = (value) => {
    setName(value)
    const saved = find(value)
    if (saved || loaded) {
      setForm(toForm(saved))
      setLoaded(!!saved)
    }
  }

  const typed = mealKey(name)
  const suggestions = data.meals
    .filter(m => m.type === 'Meals' && mealKey(m.name) !== typed && (find(name) || mealKey(m.name).includes(typed)))
    .slice(0, 6)

  return (
    <Sheet title={long(date)} note="Dinner" onClose={onClose}>
      <label className="lbl mt-3" htmlFor="meal-name">What&apos;s for dinner?</label>
      <input id="meal-name" className="field" placeholder="Tacos" autoComplete="off" value={name}
        onChange={e => changeName(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && onSave(name, form, night)} />
      <div className="flex flex-wrap gap-2 mt-2">
        {suggestions.map(m => (
          <button key={m.id} className="chip !shadow-none"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
            onClick={() => changeName(m.name)}>
            {m.name}
          </button>
        ))}
      </div>
      <DetailFields form={form} onChange={setForm} />
      {current && (
        <>
          <label className="lbl mt-4" htmlFor="meal-night">Night</label>
          <input id="meal-night" className="field" type="date" value={night} onChange={e => setNight(e.target.value)} />
          {night && night !== date && data.plan[night] && (
            <p className="text-sm font-medium mt-2" style={{ color: 'var(--muted)' }}>
              {data.plan[night]} is on that night, so the two will swap.
            </p>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2 mt-5">
        <button className="btn btn-primary" onClick={() => onSave(name, form, night)}>Save</button>
        <button className="btn btn-soft" onClick={() => onShop(name, form)}><ShoppingCart size={18} />Add to Buy List</button>
        {current && <button className="btn btn-danger" onClick={onClear}>Clear</button>}
      </div>
    </Sheet>
  )
}

// Used for a saved meal (with a type) and for one dish on a menu (without).
function DetailSheet({ entry, note, withType, onClose, onSave, onRemove }) {
  const [form, setForm] = useState(() => toForm(entry))
  const [type, setType] = useState(entry.type)
  return (
    <Sheet title={entry.name} note={note} onClose={onClose}>
      {withType && (
        <>
          <label className="lbl mt-3" htmlFor="meal-type">Type</label>
          <select id="meal-type" className="field" value={type} onChange={e => setType(e.target.value)}>
            {TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
        </>
      )}
      <DetailFields form={form} onChange={setForm} />
      <div className="flex flex-wrap gap-2 mt-5">
        <button className="btn btn-primary" onClick={() => onSave(form, type)}>Save</button>
        <button className="btn btn-danger" onClick={onRemove}>Remove</button>
      </div>
    </Sheet>
  )
}

function NewMealSheet({ type, onClose, onCreate }) {
  const [name, setName] = useState('')
  const [form, setForm] = useState(() => toForm())
  return (
    <Sheet title="Add to saved meals" note={type} onClose={onClose}>
      <label className="lbl mt-3" htmlFor="meal-new-name">Name</label>
      <input id="meal-new-name" className="field" autoComplete="off" value={name} onChange={e => setName(e.target.value)} />
      <DetailFields form={form} onChange={setForm} />
      <button className="btn btn-primary mt-5" onClick={() => onCreate(name, form)}>Save</button>
    </Sheet>
  )
}

function MenuSheet({ menu, today, onClose, onSave }) {
  const [name, setName] = useState(menu?.name || '')
  const [date, setDate] = useState(menu?.date || today)
  return (
    <Sheet title={menu ? 'Edit menu' : 'New menu'} onClose={onClose}>
      <label className="lbl mt-3" htmlFor="menu-name">Occasion</label>
      <input id="menu-name" className="field" placeholder="New Year's Eve" value={name} onChange={e => setName(e.target.value)} />
      <label className="lbl mt-4" htmlFor="menu-date">Date</label>
      <input id="menu-date" className="field" type="date" value={date} onChange={e => setDate(e.target.value)} />
      <button className="btn btn-primary mt-5" onClick={() => onSave(name, date)}>{menu ? 'Save' : 'Create menu'}</button>
    </Sheet>
  )
}

function ShopSheet({ rows, onClose, onConfirm }) {
  const [skipped, setSkipped] = useState(() => new Set())
  const picked = rows.filter(r => !r.have && !skipped.has(r.title))
  const toggle = (title) => setSkipped(prev => {
    const next = new Set(prev)
    if (next.has(title)) next.delete(title)
    else next.add(title)
    return next
  })
  return (
    <Sheet title="Add to Buy List" note="Untick anything you already have." onClose={onClose}>
      {rows.map(r => (
        <label key={r.title} className="flex items-center gap-3 py-3" style={{ borderTop: '1px solid var(--line)' }}>
          <input type="checkbox" className="checkbox" disabled={r.have} checked={!r.have && !skipped.has(r.title)}
            onChange={() => toggle(r.title)} />
          <span className="flex-1 min-w-0">
            <span className="block font-medium break-words">{r.title}</span>
            <span className="block text-xs font-medium" style={{ color: 'var(--muted)' }}>{r.from.join(', ')}</span>
          </span>
          {r.have && <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>Already on the list</span>}
        </label>
      ))}
      <button className="btn btn-primary mt-4" onClick={() => onConfirm(picked)}>
        {picked.length ? `Add ${picked.length} item${picked.length > 1 ? 's' : ''}` : 'Done'}
      </button>
    </Sheet>
  )
}

function AddDish({ section, meals, onAdd }) {
  const [name, setName] = useState('')
  return (
    <form className="flex gap-2 mt-2" onSubmit={e => {
      e.preventDefault()
      if (!name.trim()) return
      onAdd(name.trim())
      setName('')
    }}>
      <input className="field" list={`saved-${section}`} autoComplete="off" value={name}
        placeholder={`Add to ${section.toLowerCase()}`} aria-label={`Add to ${section}`}
        onChange={e => setName(e.target.value)} />
      <datalist id={`saved-${section}`}>
        {meals.filter(m => m.type === section).map(m => <option key={m.id} value={m.name} />)}
      </datalist>
      <button className="icon-btn shrink-0 self-center" aria-label="Add"><Plus size={20} /></button>
    </form>
  )
}

function Row({ onClick, className = '', style, children }) {
  return (
    <button onClick={onClick} style={style}
      className={`card w-full text-left flex items-center gap-4 p-4 min-h-[84px] transition active:scale-[0.99] ${className}`}>
      {children}
      <ChevronRight size={20} className="shrink-0" />
    </button>
  )
}

export default function Meals({ session, target }) {
  const [data, reload] = useMealData()
  const today = iso(new Date())
  const [tab, setTab] = useState(target?.menuId ? 'menus' : 'week')
  const [filter, setFilter] = useState('All')
  const [weekStart, setWeekStart] = useState(weekOf(target?.date || today))
  const [menuId, setMenuId] = useState(target?.menuId || null)
  const [sheet, setSheet] = useState(target?.date ? { type: 'night', date: target.date } : null)
  const [toast, setToast] = useState(null)
  const timer = useRef()

  const close = () => setSheet(null)
  const notify = (text, undo) => {
    clearTimeout(timer.current)
    setToast({ text, undo })
    timer.current = setTimeout(() => setToast(null), 5000)
  }
  // Runs a change, reports failures, and refreshes what is on screen.
  const act = async (change) => {
    try {
      await change()
    } catch (error) {
      notify(`That didn't save: ${error.message}`)
    }
    await reload()
  }

  const find = (name) => data.meals.find(m => mealKey(m.name) === mealKey(name))
  const menuOn = (date) => data.menus.find(m => m.date === date)
  const menu = data.menus.find(m => m.id === menuId)

  // ----- dinners -----
  const storeDinner = async (date, name, form) => {
    const details = fromForm(form)
    const saved = find(name)
    if (saved) await run(supabase.from('meals').update(details).eq('id', saved.id))
    else await run(supabase.from('meals').insert({ name: name.trim(), type: 'Meals', ...details }))
    await run(supabase.from('meal_plan').upsert({ date, name: saved?.name || name.trim() }, { onConflict: 'date' }))
    return { name: saved?.name || name.trim(), ingredients: details.ingredients }
  }
  const clearDinner = (date) => run(supabase.from('meal_plan').delete().eq('date', date))

  const saveNight = (date, name, form, night) => {
    close()
    act(async () => {
      if (!name.trim()) return clearDinner(date)
      const to = night || date
      const other = data.plan[to]
      await storeDinner(to, name, form)
      if (to === date) return
      // Moving: a dinner already on the new night trades places
      if (other) await run(supabase.from('meal_plan').upsert({ date, name: other }, { onConflict: 'date' }))
      else await clearDinner(date)
      setWeekStart(weekOf(to))
      const special = menuOn(to)
      notify(special ? `Moved. The ${special.name} menu covers that night.` : `Moved to ${long(to)}`)
    })
  }
  const shopNight = (date, name, form) => {
    if (!name.trim()) return notify('Type a dinner first.')
    close()
    act(async () => {
      const meal = await storeDinner(date, name, form)
      await openShop([{ from: meal.name, ingredients: meal.ingredients }])
    })
  }

  const copyLastWeek = () => {
    const rows = []
    let kept = 0
    for (let i = 0; i < 7; i++) {
      const date = addDays(weekStart, i)
      const name = data.plan[addDays(date, -7)]
      if (!name) continue
      if (data.plan[date] || menuOn(date)) kept++
      else rows.push({ date, name })
    }
    if (!rows.length) return notify('Nothing to copy. These nights are full or last week is empty.')
    act(async () => {
      await run(supabase.from('meal_plan').insert(rows))
      notify(`Filled ${rows.length} empty night${rows.length > 1 ? 's' : ''}${kept ? `, kept ${kept}` : ''}`,
        () => act(() => run(supabase.from('meal_plan').delete().in('date', rows.map(r => r.date)))))
    })
  }

  // ----- Buy List -----
  const openShop = async (sources) => {
    const list = await run(supabase.from('buy_list').select('*'))
    const have = new Set(list.filter(i => i.category === 'groceries' && !i.completed).map(i => mealKey(i.title)))
    const rows = new Map()
    sources.forEach(({ from, ingredients }) => ingredients.forEach(title => {
      const key = mealKey(title)
      const row = rows.get(key)
      if (!row) rows.set(key, { title, from: [from], have: have.has(key) })
      else if (!row.from.includes(from)) row.from.push(from)
    }))
    if (!rows.size) return notify('No ingredients saved yet. Add some first.')
    setSheet({ type: 'shop', rows: [...rows.values()] })
  }
  // A dish with no ingredients, like eggnog, is bought under its own name.
  const menuSources = (m) => m.items.map(i => ({ from: i.name, ingredients: i.ingredients.length ? i.ingredients : [i.name] }))

  const shopMenu = () => act(() => openShop(menuSources(menu)))

  const shopWeek = () => {
    const sources = []
    for (let i = 0; i < 7; i++) {
      const date = addDays(weekStart, i)
      const special = menuOn(date)
      const meal = data.plan[date] && find(data.plan[date])
      if (special) sources.push(...menuSources(special))
      else if (meal) sources.push({ from: meal.name, ingredients: meal.ingredients })
    }
    act(() => openShop(sources))
  }

  const confirmShop = (picked) => {
    close()
    if (!picked.length) return
    act(async () => {
      const added = await run(supabase.from('buy_list').insert(
        picked.map(r => ({ title: r.title, category: 'groceries', completed: false, user_id: session.user.id }))
      ).select())
      notify(`${added.length} added to Buy List`,
        () => act(() => run(supabase.from('buy_list').delete().in('id', added.map(i => i.id)))))
    })
  }

  // ----- menus -----
  const createMenu = (name, date) => {
    if (!name.trim() || !date) return notify('Give the menu a name and a date.')
    const taken = menuOn(date)
    if (taken) return notify(`${taken.name} is already on that date.`)
    close()
    act(async () => {
      const [made] = await run(supabase.from('menus').insert({ name: name.trim(), date }).select())
      setMenuId(made.id)
    })
  }

  const updateMenu = (name, date) => {
    if (!name.trim() || !date) return notify('Give the menu a name and a date.')
    const taken = menuOn(date)
    if (taken && taken.id !== menu.id) return notify(`${taken.name} is already on that date.`)
    close()
    act(() => run(supabase.from('menus').update({ name: name.trim(), date }).eq('id', menu.id)))
  }

  const deleteMenu = (m) => {
    setMenuId(null)
    act(async () => {
      await run(supabase.from('menus').delete().eq('id', m.id))
      const { items, ...row } = m
      notify('Menu deleted', () => act(async () => {
        await run(supabase.from('menus').insert(row))
        if (items.length) await run(supabase.from('menu_items').insert(items))
      }))
    })
  }

  const deleteOpenMenu = () => deleteMenu(menu)

  const addDish = (section, name) => act(async () => {
    const saved = find(name)
    await run(supabase.from('menu_items').insert({
      menu_id: menu.id, section, name: saved?.name || name,
      ingredients: saved?.ingredients || [], link: saved?.link || '', notes: saved?.notes || '',
    }))
    if (!saved) await run(supabase.from('meals').insert({ name, type: section }))
  })

  const saveDish = (dish, form) => {
    close()
    act(async () => {
      const details = fromForm(form)
      await run(supabase.from('menu_items').update(details).eq('id', dish.id))
      const saved = find(dish.name)
      if (saved) await run(supabase.from('meals').update(details).eq('id', saved.id))
    })
  }

  // ----- saved meals -----
  const createMeal = (name, form, type) => {
    if (!name.trim()) return notify('Type a name first.')
    if (find(name)) return notify(`${find(name).name} is already saved.`)
    close()
    act(() => run(supabase.from('meals').insert({ name: name.trim(), type, ...fromForm(form) })))
  }

  // ----- screens -----
  const muted = { color: 'var(--muted)' }
  const grid = 'grid gap-3 md:grid-cols-2 2xl:grid-cols-3 items-start'

  const weekView = () => {
    const days = [...Array(7)].map((_, i) => addDays(weekStart, i))
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <button className="icon-btn" aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft size={20} /></button>
            <h3 className="font-semibold">{short(days[0])} – {short(days[6])}</h3>
            <button className="icon-btn" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight size={20} /></button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-soft !px-3 !text-sm" onClick={copyLastWeek}>Copy last week</button>
            <button className="btn btn-primary !px-3 !text-sm" onClick={shopWeek}><ShoppingCart size={18} />Add week to Buy List</button>
          </div>
        </div>
        <div className={grid}>
          {days.map(date => {
            const special = menuOn(date)
            const name = data.plan[date]
            const count = name ? find(name)?.ingredients.length : 0
            const isToday = date === today
            return (
              <Row key={date}
                style={{ ...(special ? MENU_STYLE : {}), ...(isToday ? { boxShadow: '0 0 0 2px var(--hi)' } : {}) }}
                onClick={() => special ? setMenuId(special.id) : setSheet({ type: 'night', date })}>
                <span className="w-12 shrink-0 text-center leading-tight">
                  <span className="block text-[11px] font-semibold uppercase" style={muted}>{isToday ? 'Today' : format(date, { weekday: 'short' })}</span>
                  <span className="block text-xl font-bold">{toDate(date).getDate()}</span>
                </span>
                <span className="flex-1 min-w-0">
                  {special ? (
                    <>
                      <span className="flex items-center gap-1.5 font-semibold break-words"><Star size={16} className="shrink-0" />{special.name}</span>
                      <span className="block text-xs font-medium">Special menu · {special.items.length} items</span>
                    </>
                  ) : name ? (
                    <>
                      <span className="block font-semibold break-words">{name}</span>
                      <span className="block text-xs font-medium" style={muted}>{count ? `${count} ingredients` : 'No ingredients saved'}</span>
                    </>
                  ) : (
                    <span className="block font-medium" style={muted}>Add dinner</span>
                  )}
                </span>
              </Row>
            )
          })}
        </div>
      </>
    )
  }

  const menuList = () => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm font-medium" style={muted}>Holidays and parties, food and drinks together.</p>
        <button className="btn btn-primary" onClick={() => setSheet({ type: 'newMenu' })}><Plus size={18} />New menu</button>
      </div>
      <div className={grid}>
        {data.menus.map(m => (
          <Row key={m.id} style={MENU_STYLE} onClick={() => setMenuId(m.id)}>
            <Star size={20} className="shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block font-semibold break-words">{m.name}</span>
              <span className="block text-xs font-medium">{long(m.date)}, {m.date.slice(0, 4)} · {m.items.length} items</span>
            </span>
          </Row>
        ))}
      </div>
    </>
  )

  const menuDetail = () => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button className="icon-btn shrink-0" aria-label="Back" onClick={() => setMenuId(null)}><ChevronLeft size={20} /></button>
          <div className="min-w-0">
            <h2 className="page-title break-words">{menu.name}</h2>
            <button className="flex items-center gap-1.5 text-sm font-medium" style={muted} onClick={() => setSheet({ type: 'editMenu' })}>
              {long(menu.date)}, {menu.date.slice(0, 4)}
              <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-ink)' }}><Pencil size={14} />Edit</span>
            </button>
          </div>
        </div>
        <button className="btn btn-primary" onClick={shopMenu}>
          <ShoppingCart size={18} />Add menu to Buy List
        </button>
      </div>
      <div className={grid}>
        {TYPES.map(section => {
          const dishes = menu.items.filter(i => i.section === section)
          return (
            <section key={section} className="card p-4">
              <h3 className="font-semibold mb-1">{section}</h3>
              {!dishes.length && <p className="text-sm font-medium" style={muted}>Nothing here yet.</p>}
              {dishes.map(dish => (
                <button key={dish.id} className="w-full text-left flex items-center gap-2 py-3"
                  style={{ borderTop: '1px solid var(--line)' }} onClick={() => setSheet({ type: 'dish', id: dish.id })}>
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium break-words">{dish.name}</span>
                    <span className="block text-xs font-medium" style={muted}>
                      {dish.ingredients.length ? `${dish.ingredients.length} ingredients` : 'Bought as is'}
                    </span>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
              <AddDish section={section} meals={data.meals} onAdd={name => addDish(section, name)} />
            </section>
          )
        })}
      </div>
      <button className="mt-6 text-sm font-medium underline" style={muted} onClick={deleteOpenMenu}>Delete this menu</button>
    </>
  )

  const library = () => (
    <>
      <p className="text-sm font-medium mb-3" style={muted}>Everything you type on a night or a menu is saved here, sorted by type.</p>
      <div className="flex flex-wrap gap-2">
        {['All', ...TYPES].map(t => (
          <button key={t} className="chip" aria-pressed={filter === t} onClick={() => setFilter(t)}
            style={filter === t ? { background: 'var(--accent)', color: '#fff' } : undefined}>
            {t}
          </button>
        ))}
      </div>
      {TYPES.filter(t => filter === 'All' || filter === t).map(type => {
        const list = data.meals.filter(m => m.type === type)
        return (
          <div key={type}>
            <div className="flex items-center justify-between mt-6 mb-3">
              <h3 className="font-semibold">{type} <span className="text-sm" style={muted}>{list.length}</span></h3>
              <button className="btn btn-soft !py-2" onClick={() => setSheet({ type: 'newMeal', kind: type })}><Plus size={16} />Add</button>
            </div>
            {!list.length && <p className="text-sm font-medium" style={muted}>Nothing saved yet.</p>}
            <div className={grid}>
              {list.map(m => (
                <Row key={m.id} onClick={() => setSheet({ type: 'meal', id: m.id })}>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold break-words">{m.name}</span>
                    <span className="block text-xs font-medium break-words" style={muted}>
                      {m.ingredients.length ? m.ingredients.join(', ') : 'No ingredients saved'}
                    </span>
                  </span>
                </Row>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )

  const renderSheet = () => {
    if (!sheet || !data.ready || data.error) return null
    if (sheet.type === 'night') {
      return <NightSheet key={sheet.date} date={sheet.date} data={data} onClose={close}
        onSave={(name, form, night) => saveNight(sheet.date, name, form, night)}
        onShop={(name, form) => shopNight(sheet.date, name, form)}
        onClear={() => { close(); act(() => clearDinner(sheet.date)) }} />
    }
    if (sheet.type === 'meal') {
      const meal = data.meals.find(m => m.id === sheet.id)
      return meal && <DetailSheet entry={meal} note="Saved meal" withType onClose={close}
        onSave={(form, type) => { close(); act(() => run(supabase.from('meals').update({ ...fromForm(form), type }).eq('id', meal.id))) }}
        onRemove={() => { close(); act(() => run(supabase.from('meals').delete().eq('id', meal.id))) }} />
    }
    if (sheet.type === 'dish') {
      const dish = menu?.items.find(i => i.id === sheet.id)
      return dish && <DetailSheet entry={dish} note={dish.section} onClose={close}
        onSave={form => saveDish(dish, form)}
        onRemove={() => { close(); act(() => run(supabase.from('menu_items').delete().eq('id', dish.id))) }} />
    }
    if (sheet.type === 'newMeal') {
      return <NewMealSheet type={sheet.kind} onClose={close} onCreate={(name, form) => createMeal(name, form, sheet.kind)} />
    }
    if (sheet.type === 'newMenu') return <MenuSheet today={today} onClose={close} onSave={createMenu} />
    if (sheet.type === 'editMenu') return menu && <MenuSheet menu={menu} today={today} onClose={close} onSave={updateMenu} />
    return <ShopSheet rows={sheet.rows} onClose={close} onConfirm={confirmShop} />
  }

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-[1100px] w-full mx-auto px-5 md:px-8 pt-6">
        {!menu && (
          <>
            <h2 className="page-title mb-4">Meals</h2>
            <div className="seg mb-4 max-w-md">
              {[['week', 'This week'], ['menus', 'Special menus'], ['library', 'Saved meals']].map(([key, label]) => (
                <button key={key} onClick={() => setTab(key)}
                  className={`seg-item !px-2 !text-[13px] whitespace-nowrap ${tab === key ? 'active' : ''}`}>
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
        {!data.ready ? (
          <p className="text-sm font-medium" style={muted}>Loading…</p>
        ) : data.error ? (
          <div className="card p-5">
            <h3 className="font-semibold mb-1">Meals isn&apos;t ready yet</h3>
            <p className="text-sm font-medium" style={muted}>
              The database setup for this tab needs to be run in Supabase. ({data.error.message})
            </p>
          </div>
        ) : menu ? menuDetail() : tab === 'week' ? weekView() : tab === 'menus' ? menuList() : library()}
      </div>

      {renderSheet()}

      {toast && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-28 md:bottom-8 z-[70] flex items-center gap-4 rounded-full px-5 py-3 text-sm font-medium text-white w-max max-w-[92vw]"
          style={{ background: 'var(--ink)' }}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button className="font-semibold" style={{ color: '#B9D9C6' }} onClick={() => { setToast(null); toast.undo() }}>Undo</button>
          )}
        </div>
      )}
    </div>
  )
}
