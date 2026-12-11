"use server"

import { fetchLesApi, fetchLesApiDetailed } from "@/lib/les-api"
import { getActiveProjectCode } from "@/lib/project"
import type {
  GetDataAlertStreetLightResponse,
  AlertSetting,
  SettingAlertStreetLightResponse,
  DailyAlertConfig,
  DailyAlertEmail,
  DailyAlertLanguageOption,
  DailyAlertLogItem,
  TestDailyAlertPayload,
  TriggerDailyAlertPayload,
} from "@/types/setting-system"

interface RawDailyAlertItem {
  projectName?: string
  project_name?: string
  projectCode?: string
  project_code?: string
  projectId?: string
  project_id?: string
  isEnabled?: boolean
  is_enabled?: boolean
  notifyTime?: string
  notify_time?: string
  timeZoneId?: string
  time_zone_id?: string
  language?: string
  rootGroupCode?: string | null
  root_group_code?: string | null
  wattOver?: number | string
  watt_over?: number | string
  wattLess?: number | string
  watt_less?: number | string
  voltOver?: number | string
  volt_over?: number | string
  voltLess?: number | string
  volt_less?: number | string
  isLineEnabled?: boolean
  is_line_enabled?: boolean
  lineAccessToken?: string
  line_access_token?: string
  lineGroupId?: string
  line_group_id?: string
  isTelegramEnabled?: boolean
  is_telegram_enabled?: boolean
  telegramBotToken?: string
  telegram_bot_token?: string
  telegramChatId?: string
  telegram_chat_id?: string
  emails?: unknown[]
  [key: string]: unknown
}

const toNumberOrDefault = (value: unknown, fallback: number): number => {
  if (value === null || value === undefined || value === "") return fallback
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

const toOptionalNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === "") return undefined
  const num = Number(value)
  return Number.isFinite(num) ? num : undefined
}

const normalizeNotifyTime = (value: unknown): string => {
  const raw = String(value ?? "").trim()
  if (!raw) return "08:00"
  const match = raw.match(/^(\d{1,2}):(\d{2})/)
  if (match) {
    return `${match[1].padStart(2, "0")}:${match[2]}`
  }
  return raw
}

const parseEmails = (rawEmails: unknown): DailyAlertEmail[] => {
  if (!Array.isArray(rawEmails)) return []
  const result: DailyAlertEmail[] = []
  for (const entry of rawEmails) {
    if (typeof entry === "string") {
      const trimmed = entry.trim()
      if (trimmed) result.push({ email: trimmed, isEnabled: true })
      continue
    }
    if (entry && typeof entry === "object") {
      const obj = entry as Record<string, unknown>
      const email = String(obj.email ?? obj.address ?? obj.value ?? "").trim()
      if (!email) continue
      const isEnabled =
        obj.isEnabled !== undefined
          ? Boolean(obj.isEnabled)
          : obj.is_enabled !== undefined
            ? Boolean(obj.is_enabled)
            : obj.enabled !== undefined
              ? Boolean(obj.enabled)
              : true
      result.push({ email, isEnabled })
    }
  }
  return result
}

