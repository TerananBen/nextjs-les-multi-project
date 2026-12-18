import { cache } from "react"
import { cookies } from "next/headers"
import { decryptCookieValue, encryptCookieValue } from "@/lib/cookie-crypto"

type CookieGetter = {
  get: (name: string) => { value: string } | undefined
}

const decryptCached = cache((raw: string): Promise<string | undefined> => {
  return decryptCookieValue(raw)
})

const getDecryptedCookie = async (
  name: string,
  cookieStore?: CookieGetter
): Promise<string | undefined> => {
  try {
    const store = cookieStore ?? (await cookies())
    const raw = store.get(name)?.value
    if (!raw) return undefined
    return decryptCached(raw)
  } catch {
    return undefined
  }
}

export const getAuthToken = async (cookieStore?: CookieGetter): Promise<string | undefined> => {
  return getDecryptedCookie("jwt", cookieStore)
}

export const getRefreshToken = async (cookieStore?: CookieGetter): Promise<string | undefined> => {
  return getDecryptedCookie("refresh_token", cookieStore)
}

export const getIdToken = async (cookieStore?: CookieGetter): Promise<string | undefined> => {
  return getDecryptedCookie("id_token", cookieStore)
}

export const ACTIVE_SESSION_SUB_COOKIE = "les_active_sub"
export const LOGGED_OUT_SUB_MARKER = "__logged_out__"

const TWO_PART_TLDS = new Set(["co.th", "ac.th", "or.th", "go.th", "in.th", "co.uk", "com.au"])

/**
 * Compute parent cookie domain for multi-subdomain deployments (e.g. "nb32.lesplatform.com" -> ".lesplatform.com").
 * Returns undefined for localhost, IP addresses, or apex/single-label hosts.
 */
export const getSharedCookieDomain = (host?: string | null): string | undefined => {
  if (!host) return undefined
  const hostWithoutPort = host.split(",")[0].trim().split(":")[0].toLowerCase()
  if (
    !hostWithoutPort ||
    hostWithoutPort === "localhost" ||
    hostWithoutPort.endsWith(".localhost") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostWithoutPort) ||
    hostWithoutPort.includes(":")
  ) {
    return undefined
  }
  const parts = hostWithoutPort.split(".").filter(Boolean)
  if (parts.length < 3) return undefined
  const lastTwo = parts.slice(-2).join(".")
  if (TWO_PART_TLDS.has(lastTwo)) {
    return parts.length >= 4 ? `.${parts.slice(-3).join(".")}` : undefined
  }
  return `.${lastTwo}`
}

export { encryptCookieValue, decryptCookieValue }
