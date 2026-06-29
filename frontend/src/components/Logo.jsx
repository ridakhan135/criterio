export default function Logo({ size = 'md' }) {
  const dims = size === 'lg' ? 'w-9 h-9' : 'w-8 h-8'
  const text = size === 'lg' ? 'text-xl' : 'text-lg'
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${dims} rounded-[10px] flex items-center justify-center text-white font-bold shadow-sm`}
        style={{ background: 'linear-gradient(135deg, #3d5afe, #6b5bff)' }}
      >
        C
      </div>
      <span className={`${text} font-display font-bold tracking-tight text-[#1b2333]`}>
        Criterio
      </span>
    </div>
  )
}
