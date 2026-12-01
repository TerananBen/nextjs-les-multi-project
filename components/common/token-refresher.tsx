"use client"

import { useEffect, useCallback, useRef } from "react"

export function TokenRefresher() {
  const inFlightRef = useRef(false)

  const handleRefresh = useCallback(async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      })
    } catch {
      // Silently ignore background refresh errors
    } finally {
      inFlightRef.current = false
    }
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) {
        void handleRefresh()
      }
    }, 60_000)

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void handleRefresh()
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [handleRefresh])

  return null
}
