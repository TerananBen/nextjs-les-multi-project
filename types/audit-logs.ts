export interface SystemAuditLogItem {
  SN: string
  timestamp: string
  projectName: string
  serviceName: string
  category: string | null
  username: string
  action: string
  httpMethod: string | null
  resource: string
  resourceId: string | null
  isSuccess: boolean | null
  status: string | null
  statusCode: number | null
  ipAddress: string | null
  durationMs: number | null
  details: string | null
  errorMessage: string | null
}

export interface SystemAuditLogDetail extends SystemAuditLogItem {
  userId: string | null
  userRole: string | null
  userAgent: string | null
  correlationId: string | null
  resourceType: string | null
  requestPayload: unknown | null
  requestBody: unknown | null
  responseBody: unknown | null
  oldValues: unknown | null
  newValues: unknown | null
  metadata: unknown | null
}

export interface GetSystemAuditLogsParams {
  fromDate: string
  toDate?: string
  page: number
  pageSize: number
  projectId?: string
  category?: string
  isSuccess?: boolean
  resourceId?: string
  search?: string
}

export interface GetSystemAuditLogsResult {
  success: boolean
  items: SystemAuditLogItem[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
  message?: string
}

export interface GetSystemAuditLogDetailResult {
  success: boolean
  item: SystemAuditLogDetail | null
  message?: string
}
