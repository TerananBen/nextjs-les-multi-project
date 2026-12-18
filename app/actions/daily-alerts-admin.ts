"use server"

import { fetchLesApi, fetchLesApiDetailed } from "@/lib/les-api"
import type {
  DailyAlertAdminItem,
  DailyAlertConfig,
  DailyAlertEmail,
  DailyAlertLogItem,
  DailyAlertTemplateItem,
  SaveDailyAlertTemplatePayload,
  TestDailyAlertPayload,
  TriggerDailyAlertPayload,
} from "@/types/setting-system"

const toNumberOrDefault = (value: unknown, fallback: number): number => {
  if (value === null || value === undefined || value === "") return fallback
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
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

const toBool = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === "boolean") return value
  if (typeof value === "number") return value !== 0
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase()
    if (lower === "true" || lower === "1" || lower === "y" || lower === "yes") return true
    if (lower === "false" || lower === "0" || lower === "n" || lower === "no") return false
  }
  return fallback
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
      const email = String(
        obj.email ?? obj.Email ?? obj.address ?? obj.Address ?? obj.value ?? ""
      ).trim()
      if (!email) continue
      const rawEnabled =
        obj.isEnabled ?? obj.IsEnabled ?? obj.is_enabled ?? obj.enabled ?? obj.Enabled
      const isEnabled = rawEnabled !== undefined ? toBool(rawEnabled, true) : true
      result.push({ email, isEnabled })
    }
  }
  return result
}

const normalizeAdminAlertItem = (raw: unknown, idx: number): DailyAlertAdminItem => {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const projectName = String(
    obj.projectName ?? obj.project_name ?? obj.projectCode ?? obj.project_code ?? ""
  ).trim()
  const rawRootGroup = obj.rootGroupCode ?? obj.root_group_code

  return {
    id: (obj.id as number | string) ?? (projectName || `alert-${idx + 1}`),
    projectName,
    isConfigured: Boolean(obj.isConfigured ?? obj.is_configured ?? true),
    isEnabled: Boolean(obj.isEnabled ?? obj.is_enabled ?? false),
    notifyTime: normalizeNotifyTime(obj.notifyTime ?? obj.notify_time),
    timeZoneId: String(obj.timeZoneId ?? obj.time_zone_id ?? "SE Asia Standard Time"),
    hangfireJobId: obj.hangfireJobId ? String(obj.hangfireJobId) : null,
    language: String(obj.language ?? "th").trim() || "th",
    rootGroupCode:
      rawRootGroup !== undefined && rawRootGroup !== null && String(rawRootGroup).trim() !== ""
        ? String(rawRootGroup)
        : null,
    wattOver: toNumberOrDefault(obj.wattOver ?? obj.watt_over, 300),
    wattLess: toNumberOrDefault(obj.wattLess ?? obj.watt_less, 0),
    voltOver: toNumberOrDefault(obj.voltOver ?? obj.volt_over, 260),
    voltLess: toNumberOrDefault(obj.voltLess ?? obj.volt_less, 180),
    isLineEnabled: Boolean(obj.isLineEnabled ?? obj.is_line_enabled ?? false),
    lineAccessToken: String(obj.lineAccessToken ?? obj.line_access_token ?? ""),
    lineGroupId: String(obj.lineGroupId ?? obj.line_group_id ?? ""),
    isTelegramEnabled: Boolean(obj.isTelegramEnabled ?? obj.is_telegram_enabled ?? false),
    telegramBotToken: String(obj.telegramBotToken ?? obj.telegram_bot_token ?? ""),
    telegramChatId: String(obj.telegramChatId ?? obj.telegram_chat_id ?? ""),
    emails: parseEmails(obj.emails),
    lastRunAt: obj.lastRunAt ? String(obj.lastRunAt) : null,
    lastRunStatus: obj.lastRunStatus ? String(obj.lastRunStatus) : null,
    lastRunMessage: obj.lastRunMessage ? String(obj.lastRunMessage) : null,
    createdAt: obj.createdAt ? String(obj.createdAt) : null,
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : null,
  }
}

