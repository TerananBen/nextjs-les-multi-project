"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { invalidateAuthorizedMenuCache } from "@/app/actions/auth"
import {
  GetMenuResponse,
  KeycloakRoleItem,
  MenuData,
  SettingMenuResponse,
} from "@/types/menu-settings"
import { fetchNestJs, fetchNestJsDetailed } from "@/lib/nestjs"
import { getAuthToken } from "@/lib/auth-cookies"
import { getActiveProjectCode } from "@/lib/project"
import { canEditTargetRole, isSuperAdminRole } from "@/lib/role-hierarchy"
import { getCurrentUser } from "@/app/actions/auth"
import { decodeJwtPayload, isKeycloakConfigured } from "@/lib/keycloak"
import { DEFAULT_PROJECT } from "@/config/projects"
import { DEFAULT_SYSTEM_MENUS } from "@/config/menus"

const isKeycloakSession = (token?: string): boolean => {
  if (!token) return false
  const payload = decodeJwtPayload(token)
  return Boolean(payload?.sub) || isKeycloakConfigured()
}

interface NestMatrixMenu {
  menu_id: string
  menu_name: string
  readable?: string
  writable?: string
  control?: string
}

interface NestMatrixResponse {
  role_id?: string
  project_id?: string
  menus?: NestMatrixMenu[]
}

const API_URL = process.env.API_URL
const ROLES_CACHE_TTL_MS = 60_000
const rolesCache = new Map<string, { data: KeycloakRoleItem[]; expiresAt: number }>()
const inFlightRoles = new Map<string, Promise<KeycloakRoleItem[]>>()

const inMemoryMenuPermissions = new Map<
  string,
  { readable: string; writable: string; control: string }
>()

const DEFAULT_MENU_LIST: Omit<MenuData, "role_id" | "project_id">[] = DEFAULT_SYSTEM_MENUS.map(
  (item) => ({
    menu_id: item.menu_id,
    menu_name: item.menu_name,
    role_menu_id: null,
    readable: item.readable ?? "1",
    writable: item.writable ?? "1",
    control: item.control ?? "1",
  })
)

export async function getKeycloakRolesAction(
  projectCodeOverride?: string
): Promise<KeycloakRoleItem[]> {
  const targetProject = (projectCodeOverride || (await getActiveProjectCode()) || "").trim()
  const cacheKey = `project::${targetProject.toLowerCase()}`

  const cached = rolesCache.get(cacheKey)
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data
  }

  const existingInFlight = inFlightRoles.get(cacheKey)
  if (existingInFlight) {
    return existingInFlight
  }

  const pending = (async (): Promise<KeycloakRoleItem[]> => {
    try {
      const query = targetProject ? `?project_id=${encodeURIComponent(targetProject)}` : ""
      const headers: Record<string, string> = {}
      if (targetProject) {
        headers["X-Project-Name"] = targetProject
      }
      const roles = await fetchNestJs<KeycloakRoleItem[]>(`/api/permissions/roles${query}`, {
        headers,
        skipProject: !targetProject,
      })
      if (roles && Array.isArray(roles) && roles.length > 0) {
        rolesCache.set(cacheKey, {
          data: roles,
          expiresAt: Date.now() + ROLES_CACHE_TTL_MS,
        })
        return roles
      }
    } catch (error) {
      console.error("Error fetching Keycloak roles:", error)
    }

    return []
  })().finally(() => {
    if (inFlightRoles.get(cacheKey) === pending) {
      inFlightRoles.delete(cacheKey)
    }
  })

  inFlightRoles.set(cacheKey, pending)
  return pending
}

export async function getRealmRolesAction(): Promise<KeycloakRoleItem[]> {
  const cacheKey = "realm::default"

  const cached = rolesCache.get(cacheKey)
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data
  }

  const existingInFlight = inFlightRoles.get(cacheKey)
  if (existingInFlight) {
    return existingInFlight
  }

  const pending = (async (): Promise<KeycloakRoleItem[]> => {
    try {
      const roles = await fetchNestJs<KeycloakRoleItem[]>("/api/permissions/roles", {
        headers: { "X-Project-Name": "default" },
      })
      if (roles && Array.isArray(roles) && roles.length > 0) {
        rolesCache.set(cacheKey, {
          data: roles,
          expiresAt: Date.now() + ROLES_CACHE_TTL_MS,
        })
        return roles
      }
    } catch (error) {
      console.error("Error fetching Keycloak realm roles:", error)
    }

    return []
  })().finally(() => {
    if (inFlightRoles.get(cacheKey) === pending) {
      inFlightRoles.delete(cacheKey)
    }
  })

  inFlightRoles.set(cacheKey, pending)
  return pending
}

