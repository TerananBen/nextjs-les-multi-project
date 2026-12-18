"use server"

import { fetchLesApiDetailed } from "@/lib/les-api"
import type {
  GetSystemAuditLogDetailResult,
  GetSystemAuditLogsParams,
  GetSystemAuditLogsResult,
  SystemAuditLogDetail,
  SystemAuditLogItem,
} from "@/types/audit-logs"

const toOptionalString = (value: unknown): string | null => {
  if (value === null || value === undefined) return null
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value)
  }
  try {
    const serialized = JSON.stringify(value)
    return serialized && serialized !== "{}" && serialized !== "[]" ? serialized : null
  } catch {
    return null
  }
}

const toOptionalNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

const normalizeAuditLogItem = (raw: unknown, idx: number, page: number): SystemAuditLogItem => {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>

  const rawId =
    obj.SN ??
    obj.sn ??
    obj.id ??
    obj.Id ??
    obj.auditLogId ??
    obj.audit_log_id ??
    obj.logId ??
    obj.log_id

  const timestamp =
    toOptionalString(
      obj.timestamp ??
        obj.Timestamp ??
        obj.createdAt ??
        obj.CreatedAt ??
        obj.created_at ??
        obj.executedAt ??
        obj.ExecutedAt ??
        obj.occurredAt ??
        obj.OccurredAt ??
        obj.loggedAt ??
        obj.LoggedAt ??
        obj.dateTime ??
        obj.date
    ) ?? ""

  const projectName =
    toOptionalString(
      obj.projectName ??
        obj.ProjectName ??
        obj.project_name ??
        obj.projectCode ??
        obj.ProjectCode ??
        obj.project_code ??
        obj.projectId ??
        obj.ProjectId ??
        obj.tenantId ??
        obj.tenant_id
    ) ?? ""

  const category = toOptionalString(
    obj.category ?? obj.Category ?? obj.auditCategory ?? obj.audit_category
  )

  const serviceName =
    toOptionalString(
      obj.serviceName ??
        obj.ServiceName ??
        obj.service_name ??
        obj.service ??
        obj.module ??
        obj.Module ??
        obj.source ??
        obj.Source
    ) ?? ""

  const username =
    toOptionalString(
      obj.username ??
        obj.Username ??
        obj.userName ??
        obj.UserName ??
        obj.user_name ??
        obj.actorName ??
        obj.actor_name ??
        obj.actor ??
        obj.Actor ??
        obj.email ??
        obj.userEmail ??
        obj.userId ??
        obj.UserId ??
        obj.user_id
    ) ?? "-"

  const httpMethod = toOptionalString(
    obj.httpMethod ?? obj.HttpMethod ?? obj.http_method ?? obj.method ?? obj.Method
  )

  const action =
    toOptionalString(
      obj.action ??
        obj.Action ??
        obj.eventType ??
        obj.EventType ??
        obj.event_type ??
        obj.operation ??
        obj.Operation ??
        obj.actionType ??
        obj.action_type
    ) ??
    httpMethod ??
    "-"

  const pathPart = toOptionalString(
    obj.path ??
      obj.Path ??
      obj.requestPath ??
      obj.RequestPath ??
      obj.request_path ??
      obj.endpoint ??
      obj.Endpoint
  )
  const entityName = toOptionalString(
    obj.entityName ??
      obj.EntityName ??
      obj.entity_name ??
      obj.resourceType ??
      obj.ResourceType ??
      obj.resource_type ??
      obj.resource ??
      obj.Resource
  )
  const resourceId = toOptionalString(
    obj.resourceId ??
      obj.ResourceId ??
      obj.resource_id ??
      obj.entityId ??
      obj.EntityId ??
      obj.entity_id ??
      obj.targetId ??
      obj.target_id
  )
  const resource =
    pathPart ||
    (entityName && resourceId ? `${entityName} (${resourceId})` : entityName || resourceId || "-")

  const statusCode = toOptionalNumber(
    obj.statusCode ??
      obj.StatusCode ??
      obj.status_code ??
      obj.httpStatusCode ??
      obj.HttpStatusCode ??
      obj.http_status_code
  )

  const rawStatus = toOptionalString(
    obj.status ?? obj.Status ?? obj.outcome ?? obj.Outcome ?? obj.result ?? obj.Result
  )
  const rawSuccess = obj.isSuccess ?? obj.IsSuccess ?? obj.is_success ?? obj.success ?? obj.Success
  const isSuccess: boolean | null =
    typeof rawSuccess === "boolean"
      ? rawSuccess
      : typeof rawSuccess === "string"
        ? rawSuccess.toLowerCase() === "true"
          ? true
          : rawSuccess.toLowerCase() === "false"
            ? false
            : null
        : null

  let status: string | null = rawStatus
  if (!status) {
    if (isSuccess !== null) {
      status = isSuccess ? "Success" : "Failed"
    } else if (statusCode !== null) {
      status = statusCode >= 200 && statusCode < 400 ? "Success" : "Failed"
    }
  }

  const ipAddress = toOptionalString(
    obj.ipAddress ?? obj.IpAddress ?? obj.ip_address ?? obj.clientIp ?? obj.client_ip ?? obj.ip
  )

  const durationMs = toOptionalNumber(
    obj.durationMs ??
      obj.DurationMs ??
      obj.duration_ms ??
      obj.elapsedMs ??
      obj.ElapsedMs ??
      obj.executionTimeMs ??
      obj.execution_time_ms ??
      obj.duration
  )

  const errorMessage = toOptionalString(
    obj.errorMessage ?? obj.ErrorMessage ?? obj.error_message ?? obj.error ?? obj.Error
  )

  const details = toOptionalString(
    obj.message ??
      obj.Message ??
      obj.description ??
      obj.Description ??
      obj.details ??
      obj.Details ??
      obj.summary ??
      obj.Summary
  )

  const snKey =
    rawId !== undefined && rawId !== null && String(rawId).trim() !== ""
      ? String(rawId).trim()
      : `audit-${page}-${idx + 1}-${timestamp || "na"}`

  return {
    SN: snKey,
    timestamp,
    projectName,
    serviceName,
    category,
    username,
    action,
    httpMethod: httpMethod ? httpMethod.toUpperCase() : null,
    resource,
    resourceId,
    isSuccess,
    status,
    statusCode,
    ipAddress,
    durationMs,
    details,
    errorMessage,
  }
}

