import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import { Plus, X, Trash2 } from 'lucide-react'

const CATEGORIES = [
  { key: 'groceries', label: 'Groceries' },
  { key: 'household', label: 'Household' },
  { key: 'kids', label: 'Kids' },
  { key: 'wishlist', label: 'Wish List' },
]

export default function BuyList({ session }) {
  const [items, setItems] = useState([])
  const [activeTab, setActiveTab] = useState('groceries')
  const [newText, setNewText] = useState('')

  const fetchItems = async () => {
    const { data } = await supabase
      .from('buy_list')
      .select('*')
      .order('created_at', { ascending: true })
    setItems(data || [])
  }

  useEffect(() => {
    fetchItems()
    const channel = supabase.channel('buylist-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'buy_list' }, fetchItems)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [])

  const addItem = async () => {
    if (!newText.trim()) return
    await supabase.from('buy_list').insert({
      title: newText.trim(),
      category: activeTab,
      completed: false,
      user_id: session.user.id,
    })
    setNewText('')
    fetchItems()
  }

  const toggleItem = async (item) => {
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

  return (
    <div className="flex-1 overflow-y-auto pb-36 md:pb-10">
      <div className="max-w-3xl w-full mx-auto px-5 md:px-8 pt-6">
        {/* Header */}
        <h2 className="page-title">Buy List</h2>
        <p className="text-sm font-bold mt-1 mb-5" style={{ color: 'var(--muted)' }}>
          {unchecked.length === 0 ? `Nothing needed in ${currentCat?.label}` : `${unchecked.length} to get in ${currentCat?.label}`}
        </p>

        {/* Category tabs */}
        <div className="seg mb-4">
          {CATEGORIES.map(cat => (
            <button key={cat.key}
              onClick={() => setActiveTab(cat.key)}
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
              onChange={e => setNewText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addItem()}
            />
            <button onClick={addItem} aria-label="Add item" className="btn btn-primary shrink-0 !px-4">
              <Plus size={22} strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* List */}
        <div className="space-y-2.5">
          {activeItems.length === 0 && (
            <p className="text-center text-sm font-bold pt-8" style={{ color: 'var(--faint)' }}>
              Nothing here yet. Add something above.
            </p>
          )}

          {unchecked.map(item => (
            <div key={item.id} className="card flex items-center gap-3 pl-4 pr-3 py-3.5">
              <input type="checkbox" className="checkbox" checked={false} onChange={() => toggleItem(item)} />
              <p className="flex-1 text-[15px] font-bold break-words">{item.title}</p>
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
                  <p className="flex-1 text-[15px] font-bold line-through" style={{ color: 'var(--faint)' }}>{item.title}</p>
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
