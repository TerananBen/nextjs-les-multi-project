"use server"

import { revalidatePath } from "next/cache"
import { invalidateAuthorizedMenuCache } from "@/app/actions/auth"
import { fetchNestJs, fetchNestJsDetailed } from "@/lib/nestjs"
import { getActiveProjectCode } from "@/lib/project"
import { getAuthToken } from "@/lib/auth-cookies"
import { DEFAULT_SYSTEM_MENUS } from "@/config/menus"
import type { ApiMenuSetting, SaveApiSettingResponse } from "@/types/api-settings"

const API_VERSION_CACHE_TTL_MS = 60_000
const apiVersionCache = new Map<string, { data: ApiMenuSetting[]; expiresAt: number }>()
const inFlightApiVersionRequests = new Map<string, Promise<ApiMenuSetting[]>>()

const buildDefaultApiMenus = (): ApiMenuSetting[] =>
  DEFAULT_SYSTEM_MENUS.map((item) => ({
    menu_id: item.menu_id,
    menu_name: item.menu_name,
    api_version: item.api_version ?? 1,
    is_configured: false,
  }))

const extractApiMenuList = (raw: unknown): ApiMenuSetting[] | null => {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw as ApiMenuSetting[]
  }
  if (raw && typeof raw === "object" && "dataReturn" in raw) {
    const dataReturn = (raw as { dataReturn?: unknown }).dataReturn
    if (Array.isArray(dataReturn) && dataReturn.length > 0) {
      return dataReturn as ApiMenuSetting[]
    }
  }
  return null
}

const invalidateApiVersionCache = (projectKey?: string): void => {
  if (projectKey) {
    const cleanKey = projectKey.trim().toLowerCase()
    apiVersionCache.delete(cleanKey)
    inFlightApiVersionRequests.delete(cleanKey)
    return
  }
  apiVersionCache.clear()
  inFlightApiVersionRequests.clear()
}

export async function getApiMenuSettingsAction(projectId?: string): Promise<ApiMenuSetting[]> {
  const token = await getAuthToken()
  const activeProject =
    projectId && projectId.trim() ? projectId.trim() : await getActiveProjectCode()
  const cacheKey = activeProject.trim().toLowerCase()

  if (token) {
    const cached = apiVersionCache.get(cacheKey)
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data
    }

    const existingInFlight = inFlightApiVersionRequests.get(cacheKey)
    if (existingInFlight) {
      return existingInFlight
    }

    const pending = (async (): Promise<ApiMenuSetting[]> => {
      try {
        const res = await fetchNestJs<ApiMenuSetting[] | { dataReturn: ApiMenuSetting[] }>(
          `/api/settings/api-version?project_id=${encodeURIComponent(activeProject)}`,
          {
            headers: {
              "X-Project-Name": activeProject,
            },
          }
        )
        const resolved = extractApiMenuList(res)
        if (resolved) {
          apiVersionCache.set(cacheKey, {
            data: resolved,
            expiresAt: Date.now() + API_VERSION_CACHE_TTL_MS,
          })
          return resolved
        }
      } catch (error) {
        console.warn("[API Settings] Backend API lookup failed, using default settings:", error)
      }

      return buildDefaultApiMenus()
    })().finally(() => {
      if (inFlightApiVersionRequests.get(cacheKey) === pending) {
        inFlightApiVersionRequests.delete(cacheKey)
      }
    })

    inFlightApiVersionRequests.set(cacheKey, pending)
    return pending
  }

  return buildDefaultApiMenus()
}

export async function getApiMenuSettingsDetailedAction(projectId?: string): Promise<{
  success: boolean
  data: ApiMenuSetting[]
  isConfigured: boolean
  message?: string
}> {
  const token = await getAuthToken()
  const activeProject =
    projectId && projectId.trim() ? projectId.trim() : await getActiveProjectCode()
  const cacheKey = activeProject.trim().toLowerCase()

  if (!token) {
    return {
      success: false,
      data: [],
      isConfigured: false,
      message: "Unauthorized",
    }
  }

  const cached = apiVersionCache.get(cacheKey)
  if (cached && Date.now() < cached.expiresAt) {
    return {
      success: true,
      data: cached.data,
      isConfigured: cached.data[0]?.is_configured ?? true,
    }
  }

  try {
    const res = await fetchNestJsDetailed<ApiMenuSetting[] | { dataReturn: ApiMenuSetting[] }>(
      `/api/settings/api-version?project_id=${encodeURIComponent(activeProject)}`,
      {
        headers: {
          "X-Project-Name": activeProject,
        },
      }
    )

    if (!res.ok) {
      return {
        success: false,
        data: [],
        isConfigured: false,
        message: res.message || `HTTP ${res.status}`,
      }
    }

    const resolved = extractApiMenuList(res.data)
    if (resolved) {
      apiVersionCache.set(cacheKey, {
        data: resolved,
        expiresAt: Date.now() + API_VERSION_CACHE_TTL_MS,
      })
      return {
        success: true,
        data: resolved,
        isConfigured: resolved[0]?.is_configured ?? true,
      }
    }

    return {
      success: true,
      data: buildDefaultApiMenus(),
      isConfigured: false,
    }
  } catch (error) {
    console.error("[API Settings] Detailed lookup failed:", error)
    return {
      success: false,
      data: [],
      isConfigured: false,
    }
  }
}

