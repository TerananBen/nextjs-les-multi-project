"use server"

import {
  DeviceGroup,
  StreetLightDevice,
  GetLogResponse,
  StreetLightLog,
} from "@/types/street-light"
import { fetchLesApi, fetchLesApiDetailed, fetchMenuApiDetailed } from "@/lib/les-api"
import { getActiveProjectCode } from "@/lib/project"

const shouldAbortFallback = (status: number): boolean =>
  status === 429 || status === 401 || status === 403

const shouldFallbackOnNotFound = (status: number): boolean => status === 404 || status === 405

function mapToStreetLightDevice(item: unknown): StreetLightDevice {
  const d = item as Record<string, unknown>
  const imei = String(d.imeI_Name ?? d.IMEI_Name ?? d.imsi ?? d.Imsi ?? d.imei ?? d.Imei ?? "")

  let groups: string[] = []
  if (Array.isArray(d.streetLightGroups)) {
    groups = d.streetLightGroups.map(String)
  } else if (Array.isArray(d.group_name)) {
    groups = d.group_name.map(String)
  } else if (typeof d.group_name === "string" && d.group_name.trim().startsWith("[")) {
    try {
      groups = JSON.parse(d.group_name)
    } catch {
      groups = [d.group_name]
    }
  } else if (typeof d.group_name === "string" && d.group_name.trim()) {
    groups = [d.group_name]
  } else if (typeof d.groupName === "string" && d.groupName.trim()) {
    groups = [d.groupName]
  }

  let commands: string[] = []
  if (Array.isArray(d.streetLightCommand)) {
    commands = d.streetLightCommand.map(String)
  } else if (typeof d.last_command === "string" && d.last_command.trim().startsWith("[")) {
    try {
      commands = JSON.parse(d.last_command)
    } catch {
      commands = [d.last_command]
    }
  } else if (typeof d.last_command === "string" && d.last_command.trim()) {
    commands = [d.last_command]
  }

  return {
    SN: String(d.SN ?? d.sn ?? imei),
    imeI_Name: imei,
    streetLightName: String(
      d.streetLightName ?? d.street_light_name ?? d.StreetLightName ?? "ไม่มีข้อมูล"
    ),
    streetLightSerial: String(
      d.streetLightSerial ?? d.gov_name ?? d.GOV_No ?? d.govName ?? "ไม่มีข้อมูล"
    ),
    streetLightStatus: String(d.streetLightStatus ?? d.status ?? "3"),
    streetLightGroups: groups,
    streetLightCommand: commands,
    streetLightLastUpdate: String(d.streetLightLastUpdate ?? d.lastUpdate ?? d.last_update ?? ""),
    lastUpdate: (d.lastUpdate ?? d.streetLightLastUpdate ?? d.last_update ?? null) as string | null,
    lastPower: String(d.lastPower ?? d.last_power ?? "0"),
    latitude: (d.latitude ?? d.lat ?? d.lat_lamp ?? null) as string | null,
    longitude: (d.longitude ?? d.lng ?? d.long_lamp ?? null) as string | null,
    gatewayId: String(d.gatewayId ?? d.gateway_id ?? ""),
    lifeTime: Number(d.lifeTime ?? 0),
    typeSchedule: String(d.typeSchedule ?? d.type_schedule ?? "manual"),
    usingSensor: Boolean(d.usingSensor ?? (d.using_sensor === "1" || d.using_sensor === true)),
  }
}

