"use server"

export interface GroupItem {
  group_name: string
  group_code: string
  sub_district: string
  total_rtu: string
}

export interface DashboardParams {
  group_code: string
  select_type: "Month" | "Now" | "Day" | "Week" | "Quarter" | "Year"
  select_date: string
}

export interface DashboardDeviceItem {
  SN: string
  imei: string
  group: string
  street_name: string
  lat: string
  lng: string
  volt: string
  watt: string
}

export interface DashboardData {
  listUnitWattDay: string[]
  groupName: string
  listImeiLostDateDetail: string[]
  listAvgUnit: number[]
  listTotalImeiLose: number[]
  listAvgWatt: number[]
  listAvgVolt: number[]
  listTotalImeiWattOver: unknown[]
  listTotalImeiWattLess: unknown[]
  listTotalImeiVoltOver: unknown[]
  listTotalImeiVoltLess: unknown[]
  listLostContact1Hr: number[]
  listLostContact3Hr: number[]
  listLostContact6Hr: number[]
  listLostContact12Hr: number[]
  listLostContact24Hr: number[]
  totalWattPerHour: number[]
  totalVoltPerHour: number[]
  totalUnitPerHour: number[]
  totalLostImei: string
  toTalAvgUnit: string
  toTalAvgWatt: string
  toTalAvgVolt: string
  toTalImei: string
  totalImeiWattOver: string
  totalImeiWattLess: string
  totalImeiVoltOver: string
  totalImeiVoltLess: string
  listTotalLampLose: unknown[]
  listTotalRTULose: DashboardDeviceItem[]
  listTotalInternetLose: DashboardDeviceItem[]
  totalLampLose: string
  totalVoltageWattLose: string
  totalRTULose: string
  totalInternetLose: string
  projectTotalLamp: string
  projectGroupCode: string
}

import { fetchLesApi } from "@/lib/les-api"
import { getActiveProjectCode } from "@/lib/project"
import { resolveProjectSlug } from "@/config/projects"
import { getDashboardApiVersion } from "@/app/actions/api-settings"

export async function getListDataGroupAll(): Promise<GroupItem[]> {
  try {
    const version = await getDashboardApiVersion()

    const data = await fetchLesApi<GroupItem[] | { result?: boolean; dataReturn?: GroupItem[] }>(
      `/api/v${version}/streetlights/groups/all`,
      {
        method: "GET",
        skipProject: true,
        timeoutMs: 10000,
        next: { revalidate: 300, tags: ["streetlights-groups"] },
      }
    )

    let rawList: unknown[] = []
    if (Array.isArray(data)) {
      rawList = data
    } else if (data && "dataReturn" in data && Array.isArray(data.dataReturn)) {
      rawList = data.dataReturn
    }

    if (rawList.length > 0) {
      return rawList.map((item) => {
        const g = item as Record<string, unknown>
        return {
          group_code: String(g.group_code ?? g.GroupCode ?? ""),
          group_name: String(g.group_name ?? g.GroupName ?? ""),
          sub_district: String(g.sub_district ?? g.SubDistrict ?? "-"),
          total_rtu: String(g.total_rtu ?? g.TotalRtu ?? "0"),
        }
      })
    }
    return []
  } catch (error) {
    console.error("Error fetching group list (fallback to empty list):", error)
    return []
  }
}

function toNumArray(val: unknown): number[] {
  if (Array.isArray(val)) {
    return val.map((v) => (typeof v === "number" ? v : parseFloat(String(v)) || 0))
  }
  return []
}

function toStrArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v ?? ""))
  }
  return []
}

function toUnknownArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : []
}

