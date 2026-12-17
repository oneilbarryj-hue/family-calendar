import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'

// A list card that can be dragged by its handle, so the rest still scrolls and taps.
export default function SortableRow({ id, label, children }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div ref={setNodeRef} className="card flex items-center gap-3 pl-2 pr-3 py-3.5"
      style={{
        transform: CSS.Translate.toString(transform && { ...transform, x: 0 }),
        transition,
        position: 'relative',
        zIndex: isDragging ? 10 : undefined,
        boxShadow: isDragging ? 'var(--shadow)' : undefined,
      }}>
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
        aria-label={`Reorder ${label}`} className="p-1 -mr-1 cursor-grab"
        style={{ color: 'var(--faint)', touchAction: 'none' }}>
        <GripVertical size={20} />
      </button>
      {children}
    </div>
  )
}
