'use client'

import { useEffect, useState } from 'react'
import { api, PublicUser } from '../lib/api'

type RiotIdAutocompleteProps = {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  invalid?: boolean
  ariaDescribedBy?: string
}

export function RiotIdAutocomplete({
  id,
  value,
  onChange,
  placeholder,
  required,
  invalid,
  ariaDescribedBy,
}: RiotIdAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<PublicUser[]>([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [searchError, setSearchError] = useState<string | null>(null)
  const listboxId = `${id}-suggestions`

  useEffect(() => {
    const query = value.trim()
    if (query.length < 2) {
      setSuggestions([])
      setOpen(false)
      setActiveIndex(-1)
      setSearchError(null)
      return
    }

    let cancelled = false
    setSearchError(null)
    const timer = setTimeout(async () => {
      try {
        const res = await api.users.search(query)
        if (!cancelled) {
          setSuggestions(res.data ?? [])
          setOpen(true)
          setActiveIndex(res.data?.length ? 0 : -1)
        }
      } catch (error: unknown) {
        if (!cancelled) {
          setSuggestions([])
          setOpen(true)
          setActiveIndex(-1)
          setSearchError(error instanceof Error ? error.message : 'Pencarian Riot ID gagal')
        }
      }
    }, 250)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [value])

  const selectSuggestion = (user: PublicUser) => {
    onChange(user.riot_id)
    setOpen(false)
    setActiveIndex(-1)
  }

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        type="text"
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setActiveIndex(-1)
        }}
        onFocus={() => {
          if (suggestions.length > 0 || searchError) setOpen(true)
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(event) => {
          if (!suggestions.length) {
            if (event.key === 'Escape') setOpen(false)
            return
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
            setActiveIndex((index) => (index + 1) % suggestions.length)
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1))
          } else if (event.key === 'Enter' && open && activeIndex >= 0) {
            event.preventDefault()
            selectSuggestion(suggestions[activeIndex])
          } else if (event.key === 'Escape') {
            setOpen(false)
            setActiveIndex(-1)
          }
        }}
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={open && suggestions.length > 0 ? listboxId : undefined}
        aria-invalid={invalid}
        aria-describedby={ariaDescribedBy}
        aria-activedescendant={
          open && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
        }
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
      />
      {open && suggestions.length > 0 && (
        <ul id={listboxId} className="absolute z-10 mt-1 w-full rounded-md border bg-white shadow-lg" role="listbox">
          {suggestions.map((user, index) => (
            <li
              key={user.id}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => {
                event.preventDefault()
                selectSuggestion(user)
              }}
              className={`cursor-pointer px-3 py-2 text-sm ${
                index === activeIndex ? 'bg-gray-100' : 'hover:bg-gray-100'
              }`}
            >
              {user.riot_id}{' '}
              <span className="text-gray-400">({user.current_rank.replace(/_/g, ' ')})</span>
            </li>
          ))}
        </ul>
      )}
      {open && searchError && <p className="mt-1 text-sm text-red-600" role="alert">{searchError}</p>}
      {open && !searchError && suggestions.length === 0 && value.trim().length >= 2 && (
        <p className="mt-1 text-sm text-gray-500" role="status">Tidak ada akun yang cocok.</p>
      )}
    </div>
  )
}