export async function getListDataGroupAction(apiVersion?: number): Promise<DeviceGroup[]> {
  try {
    const primaryRes = await fetchMenuApiDetailed<unknown>(
      "control_streetlight",
      "/streetlights/groups",
      {
        method: "GET",
        skipProject: true,
        apiVersion,
      }
    )

    if (primaryRes.ok) {
      const data = primaryRes.data
      let rawList: unknown[] = []
      if (Array.isArray(data)) {
        rawList = data
      } else if (
        data &&
        typeof data === "object" &&
        "dataReturn" in data &&
        Array.isArray((data as { dataReturn: unknown }).dataReturn)
      ) {
        rawList = (data as { dataReturn: unknown[] }).dataReturn
      }

      return rawList
        .map((item) => {
          const g = item as Record<string, unknown>
          return {
            groupCode: String(g.groupCode ?? g.group_code ?? g.GroupCode ?? ""),
            groupName: String(g.groupName ?? g.group_name ?? g.GroupName ?? ""),
          }
        })
        .filter((g) => Boolean(g.groupName && g.groupName.trim()))
    }

    if (primaryRes.status !== 404 && primaryRes.status !== 405) {
      return []
    }

    // Fallback to legacy route only when modern endpoint is not available (404/405)
    const legacyData = await fetchLesApi<unknown>("/StreetLight/getListDataGroup", {
      method: "POST",
      body: JSON.stringify({}),
      skipProject: true,
    })

    if (Array.isArray(legacyData)) {
      return (legacyData as Array<Record<string, unknown>>)
        .map((g) => ({
          groupCode: String(g.groupCode ?? g.group_code ?? g.GroupCode ?? ""),
          groupName: String(g.groupName ?? g.group_name ?? g.GroupName ?? ""),
        }))
        .filter((g) => Boolean(g.groupName && g.groupName.trim()))
    } else if (
      legacyData &&
      typeof legacyData === "object" &&
      "dataReturn" in legacyData &&
      Array.isArray((legacyData as { dataReturn: unknown }).dataReturn)
    ) {
      return (legacyData as { dataReturn: Array<Record<string, unknown>> }).dataReturn
        .map((g) => ({
          groupCode: String(g.groupCode ?? g.group_code ?? g.GroupCode ?? ""),
          groupName: String(g.groupName ?? g.group_name ?? g.GroupName ?? ""),
        }))
        .filter((g) => Boolean(g.groupName && g.groupName.trim()))
    }

    return []
  } catch (error) {
    console.error("Error fetching groups:", error)
    return []
  }
}

export async function searchStreetLightFromGroupAction(
  groupName: string,
  options?: {
    preloadedGroupNames?: string[]
    apiVersion?: number
  }
): Promise<StreetLightDevice[]> {
  try {
    let targetGroupNames: string[] = []
    let resolvedApiVersion = options?.apiVersion

    if (!groupName || groupName.toUpperCase() === "ALL") {
      if (options?.preloadedGroupNames && options.preloadedGroupNames.length > 0) {
        targetGroupNames = options.preloadedGroupNames.filter((name) =>
          Boolean(name && name.toUpperCase() !== "ALL")
        )
      } else {
        const allGroups = await getListDataGroupAction(resolvedApiVersion)
        targetGroupNames = allGroups
          .map((g) => g.groupName)
          .filter((name) => Boolean(name && name.toUpperCase() !== "ALL"))
      }
    } else {
      targetGroupNames = [groupName]
    }

    if (targetGroupNames.length > 0) {
      const body = {
        list_group: JSON.stringify(targetGroupNames),
        operator_select: "OR",
      }

      const searchRes = await fetchMenuApiDetailed<unknown>(
        "control_streetlight",
        "/streetlights/groups/search",
        {
          method: "POST",
          body: JSON.stringify(body),
          skipProject: true,
          apiVersion: resolvedApiVersion,
        }
      )
      resolvedApiVersion = searchRes.apiVersion

      if (!searchRes.ok && shouldAbortFallback(searchRes.status)) {
        return []
      }

      const data = searchRes.ok ? searchRes.data : null
      let rawList: unknown[] = []
      if (Array.isArray(data)) {
        rawList = data
      } else if (
        data &&
        typeof data === "object" &&
        "dataReturn" in data &&
        Array.isArray((data as { dataReturn: unknown }).dataReturn)
      ) {
        rawList = (data as { dataReturn: unknown[] }).dataReturn
      }

      if (rawList.length > 0) {
        return rawList.map(mapToStreetLightDevice)
      }
    }

    // Comprehensive Fallback when searching "ALL" or when no devices found in specified groups:
    // Query /streetlights/getDataLatLong with type_group: "ALL"
    if (!groupName || groupName.toUpperCase() === "ALL") {
      const latLongRes = await fetchMenuApiDetailed<unknown>(
        "control_streetlight",
        "/streetlights/getDataLatLong",
        {
          method: "POST",
          body: JSON.stringify({
            type_group: "ALL",
            type_search: "group",
          }),
          skipProject: true,
          apiVersion: resolvedApiVersion,
        }
      )

      const latLongData = latLongRes.ok ? latLongRes.data : null
      let latLongList: unknown[] = []
      if (Array.isArray(latLongData)) {
        latLongList = latLongData
      } else if (
        latLongData &&
        typeof latLongData === "object" &&
        "dataReturn" in latLongData &&
        Array.isArray((latLongData as { dataReturn: unknown }).dataReturn)
      ) {
        latLongList = (latLongData as { dataReturn: unknown[] }).dataReturn
      }

      if (latLongList.length > 0) {
        return latLongList.map(mapToStreetLightDevice)
      }
    }

    return []
  } catch (error) {
    console.error("Error searching street lights:", error)
    return []
  }
}

