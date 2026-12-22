'use client'

type Props = {
  name: string
  status: 'available' | 'banned' | 'picked'
  byTeam?: 'A' | 'B' | null
  disabled?: boolean
  onClick?: () => void
}

const STATUS_STYLES: Record<Props['status'], string> = {
  available: 'border-gray-200 bg-white hover:border-blue-400 hover:-translate-y-0.5',
  banned: 'border-red-200 bg-red-50 opacity-75',
  picked: 'border-green-300 bg-green-50',
}

export function MapCard({ name, status, byTeam, disabled, onClick }: Props) {
  const clickable = status === 'available' && !disabled && !!onClick
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={clickable ? onClick : undefined}
      className={[
        'relative flex h-28 w-full flex-col items-center justify-center rounded-lg border-2 p-3 text-center transition duration-150',
        STATUS_STYLES[status],
        clickable ? 'cursor-pointer shadow-sm' : 'cursor-default',
        disabled && status === 'available' ? 'opacity-60' : '',
      ].join(' ')}
    >
      <span className={`text-sm font-semibold ${status === 'banned' ? 'text-red-700 line-through' : status === 'picked' ? 'text-green-800' : 'text-gray-800'}`}>
        {name}
      </span>
      {status !== 'available' && (
        <span className={`mt-2 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${status === 'banned' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
          {status}{byTeam ? ` · ${byTeam}` : ''}
        </span>
      )}
      {status === 'available' && clickable && (
        <span className="mt-2 text-[10px] uppercase tracking-wide text-gray-400">select</span>
      )}
    </button>
  )
}