export async function saveApiMenuSettingAction(
  menuId: string,
  apiVersion: number,
  projectId?: string
): Promise<SaveApiSettingResponse> {
  const token = await getAuthToken()
  const activeProject =
    projectId && projectId.trim() ? projectId.trim() : await getActiveProjectCode()

  if (!token) {
    return { result: false, message: "Unauthorized" }
  }

  try {
    const res = await fetchNestJs<{ result?: boolean; success?: boolean }>(
      "/api/settings/api-version",
      {
        method: "POST",
        headers: {
          "X-Project-Name": activeProject,
        },
        body: JSON.stringify({
          menu_id: menuId,
          api_version: apiVersion,
          project_id: activeProject,
        }),
      }
    )
    if (res) {
      const isSuccess = Boolean(res.result || res.success)
      if (isSuccess) {
        invalidateApiVersionCache(activeProject)
        await invalidateAuthorizedMenuCache()
      }
      try {
        revalidatePath("/setting-system/menu-superadmin")
      } catch {}
      return { result: isSuccess }
    }
  } catch (error) {
    console.error("[API Settings] Backend API save failed:", error)
    return { result: false, message: "Backend error" }
  }

  return { result: false, message: "Backend save failed" }
}

export async function saveAllApiMenuSettingsAction(
  items: { menu_id: string; api_version: number }[],
  projectId?: string
): Promise<SaveApiSettingResponse> {
  const token = await getAuthToken()
  const activeProject =
    projectId && projectId.trim() ? projectId.trim() : await getActiveProjectCode()

  if (!token) {
    return { result: false, message: "Unauthorized" }
  }

  const sanitizedItems = items.map((item) => ({
    menu_id: item.menu_id,
    api_version: Math.max(1, Math.floor(Number(item.api_version) || 1)),
  }))

  if (sanitizedItems.length === 0) {
    return { result: false, message: "No settings provided" }
  }

  try {
    const res = await fetchNestJs<{ result?: boolean; success?: boolean }>(
      "/api/settings/api-version",
      {
        method: "POST",
        headers: {
          "X-Project-Name": activeProject,
        },
        body: JSON.stringify({
          settings: sanitizedItems,
          project_id: activeProject,
        }),
      }
    )
    if (res && Boolean(res.result || res.success)) {
      invalidateApiVersionCache(activeProject)
      await invalidateAuthorizedMenuCache()
      try {
        revalidatePath("/setting-system/menu-superadmin")
      } catch {}
      return { result: true }
    }

    // Fallback to individual calls
    const results = await Promise.all(
      sanitizedItems.map((i) =>
        fetchNestJs<{ result?: boolean; success?: boolean }>("/api/settings/api-version", {
          method: "POST",
          headers: {
            "X-Project-Name": activeProject,
          },
          body: JSON.stringify({
            menu_id: i.menu_id,
            api_version: i.api_version,
            project_id: activeProject,
          }),
        })
      )
    )
    const allOk = results.length > 0 && results.every((r) => Boolean(r && (r.result || r.success)))
    if (allOk) {
      invalidateApiVersionCache(activeProject)
      await invalidateAuthorizedMenuCache()
    }
    try {
      revalidatePath("/", "layout")
    } catch {}
    return { result: allOk }
  } catch (error) {
    console.error("[API Settings] Backend API batch save failed:", error)
    return { result: false, message: "Backend batch save failed" }
  }
}

export async function getStreetLightApiVersion(): Promise<number> {
  try {
    const settings = await getApiMenuSettingsAction()
    const match = settings.find(
      (s) =>
        s.menu_name === "control_streetlight" ||
        s.menu_name === "street-light" ||
        s.menu_name === "street_light" ||
        s.menu_id === "3"
    )
    if (match && typeof match.api_version === "number") {
      return match.api_version
    }
  } catch {
    // Fallback to default version 1
  }
  return 1
}

export async function getGroupConfigApiVersion(): Promise<number> {
  try {
    const settings = await getApiMenuSettingsAction()
    const match = settings.find(
      (s) =>
        s.menu_name === "control_group" ||
        s.menu_name === "group-config" ||
        s.menu_name === "group_config" ||
        s.menu_name === "group" ||
        s.menu_name === "V_GroupConfig" ||
        s.menu_id === "4"
    )
    if (match && typeof match.api_version === "number") {
      return match.api_version
    }
  } catch {
    // Fallback to default version 1
  }
  return 1
}

export async function getDashboardApiVersion(): Promise<number> {
  try {
    const settings = await getApiMenuSettingsAction()
    const match = settings.find(
      (s) =>
        s.menu_name === "dashboard_group" ||
        s.menu_name === "dashboard_overview" ||
        s.menu_name === "dashboard" ||
        s.menu_id === "1" ||
        s.menu_id === "2"
    )
    if (match && typeof match.api_version === "number") {
      return match.api_version
    }
  } catch {
    // Fallback to default version 1
  }
  return 1
}

export async function getMapApiVersion(): Promise<number> {
  try {
    const settings = await getApiMenuSettingsAction()
    const match = settings.find(
      (s) =>
        s.menu_name === "map_global" ||
        s.menu_name === "map_disconnect" ||
        s.menu_name === "map" ||
        s.menu_id === "7" ||
        s.menu_id === "6"
    )
    if (match && typeof match.api_version === "number") {
      return match.api_version
    }
  } catch {
    // Fallback to default version 1
  }
  return 1
}
