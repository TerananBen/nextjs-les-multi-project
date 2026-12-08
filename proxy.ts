import createMiddleware from "next-intl/middleware"
import { routing } from "./i18n/routing"
import { NextRequest, NextResponse } from "next/server"
import {
  getProjectByDomain,
  getProjectById,
  DEFAULT_PROJECT,
  resolveProjectUuid,
  resolveProjectSlug,
  normalizeHostWithProject,
  isIpAddress,
} from "@/config/projects"
import {
  decodeJwtPayload,
  extractAllProjectIdsFromPayload,
  extractProjectCodeFromPayload,
  extractRolesFromPayload,
  generatePkcePair,
  getAuthCallbackUri,
  getKeycloakLoginUrl,
  isKeycloakConfigured,
  refreshKeycloakToken,
  updateUserActiveProject,
} from "@/lib/keycloak"
import { decryptCookieValue, encryptCookieValue } from "@/lib/cookie-crypto"
import { ACTIVE_SESSION_SUB_COOKIE, LOGGED_OUT_SUB_MARKER } from "@/lib/auth-cookies"

const LINK_PREVIEW_BOT_REGEX =
  /(line-poker|linespider|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|whatsapp|telegrambot|linkedinbot|skypeuripreview|kakaotalk-scrap|microsoftpreview|embedly)/i

const OG_TITLE = "LES Platform"
const OG_DESCRIPTION = "Lighting Management System"
const OG_IMAGE_PATH = "/logo-le.svg"

const escapeHtmlAttr = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")

const createLinkPreviewResponse = (origin: string, pageUrl: string): NextResponse => {
  const safeTitle = escapeHtmlAttr(OG_TITLE)
  const safeDescription = escapeHtmlAttr(OG_DESCRIPTION)
  const safePageUrl = escapeHtmlAttr(pageUrl)
  const safeImageUrl = escapeHtmlAttr(`${origin}${OG_IMAGE_PATH}`)

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${safeTitle}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDescription}" />
  <meta property="og:url" content="${safePageUrl}" />
  <meta property="og:image" content="${safeImageUrl}" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDescription}" />
  <meta name="twitter:image" content="${safeImageUrl}" />
</head>
<body>
  <h1>${safeTitle}</h1>
  <p>${safeDescription}</p>
</body>
</html>`

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  })
}

const createAuthRedirectSplashResponse = (targetUrl: string, locale: string): NextResponse => {
  const safeTargetAttr = escapeHtmlAttr(targetUrl)
  const safeTargetJs = JSON.stringify(targetUrl).replace(/</g, "\\u003c")
  const loadingText = locale === "en" ? "Signing in..." : "กำลังเข้าสู่ระบบ..."

  const html = `<!DOCTYPE html>
