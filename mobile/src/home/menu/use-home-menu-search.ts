import { useCallback, useMemo, useState } from 'react'

/** The menu's search, held by the screen showing it, so a Search button outside the menu can open it. */
export type HomeMenuSearch = Readonly<{
  searching: boolean
  query: string
  setQuery: (query: string) => void
  open: () => void
  close: () => void
}>

export function useHomeMenuSearch(): HomeMenuSearch {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const open = useCallback(() => setSearching(true), [])
  const close = useCallback(() => {
    setSearching(false)
    setQuery('')
  }, [])
  return useMemo(
    () => ({ searching, query, setQuery, open, close }),
    [searching, query, open, close]
  )
}
