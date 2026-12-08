import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const defaultLocale = (process.env.DEFAULT_LOCALE as "en" | "th") || "th"
  const localeCookie = request.cookies.get("NEXT_LOCALE")?.value
  const locale = localeCookie === "en" || localeCookie === "th" ? localeCookie : defaultLocale
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "")
    .split(",")[0]
    .trim()
  const isLocal = host.includes("localhost") || host.includes("127.0.0.1")
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim()
  const proto =
    forwardedProto ||
    (!isLocal && (process.env.USING_HTTPS === "true" || request.nextUrl.protocol === "https:")
      ? "https"
      : "http")
  const publicOrigin = host ? `${proto}://${host}` : request.url
  const redirectUrl = new URL("/api/auth/login", publicOrigin)
  request.nextUrl.searchParams.forEach((value, key) => {
    redirectUrl.searchParams.set(key, value)
  })
  if (!redirectUrl.searchParams.has("locale")) {
    redirectUrl.searchParams.set("locale", locale)
  }
  return NextResponse.redirect(redirectUrl)
}