export async function getDailyAlertConfigAction(): Promise<DailyAlertConfig | null> {
  try {
    const activeProjectCode = (await getActiveProjectCode()).trim().toUpperCase()
    const response = await fetchLesApi<
      | RawDailyAlertItem
      | RawDailyAlertItem[]
      | {
          data?: RawDailyAlertItem | RawDailyAlertItem[]
          dataReturn?: RawDailyAlertItem | RawDailyAlertItem[]
        }
    >("/api/schedule/daily-alerts", { method: "GET" })

    if (!response) return null

    let rawList: RawDailyAlertItem[] = []
    if (Array.isArray(response)) {
      rawList = response
    } else if ("data" in response && response.data) {
      rawList = Array.isArray(response.data) ? response.data : [response.data]
    } else if ("dataReturn" in response && response.dataReturn) {
      rawList = Array.isArray(response.dataReturn) ? response.dataReturn : [response.dataReturn]
    } else {
      rawList = [response as RawDailyAlertItem]
    }

    if (!rawList.length) return null

    const matched =
      rawList.find((item) => {
        const code = String(
          item.projectName ??
            item.project_name ??
            item.projectCode ??
            item.project_code ??
            item.projectId ??
            item.project_id ??
            ""
        )
          .trim()
          .toUpperCase()
        return Boolean(activeProjectCode) && code === activeProjectCode
      }) ??
      (rawList.length === 1 &&
      !String(
        rawList[0].projectName ??
          rawList[0].project_name ??
          rawList[0].projectCode ??
          rawList[0].project_code ??
          ""
      ).trim()
        ? rawList[0]
        : null)

    if (!matched) return null

    const rawIsConfigured = matched.isConfigured ?? matched.is_configured
    const isConfigured = rawIsConfigured !== undefined ? Boolean(rawIsConfigured) : true
    const rawRootGroup = matched.rootGroupCode ?? matched.root_group_code

    if (!isConfigured) {
      return {
        isConfigured: false,
        isEnabled: Boolean(matched.isEnabled ?? matched.is_enabled ?? false),
        notifyTime: "",
        timeZoneId: String(matched.timeZoneId ?? matched.time_zone_id ?? "SE Asia Standard Time"),
        language: "",
        rootGroupCode:
          rawRootGroup !== undefined && rawRootGroup !== null && String(rawRootGroup).trim() !== ""
            ? String(rawRootGroup)
            : null,
        wattOver: 0,
        wattLess: 0,
        voltOver: 0,
        voltLess: 0,
        isLineEnabled: false,
        lineAccessToken: "",
        lineGroupId: "",
        isTelegramEnabled: false,
        telegramBotToken: "",
        telegramChatId: "",
        emails: [],
      }
    }

    return {
      isConfigured: true,
      isEnabled: Boolean(matched.isEnabled ?? matched.is_enabled ?? true),
      notifyTime: normalizeNotifyTime(matched.notifyTime ?? matched.notify_time),
      timeZoneId: String(matched.timeZoneId ?? matched.time_zone_id ?? "SE Asia Standard Time"),
      language: String(matched.language ?? "").trim(),
      rootGroupCode:
        rawRootGroup !== undefined && rawRootGroup !== null && String(rawRootGroup).trim() !== ""
          ? String(rawRootGroup)
          : null,
      wattOver: toNumberOrDefault(matched.wattOver ?? matched.watt_over, 0),
      wattLess: toNumberOrDefault(matched.wattLess ?? matched.watt_less, 0),
      voltOver: toNumberOrDefault(matched.voltOver ?? matched.volt_over, 0),
      voltLess: toNumberOrDefault(matched.voltLess ?? matched.volt_less, 0),
      isLineEnabled: Boolean(matched.isLineEnabled ?? matched.is_line_enabled ?? false),
      lineAccessToken: String(matched.lineAccessToken ?? matched.line_access_token ?? ""),
      lineGroupId: String(matched.lineGroupId ?? matched.line_group_id ?? ""),
      isTelegramEnabled: Boolean(matched.isTelegramEnabled ?? matched.is_telegram_enabled ?? false),
      telegramBotToken: String(matched.telegramBotToken ?? matched.telegram_bot_token ?? ""),
      telegramChatId: String(matched.telegramChatId ?? matched.telegram_chat_id ?? ""),
      emails: parseEmails(matched.emails),
    }
  } catch (error) {
    console.error("Error fetching daily alert config:", error)
    return null
  }
}

export async function updateDailyAlertConfigAction(
  payload: DailyAlertConfig
): Promise<{ success: boolean; message?: string }> {
  try {
    const body: DailyAlertConfig = {
      isEnabled: Boolean(payload.isEnabled),
      notifyTime: normalizeNotifyTime(payload.notifyTime),
      timeZoneId: payload.timeZoneId || "SE Asia Standard Time",
      language: (payload.language || "th").trim(),
      rootGroupCode: payload.rootGroupCode ?? null,
      wattOver: toNumberOrDefault(payload.wattOver, 0),
      wattLess: toNumberOrDefault(payload.wattLess, 0),
      voltOver: toNumberOrDefault(payload.voltOver, 0),
      voltLess: toNumberOrDefault(payload.voltLess, 0),
      isLineEnabled: Boolean(payload.isLineEnabled),
      lineAccessToken: (payload.lineAccessToken || "").trim(),
      lineGroupId: (payload.lineGroupId || "").trim(),
      isTelegramEnabled: Boolean(payload.isTelegramEnabled),
      telegramBotToken: (payload.telegramBotToken || "").trim(),
      telegramChatId: (payload.telegramChatId || "").trim(),
      emails: payload.emails
        .map((e) => ({
          email: e.email.trim(),
          isEnabled: Boolean(e.isEnabled),
        }))
        .filter((e) => e.email.length > 0),
    }

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>("/api/schedule/daily-alerts", {
      method: "PUT",
      body: JSON.stringify(body),
    })

    if (!res.ok) {
      return { success: false, message: `HTTP ${res.status}` }
    }

    if (res.data && (res.data.result === false || res.data.success === false)) {
      return { success: false, message: res.data.message }
    }

    return { success: true, message: res.data?.message }
  } catch (error) {
    console.error("Error updating daily alert config:", error)
    return { success: false }
  }
}

