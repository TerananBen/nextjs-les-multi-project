import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { decodeJwtPayload, refreshKeycloakToken } from "@/lib/keycloak"
import { encryptCookieValue, getAuthToken, getRefreshToken } from "@/lib/auth-cookies"

const REFRESH_THRESHOLD_MS = 120_000

export async function POST(request: NextRequest) {
  const cookieStore = await cookies()
  const refreshToken = await getRefreshToken(cookieStore)
  const token = await getAuthToken(cookieStore)

  if (!refreshToken) {
    return NextResponse.json(
      { success: false, refreshed: false },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    )
  }

  let activeClientId: string | undefined
  if (token) {
    const payload = decodeJwtPayload(token)
    if (payload?.azp) {
      activeClientId = String(payload.azp)
    }
    if (payload?.exp && payload.exp * 1000 > Date.now() + REFRESH_THRESHOLD_MS) {
      return NextResponse.json(
        { success: true, refreshed: false },
        { headers: { "Cache-Control": "no-store" } }
      )
    }
  }

  if (!activeClientId) {
    const cookieProject = cookieStore.get("current_project")?.value
    if (cookieProject) {
      activeClientId = cookieProject
    }
  }

  const newTokens = await refreshKeycloakToken(refreshToken, activeClientId)
  if (!newTokens) {
    return NextResponse.json(
      { success: false, refreshed: false },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    )
  }

  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "")
    .split(",")[0]
    .trim()
  const isLocal = host.includes("localhost") || host.includes("127.0.0.1")
  const usingHttps =
    !isLocal && (process.env.USING_HTTPS === "true" || request.nextUrl.protocol === "https:")

  const isRememberMe =
    cookieStore.get("remember_me")?.value === "1" ||
    Boolean(newTokens.refresh_expires_in && newTokens.refresh_expires_in > 86400)
  const sessionMaxAge = isRememberMe ? newTokens.refresh_expires_in || 60 * 60 * 24 * 30 : undefined

  const baseCookieOptions = {
    httpOnly: true,
    secure: usingHttps,
    sameSite: "lax" as const,
    path: "/",
    ...(sessionMaxAge ? { maxAge: sessionMaxAge } : {}),
  }

  const response = NextResponse.json(
    { success: true, refreshed: true },
    { headers: { "Cache-Control": "no-store" } }
  )

  response.cookies.set("jwt", await encryptCookieValue(newTokens.access_token), baseCookieOptions)

  if (newTokens.refresh_token) {
    response.cookies.set(
      "refresh_token",
      await encryptCookieValue(newTokens.refresh_token),
      baseCookieOptions
    )
  }

  if (newTokens.id_token) {
    response.cookies.set(
      "id_token",
      await encryptCookieValue(newTokens.id_token),
      baseCookieOptions
    )
  }

  return response
}