const extractPaginatedPayload = (
  raw: unknown,
  fallbackPage: number,
  fallbackPageSize: number
): {
  list: unknown[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
} => {
  if (Array.isArray(raw)) {
    const totalCount = raw.length
    return {
      list: raw,
      totalCount,
      page: fallbackPage,
      pageSize: fallbackPageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / Math.max(1, fallbackPageSize))),
    }
  }

  if (!raw || typeof raw !== "object") {
    return {
      list: [],
      totalCount: 0,
      page: fallbackPage,
      pageSize: fallbackPageSize,
      totalPages: 1,
    }
  }

  const obj = raw as Record<string, unknown>

  // Unwrap nested { data: { items: [...] } } or { dataReturn: { items: [...] } }
  const nestedObj =
    obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj.dataReturn && typeof obj.dataReturn === "object" && !Array.isArray(obj.dataReturn)
        ? (obj.dataReturn as Record<string, unknown>)
        : obj

  const meta =
    (nestedObj.meta && typeof nestedObj.meta === "object"
      ? (nestedObj.meta as Record<string, unknown>)
      : null) ??
    (nestedObj.pagination && typeof nestedObj.pagination === "object"
      ? (nestedObj.pagination as Record<string, unknown>)
      : null) ??
    (obj.meta && typeof obj.meta === "object" ? (obj.meta as Record<string, unknown>) : null) ??
    (obj.pagination && typeof obj.pagination === "object"
      ? (obj.pagination as Record<string, unknown>)
      : null)

  const listCandidate =
    nestedObj.items ??
    nestedObj.Items ??
    nestedObj.data ??
    nestedObj.Data ??
    nestedObj.logs ??
    nestedObj.Logs ??
    nestedObj.records ??
    nestedObj.Records ??
    nestedObj.dataReturn ??
    obj.items ??
    obj.Items ??
    obj.data ??
    obj.Data ??
    obj.dataReturn

  const list = Array.isArray(listCandidate) ? listCandidate : []

  const totalCount =
    toOptionalNumber(
      nestedObj.totalCount ??
        nestedObj.TotalCount ??
        nestedObj.total ??
        nestedObj.Total ??
        nestedObj.totalItems ??
        nestedObj.TotalItems ??
        nestedObj.totalRecords ??
        nestedObj.count ??
        meta?.totalCount ??
        meta?.total ??
        meta?.totalItems ??
        obj.totalCount ??
        obj.TotalCount ??
        obj.total
    ) ?? list.length

  const page =
    toOptionalNumber(nestedObj.page ?? nestedObj.Page ?? meta?.page ?? obj.page) ?? fallbackPage
  const pageSize =
    toOptionalNumber(
      nestedObj.pageSize ??
        nestedObj.PageSize ??
        nestedObj.limit ??
        meta?.pageSize ??
        meta?.limit ??
        obj.pageSize
    ) ?? fallbackPageSize

  const totalPages =
    toOptionalNumber(
      nestedObj.totalPages ?? nestedObj.TotalPages ?? meta?.totalPages ?? obj.totalPages
    ) ?? Math.max(1, Math.ceil(totalCount / Math.max(1, pageSize)))

  return {
    list,
    totalCount,
    page: Math.max(1, page),
    pageSize: Math.max(1, pageSize),
    totalPages: Math.max(1, totalPages),
  }
}

