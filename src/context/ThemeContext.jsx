import { useCallback, useEffect, useMemo, useState } from 'react'
import { BRAND } from '@/constants/brand'
import { ThemeContext } from '@/context/themeContextObject'

function getSystemDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function getInitialPreference() {
  if (typeof window === 'undefined') return 'system'
  try {
    const stored = window.localStorage.getItem(BRAND.storageKeys.theme)
    if (stored === 'dark' || stored === 'light' || stored === 'system') return stored
  } catch {
    // Ignore storage read failures
  }
  return 'system'
}

export function ThemeProvider({ children }) {
  const [themePreference, setThemePreference] = useState(getInitialPreference)
  const [systemIsDark, setSystemIsDark] = useState(getSystemDark)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event) => setSystemIsDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme =
    themePreference === 'system' ? (systemIsDark ? 'dark' : 'light') : themePreference
  const isDark = resolvedTheme === 'dark'

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', isDark)
    root.dataset.theme = resolvedTheme
    try {
      window.localStorage.setItem(BRAND.storageKeys.theme, themePreference)
    } catch {
      // Ignore storage write failures
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#101014' : '#6C47FF')
    }
  }, [isDark, resolvedTheme, themePreference])

  const setTheme = useCallback((nextMode) => {
    if (nextMode === 'dark' || nextMode === 'light' || nextMode === 'system') {
      setThemePreference(nextMode)
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setThemePreference((prev) => {
      const current = prev === 'system' ? (getSystemDark() ? 'dark' : 'light') : prev
      return current === 'dark' ? 'light' : 'dark'
    })
  }, [])

  const value = useMemo(
    () => ({
      theme: resolvedTheme,
      themePreference,
      isDark,
      setTheme,
      toggleTheme,
    }),
    [resolvedTheme, themePreference, isDark, setTheme, toggleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
