'use client'

import { useEffect, useState } from 'react'
import { api, PublicUser } from '../lib/api'

type RiotIdAutocompleteProps = {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
}

export function RiotIdAutocomplete({
  id,
  value,
  onChange,
  placeholder,
  required,
}: RiotIdAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<PublicUser[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const query = value.trim()
    if (query.length < 2) {
      setSuggestions([])
      setOpen(false)
      return
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const res = await api.users.search(query)
        if (!cancelled) {
          setSuggestions(res.data ?? [])
          setOpen(true)
        }
      } catch {
        if (!cancelled) setSuggestions([])
      }
    }, 250)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [value])

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full rounded-md border bg-white shadow-lg" role="listbox">
          {suggestions.map((user) => (
            <li key={user.id} role="option" aria-selected="false">
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault()
                  onChange(user.riot_id)
                  setOpen(false)
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100"
              >
                {user.riot_id}{' '}
                <span className="text-gray-400">({user.current_rank.replace(/_/g, ' ')})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
