import { useState, useEffect } from 'react'
import { IconCheck, IconAlert, IconClose } from './Icons'

// Tiny global toast store — call toast.success(...) / toast.error(...) anywhere,
// no context threading. <Toaster/> is mounted once at the app root.
let _id = 0
let _items = []
const _subs = new Set()
function _emit() {
  _subs.forEach((fn) => fn(_items))
}

export function dismissToast(id) {
  _items = _items.filter((t) => t.id !== id)
  _emit()
}

export function toast(message, type = 'info') {
  const id = ++_id
  _items = [..._items, { id, message, type }]
  _emit()
  setTimeout(() => dismissToast(id), 3500)
  return id
}
toast.success = (m) => toast(m, 'success')
toast.error = (m) => toast(m, 'error')
toast.info = (m) => toast(m, 'info')

const STYLES = {
  success: [
    'bg-emerald-50 border-emerald-200 text-emerald-800',
    <IconCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />,
  ],
  error: [
    'bg-rose-50 border-rose-200 text-rose-800',
    <IconAlert className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />,
  ],
  info: [
    'bg-white border-[#e2e8f0] text-[#1e293b]',
    <IconCheck className="w-4 h-4 text-[#2563eb] mt-0.5 shrink-0" />,
  ],
}

export function Toaster() {
  const [items, setItems] = useState(_items)
  useEffect(() => {
    _subs.add(setItems)
    return () => _subs.delete(setItems)
  }, [])
  return (
    <div className="fixed top-4 right-4 z-[60] space-y-2 w-80 max-w-[calc(100vw-2rem)]">
      {items.map((t) => {
        const [cls, icon] = STYLES[t.type] || STYLES.info
        return (
          <div
            key={t.id}
            className={`animate-rise flex items-start gap-2 border rounded-xl px-3.5 py-3 shadow-lg ${cls}`}
          >
            {icon}
            <span className="text-sm flex-1 leading-snug">{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss"
              className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
            >
              <IconClose className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