export async function refreshStreetLightPowerAction(
  imeI_Name: string
): Promise<{ success: boolean; power: string; error?: string }> {
  const WAIT_TIME = process.env.WAIT_TIME || "30"
  const timeoutMs = (Number(WAIT_TIME) + 5) * 1000

  try {
    const projectCode = (await getActiveProjectCode()).trim().toUpperCase()

    const generatedToken = Array.from(Array(15), () =>
      Math.floor(Math.random() * 36).toString(36)
    ).join("")

    const message = JSON.stringify({
      Type: "GetPower",
      TOKEN: generatedToken,
    })

    const body = {
      topic: imeI_Name,
      message: message,
      subscribe: `${projectCode}/${imeI_Name}`,
      wait_time: WAIT_TIME,
    }

    const primaryRes = await fetchMenuApiDetailed<{ result?: boolean; dataReturn?: string }>(
      "control_streetlight",
      "/streetlights/commands/read-data-mqtt",
      {
        method: "POST",
        body: JSON.stringify(body),
        skipProject: true,
        timeoutMs,
      }
    )

    let data = primaryRes.ok ? primaryRes.data : null

    if (!primaryRes.ok && shouldFallbackOnNotFound(primaryRes.status) && primaryRes.apiVersion !== 1) {
      const fallbackRes = await fetchLesApiDetailed<{ result?: boolean; dataReturn?: string }>(
        "/api/v1/streetlights/commands/read-data-mqtt",
        {
          method: "POST",
          body: JSON.stringify(body),
          skipProject: true,
          timeoutMs,
        }
      )
      data = fallbackRes.ok ? fallbackRes.data : null
    }

    if (!data) {
      return { success: false, power: "0", error: "API Failed" }
    }

    // Response format:
    // Success: { result: true, dataReturn: "{\"W\":\"44\", ...}" }
    // Fail: { result: true, dataReturn: "" }
    if (data.result && data.dataReturn) {
      try {
        const parsedData = JSON.parse(data.dataReturn)
        if (parsedData.W) {
          return { success: true, power: parsedData.W }
        }
      } catch (e) {
        console.error("JSON parse error", e)
      }
    }

    return { success: false, power: "0", error: "Read Failed" }
  } catch (error) {
    console.error("Refresh Power Error:", error)
    return { success: false, power: "0", error: "Exception" }
  }
}

export async function sendStreetLightCommandAction(
  imsi: string,
  commandType: "0" | "1", // 0: Close, 1: Open
  dimPercent: string // 0-100
): Promise<{ success: boolean; error?: string; dataReturn?: string }> {
  try {
    const body = {
      type_open: "imsi",
      imsi: imsi,
      command_type: commandType,
      dim_percent: dimPercent,
    }

    const primaryRes = await fetchMenuApiDetailed<{
      result?: boolean
      dataReturn?: string
      success?: boolean
    }>("control_streetlight", "/streetlights/commands/control-rtu", {
      method: "POST",
      body: JSON.stringify(body),
      skipProject: true,
    })

    let data = primaryRes.ok ? primaryRes.data : null

    // Fallback to v1 path only when non-v1 endpoint returns 404/405
    if (!primaryRes.ok && shouldFallbackOnNotFound(primaryRes.status) && primaryRes.apiVersion !== 1) {
      const fallbackRes = await fetchLesApiDetailed<{
        result?: boolean
        dataReturn?: string
        success?: boolean
      }>("/api/v1/streetlights/commands/control-rtu", {
        method: "POST",
        body: JSON.stringify(body),
        skipProject: true,
      })
      data = fallbackRes.ok ? fallbackRes.data : null
    }

    if (!data) {
      return { success: false, error: "API Failed" }
    }

    const isSuccess = data.result === true || data.dataReturn === "true" || data.success === true
    if (isSuccess) {
      return { success: true, dataReturn: String(data.dataReturn ?? "true") }
    }

    return { success: false, error: "Command Failed" }
  } catch (error) {
    console.error("Send Command Error:", error)
    return { success: false, error: "Exception" }
  }
}

