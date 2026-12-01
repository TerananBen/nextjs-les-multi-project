import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const defaultLocale = (process.env.DEFAULT_LOCALE as "en" | "th") || "th"
  const localeCookie = request.cookies.get("NEXT_LOCALE")?.value
  const locale = localeCookie === "en" || localeCookie === "th" ? localeCookie : defaultLocale
  const redirectUrl = new URL("/api/auth/login", request.url)
  request.nextUrl.searchParams.forEach((value, key) => {
    redirectUrl.searchParams.set(key, value)
  })
  if (!redirectUrl.searchParams.has("locale")) {
    redirectUrl.searchParams.set("locale", locale)
  }
  return NextResponse.redirect(redirectUrl)
}