export async function testDailyAlertAction(
  payload: TestDailyAlertPayload
): Promise<{ success: boolean; message?: string }> {
  try {
    const trimmedMessage = payload.customMessage?.trim() || ""
    const body: TestDailyAlertPayload = {
      sendLine: Boolean(payload.sendLine),
      sendTelegram: Boolean(payload.sendTelegram),
      sendEmail: Boolean(payload.sendEmail),
      customMessage: trimmedMessage ? trimmedMessage : null,
    }

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>("/api/schedule/daily-alerts/test", {
      method: "POST",
      body: JSON.stringify(body),
      timeoutMs: 30000,
    })

    if (!res.ok) {
      return { success: false, message: `HTTP ${res.status}` }
    }

    if (res.data && (res.data.result === false || res.data.success === false)) {
      return { success: false, message: res.data.message }
    }

    return { success: true, message: res.data?.message }
  } catch (error) {
    console.error("Error testing daily alert:", error)
    return { success: false }
  }
}

export async function triggerDailyAlertAction(
  payload: TriggerDailyAlertPayload
): Promise<{ success: boolean; message?: string }> {
  try {
    const trimmedDate = payload.targetDate?.trim() || ""
    const body: TriggerDailyAlertPayload = {
      targetDate: trimmedDate ? trimmedDate : null,
    }

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>("/api/schedule/daily-alerts/trigger", {
      method: "POST",
      body: JSON.stringify(body),
      timeoutMs: 30000,
    })

    if (!res.ok) {
      return { success: false, message: `HTTP ${res.status}` }
    }

    if (res.data && (res.data.result === false || res.data.success === false)) {
      return { success: false, message: res.data.message }
    }

    return { success: true, message: res.data?.message }
  } catch (error) {
    console.error("Error triggering daily alert:", error)
    return { success: false }
  }
}

export async function getDailyAlertLanguagesAction(): Promise<DailyAlertLanguageOption[]> {
  try {
    const response = await fetchLesApi<
      | unknown[]
      | { data?: unknown[]; dataReturn?: unknown[]; languages?: unknown[] }
    >("/api/schedule/daily-alerts/languages", { method: "GET" })

    let rawList: unknown[] = []
    if (Array.isArray(response)) {
      rawList = response
    } else if (response && typeof response === "object") {
      const obj = response as { data?: unknown[]; dataReturn?: unknown[]; languages?: unknown[] }
      if (Array.isArray(obj.data)) rawList = obj.data
      else if (Array.isArray(obj.dataReturn)) rawList = obj.dataReturn
      else if (Array.isArray(obj.languages)) rawList = obj.languages
    }

    const mapped: DailyAlertLanguageOption[] = []
    const seen = new Set<string>()

    for (const item of rawList) {
      if (typeof item === "string") {
        const code = item.trim()
        if (code && !seen.has(code)) {
          seen.add(code)
          mapped.push({ code, label: code.toUpperCase() })
        }
        continue
      }
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>
        const code = String(
          obj.languageCode ??
            obj.language_code ??
            obj.code ??
            obj.value ??
            obj.language ??
            obj.id ??
            obj.key ??
            ""
        ).trim()
        if (!code || seen.has(code)) continue
        const label = String(
          obj.languageName ??
            obj.language_name ??
            obj.nativeName ??
            obj.native_name ??
            obj.displayName ??
            obj.display_name ??
            obj.label ??
            obj.name ??
            code.toUpperCase()
        ).trim()
        const isDefault = Boolean(obj.isDefault ?? obj.is_default ?? false)
        seen.add(code)
        mapped.push({ code, label: label || code, isDefault })
      }
    }

    return mapped
  } catch (error) {
    console.error("Error fetching daily alert languages:", error)
    return []
  }
}