function toDeviceArray(val: unknown): DashboardDeviceItem[] {
  if (!Array.isArray(val)) return []
  return val.map((item) => {
    const d = item && typeof item === "object" ? (item as Record<string, unknown>) : {}
    const imei = String(d.IMEI ?? d.imei ?? d.imeI_Name ?? d.SN ?? "")
    let groupStr = ""
    const rawGroup = d.GRUOP ?? d.group ?? d.groups
    if (Array.isArray(rawGroup)) {
      groupStr = rawGroup.map(String).join(", ")
    } else if (typeof rawGroup === "string") {
      try {
        const parsed = JSON.parse(rawGroup)
        groupStr = Array.isArray(parsed) ? parsed.join(", ") : String(parsed)
      } catch {
        groupStr = rawGroup
      }
    }
    return {
      SN: imei,
      imei,
      group: groupStr || "-",
      street_name: String(d.STREET_NAME ?? d.street_name ?? d.streetLightName ?? "-"),
      lat: String(d.LAT ?? d.lat ?? "-"),
      lng: String(d.LNG ?? d.lng ?? "-"),
      volt: String(d.VOLT ?? d.volt ?? "0"),
      watt: String(d.WATT ?? d.watt ?? "0"),
    }
  })
}

function normalizeDashboardData(raw: Record<string, unknown>): DashboardData {
  return {
    listUnitWattDay: toStrArray(raw.listUnitWattDay ?? raw.ListUnitWattDay),
    groupName: String(raw.groupName ?? raw.GroupName ?? ""),
    listImeiLostDateDetail: toStrArray(raw.listImeiLostDateDetail ?? raw.ListImeiLostDateDetail),
    listAvgUnit: toNumArray(raw.listAvgUnit ?? raw.ListAvgUnit),
    listTotalImeiLose: toNumArray(raw.listTotalImeiLose ?? raw.ListTotalImeiLose),
    listAvgWatt: toNumArray(raw.listAvgWatt ?? raw.ListAvgWatt),
    listAvgVolt: toNumArray(raw.listAvgVolt ?? raw.ListAvgVolt),
    listTotalImeiWattOver: toUnknownArray(raw.listTotalImeiWattOver ?? raw.ListTotalImeiWattOver),
    listTotalImeiWattLess: toUnknownArray(raw.listTotalImeiWattLess ?? raw.ListTotalImeiWattLess),
    listTotalImeiVoltOver: toUnknownArray(raw.listTotalImeiVoltOver ?? raw.ListTotalImeiVoltOver),
    listTotalImeiVoltLess: toUnknownArray(raw.listTotalImeiVoltLess ?? raw.ListTotalImeiVoltLess),
    listLostContact1Hr: toNumArray(raw.listLostContact1Hr ?? raw.ListLostContact1Hr),
    listLostContact3Hr: toNumArray(raw.listLostContact3Hr ?? raw.ListLostContact3Hr),
    listLostContact6Hr: toNumArray(raw.listLostContact6Hr ?? raw.ListLostContact6Hr),
    listLostContact12Hr: toNumArray(raw.listLostContact12Hr ?? raw.ListLostContact12Hr),
    listLostContact24Hr: toNumArray(raw.listLostContact24Hr ?? raw.ListLostContact24Hr),
    totalWattPerHour: toNumArray(raw.totalWattPerHour ?? raw.TotalWattPerHour),
    totalVoltPerHour: toNumArray(raw.totalVoltPerHour ?? raw.TotalVoltPerHour),
    totalUnitPerHour: toNumArray(raw.totalUnitPerHour ?? raw.TotalUnitPerHour),
    totalLostImei: String(raw.totalLostImei ?? raw.TotalLostImei ?? "0"),
    toTalAvgUnit: String(raw.toTalAvgUnit ?? raw.ToTalAvgUnit ?? "0"),
    toTalAvgWatt: String(raw.toTalAvgWatt ?? raw.ToTalAvgWatt ?? "0"),
    toTalAvgVolt: String(raw.toTalAvgVolt ?? raw.ToTalAvgVolt ?? "0"),
    toTalImei: String(raw.toTalImei ?? raw.ToTalImei ?? "0"),
    totalImeiWattOver: String(raw.totalImeiWattOver ?? raw.TotalImeiWattOver ?? "0"),
    totalImeiWattLess: String(raw.totalImeiWattLess ?? raw.TotalImeiWattLess ?? "0"),
    totalImeiVoltOver: String(raw.totalImeiVoltOver ?? raw.TotalImeiVoltOver ?? "0"),
    totalImeiVoltLess: String(raw.totalImeiVoltLess ?? raw.TotalImeiVoltLess ?? "0"),
    listTotalLampLose: toUnknownArray(raw.listTotalLampLose ?? raw.ListTotalLampLose),
    listTotalRTULose: toDeviceArray(raw.listTotalRTULose ?? raw.ListTotalRTULose),
    listTotalInternetLose: toDeviceArray(raw.listTotalInternetLose ?? raw.ListTotalInternetLose),
    totalLampLose: String(raw.totalLampLose ?? raw.TotalLampLose ?? "0"),
    totalVoltageWattLose: String(raw.totalVoltageWattLose ?? raw.TotalVoltageWattLose ?? "0"),
    totalRTULose: String(raw.totalRTULose ?? raw.TotalRTULose ?? "0"),
    totalInternetLose: String(raw.totalInternetLose ?? raw.TotalInternetLose ?? "0"),
    projectTotalLamp: String(
      raw.projectTotalLamp ?? raw.ProjectTotalLamp ?? raw.toTalImei ?? raw.ToTalImei ?? "0"
    ),
    projectGroupCode: String(
      raw.projectGroupCode ?? raw.ProjectGroupCode ?? raw.group_code ?? raw.GroupCode ?? ""
    ),
  }
}