const mapToStreetLightLog = (item: unknown): StreetLightLog => {
  const r = (item && typeof item === "object" ? item : {}) as Record<string, unknown>
  return {
    ts: String(r.ts ?? r.TS ?? r.timestamp ?? ""),
    da: (r.da ?? r.DA ?? null) as string | null,
    date: String(r.date ?? r.Date ?? ""),
    time: String(r.time ?? r.Time ?? ""),
    i: String(r.i ?? r.I ?? r.current ?? ""),
    pf: String(r.pf ?? r.PF ?? r.powerFactor ?? r.power_factor ?? ""),
    v: String(r.v ?? r.V ?? r.voltage ?? ""),
    w: String(r.w ?? r.W ?? r.power ?? ""),
  }
}

const normalizeLogRecords = (raw: unknown): Record<string, StreetLightLog> => {
  if (!raw || typeof raw !== "object") return {}
  const normalized: Record<string, StreetLightLog> = {}
  if (Array.isArray(raw)) {
    raw.forEach((item, index) => {
      normalized[String(index + 1)] = mapToStreetLightLog(item)
    })
    return normalized
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value && typeof value === "object") {
      normalized[key] = mapToStreetLightLog(value)
    }
  }
  return normalized
}

export async function getDataLogStreetLightMongoAction(
  imsi: string,
  timestamp_start: string,
  timestamp_end: string
): Promise<Record<string, StreetLightLog>> {
  try {
    const diffDays = Math.max(
      1,
      Math.ceil((Number(timestamp_end) - Number(timestamp_start)) / 86400)
    )
    const body = {
      imsi,
      day: String(diffDays),
      days: String(diffDays),
      timestamp_start,
      timestamp_end,
    }

    const primaryRes = await fetchMenuApiDetailed<GetLogResponse | Record<string, unknown>>(
      "control_streetlight",
      "/streetlights/power-logs",
      {
        method: "POST",
        body: JSON.stringify(body),
        skipProject: true,
      }
    )

    let data = primaryRes.ok ? primaryRes.data : null
    let lastStatus = primaryRes.status

    if (!primaryRes.ok && shouldFallbackOnNotFound(lastStatus) && primaryRes.apiVersion !== 1) {
      const v1Res = await fetchLesApiDetailed<GetLogResponse | Record<string, unknown>>(
        "/api/v1/streetlights/power-logs",
        {
          method: "POST",
          body: JSON.stringify(body),
          skipProject: true,
        }
      )
      data = v1Res.ok ? v1Res.data : null
      lastStatus = v1Res.status
    }

    if (!data && shouldFallbackOnNotFound(lastStatus)) {
      const legacyRes = await fetchLesApiDetailed<GetLogResponse | Record<string, unknown>>(
        "/StreetLight/getDataLogStreetLightMongo",
        {
          method: "POST",
          body: JSON.stringify(body),
          skipProject: true,
        }
      )
      data = legacyRes.ok ? legacyRes.data : null
    }

    if (data && typeof data === "object") {
      if ("result" in data) {
        const res = data as GetLogResponse
        if (res.result && res.dataReturn) {
          return normalizeLogRecords(res.dataReturn)
        }
        return {}
      }
      return normalizeLogRecords(data)
    }
    return {}
  } catch (error) {
    console.error("Get Log Error:", error)
    return {}
  }
}