export async function getDataMenuDetailedAction(roleId: string): Promise<{
  success: boolean
  data: MenuData[]
  message?: string
}> {
  const cookieStore = await cookies()
  const token = await getAuthToken(cookieStore)
  const targetRoleId = roleId
  const activeProjectId = (await getActiveProjectCode()) || DEFAULT_PROJECT

  let menuList: MenuData[] = []

  // 1. Fetch from Backend Service if Keycloak JWT is present
  if (token) {
    try {
      const nestRes = await fetchNestJsDetailed<NestMatrixResponse | MenuData[] | GetMenuResponse>(
        `/api/permissions/matrix/${encodeURIComponent(targetRoleId)}`,
        {
          headers: activeProjectId ? { "X-Project-Name": activeProjectId } : undefined,
        }
      )

      if (!nestRes.ok) {
        return {
          success: false,
          data: [],
          message: nestRes.message || `HTTP ${nestRes.status}`,
        }
      }

      const nestData = nestRes.data
      if (nestData) {
        if (Array.isArray(nestData)) {
          menuList = nestData
        } else if ("menus" in nestData && Array.isArray(nestData.menus)) {
          menuList = nestData.menus.map((m) => ({
            menu_id: String(m.menu_id),
            menu_name: m.menu_name,
            role_menu_id: null,
            role_id: roleId,
            readable: String(m.readable ?? "0"),
            writable: String(m.writable ?? "0"),
            control: String(m.control ?? "0"),
            project_id: "",
          }))
        } else if ("dataReturn" in nestData && Array.isArray(nestData.dataReturn)) {
          menuList = nestData.dataReturn
        }
      }
    } catch (error) {
      console.error("Error fetching menu matrix from Backend:", error)
      return { success: false, data: [] }
    }
  } else {
    return { success: false, data: [], message: "Unauthorized" }
  }

  // 2. Fallback to default list only when Backend responded OK with an empty list (new/unconfigured role)
  if (menuList.length === 0) {
    menuList = DEFAULT_MENU_LIST.map((item) => {
      const memKey = `${activeProjectId}_${roleId}_${item.menu_name}`
      const saved = inMemoryMenuPermissions.get(memKey)
      return {
        ...item,
        role_id: roleId,
        project_id: activeProjectId,
        readable: saved ? saved.readable : item.readable,
        writable: saved ? saved.writable : item.writable,
        control: saved ? saved.control : item.control,
      }
    })
  }

  // 3. Ensure system_api_setting exists in menuList (placed right after system_menu_permission)
  const hasApiSetting = menuList.some(
    (m) => m.menu_name === "system_api_setting" || m.menu_name === "V_SettingApi"
  )

  if (!hasApiSetting) {
    const isLegacyFormat = menuList.some((m) => m.menu_name?.startsWith("V_"))
    const targetMenuName = isLegacyFormat ? "V_SettingApi" : "system_api_setting"

    const memKey = `${activeProjectId}_${roleId}_${targetMenuName}`
    const savedPerms = inMemoryMenuPermissions.get(memKey) || {
      readable: "1",
      writable: "1",
      control: "1",
    }

    const apiMenuItem: MenuData = {
      menu_id: "13",
      menu_name: targetMenuName,
      role_menu_id: null,
      role_id: roleId,
      readable: savedPerms.readable,
      writable: savedPerms.writable,
      control: savedPerms.control,
      project_id: activeProjectId,
    }

    const menuPermissionIndex = menuList.findIndex(
      (m) => m.menu_name === "system_menu_permission" || m.menu_name === "V_SettingMenu"
    )

    if (menuPermissionIndex !== -1) {
      menuList.splice(menuPermissionIndex + 1, 0, apiMenuItem)
    } else {
      menuList.push(apiMenuItem)
    }
  } else {
    // If already present, sync with in-memory toggles if any were updated in this session
    menuList = menuList.map((m) => {
      if (m.menu_name === "system_api_setting" || m.menu_name === "V_SettingApi") {
        const memKey = `${activeProjectId}_${roleId}_${m.menu_name}`
        const saved = inMemoryMenuPermissions.get(memKey)
        if (saved) {
          return {
            ...m,
            readable: saved.readable,
            writable: saved.writable,
            control: saved.control,
          }
        }
      }
      return m
    })
  }

  return { success: true, data: menuList }
}

export async function getDataMenuAction(roleId: string): Promise<MenuData[]> {
  const res = await getDataMenuDetailedAction(roleId)
  return res.data
}