const normalizeTemplateItem = (raw: unknown, idx: number): DailyAlertTemplateItem => {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const languageCode = String(obj.languageCode ?? obj.language_code ?? obj.code ?? "").trim()
  return {
    id: (obj.id as number | string) ?? (languageCode || `lang-${idx + 1}`),
    languageCode,
    languageName: String(obj.languageName ?? obj.language_name ?? obj.name ?? languageCode),
    isEnabled: Boolean(obj.isEnabled ?? obj.is_enabled ?? true),
    isDefault: Boolean(obj.isDefault ?? obj.is_default ?? false),
    emailSubjectTemplate: String(obj.emailSubjectTemplate ?? obj.email_subject_template ?? ""),
    messageTemplate: String(obj.messageTemplate ?? obj.message_template ?? ""),
    testEmailSubjectTemplate: String(
      obj.testEmailSubjectTemplate ?? obj.test_email_subject_template ?? ""
    ),
    testMessageTemplate: String(obj.testMessageTemplate ?? obj.test_message_template ?? ""),
    createdAt: obj.createdAt ? String(obj.createdAt) : null,
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : null,
  }
}

const extractArray = (response: unknown): unknown[] => {
  if (Array.isArray(response)) return response
  if (response && typeof response === "object") {
    const obj = response as Record<string, unknown>
    if (Array.isArray(obj.data)) return obj.data
    if (Array.isArray(obj.dataReturn)) return obj.dataReturn
    if (Array.isArray(obj.items)) return obj.items
  }
  return []
}

const extractObject = (response: unknown): Record<string, unknown> | null => {
  if (!response || typeof response !== "object" || Array.isArray(response)) return null
  const obj = response as Record<string, unknown>
  if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    return obj.data as Record<string, unknown>
  }
  if (obj.dataReturn && typeof obj.dataReturn === "object" && !Array.isArray(obj.dataReturn)) {
    return obj.dataReturn as Record<string, unknown>
  }
  return obj
}

/**
 * GET /api/schedule/daily-alerts/admin
 */
export async function getAdminDailyAlertsAction(): Promise<DailyAlertAdminItem[]> {
  try {
    const response = await fetchLesApi<unknown>("/api/schedule/daily-alerts/admin", {
      method: "GET",
    })
    return extractArray(response).map(normalizeAdminAlertItem)
  } catch (error) {
    console.error("Error fetching admin daily alerts:", error)
    return []
  }
}

/**
 * GET /api/schedule/daily-alerts/admin/${project_code}
 */
export async function getAdminDailyAlertDetailAction(
  projectCode: string
): Promise<DailyAlertAdminItem | null> {
  try {
    const cleanCode = projectCode.trim()
    if (!cleanCode) return null
    const response = await fetchLesApi<unknown>(
      `/api/schedule/daily-alerts/admin/${encodeURIComponent(cleanCode)}`,
      { method: "GET" }
    )
    const obj = extractObject(response)
    if (!obj) return null
    return normalizeAdminAlertItem(obj, 0)
  } catch (error) {
    console.error(`Error fetching admin daily alert detail (${projectCode}):`, error)
    return null
  }
}

/**
 * PUT /api/schedule/daily-alerts/admin/${project_code}
 */
export async function updateAdminDailyAlertAction(
  projectCode: string,
  payload: DailyAlertConfig
): Promise<{ success: boolean; message?: string }> {
  try {
    const cleanCode = projectCode.trim()
    if (!cleanCode) return { success: false, message: "Missing project code" }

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
    }>(`/api/schedule/daily-alerts/admin/${encodeURIComponent(cleanCode)}`, {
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
    console.error(`Error updating admin daily alert (${projectCode}):`, error)
    return { success: false }
  }
}

/**
 * PATCH /api/schedule/daily-alerts/admin/${projectName}/toggle
 */
export async function toggleAdminDailyAlertAction(
  projectName: string,
  nextEnabled?: boolean
): Promise<{ success: boolean; isEnabled?: boolean; message?: string }> {
  try {
    const cleanName = projectName.trim()
    if (!cleanName) return { success: false, message: "Missing project name" }

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      isEnabled?: boolean
      message?: string
      data?: { isEnabled?: boolean }
    }>(`/api/schedule/daily-alerts/admin/${encodeURIComponent(cleanName)}/toggle`, {
      method: "PATCH",
      ...(nextEnabled !== undefined ? { body: JSON.stringify({ isEnabled: nextEnabled }) } : {}),
    })

    if (!res.ok) {
      return { success: false, message: `HTTP ${res.status}` }
    }
    if (res.data && (res.data.result === false || res.data.success === false)) {
      return { success: false, message: res.data.message }
    }
    const returnedEnabled =
      res.data?.isEnabled !== undefined
        ? Boolean(res.data.isEnabled)
        : res.data?.data?.isEnabled !== undefined
          ? Boolean(res.data.data.isEnabled)
          : nextEnabled
    return { success: true, isEnabled: returnedEnabled, message: res.data?.message }
  } catch (error) {
    console.error(`Error toggling admin daily alert (${projectName}):`, error)
    return { success: false }
  }
}