const extractSingleAuditLog = (raw: unknown): unknown | null => {
  if (!raw || typeof raw !== "object") return null
  if (Array.isArray(raw)) return raw.length > 0 ? raw[0] : null
  const obj = raw as Record<string, unknown>
  const nested = obj.data ?? obj.Data ?? obj.dataReturn ?? obj.item ?? obj.Item ?? obj.log ?? obj.Log
  if (nested && typeof nested === "object") {
    if (Array.isArray(nested)) return nested.length > 0 ? nested[0] : null
    return nested
  }
  return Object.keys(obj).length > 0 ? obj : null
}

const parsePossibleJson = (value: unknown): unknown | null => {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return null
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return JSON.parse(trimmed)
      } catch {
        return trimmed
      }
    }
    return trimmed
  }
  if (typeof value === "object") {
    if (Array.isArray(value)) return value.length > 0 ? value : null
    return Object.keys(value as Record<string, unknown>).length > 0 ? value : null
  }
  return value
}

const parseStrictPayload = (value: unknown): unknown | null => {
  if (value === null || value === undefined) return null
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return value
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return JSON.parse(trimmed)
      } catch {
        return value
      }
    }
    return value
  }
  return value
}

const normalizeAuditLogDetail = (raw: unknown): SystemAuditLogDetail => {
  const base = normalizeAuditLogItem(raw, 0, 1)
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>

  const rawRequestPayload =
    obj.requestPayload !== undefined
      ? obj.requestPayload
      : obj.RequestPayload !== undefined
        ? obj.RequestPayload
        : obj.request_payload

  return {
    ...base,
    userId: toOptionalString(obj.userId ?? obj.UserId ?? obj.user_id ?? obj.actorId ?? obj.actor_id),
    userRole: toOptionalString(
      obj.userRole ?? obj.UserRole ?? obj.user_role ?? obj.role ?? obj.Role
    ),
    userAgent: toOptionalString(obj.userAgent ?? obj.UserAgent ?? obj.user_agent),
    correlationId: toOptionalString(
      obj.correlationId ??
        obj.CorrelationId ??
        obj.correlation_id ??
        obj.traceId ??
        obj.TraceId ??
        obj.trace_id ??
        obj.requestId ??
        obj.RequestId ??
        obj.request_id
    ),
    resourceType: toOptionalString(
      obj.resourceType ??
        obj.ResourceType ??
        obj.resource_type ??
        obj.entityName ??
        obj.EntityName ??
        obj.entity_name
    ),
    requestPayload: parseStrictPayload(rawRequestPayload),
    requestBody: parsePossibleJson(
      obj.requestBody ?? obj.RequestBody ?? obj.request_body ?? obj.payload ?? obj.Payload
    ),
    responseBody: parsePossibleJson(
      obj.responseBody ?? obj.ResponseBody ?? obj.response_body ?? obj.response ?? obj.Response
    ),
    oldValues: parsePossibleJson(
      obj.oldValues ?? obj.OldValues ?? obj.old_values ?? obj.before ?? obj.Before
    ),
    newValues: parsePossibleJson(
      obj.newValues ??
        obj.NewValues ??
        obj.new_values ??
        obj.after ??
        obj.After ??
        obj.changes ??
        obj.Changes
    ),
    metadata: parsePossibleJson(
      obj.metadata ?? obj.Metadata ?? obj.extra ?? obj.Extra ?? obj.context ?? obj.Context
    ),
  }
}