<html lang="${escapeHtmlAttr(locale)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtmlAttr(OG_TITLE)}</title>
  <noscript><meta http-equiv="refresh" content="0;url=${safeTargetAttr}" /></noscript>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #09090b; color: #f8fafc; }
      .sub { color: #94a3b8; }
      .ring { border-color: rgba(148, 163, 184, 0.25); border-top-color: #38bdf8; }
    }
    .wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 24px;
      text-align: center;
    }
    .logo {
      width: 56px;
      height: 56px;
      object-fit: contain;
    }
    .row {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .ring {
      width: 18px;
      height: 18px;
      border-radius: 9999px;
      border: 2.5px solid rgba(15, 23, 42, 0.15);
      border-top-color: #0284c7;
      animation: spin 0.75s linear infinite;
    }
    .sub {
      font-size: 14px;
      color: #475569;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="wrap">
    <img class="logo" src="${OG_IMAGE_PATH}" alt="${escapeHtmlAttr(OG_TITLE)}" />
    <div class="row">
      <div class="ring" aria-hidden="true"></div>
      <span class="sub">${escapeHtmlAttr(loadingText)}</span>
    </div>
  </div>
  <script>window.location.replace(${safeTargetJs});</script>
</body>
</html>`

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  })
}

export default async function proxy(request: NextRequest) {
  const defaultLocale = (process.env.DEFAULT_LOCALE as "en" | "th") || "th"
  const getValidLocale = (path: string): string => {
    const firstSegment = path.split("/")[1]?.toLowerCase()
    if (firstSegment && (routing.locales as readonly string[]).includes(firstSegment)) {
      return firstSegment
    }
    return defaultLocale
  }
  const intlMiddleware = createMiddleware({
    ...routing,
    defaultLocale,
    localeDetection: false,
  })

  const { pathname } = request.nextUrl
  if (pathname.startsWith("/api")) {
    return NextResponse.next()
  }

  const rawHost = request.headers.get("host") || ""
  const hostWithoutPort = rawHost.split(":")[0].toLowerCase()

  // ── Project Resolution ──────────────────────────────────
  let projectId: string | undefined

  const rawToken = await decryptCookieValue(request.cookies.get("jwt")?.value)
  const existingCookieProject = request.cookies.get("current_project")?.value

  // 1. Subdomain resolution has TOP PRIORITY (e.g. project-a.localhost or project-a.les.io)
  const isIp = isIpAddress(hostWithoutPort)
  const parts = hostWithoutPort.split(".")
  const isLocalhost = hostWithoutPort.endsWith("localhost") || hostWithoutPort === "127.0.0.1"
  const minParts = isLocalhost ? 1 : 2

  if (!isIp && parts.length > minParts) {
    const candidateSub = parts[0]
    if (candidateSub && candidateSub !== "www") {
      projectId = candidateSub
    }
  }

  // 2. Custom domain resolution (skip localhost so cookie persistence works in dev)
  if (!projectId && hostWithoutPort !== "localhost" && hostWithoutPort !== "127.0.0.1") {
    const projectByDomain = getProjectByDomain(hostWithoutPort)
    if (projectByDomain) {
      projectId = projectByDomain.code || projectByDomain.id
    }
  }

  // 3. User project selection (Cookie persistence) & Token-based resolution
  if (!projectId) {
    let tokenProjectCode: string | undefined
    let allowedProjects: string[] = []
    let isSuperAdmin = false

    if (rawToken) {
      const payload = decodeJwtPayload(rawToken)
      tokenProjectCode = extractProjectCodeFromPayload(payload)
      allowedProjects = extractAllProjectIdsFromPayload(payload)
      const roles = extractRolesFromPayload(payload)
      isSuperAdmin = roles.some((r) => {
        const lower = r.toLowerCase()
        return (
          lower.includes("superadmin") ||
          lower.includes("super_admin") ||
          lower.includes("super-admin")
        )
      })
    }

    // A. Priority to user's selected project from cookie if valid and permitted
    if (existingCookieProject) {
      const isCookieAllowed =
        !rawToken ||
        isSuperAdmin ||
        allowedProjects.length === 0 ||
        allowedProjects.some((p) => {
          const cleanP = p.toLowerCase()
          const cleanC = existingCookieProject.toLowerCase()
          return cleanP === cleanC || resolveProjectUuid(cleanP) === resolveProjectUuid(cleanC)
        }) ||
        (tokenProjectCode
          ? tokenProjectCode.toLowerCase() === existingCookieProject.toLowerCase()
          : false)

      if (isCookieAllowed && getProjectById(existingCookieProject)) {
        projectId = existingCookieProject
      }
    }

    // B. Token-based fallback if no cookie or cookie not allowed
    if (!projectId) {
      if (tokenProjectCode) {
        projectId = tokenProjectCode
      } else if (allowedProjects.length > 0) {
        projectId = allowedProjects[0]
      }
    }
  }

  // 4. Default fallback
  if (!projectId) {
    projectId = DEFAULT_PROJECT || "nb32-nbiot"
  }

  // Determine if cookie needs to be set/updated
  const shouldSetCookie = !existingCookieProject || existingCookieProject !== projectId

  // ── Helper: set project cookie on response ──────────────
  const applyProjectCookie = (response: NextResponse) => {
    if (shouldSetCookie) {
      response.cookies.set("current_project", projectId!, {
        path: "/",
        httpOnly: false,
        sameSite: "lax",
      })
    }
    // Actively delete legacy current_tenant cookie if present
    if (request.cookies.has("current_tenant")) {
      response.cookies.delete("current_tenant")
    }
    return response
  }

  // In local development, if accessing via bare localhost / 127.0.0.1, redirect to the tenant subdomain
  if (isLocalhost && (hostWithoutPort === "localhost" || hostWithoutPort === "127.0.0.1")) {
    const targetSlug = resolveProjectSlug(projectId) || DEFAULT_PROJECT || "nb32-nbiot"
    const targetHost = normalizeHostWithProject(rawHost, targetSlug)
    const redirectUrl = new URL(
      request.nextUrl.pathname + request.nextUrl.search,
      `http://${targetHost}`
    )
    return applyProjectCookie(NextResponse.redirect(redirectUrl))
  }

  // Helper for login redirect (directly to Keycloak SSO login endpoint in 1 hop)
  const makeLoginRedirect = () => {
    const locale = getValidLocale(pathname)
    const targetSlug = resolveProjectSlug(projectId) || DEFAULT_PROJECT || "nb32-nbiot"
    const publicHost = (request.headers.get("x-forwarded-host") || rawHost).split(",")[0].trim()
    const targetHost = normalizeHostWithProject(publicHost || rawHost, targetSlug)
    const isSameHost =
      !targetHost || !publicHost || targetHost.toLowerCase() === publicHost.toLowerCase()

    if (isSameHost && isKeycloakConfigured()) {
      let projectClientId: string | undefined
      if (!isIp && parts.length > minParts && parts[0] && parts[0] !== "www") {
        projectClientId = parts[0]
      } else if (existingCookieProject) {
        projectClientId = existingCookieProject
      }
      if (!projectClientId) {
        projectClientId =
          projectId || process.env.KEYCLOAK_CLIENT_ID || DEFAULT_PROJECT || "nb32-nbiot"
      }

      const returnUrl =
        pathname && !pathname.includes("/login") ? pathname : `/${locale}/dashboard/group`
      const state = JSON.stringify({
        locale,
        returnUrl,
        clientId: projectClientId || undefined,
      })

      const { codeVerifier, codeChallenge } = generatePkcePair()
      const redirectUri = getAuthCallbackUri(request)
      const keycloakAuthUrl = getKeycloakLoginUrl(
        redirectUri,
        state,
        locale,
        projectClientId || undefined,
        codeChallenge
      )

      if (keycloakAuthUrl) {
        const accept = request.headers.get("accept") || ""
        const isDocumentNavigation =
          request.method === "GET" &&
          accept.includes("text/html") &&
          !request.headers.has("rsc") &&
          !request.headers.has("next-router-prefetch") &&
          !request.headers.has("next-action")

        const response = isDocumentNavigation
          ? createAuthRedirectSplashResponse(keycloakAuthUrl, locale)
          : NextResponse.redirect(keycloakAuthUrl)

        const isSecure =
          !isLocalhost &&
          (request.nextUrl.protocol === "https:" ||
            request.headers.get("x-forwarded-proto") === "https" ||
            process.env.USING_HTTPS === "true")

        response.cookies.set("pkce_verifier", codeVerifier, {
          httpOnly: true,
          secure: isSecure,
          sameSite: "lax",
          path: "/",
          maxAge: 3600,
        })
        response.cookies.delete("jwt")
        response.cookies.delete("refresh_token")
        response.cookies.delete("id_token")
        response.cookies.delete("menuRole")
        return applyProjectCookie(response)
      }
    }

    const proto = isLocalhost ? "http" : process.env.USING_HTTPS === "true" ? "https" : "http"
    const loginUrl = new URL("/api/auth/login", `${proto}://${targetHost}`)
    loginUrl.searchParams.set("locale", locale)
    if (pathname && !pathname.includes("/login")) {
      loginUrl.searchParams.set("returnUrl", pathname)
    }
    return applyProjectCookie(NextResponse.redirect(loginUrl))
  }

  // ── Public pages check (Unauthorized & Status) ──
  const isLoginPage = pathname === "/login" || pathname.endsWith("/login")
  const isUnauthorizedPage = pathname.includes("/unauthorized")
  const isStatusPage = pathname === "/status" || pathname.endsWith("/status")

  if (isUnauthorizedPage || isStatusPage) {
    return applyProjectCookie(intlMiddleware(request))
  }

  // Return Open Graph metadata HTML directly to social/chat link preview bots (e.g. LINE, Facebook)
  // so they don't get redirected to Keycloak login page. Real in-app browsers are NOT matched.
  const userAgent = request.headers.get("user-agent") || ""
  if (
    !rawToken &&
    (request.method === "GET" || request.method === "HEAD") &&
    LINK_PREVIEW_BOT_REGEX.test(userAgent)
  ) {
    const publicHost = (request.headers.get("x-forwarded-host") || rawHost).split(",")[0].trim()
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim()
    const proto =
      forwardedProto || (isLocalhost ? "http" : process.env.USING_HTTPS === "true" ? "https" : "http")
    const origin = `${proto}://${publicHost}`
    const pageUrl = `${origin}${request.nextUrl.pathname}${request.nextUrl.search}`
    return createLinkPreviewResponse(origin, pageUrl)
  }

  const activeSessionSub = request.cookies.get(ACTIVE_SESSION_SUB_COOKIE)?.value

  if (isLoginPage) {
    const existingToken = rawToken
    if (existingToken) {
      const payload = decodeJwtPayload(existingToken)
      const isSubMismatch = Boolean(
        activeSessionSub && payload?.sub && activeSessionSub !== payload.sub
      )
      const isValid = !isSubMismatch && (payload?.exp ? payload.exp * 1000 > Date.now() : true)
      if (isValid) {
        let hostSub: string | undefined
        if (!isIp && parts.length > minParts && parts[0] && parts[0] !== "www") {
          hostSub = parts[0].toLowerCase()
        }
        const tokenProjectCode = extractProjectCodeFromPayload(payload)?.toLowerCase()
        const roles = extractRolesFromPayload(payload)
        const isSuperAdmin = roles.some((r) => {
          const lower = r.toLowerCase()
          return (
            lower.includes("superadmin") ||
            lower.includes("super_admin") ||
            lower.includes("super-admin")
          )
        })
        const allowedProjects = extractAllProjectIdsFromPayload(payload).map((p) => p.toLowerCase())
        const hostProjUuid = hostSub ? resolveProjectUuid(hostSub).toLowerCase() : undefined

        const isUnauthorized =
          hostSub &&
          !isSuperAdmin &&
          allowedProjects.length > 0 &&
          !allowedProjects.includes(hostSub) &&
          (hostProjUuid ? !allowedProjects.includes(hostProjUuid) : true) &&
          tokenProjectCode !== hostSub

        if (!isUnauthorized) {
          const locale = getValidLocale(pathname)
          const targetSlug =
            tokenProjectCode || resolveProjectSlug(projectId) || DEFAULT_PROJECT || "nb32-nbiot"
          const targetHost = normalizeHostWithProject(rawHost, targetSlug)
          const proto = isLocalhost ? "http" : process.env.USING_HTTPS === "true" ? "https" : "http"
          const groupUrl = new URL(`/${locale}/dashboard/group`, `${proto}://${targetHost}`)
          return applyProjectCookie(NextResponse.redirect(groupUrl))
        }
      }
    }
    return makeLoginRedirect()
  }

  // ── JWT Auth check ─────────────────────────────────────
  let token = rawToken
  const refreshToken = await decryptCookieValue(request.cookies.get("refresh_token")?.value)
  const apiUrl = process.env.API_URL
  type EncryptedTokenBundle = { access_token: string; refresh_token?: string; id_token?: string }
  let refreshedTokens: EncryptedTokenBundle | null = null

  const storeRefreshedRequestTokens = async (newTokens: {
    access_token: string
    refresh_token?: string
    id_token?: string
  }): Promise<EncryptedTokenBundle> => {
    const encryptedAccess = await encryptCookieValue(newTokens.access_token)
    const encryptedRefresh = newTokens.refresh_token
      ? await encryptCookieValue(newTokens.refresh_token)
      : undefined
    const encryptedId = newTokens.id_token
      ? await encryptCookieValue(newTokens.id_token)
      : undefined

    request.cookies.set("jwt", encryptedAccess)
    if (encryptedRefresh) {
      request.cookies.set("refresh_token", encryptedRefresh)
    }
    if (encryptedId) {
      request.cookies.set("id_token", encryptedId)
    }

    return {
      access_token: encryptedAccess,
      refresh_token: encryptedRefresh,
      id_token: encryptedId,
    }
  }

  // If access token is missing but refresh token exists, attempt immediate refresh
  if (!token && refreshToken && activeSessionSub !== LOGGED_OUT_SUB_MARKER) {
    const refreshPayload = decodeJwtPayload<{ sub?: string }>(refreshToken)
    const isRefreshSubMismatch = Boolean(
      activeSessionSub && refreshPayload?.sub && activeSessionSub !== refreshPayload.sub
    )
    if (!isRefreshSubMismatch) {
      const newTokens = await refreshKeycloakToken(refreshToken)
      if (newTokens) {
        token = newTokens.access_token
        refreshedTokens = await storeRefreshedRequestTokens(newTokens)
      }
    }
  }

  if (!token) {
    return makeLoginRedirect()
  }

  // Check if token is Keycloak JWT
  const payload = decodeJwtPayload(token)
  if (payload?.sub) {
    // Reject stale host-only subdomain cookies when another user logged in or logged out on a sibling subdomain
    if (activeSessionSub && activeSessionSub !== payload.sub) {
      const redirectResponse = makeLoginRedirect()
      redirectResponse.cookies.delete("jwt")
      redirectResponse.cookies.delete("refresh_token")
      redirectResponse.cookies.delete("id_token")
      redirectResponse.cookies.delete("menuRole")
      return redirectResponse
    }

    let hostSub: string | undefined
    if (!isIp && parts.length > minParts && parts[0] && parts[0] !== "www") {
      hostSub = parts[0].toLowerCase()
    }
    const tokenProjectCode = extractProjectCodeFromPayload(payload)?.toLowerCase()
    const roles = extractRolesFromPayload(payload)
    const isSuperAdmin = roles.some((r) => {
      const lower = r.toLowerCase()
      return (
        lower.includes("superadmin") ||
        lower.includes("super_admin") ||
        lower.includes("super-admin")
      )
    })
    const allowedProjects = extractAllProjectIdsFromPayload(payload).map((p) => p.toLowerCase())
    const hostProjUuid = hostSub ? resolveProjectUuid(hostSub).toLowerCase() : undefined

    const isUnauthorized =
      hostSub &&
      !isSuperAdmin &&
      allowedProjects.length > 0 &&
      !allowedProjects.includes(hostSub) &&
      (hostProjUuid ? !allowedProjects.includes(hostProjUuid) : true) &&
      tokenProjectCode !== hostSub

    if (isUnauthorized) {
      const locale = getValidLocale(pathname)
      const targetSlug = hostSub || resolveProjectSlug(projectId) || DEFAULT_PROJECT || "nb32-nbiot"
      const targetHost = normalizeHostWithProject(rawHost, targetSlug)
      const proto = isLocalhost ? "http" : process.env.USING_HTTPS === "true" ? "https" : "http"
      const unauthUrl = new URL(`/${locale}/unauthorized`, `${proto}://${targetHost}`)
      const redirectResponse = NextResponse.redirect(unauthUrl)
      redirectResponse.cookies.delete("jwt")
      redirectResponse.cookies.delete("refresh_token")
      redirectResponse.cookies.delete("id_token")
      redirectResponse.cookies.delete("current_project")
      redirectResponse.cookies.delete("menuRole")
      return redirectResponse
    }

    // 1. Expiration & Tenant Sync check (refresh if expired, expiring soon, or project mismatch)
    const isExpiringSoon = payload.exp ? payload.exp * 1000 < Date.now() + 60000 : false
    const normalizedTargetSlug = (resolveProjectSlug(projectId) || projectId || "")
      .toLowerCase()
      .replace(/_/g, "-")
    const normalizedTokenSlug = (
      tokenProjectCode ? resolveProjectSlug(tokenProjectCode) || tokenProjectCode : ""
    )
      .toLowerCase()
      .replace(/_/g, "-")
    const isProjectMismatch = Boolean(
      normalizedTargetSlug &&
      normalizedTokenSlug &&
      normalizedTargetSlug !== normalizedTokenSlug &&
      (isSuperAdmin ||
        allowedProjects.includes(projectId.toLowerCase()) ||
        allowedProjects.includes(normalizedTargetSlug))
    )

    if ((isExpiringSoon || isProjectMismatch) && refreshToken && !refreshedTokens) {
      let currentRefreshToken = refreshToken
      if (isProjectMismatch && payload.sub) {
        let activeAccessToken = token
        const isAlreadyExpired = payload.exp ? payload.exp * 1000 <= Date.now() : false
        if (isAlreadyExpired) {
          const preRefreshed = await refreshKeycloakToken(
            currentRefreshToken,
            payload.azp as string
          )
          if (preRefreshed?.access_token) {
            activeAccessToken = preRefreshed.access_token
            if (preRefreshed.refresh_token) {
              currentRefreshToken = preRefreshed.refresh_token
            }
          }
        }
        await updateUserActiveProject(payload.sub, normalizedTargetSlug, activeAccessToken)
      }
      const newTokens = await refreshKeycloakToken(currentRefreshToken, payload.azp as string)
      if (newTokens) {
        token = newTokens.access_token
        refreshedTokens = await storeRefreshedRequestTokens(newTokens)
      } else if (payload.exp && payload.exp * 1000 < Date.now()) {
        const redirectResponse = makeLoginRedirect()
        redirectResponse.cookies.delete("jwt")
        redirectResponse.cookies.delete("refresh_token")
        redirectResponse.cookies.delete("menuRole")
        return redirectResponse
      }
    } else if (payload.exp && payload.exp * 1000 < Date.now() && !refreshedTokens) {
      const redirectResponse = makeLoginRedirect()
      redirectResponse.cookies.delete("jwt")
      redirectResponse.cookies.delete("refresh_token")
      redirectResponse.cookies.delete("menuRole")
      return redirectResponse
    }
  } else if (apiUrl) {
    try {
      const response = await fetch(`${apiUrl}/StreetLight/checkLogin`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.status === 401 || !response.ok) {
        const redirectResponse = makeLoginRedirect()
        redirectResponse.cookies.delete("jwt")
        redirectResponse.cookies.delete("menuRole")
        return redirectResponse
      }
    } catch (error) {
      console.error("Middleware auth check failed:", error)
      return makeLoginRedirect()
    }
  }

  // ── i18n middleware + project cookie + refreshed tokens ──
  const response = applyProjectCookie(intlMiddleware(request))
  if (refreshedTokens) {
    const isHttps = process.env.USING_HTTPS === "true" && !isLocalhost && !isIp
    const isRememberMe = request.cookies.has("remember_me")
    const refreshCookieOptions = {
      path: "/",
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax" as const,
      ...(isRememberMe ? { maxAge: 30 * 24 * 60 * 60 } : {}),
    }
    response.cookies.set("jwt", refreshedTokens.access_token, refreshCookieOptions)
    if (refreshedTokens.refresh_token) {
      response.cookies.set("refresh_token", refreshedTokens.refresh_token, refreshCookieOptions)
    }
    if (refreshedTokens.id_token) {
      response.cookies.set("id_token", refreshedTokens.id_token, refreshCookieOptions)
    }
  }
  return response
}

export const config = {
  // Match all request paths except for:
  // - API routes (/api/*)
  // - Next.js internals (/_next/*)
  // - Vercel internals (/_vercel/*)
  // - Static files containing dots (e.g. favicon.ico, images, svg, css, js)
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
}