const DASHBOARD_BATCH_CONCURRENCY = 4

async function fetchSingleDashboard(
  params: DashboardParams,
  projectSlug: string,
  version: number
): Promise<DashboardData | null> {
  try {
    const payload = {
      project_name: projectSlug,
      projectName: projectSlug,
      group_code: params.group_code,
      select_type: params.select_type,
      select_date: params.select_date,
    }

    const data = await fetchLesApi<
      DashboardData | { result?: boolean; dataReturn?: DashboardData }
    >(`/api/v${version}/streetlights/dashboard`, {
      method: "POST",
      body: JSON.stringify(payload),
      skipProject: true,
    })

    if (data) {
      let rawData: Record<string, unknown> | null = null
      if ("result" in data && data.result && data.dataReturn) {
        rawData = data.dataReturn as unknown as Record<string, unknown>
      } else if (typeof data === "object") {
        rawData = data as unknown as Record<string, unknown>
      }

      if (rawData) {
        return normalizeDashboardData(rawData)
      }
    }
    return null
  } catch (error) {
    console.error("Error fetching dashboard data:", error)
    return null
  }
}

export async function getDataDashBoard(params: DashboardParams): Promise<DashboardData | null> {
  try {
    const activeProject = await getActiveProjectCode()
    const projectSlug = resolveProjectSlug(activeProject) || activeProject
    const version = await getDashboardApiVersion()
    return fetchSingleDashboard(params, projectSlug, version)
  } catch (error) {
    console.error("Error fetching dashboard data:", error)
    return null
  }
}

export async function getDataDashBoardBatch(
  items: DashboardParams[]
): Promise<(DashboardData | null)[]> {
  if (!items || items.length === 0) return []

  try {
    const activeProject = await getActiveProjectCode()
    const projectSlug = resolveProjectSlug(activeProject) || activeProject
    const version = await getDashboardApiVersion()

    const results: (DashboardData | null)[] = new Array(items.length).fill(null)
    let cursor = 0

    const worker = async (): Promise<void> => {
      while (cursor < items.length) {
        const currentIndex = cursor++
        results[currentIndex] = await fetchSingleDashboard(
          items[currentIndex],
          projectSlug,
          version
        )
      }
    }

    const workerCount = Math.min(DASHBOARD_BATCH_CONCURRENCY, items.length)
    await Promise.all(Array.from({ length: workerCount }, () => worker()))
    return results
  } catch (error) {
    console.error("Error fetching dashboard batch data:", error)
    return items.map(() => null)
  }
}
