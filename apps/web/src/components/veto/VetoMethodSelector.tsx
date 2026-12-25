'use client'

export type VetoMethod = 'RPS' | 'BAN_PICK' | 'RANDOMIZER'

type Props = {
  value: VetoMethod | null
  onSelect: (method: VetoMethod) => void
  disabled?: boolean
}

const METHODS: { key: VetoMethod; title: string; desc: string }[] = [
  { key: 'RPS', title: 'Rock Paper Scissors', desc: 'Captains play RPS. Winner picks side/priority.' },
  { key: 'BAN_PICK', title: 'VCT Ban/Pick', desc: 'Captains alternate bans and picks by BO format.' },
  { key: 'RANDOMIZER', title: 'Randomizer', desc: 'Roulette picks maps automatically.' },
]

export function VetoMethodSelector({ value, onSelect, disabled }: Props) {
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">Veto method</h2>
        <p className="text-xs text-gray-500">Choose how maps are selected for this match.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {METHODS.map((m) => {
          const active = value === m.key
          return (
            <button
              key={m.key}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(m.key)}
              className={[
                'rounded-lg border p-4 text-left transition',
                disabled ? 'cursor-default opacity-70' : 'hover:border-blue-400 hover:bg-blue-50/40',
                active ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-300' : 'border-gray-200 bg-white',
              ].join(' ')}
            >
              <div className="text-sm font-medium text-gray-900">{m.title}</div>
              <div className="mt-1 text-xs text-gray-500">{m.desc}</div>
              {active && <div className="mt-2 text-[11px] font-medium text-blue-700">Selected</div>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
