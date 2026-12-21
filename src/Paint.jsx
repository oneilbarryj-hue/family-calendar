import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Download, Eraser, Trash2, Undo2 } from 'lucide-react'

// The picture is always this size; the screen just shows it scaled down.
const W = 900
const H = 1200
const PAPER = '#ffffff'
const COLORS = ['#2A2E29', '#E5484D', '#F2862E', '#F5C518', '#3BA55C', '#1F9BD7', '#3F51B5', '#8E5BC8', '#E86AA6', '#8B5A2B']
const SIZES = [{ name: 'Thin', px: 8 }, { name: 'Medium', px: 22 }, { name: 'Thick', px: 56 }]
const UNDO_STEPS = 12

const blank = (canvas) => {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
}

// Free drawing. The picture stays on this device, one per person.
export default function Paint({ person, onBack }) {
  const canvasRef = useRef(null)
  const stroke = useRef(null) // the finger or mouse currently drawing
  const history = useRef([])
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(SIZES[1].px)
  const [erasing, setErasing] = useState(false)
  const [steps, setSteps] = useState(0)
  const [problem, setProblem] = useState('')
  const storeKey = `paint:${person || 'shared'}`

  const context = () => canvasRef.current.getContext('2d', { willReadFrequently: true })

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    blank(canvas)
    let saved = null
    try { saved = localStorage.getItem(storeKey) } catch { /* private mode */ }
    if (saved) {
      const img = new Image()
      img.onload = () => { if (!cancelled) canvas.getContext('2d').drawImage(img, 0, 0) }
      img.src = saved
    }
    return () => { cancelled = true }
  }, [storeKey])

  const keep = () => {
    try {
      localStorage.setItem(storeKey, canvasRef.current.toDataURL('image/png'))
      setProblem('')
    } catch {
      setProblem('This picture can’t be kept on this device. Save it before you leave.')
    }
  }

  const remember = () => {
    history.current.push(context().getImageData(0, 0, W, H))
    if (history.current.length > UNDO_STEPS) history.current.shift()
    setSteps(history.current.length)
  }

  const point = (e) => {
    const box = canvasRef.current.getBoundingClientRect()
    return { x: (e.clientX - box.left) * (W / box.width), y: (e.clientY - box.top) * (H / box.height) }
  }

  const line = (from, to) => {
    const ctx = context()
    ctx.strokeStyle = erasing ? PAPER : color
    ctx.lineWidth = erasing ? size * 2 : size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }

  const down = (e) => {
    if (stroke.current || e.button !== 0) return // ignore a second finger or a right click
    e.currentTarget.setPointerCapture(e.pointerId)
    remember()
    const at = point(e)
    stroke.current = { id: e.pointerId, at }
    line(at, at) // a tap leaves a dot
  }

  const move = (e) => {
    if (stroke.current?.id !== e.pointerId) return
    const to = point(e)
    line(stroke.current.at, to)
    stroke.current.at = to
  }

  const up = (e) => {
    if (stroke.current?.id !== e.pointerId) return
    stroke.current = null
    keep()
  }

  const undo = () => {
    const last = history.current.pop()
    if (!last) return
    context().putImageData(last, 0, 0)
    setSteps(history.current.length)
    keep()
  }

  const clear = () => {
    remember()
    blank(canvasRef.current)
    keep()
  }

  // Phones get the share sheet (with "Save image"); computers download the file.
  const save = () => {
    canvasRef.current.toBlob(async (blob) => {
      if (!blob) return
      const file = new File([blob], 'painting.png', { type: 'image/png' })
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] })
          return
        } catch (err) {
          if (err.name === 'AbortError') return // closed the share sheet
        }
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }

  const pickColor = (c) => { setColor(c); setErasing(false) }
  const custom = !COLORS.includes(color)

  return (
    <div className="max-w-md w-full mx-auto px-5 pt-6">
      <div className="flex items-center gap-2 mb-3">
        <button className="icon-btn" onClick={onBack} aria-label="Back to Playroom"><ChevronLeft size={22} /></button>
        <h2 className="flex-1 text-xl font-bold leading-tight">Paint</h2>
        <button className="icon-btn" onClick={undo} disabled={!steps} style={{ opacity: steps ? 1 : 0.4 }} aria-label="Undo"><Undo2 size={20} /></button>
        <button className="icon-btn" onClick={clear} aria-label="Clear the page"><Trash2 size={20} /></button>
        <button className="icon-btn" onClick={save} aria-label="Save picture"><Download size={20} /></button>
      </div>

      <div className="grid grid-cols-6 gap-2 justify-items-center mb-3">
        {COLORS.map(c => (
          <button key={c} onClick={() => pickColor(c)} className="w-9 h-9 rounded-full"
            aria-label={`Color ${c}`} aria-pressed={!erasing && color === c}
            style={{ background: c, boxShadow: !erasing && color === c ? `0 0 0 2px var(--bg), 0 0 0 5px ${c}` : 'none' }} />
        ))}
        {/* Any other color */}
        <label className="relative w-9 h-9 rounded-full cursor-pointer" title="More colors"
          style={{
            background: custom ? color : 'conic-gradient(#E5484D, #F5C518, #3BA55C, #1F9BD7, #8E5BC8, #E5484D)',
            boxShadow: !erasing && custom ? `0 0 0 2px var(--bg), 0 0 0 5px ${color}` : 'none',
          }}>
          <input type="color" value={color} onChange={(e) => pickColor(e.target.value)}
            aria-label="More colors" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        </label>
        <button className={`icon-btn !w-9 !h-9 ${erasing ? 'on' : ''}`} onClick={() => setErasing(!erasing)}
          aria-label="Eraser" aria-pressed={erasing}><Eraser size={18} /></button>
      </div>

      <div className="seg mb-3">
        {SIZES.map(s => (
          <button key={s.px} onClick={() => setSize(s.px)} className={`seg-item flex items-center justify-center gap-2 ${size === s.px ? 'active' : ''}`}
            aria-pressed={size === s.px}>
            <span className="rounded-full" style={{ width: 4 + s.px / 5, height: 4 + s.px / 5, background: 'currentColor' }} />
            {s.name}
          </button>
        ))}
      </div>

      {problem && <p className="text-sm font-semibold mb-2" style={{ color: 'var(--danger)' }}>{problem}</p>}

      {/* Sized so the whole page fits on screen: drawing on it never scrolls. */}
      <canvas ref={canvasRef} width={W} height={H}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="block mx-auto rounded-3xl cursor-crosshair select-none"
        style={{ width: 'min(100%, max(240px, calc((100dvh - 340px) * 0.75)))', aspectRatio: `${W} / ${H}`, touchAction: 'none', boxShadow: 'var(--shadow)' }} />
    </div>
  )
}