export async function getSystemAuditLogDetailAction(
  logId: string,
  fromDate?: string
): Promise<GetSystemAuditLogDetailResult> {
  const trimmedLogId = logId.trim()
  if (!trimmedLogId) {
    return {
      success: false,
      item: null,
      message: "Missing log ID",
    }
  }

  const query = new URLSearchParams()
  if (fromDate) query.set("fromDate", fromDate)
  const endpoint = `/api/v1/shared/audit-logs/${encodeURIComponent(trimmedLogId)}${
    query.toString() ? `?${query.toString()}` : ""
  }`

  const res = await fetchLesApiDetailed<unknown>(endpoint, {
    method: "GET",
    skipProject: true,
  })

  if (!res.ok) {
    return {
      success: false,
      item: null,
      message: `HTTP ${res.status}`,
    }
  }

  const single = extractSingleAuditLog(res.data)
  if (!single) {
    return {
      success: false,
      item: null,
      message: "Not found",
    }
  }

  return {
    success: true,
    item: normalizeAuditLogDetail(single),
  }
}

export async function getSystemAuditLogsAction(
  params: GetSystemAuditLogsParams
): Promise<GetSystemAuditLogsResult> {
  const safePage = Math.max(1, Math.floor(params.page || 1))
  const safePageSize = Math.min(200, Math.max(1, Math.floor(params.pageSize || 10)))

  const query = new URLSearchParams()
  if (params.fromDate) query.set("fromDate", params.fromDate)
  if (params.toDate) query.set("toDate", params.toDate)
  query.set("page", String(safePage))
  query.set("pageSize", String(safePageSize))
  if (params.category && params.category !== "ALL") {
    query.set("category", params.category)
  }
  if (params.projectId && params.projectId !== "ALL") {
    query.set("projectId", params.projectId)
  }
  if (typeof params.isSuccess === "boolean") {
    query.set("isSuccess", String(params.isSuccess))
  }
  if (params.resourceId && params.resourceId.trim()) {
    query.set("resourceId", params.resourceId.trim())
  }
  if (params.search && params.search.trim()) {
    query.set("search", params.search.trim())
  }

  const endpoint = `/api/v1/shared/audit-logs?${query.toString()}`

  const res = await fetchLesApiDetailed<unknown>(endpoint, {
    method: "GET",
    skipProject: true,
  })

  if (!res.ok) {
    return {
      success: false,
      items: [],
      totalCount: 0,
      page: safePage,
      pageSize: safePageSize,
      totalPages: 1,
      message: `HTTP ${res.status}`,
    }
  }

  const extracted = extractPaginatedPayload(res.data, safePage, safePageSize)
  const items = extracted.list.map((entry, idx) =>
    normalizeAuditLogItem(entry, idx, extracted.page)
  )

  return {
    success: true,
    items,
    totalCount: extracted.totalCount,
    page: extracted.page,
    pageSize: extracted.pageSize,
    totalPages: extracted.totalPages,
  }
}