export async function settingMenuAction(
  roleId: string,
  jsonValue: string
): Promise<SettingMenuResponse | null> {
  const cookieStore = await cookies()
  const token = await getAuthToken(cookieStore)
  const targetRoleId = roleId
  const activeProjectId = (await getActiveProjectCode()) || DEFAULT_PROJECT

  // Role hierarchy guard: prevent lower roles from modifying higher roles
  const currentUser = await getCurrentUser()
  const isActorSuperAdmin = isSuperAdminRole(currentUser?.userRole)
  let targetRole: KeycloakRoleItem | undefined

  if (!isActorSuperAdmin) {
    const projectRoles = await getKeycloakRolesAction()
    targetRole = projectRoles.find(
      (r) => r.id === roleId || r.code === roleId || r.name === roleId
    )
    if (!targetRole) {
      const realmRoles = await getRealmRolesAction()
      targetRole = realmRoles.find(
        (r) => r.id === roleId || r.code === roleId || r.name === roleId
      )
    }
    if (!canEditTargetRole(currentUser?.userRole, targetRole ?? roleId)) {
      return {
        result: false,
        apiName: "Role Hierarchy Guard",
        dateTime: new Date().toISOString(),
        dataReturn: false,
      }
    }
  }

  const normalizedUserRoles = (currentUser?.userRole || "")
    .split(",")
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean)
  const targetIdentifiers = [roleId, targetRole?.id, targetRole?.name, targetRole?.code]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.trim().toLowerCase())
  const isEditingOwnRole =
    !isActorSuperAdmin &&
    normalizedUserRoles.some((userRole) => targetIdentifiers.includes(userRole))

  const updateInMemoryCache = () => {
    try {
      const parsed = JSON.parse(jsonValue)
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item.menu_id === "13" || item.menu_id === "system_api_setting") {
            inMemoryMenuPermissions.set(`${activeProjectId}_${roleId}_system_api_setting`, {
              readable: String(item.readable ?? "1"),
              writable: String(item.writable ?? "1"),
              control: String(item.control ?? "1"),
            })
            inMemoryMenuPermissions.set(`${activeProjectId}_${roleId}_V_SettingApi`, {
              readable: String(item.readable ?? "1"),
              writable: String(item.writable ?? "1"),
              control: String(item.control ?? "1"),
            })
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // 1. Update in NestJS Backend Service if Keycloak JWT is present
  if (token) {
    try {
      let permissions: unknown[] = []
      try {
        permissions = JSON.parse(jsonValue)
      } catch {
        permissions = []
      }

      const payload = {
        role_id: targetRoleId,
        permissions,
      }

      const nestRes = await fetchNestJsDetailed<{
        result?: boolean
        success?: boolean
        message?: string
      }>("/api/permissions/matrix", {
        method: "PUT",
        headers: activeProjectId ? { "X-Project-Name": activeProjectId } : undefined,
        body: JSON.stringify(payload),
      })

      if (nestRes.ok && nestRes.data?.result !== false && nestRes.data?.success !== false) {
        updateInMemoryCache()
        await invalidateAuthorizedMenuCache()
        try {
          revalidatePath("/[locale]/setting-system/permission", "page")
          if (isEditingOwnRole) {
            revalidatePath("/", "layout")
          }
        } catch {}
        return {
          result: true,
          apiName: "NestJS /api/permissions/matrix",
          dateTime: new Date().toISOString(),
          dataReturn: true,
        }
      }

      if (isKeycloakSession(token)) {
        return {
          result: false,
          apiName: "NestJS /api/permissions/matrix",
          dateTime: new Date().toISOString(),
          dataReturn: false,
          message:
            nestRes.data?.message ||
            nestRes.message ||
            (nestRes.status ? `HTTP ${nestRes.status}` : undefined),
        }
      }
    } catch (error) {
      console.error("Error updating permissions in NestJS:", error)
      if (isKeycloakSession(token)) {
        return {
          result: false,
          apiName: "NestJS /api/permissions/matrix",
          dateTime: new Date().toISOString(),
          dataReturn: false,
        }
      }
    }
  }

  // 2. Fallback to legacy API (non-Keycloak sessions only)
  if (!API_URL || !token) {
    return {
      result: false,
      apiName: "Legacy API",
      dateTime: new Date().toISOString(),
      dataReturn: false,
      message: "Unauthorized",
    }
  }

  try {
    const body = {
      role_id: roleId,
      json_value: jsonValue,
    }

    const response = await fetch(`${API_URL}/StreetLight/settingMenu`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      console.error(`API error: ${response.status} ${response.statusText}`)
      return {
        result: false,
        apiName: "Legacy API",
        dateTime: new Date().toISOString(),
        dataReturn: false,
        message: `HTTP ${response.status}`,
      }
    }

    const data: SettingMenuResponse = await response.json()
    if (data?.result) {
      updateInMemoryCache()
      await invalidateAuthorizedMenuCache()
    }
    return data
  } catch (error) {
    console.error("Error setting menu:", error)
    return {
      result: false,
      apiName: "Legacy API",
      dateTime: new Date().toISOString(),
      dataReturn: false,
    }
  }
}
