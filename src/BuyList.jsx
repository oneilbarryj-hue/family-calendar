import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import { Plus, X, Trash2 } from 'lucide-react'
import { COMMON_ITEMS } from './commonItems'
import { celebrate } from './celebrate'

const CATEGORIES = [
  { key: 'groceries', label: 'Groceries' },
  { key: 'household', label: 'Household' },
  { key: 'kids', label: 'Kids' },
  { key: 'wishlist', label: 'Wish List' },
]

const itemKey = (title) => title.trim().toLowerCase()

// Things bought before come first, then common items. Matches the start of any word.
function suggest(text, category, history, items) {
  const typed = itemKey(text)
  if (!typed) return []
  const needed = new Set(items.filter(i => i.category === category && !i.completed).map(i => itemKey(i.title)))
  const known = [
    ...history.filter(h => h.category === category).map(h => h.title),
    ...items.filter(i => i.category === category && i.completed).map(i => i.title),
    ...(COMMON_ITEMS[category] || []),
  ]
  const found = new Map()
  for (const title of known) {
    const key = itemKey(title)
    if (!needed.has(key) && !found.has(key) && (key.startsWith(typed) || key.includes(` ${typed}`))) found.set(key, title)
  }
  return [...found.values()].slice(0, 6)
}

export default function BuyList({ session }) {
  const [items, setItems] = useState([])
  const [activeTab, setActiveTab] = useState('groceries')
  const [newText, setNewText] = useState('')
  const [history, setHistory] = useState([]) // stays empty until buy-history.sql has been run
  const [forgetting, setForgetting] = useState(false)
  const [notice, setNotice] = useState('')

  const fetchItems = async () => {
    const { data } = await supabase
      .from('buy_list')
      .select('*')
      .order('created_at', { ascending: true })
    setItems(data || [])
    const past = await supabase.from('buy_history').select('*').order('times', { ascending: false })
    setHistory(past.data || [])
  }

  useEffect(() => {
    fetchItems()
    const channel = supabase.channel('buylist-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'buy_list' }, fetchItems)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [])

  const addItem = async (text = newText) => {
    const title = text.trim()
    if (!title) return
    setNewText('')
    setNotice('')
    const same = items.filter(i => i.category === activeTab && itemKey(i.title) === itemKey(title))
    if (same.some(i => !i.completed)) return setNotice(`${title} is already on the list.`)
    // A checked-off copy is moved back instead of added twice
    if (same.length) await supabase.from('buy_list').update({ completed: false }).eq('id', same[0].id)
    else {
      await supabase.from('buy_list').insert({
        title, category: activeTab, completed: false, user_id: session.user.id,
      })
    }
    fetchItems()
  }

  const forgetItem = async (entry) => {
    await supabase.from('buy_history').delete().eq('category', entry.category).eq('title', entry.title)
    fetchItems()
  }

  const toggleItem = async (item, el) => {
    if (!item.completed) celebrate(el, unchecked.length === 1)
    await supabase.from('buy_list').update({ completed: !item.completed }).eq('id', item.id)
    fetchItems()
  }

  const deleteItem = async (id) => {
    await supabase.from('buy_list').delete().eq('id', id)
    fetchItems()
  }

  const clearChecked = async () => {
    const checked = items.filter(i => i.completed && i.category === activeTab)
    for (const i of checked) {
      await supabase.from('buy_list').delete().eq('id', i.id)
    }
    fetchItems()
  }

  const activeItems = items.filter(i => i.category === activeTab)
  const unchecked = activeItems.filter(i => !i.completed)
  const checked = activeItems.filter(i => i.completed)

  const currentCat = CATEGORIES.find(c => c.key === activeTab)
  const suggestions = suggest(newText, activeTab, history, items)
  const onList = new Set(activeItems.map(i => itemKey(i.title)))
  const buyAgain = history.filter(h => h.category === activeTab && !onList.has(itemKey(h.title))).slice(0, 15)

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-3xl w-full mx-auto px-5 md:px-8 pt-6">
        {/* Header */}
        <h2 className="page-title">Buy List</h2>
        <p className="text-sm font-medium mt-1 mb-5" style={{ color: 'var(--muted)' }}>
          {unchecked.length === 0 ? `Nothing needed in ${currentCat?.label}` : `${unchecked.length} to get in ${currentCat?.label}`}
        </p>

        {/* Category tabs */}
        <div className="seg mb-4">
          {CATEGORIES.map(cat => (
            <button key={cat.key}
              onClick={() => { setActiveTab(cat.key); setNotice(''); setForgetting(false) }}
              className={`seg-item !px-2 !text-[13px] ${activeTab === cat.key ? 'active' : ''}`}>
              {cat.label}
            </button>
          ))}
        </div>

        {/* Add new */}
        <div className="card p-3 md:p-4 mb-5">
          <div className="flex gap-2">
            <input
              className="field"
              placeholder={`Add to ${currentCat?.label}...`}
              value={newText}
              onChange={e => { setNewText(e.target.value); setNotice('') }}
              onKeyDown={e => e.key === 'Enter' && addItem()}
            />
            <button onClick={() => addItem()} aria-label="Add item" className="btn btn-primary shrink-0 !px-4">
              <Plus size={22} strokeWidth={3} />
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {suggestions.map(title => (
                <button key={title} onClick={() => addItem(title)} onMouseDown={e => e.preventDefault()}
                  className="chip !shadow-none" style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}>
                  <Plus size={14} strokeWidth={3} />{title}
                </button>
              ))}
            </div>
          )}
          {notice && <p role="status" className="text-sm font-medium mt-2 pl-1" style={{ color: 'var(--muted)' }}>{notice}</p>}
        </div>

        {buyAgain.length > 0 && (
          <div className="mb-5">
            <div className="flex items-center justify-between mb-2 px-1">
              <p className="lbl !mb-0">Buy again</p>
              <button onClick={() => setForgetting(!forgetting)} className="text-xs font-semibold"
                style={{ color: 'var(--accent-ink)' }}>
                {forgetting ? 'Done' : 'Edit'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {buyAgain.map(h => (
                <button key={h.title} className="chip"
                  aria-label={forgetting ? `Forget ${h.title}` : `Add ${h.title}`}
                  onClick={() => forgetting ? forgetItem(h) : addItem(h.title)}
                  style={forgetting ? { background: 'var(--danger-soft)', color: 'var(--danger)' } : undefined}>
                  {forgetting ? <X size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={3} />}
                  {h.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* List */}
        <div className="space-y-2.5">
          {activeItems.length === 0 && (
            <p className="text-center text-sm font-medium pt-8" style={{ color: 'var(--faint)' }}>
              Nothing here yet. Add something above.
            </p>
          )}

          {unchecked.map(item => (
            <div key={item.id} className="card flex items-center gap-3 pl-4 pr-3 py-3.5">
              <input type="checkbox" className="checkbox" checked={false} onChange={(e) => toggleItem(item, e.target)} />
              <p className="flex-1 text-[15px] font-medium break-words">{item.title}</p>
              <button onClick={() => deleteItem(item.id)} aria-label="Delete"
                className="p-2 rounded-full" style={{ color: 'var(--faint)' }}>
                <X size={18} />
              </button>
            </div>
          ))}

          {checked.length > 0 && (
            <>
              <p className="lbl !mb-0 pt-4 pl-1">Checked off</p>
              {checked.map(item => (
                <div key={item.id} className="flex items-center gap-3 rounded-3xl pl-4 pr-3 py-3.5"
                  style={{ background: 'rgba(255,255,255,0.55)' }}>
                  <input type="checkbox" className="checkbox" checked={true} onChange={() => toggleItem(item)} />
                  <p className="flex-1 text-[15px] font-medium line-through" style={{ color: 'var(--faint)' }}>{item.title}</p>
                  <button onClick={() => deleteItem(item.id)} aria-label="Delete"
                    className="p-2 rounded-full" style={{ color: 'var(--faint)' }}>
                    <X size={18} />
                  </button>
                </div>
              ))}
              <button onClick={clearChecked} className="btn btn-danger w-full mt-3">
                <Trash2 size={16} /> Clear checked
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