/**
 * POST /api/schedule/daily-alerts/admin/${project_code}/test
 */
export async function testAdminDailyAlertAction(
  projectCode: string,
  payload: TestDailyAlertPayload
): Promise<{ success: boolean; message?: string }> {
  try {
    const cleanCode = projectCode.trim()
    if (!cleanCode) return { success: false, message: "Missing project code" }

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
    }>(`/api/schedule/daily-alerts/admin/${encodeURIComponent(cleanCode)}/test`, {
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
    console.error(`Error testing admin daily alert (${projectCode}):`, error)
    return { success: false }
  }
}

/**
 * POST /api/schedule/daily-alerts/admin/${project_code}/trigger
 */
export async function triggerAdminDailyAlertAction(
  projectCode: string,
  payload: TriggerDailyAlertPayload
): Promise<{ success: boolean; message?: string }> {
  try {
    const cleanCode = projectCode.trim()
    if (!cleanCode) return { success: false, message: "Missing project code" }

    const trimmedDate = payload.targetDate?.trim() || ""
    const body: TriggerDailyAlertPayload = {
      targetDate: trimmedDate ? trimmedDate : null,
    }

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>(`/api/schedule/daily-alerts/admin/${encodeURIComponent(cleanCode)}/trigger`, {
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
    console.error(`Error triggering admin daily alert (${projectCode}):`, error)
    return { success: false }
  }
}

/**
 * GET /api/schedule/daily-alerts/admin/languages
 */
export async function getAdminAlertTemplatesAction(): Promise<DailyAlertTemplateItem[]> {
  try {
    const response = await fetchLesApi<unknown>("/api/schedule/daily-alerts/admin/languages", {
      method: "GET",
    })
    return extractArray(response).map(normalizeTemplateItem)
  } catch (error) {
    console.error("Error fetching admin alert templates:", error)
    return []
  }
}

/**
 * GET /api/schedule/daily-alerts/admin/languages/${languageCode}
 */
export async function getAdminAlertTemplateDetailAction(
  languageCode: string
): Promise<DailyAlertTemplateItem | null> {
  try {
    const cleanCode = languageCode.trim()
    if (!cleanCode) return null
    const response = await fetchLesApi<unknown>(
      `/api/schedule/daily-alerts/admin/languages/${encodeURIComponent(cleanCode)}`,
      { method: "GET" }
    )
    const obj = extractObject(response)
    if (!obj) return null
    return normalizeTemplateItem(obj, 0)
  } catch (error) {
    console.error(`Error fetching alert template detail (${languageCode}):`, error)
    return null
  }
}

/**
 * Add:  POST /api/schedule/daily-alerts/admin/languages
 * Edit: PUT  /api/schedule/daily-alerts/admin/languages/${languageCode}
 */
export async function saveAdminAlertTemplateAction(
  languageCode: string,
  payload: SaveDailyAlertTemplatePayload,
  isEdit: boolean = false
): Promise<{ success: boolean; message?: string }> {
  try {
    const cleanCode = languageCode.trim().toLowerCase()
    if (!cleanCode) return { success: false, message: "Missing language code" }

    const body = {
      languageCode: cleanCode,
      languageName: payload.languageName.trim(),
      isEnabled: Boolean(payload.isEnabled),
      isDefault: Boolean(payload.isDefault),
      emailSubjectTemplate: payload.emailSubjectTemplate,
      messageTemplate: payload.messageTemplate,
      testEmailSubjectTemplate: payload.testEmailSubjectTemplate,
      testMessageTemplate: payload.testMessageTemplate,
    }

    const endpoint = isEdit
      ? `/api/schedule/daily-alerts/admin/languages/${encodeURIComponent(cleanCode)}`
      : "/api/schedule/daily-alerts/admin/languages"

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>(endpoint, {
      method: isEdit ? "PUT" : "POST",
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
    console.error(`Error saving alert template (${languageCode}):`, error)
    return { success: false }
  }
}

/**
 * DELETE /api/schedule/daily-alerts/admin/languages/${languageCode}
 */
export async function deleteAdminAlertTemplateAction(
  languageCode: string
): Promise<{ success: boolean; message?: string }> {
  try {
    const cleanCode = languageCode.trim().toLowerCase()
    if (!cleanCode) return { success: false, message: "Missing language code" }

    const res = await fetchLesApiDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>(`/api/schedule/daily-alerts/admin/languages/${encodeURIComponent(cleanCode)}`, {
      method: "DELETE",
    })

    if (!res.ok) {
      return { success: false, message: `HTTP ${res.status}` }
    }
    if (res.data && (res.data.result === false || res.data.success === false)) {
      return { success: false, message: res.data.message }
    }
    return { success: true, message: res.data?.message }
  } catch (error) {
    console.error(`Error deleting alert template (${languageCode}):`, error)
    return { success: false }
  }
}

/**
 * GET /api/schedule/daily-alerts/admin/logs?projectName=${project_code}&limit=${limit}
 */
export async function getAdminDailyAlertLogsAction(
  projectName?: string,
  limit: number = 100
): Promise<{ success: boolean; logs: DailyAlertLogItem[]; message?: string }> {
  try {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)))
    const params = new URLSearchParams()
    const cleanProject = (projectName || "").trim()
    if (cleanProject && cleanProject.toUpperCase() !== "ALL") {
      params.set("projectName", cleanProject)
    }
    params.set("limit", String(safeLimit))

    const res = await fetchLesApiDetailed<unknown>(
      `/api/schedule/daily-alerts/admin/logs?${params.toString()}`,
      { method: "GET" }
    )

    if (!res.ok) {
      return { success: false, logs: [], message: `HTTP ${res.status}` }
    }

    const response = res.data
    let rawList = extractArray(response)
    if (rawList.length === 0 && response && typeof response === "object") {
      const obj = response as Record<string, unknown>
      if (Array.isArray(obj.logs)) rawList = obj.logs
    }

    const logs = rawList.map((entry, idx): DailyAlertLogItem => {
      const obj = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>
      const id = String(obj.id ?? obj.logId ?? obj.log_id ?? `log-${idx + 1}`)
      const proj = String(obj.projectName ?? obj.project_name ?? "")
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

      const rawMessagePreview = obj.messagePreview ?? obj.message_preview
      const messagePreview =
        rawMessagePreview !== null &&
        rawMessagePreview !== undefined &&
        String(rawMessagePreview).trim() !== ""
          ? String(rawMessagePreview).trim()
          : null

      const rawErrorMessage = obj.errorMessage ?? obj.error_message
      const errorMessage =
        rawErrorMessage !== null &&
        rawErrorMessage !== undefined &&
        String(rawErrorMessage).trim() !== ""
          ? String(rawErrorMessage).trim()
          : null

      const rawDuration = obj.durationMs ?? obj.duration_ms
      const durationMs =
        rawDuration !== null && rawDuration !== undefined && Number.isFinite(Number(rawDuration))
          ? Number(rawDuration)
          : undefined

      const executedAt = String(
        obj.executedAt ?? obj.executed_at ?? obj.createdAt ?? obj.created_at ?? ""
      )

      return {
        id,
        projectName: proj,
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

    return { success: true, logs }
  } catch (error) {
    console.error("Error fetching admin daily alert logs:", error)
    return { success: false, logs: [] }
  }
}
