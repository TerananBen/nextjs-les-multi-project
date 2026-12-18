"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { Search, X, ShieldAlert, Lock } from "lucide-react"
import { Input } from "@/components/ui/input"
import { usePermission } from "@/components/providers/permission-provider"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { canEditTargetRole, isSuperAdminRole } from "@/lib/role-hierarchy"
import { KeycloakRoleItem, MenuData } from "@/types/menu-settings"
import {
  getDataMenuDetailedAction,
  getKeycloakRolesAction,
  settingMenuAction,
} from "@/app/actions/menu-settings"
import { usePermissionsColumns } from "./permissions-columns"
import { DataTable } from "./permissions-data-table"

const EXCLUDED_MENUS = new Set([
  "system_api_setting",
  "v_settingapi",
  "system_project",
  "v_projectsetting",
])

const EMPTY_ROLES: KeycloakRoleItem[] = []
const EMPTY_MENU_DATA: MenuData[] = []

const filterExcludedMenus = (items: MenuData[]): MenuData[] =>
  items.filter((item) => {
    const raw = (item.menu_name || "").toLowerCase()
    return !EXCLUDED_MENUS.has(raw)
  })

interface PermissionsClientProps {
  initialRoles?: KeycloakRoleItem[]
  initialSelectedRole?: string
  initialMenuData?: MenuData[]
  isSuperAdmin?: boolean
  currentUserRole?: string
}