export async function getDailyAlertLogsAction(limit: number = 100): Promise<DailyAlertLogItem[]> {
  try {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)))
    const response = await fetchLesApi<
      | unknown[]
      | { data?: unknown[]; dataReturn?: unknown[]; items?: unknown[]; logs?: unknown[] }
    >(`/api/schedule/daily-alerts/logs?limit=${safeLimit}`, { method: "GET" })

    let rawList: unknown[] = []
    if (Array.isArray(response)) {
      rawList = response
    } else if (response && typeof response === "object") {
      const obj = response as {
        data?: unknown[]
        dataReturn?: unknown[]
        items?: unknown[]
        logs?: unknown[]
      }
      if (Array.isArray(obj.data)) rawList = obj.data
      else if (Array.isArray(obj.dataReturn)) rawList = obj.dataReturn
      else if (Array.isArray(obj.items)) rawList = obj.items
      else if (Array.isArray(obj.logs)) rawList = obj.logs
    }

    return rawList.map((entry, idx): DailyAlertLogItem => {
      const obj = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>
      const id = String(obj.id ?? obj.logId ?? obj.log_id ?? `log-${idx + 1}`)
      const projectName = String(obj.projectName ?? obj.project_name ?? "")
      const targetDate = String(obj.targetDate ?? obj.target_date ?? "")
      const rawStatus =
        obj.status ??
        obj.resultStatus ??
        obj.result_status ??
        (obj.isSuccess === true || obj.success === true
          ? "Success"
          : obj.isSuccess === false || obj.success === false
            ? "Failed"
            : "")
      const status = String(rawStatus || "-")

      const rawLineStatus = obj.lineStatus ?? obj.line_status
      const lineStatus =
        rawLineStatus !== null && rawLineStatus !== undefined && String(rawLineStatus).trim() !== ""
          ? String(rawLineStatus).trim()
          : null

      const rawTelegramStatus = obj.telegramStatus ?? obj.telegram_status
      const telegramStatus =
        rawTelegramStatus !== null &&
        rawTelegramStatus !== undefined &&
        String(rawTelegramStatus).trim() !== ""
          ? String(rawTelegramStatus).trim()
          : null

      const emailSuccessCount = toNumberOrDefault(
        obj.emailSuccessCount ?? obj.email_success_count,
        0
      )
      const emailFailedCount = toNumberOrDefault(
        obj.emailFailedCount ?? obj.email_failed_count,
        0
      )

      const rawPreview = obj.messagePreview ?? obj.message_preview
      const messagePreview =
        rawPreview !== null && rawPreview !== undefined && String(rawPreview).trim() !== ""
          ? String(rawPreview).trim()
          : null

      const rawError = obj.errorMessage ?? obj.error_message ?? obj.error
      const errorMessage =
        rawError !== null && rawError !== undefined && String(rawError).trim() !== ""
          ? String(rawError).trim()
          : null

      const durationMs = toOptionalNumber(obj.durationMs ?? obj.duration_ms)
      const executedAt = String(
        obj.executedAt ??
          obj.executed_at ??
          obj.sentAt ??
          obj.sent_at ??
          obj.createdAt ??
          obj.created_at ??
          obj.timestamp ??
          ""
      )

      return {
        id,
        projectName,
        targetDate,
        status,
        lineStatus,
        telegramStatus,
        emailSuccessCount,
        emailFailedCount,
        messagePreview,
        errorMessage,
        durationMs,
        executedAt,
      }
    })
  } catch (error) {
    console.error("Error fetching daily alert logs:", error)
    return []
  }
}

export async function getDataAlertStreetLightAction(): Promise<AlertSetting[]> {
  try {
    // 1. Modern versioned endpoint
    const modernData = await fetchLesApi<GetDataAlertStreetLightResponse>(
      "/api/v1/streetlights/settings/alert",
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    )

    if (modernData?.result && Array.isArray(modernData.dataReturn)) {
      return modernData.dataReturn
    }

    // 2. Fallback to legacy route
    const legacyData = await fetchLesApi<GetDataAlertStreetLightResponse>(
      "/StreetLight/getDataAlertStreetLight",
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    )

    if (legacyData?.result && Array.isArray(legacyData.dataReturn)) {
      return legacyData.dataReturn
    }

    return []
  } catch (error) {
    console.error("Error fetching alert settings:", error)
    return []
  }
}

export async function settingAlertStreetLightAction(
  settings: AlertSetting[]
): Promise<{ success: boolean; error?: string }> {
  try {
    // Generate timestamp: YYYY-M-D H:m:s (No padding as per legacy format)
    const today = new Date()
    const date = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
    const time = `${today.getHours()}:${today.getMinutes()}:${today.getSeconds()}`
    const dateTime = `${date} ${time}`

    const updatedSettings = settings.map((item) => ({
      ...item,
      last_update: dateTime,
    }))

    const body = {
      list_value: JSON.stringify(updatedSettings),
    }

    // 1. Modern versioned endpoint
    const modernRes = await fetchLesApi<SettingAlertStreetLightResponse>(
      "/api/v1/streetlights/settings/setting-alert",
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    )

    if (modernRes?.result && modernRes.dataReturn === true) {
      return { success: true }
    }

    // 2. Fallback to legacy endpoint
    const legacyRes = await fetchLesApi<SettingAlertStreetLightResponse>(
      "/StreetLight/settingAlertStreetLight",
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    )

    if (legacyRes?.result && legacyRes.dataReturn === true) {
      return { success: true }
    }

    return { success: false, error: "Operation failed (dataReturn false)" }
  } catch (error) {
    console.error("Error saving alert settings:", error)
    return { success: false, error: "Exception occurred" }
  }
}