export function PermissionsClient({
  initialRoles = EMPTY_ROLES,
  initialSelectedRole = "",
  initialMenuData = EMPTY_MENU_DATA,
  isSuperAdmin = false,
  currentUserRole = "",
}: PermissionsClientProps) {
  const t = useTranslations("MenuSettings")
  const { getPermission, permissions } = usePermission()

  const perm = React.useMemo(() => {
    if (!permissions.length) return { readable: true, writable: true, control: true }
    return getPermission("system_menu_permission")
  }, [getPermission, permissions])

  const isReadable = isSuperAdmin || perm.readable
  const canWrite = isSuperAdmin || perm.writable

  const displayedRoles = React.useMemo(() => {
    if (isSuperAdmin) return initialRoles
    return initialRoles.filter((r) => !isSuperAdminRole(r))
  }, [initialRoles, isSuperAdmin])

  const pickDefaultRoleId = React.useCallback(
    (roleList: KeycloakRoleItem[]) => {
      const editable = roleList.find((r) => canEditTargetRole(currentUserRole, r, isSuperAdmin))
      return editable?.id || roleList[0]?.id || ""
    },
    [currentUserRole, isSuperAdmin]
  )

  const initialFilteredMenuData = React.useMemo(
    () => filterExcludedMenus(initialMenuData),
    [initialMenuData]
  )

  // Roles Definition from Keycloak
  const [roles, setRoles] = React.useState<KeycloakRoleItem[]>(displayedRoles)
  const [selectedRole, setSelectedRole] = React.useState<string>(
    () => initialSelectedRole || pickDefaultRoleId(displayedRoles)
  )
  const [data, setData] = React.useState<MenuData[]>(initialFilteredMenuData)
  const [loading, setLoading] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")

  // Client-side cache per roleId to avoid refetching when switching between viewed roles
  const menuCacheRef = React.useRef<Map<string, MenuData[]>>(new Map())
  const hasFetchedRolesFallbackRef = React.useRef(false)
  const fetchRequestIdRef = React.useRef(0)
  const fetchErrorTextRef = React.useRef(t("fetchError"))
  const dataRef = React.useRef<MenuData[]>(data)
  const selectedRoleRef = React.useRef<string>(selectedRole)
  const toggleSeqRef = React.useRef<Map<string, number>>(new Map())

  React.useEffect(() => {
    dataRef.current = data
  }, [data])

  React.useEffect(() => {
    selectedRoleRef.current = selectedRole
  }, [selectedRole])

  React.useEffect(() => {
    fetchErrorTextRef.current = t("fetchError")
  }, [t])

  // Fetch Keycloak Roles if not provided or sync with initialRoles
  React.useEffect(() => {
    if (initialRoles.length > 0) {
      const filtered = isSuperAdmin
        ? initialRoles
        : initialRoles.filter((r) => !isSuperAdminRole(r))
      setRoles(filtered)
      if (filtered.length > 0) {
        setSelectedRole((current) =>
          filtered.some((r) => r.id === current) ? current : pickDefaultRoleId(filtered)
        )
      }
      return
    }

    if (hasFetchedRolesFallbackRef.current) return
    hasFetchedRolesFallbackRef.current = true

    const fetchRoles = async () => {
      try {
        const roleList = await getKeycloakRolesAction()
        const filtered = isSuperAdmin ? roleList : roleList.filter((r) => !isSuperAdminRole(r))
        setRoles(filtered)
        if (filtered.length > 0) {
          setSelectedRole((current) =>
            filtered.some((r) => r.id === current) ? current : pickDefaultRoleId(filtered)
          )
        }
      } catch (error) {
        console.error("Failed to fetch Keycloak roles", error)
      }
    }

    fetchRoles()
  }, [initialRoles, isSuperAdmin, pickDefaultRoleId])

  const selectedRoleItem = React.useMemo(
    () => roles.find((r) => r.id === selectedRole),
    [roles, selectedRole]
  )

  const isHigherRole = React.useMemo(() => {
    if (isSuperAdmin || !selectedRoleItem) return false
    return !canEditTargetRole(currentUserRole, selectedRoleItem, isSuperAdmin)
  }, [isSuperAdmin, currentUserRole, selectedRoleItem])

  const canEditSelectedRole = canWrite && !isHigherRole

  const handleToggle = React.useCallback(
    async (item: MenuData, field: string, value: string) => {
      if (!canWrite) {
        toast.error(t("permissionDenied"), { id: "menu-setting-toast" })
        return
      }
      if (isHigherRole) {
        toast.error(t("higherRoleReadOnly"), { id: "menu-setting-toast" })
        return
      }

      const targetRole = selectedRole
      const rowKey = `${targetRole}::${item.menu_id}`
      const seq = (toggleSeqRef.current.get(rowKey) ?? 0) + 1
      toggleSeqRef.current.set(rowKey, seq)

      const latestItem = dataRef.current.find((d) => d.menu_id === item.menu_id) ?? item
      const previousItem: MenuData = { ...latestItem }
      const updatedItem: MenuData =
        field === "readable" && value === "0"
          ? { ...latestItem, readable: "0", writable: "0", control: "0" }
          : { ...latestItem, [field]: value }

      // Optimistic UI update: reflect toggle immediately
      const nextOptimisticData = dataRef.current.map((d) =>
        d.menu_id === item.menu_id ? updatedItem : d
      )
      dataRef.current = nextOptimisticData
      menuCacheRef.current.set(targetRole, nextOptimisticData)
      setData(nextOptimisticData)

      const rollbackToggle = () => {
        if (toggleSeqRef.current.get(rowKey) !== seq) return
        const cachedRoleData = menuCacheRef.current.get(targetRole)
        if (cachedRoleData) {
          const rolledBack = cachedRoleData.map((d) =>
            d.menu_id === item.menu_id ? previousItem : d
          )
          menuCacheRef.current.set(targetRole, rolledBack)
          if (selectedRoleRef.current === targetRole) {
            dataRef.current = rolledBack
            setData(rolledBack)
          }
        }
      }

      try {
        const payload = [
          {
            menu_id: updatedItem.menu_id,
            readable: updatedItem.readable,
            writable: updatedItem.writable,
            control: updatedItem.control,
          },
        ]

        const jsonValue = JSON.stringify(payload)

        const result = await settingMenuAction(targetRole, jsonValue)

        if (result && result.result) {
          if (toggleSeqRef.current.get(rowKey) === seq) {
            toast.success(t("saveSuccess"), { id: "menu-setting-toast" })
          }
        } else if (result?.apiName === "Role Hierarchy Guard") {
          rollbackToggle()
          toast.error(t("higherRoleReadOnly"), { id: "menu-setting-toast" })
        } else {
          rollbackToggle()
          toast.error(result?.message ? `${t("saveError")}: ${result.message}` : t("saveError"), {
            id: "menu-setting-toast",
          })
        }
      } catch (error) {
        console.error("Toggle error", error)
        rollbackToggle()
        toast.error(t("saveError"), { id: "menu-setting-toast" })
      }
    },
    [selectedRole, canWrite, isHigherRole, t]
  )

  // Columns
  const columns = usePermissionsColumns(handleToggle, canEditSelectedRole)

  // Reset client cache whenever server-provided initial data refreshes (e.g. project switch)
  React.useEffect(() => {
    menuCacheRef.current.clear()
    if (initialSelectedRole && initialFilteredMenuData.length > 0) {
      menuCacheRef.current.set(initialSelectedRole, initialFilteredMenuData)
    }
  }, [initialSelectedRole, initialFilteredMenuData])

  // Fetch Data (uses SSR initial data & client cache per roleId to minimize API calls)
  React.useEffect(() => {
    if (!selectedRole) return

    const cached = menuCacheRef.current.get(selectedRole)
    if (cached) {
      setData(cached)
      setLoading(false)
      return
    }

    const requestId = ++fetchRequestIdRef.current
    const fetchData = async () => {
      setLoading(true)
      try {
        const res = await getDataMenuDetailedAction(selectedRole)
        if (fetchRequestIdRef.current !== requestId) return
        if (res.success) {
          const filtered = filterExcludedMenus(res.data)
          if (filtered.length > 0) {
            menuCacheRef.current.set(selectedRole, filtered)
          }
          setData(filtered)
        } else {
          setData([])
          toast.error(
            res.message ? `${fetchErrorTextRef.current}: ${res.message}` : fetchErrorTextRef.current
          )
        }
      } catch (error) {
        if (fetchRequestIdRef.current !== requestId) return
        console.error("Failed to fetch menu data", error)
        setData([])
        toast.error(fetchErrorTextRef.current)
      } finally {
        if (fetchRequestIdRef.current === requestId) {
          setLoading(false)
        }
      }
    }

    fetchData()
  }, [selectedRole, initialSelectedRole, initialFilteredMenuData])

  // Filter Data (Searches both raw key name and translated display name)
  const filteredData = React.useMemo(() => {
    const base = data.filter((item) => {
      const raw = (item.menu_name || "").toLowerCase()
      return !EXCLUDED_MENUS.has(raw)
    })
    if (!searchQuery.trim()) return base
    const lowerQuery = searchQuery.trim().toLowerCase()
    return base.filter((item) => {
      const rawName = item.menu_name?.toLowerCase() || ""
      const translationKey = `menuNames.txt_list_name_${item.menu_name}`
      let translatedName = ""
      try {
        translatedName = t(translationKey as never)?.toLowerCase() || ""
      } catch {
        translatedName = ""
      }
      return rawName.includes(lowerQuery) || translatedName.includes(lowerQuery)
    })
  }, [data, searchQuery, t])

  if (!isReadable) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
        <ShieldAlert className="h-12 w-12 text-muted-foreground/60" />
        <p className="text-base font-medium">
          {t("noAccess", { defaultValue: "You do not have permission to access this page" })}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-3 w-full h-full">
      {/* Header Toolbar: Standard Compact Container */}
      <div className="rounded-lg border bg-card text-card-foreground p-2 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
          {/* Role Filter */}
          <div className="w-full sm:w-[240px] shrink-0">
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger className="h-9 w-full bg-background border-input text-sm cursor-pointer shadow-xs">
                <SelectValue placeholder={t("selectRole")} />
              </SelectTrigger>
              <SelectContent>
                {roles.map((role) => {
                  const isRoleLocked = !canEditTargetRole(currentUserRole, role, isSuperAdmin)
                  return (
                    <SelectItem className="cursor-pointer" key={role.id} value={role.id}>
                      {role.name}
                      {isRoleLocked && <Lock className="size-3.5 text-muted-foreground" />}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Search Input (Expands to fill available space) */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder={t("searchPlaceholder")}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 pr-9 h-9 text-sm bg-background border-input w-full shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {isHigherRole && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{t("higherRoleReadOnly")}</span>
        </div>
      )}

      {/* Table Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <DataTable
          key={selectedRole}
          columns={columns}
          data={filteredData}
          loading={loading}
          resetKey={searchQuery}
        />
      </div>
    </div>
  )
}

export const PermissionsTab = PermissionsClient
