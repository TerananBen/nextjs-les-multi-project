"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Code2,
  Info,
  Loader2,
  User,
  XCircle,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { getSystemAuditLogDetailAction } from "@/app/actions/audit-logs"
import type { SystemAuditLogDetail, SystemAuditLogItem } from "@/types/audit-logs"
import { cn } from "@/lib/utils"

interface AuditLogDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  log: SystemAuditLogItem | null
  fromDate?: string
}

const formatDuration = (ms: number | null): string => {
  if (ms === null || ms === undefined) return "-"
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`
  return `${ms.toLocaleString()} ms`
}

const formatJsonDisplay = (value: unknown): string => {
  if (typeof value === "string") return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export const classifyAuditStatus = (
  status: string | null,
  statusCode: number | null,
  isSuccess: boolean | null
): "SUCCESS" | "FAILED" | "WARNING" | "OTHER" => {
  if (isSuccess === false) return "FAILED"
  if (isSuccess === true) return "SUCCESS"
  if (statusCode !== null) {
    if (statusCode >= 200 && statusCode < 300) return "SUCCESS"
    if (statusCode >= 300 && statusCode < 400) return "WARNING"
    if (statusCode >= 400) return "FAILED"
  }
  if (!status || status === "-") return "OTHER"
  const lower = status.toLowerCase()
  if (
    lower.includes("success") ||
    lower.includes("ok") ||
    lower.includes("complete") ||
    lower === "true"
  ) {
    return "SUCCESS"
  }
  if (
    lower.includes("fail") ||
    lower.includes("error") ||
    lower.includes("denied") ||
    lower === "false"
  ) {
    return "FAILED"
  }
  if (lower.includes("warn") || lower.includes("partial")) return "WARNING"
  return "OTHER"
}

const DetailSectionCard = ({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) => (
  <div className="rounded-lg border border-border bg-card overflow-hidden">
    <div className="flex items-center gap-2 bg-muted/40 px-3.5 py-2 border-b border-border">
      <span className="text-muted-foreground shrink-0">{icon}</span>
      <h4 className="text-xs font-semibold text-foreground">{title}</h4>
    </div>
    <dl className="divide-y divide-border/60">{children}</dl>
  </div>
)

const DetailFieldRow = ({
  label,
  value,
  mono = false,
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-0.5 sm:gap-3 px-3.5 py-2.5 items-baseline">
    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
    <dd
      className={cn(
        "text-xs sm:text-sm text-foreground break-all leading-relaxed min-w-0",
        mono && "font-mono text-xs"
      )}
    >
      {value || "-"}
    </dd>
  </div>
)

const JsonSection = ({ label, data }: { label: string; data: unknown }) => (
  <div className="rounded-lg border border-border bg-card overflow-hidden">
    <div className="flex items-center gap-2 bg-muted/40 px-3.5 py-2 border-b border-border">
      <Code2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <h4 className="text-xs font-semibold text-foreground">{label}</h4>
    </div>
    <pre className="p-3.5 text-xs font-mono text-foreground overflow-x-auto max-h-56 whitespace-pre-wrap break-all bg-muted/20">
      {formatJsonDisplay(data)}
    </pre>
  </div>
)

export const AuditLogDetailDialog = ({
  open,
  onOpenChange,
  log,
  fromDate,
}: AuditLogDetailDialogProps) => {
  const t = useTranslations("SystemAuditLogs")
  const locale = useLocale()

  const [detail, setDetail] = React.useState<SystemAuditLogDetail | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const requestIdRef = React.useRef(0)

  React.useEffect(() => {
    if (!open || !log) {
      setDetail(null)
      setLoadError(null)
      setLoading(false)
      return
    }

    const canFetchById = Boolean(log.SN) && !log.SN.startsWith("audit-")
    if (!canFetchById) {
      setDetail(null)
      setLoadError(null)
      setLoading(false)
      return
    }

    const reqId = ++requestIdRef.current
    setDetail(null)
    setLoadError(null)
    setLoading(true)

    const run = async () => {
      try {
        const res = await getSystemAuditLogDetailAction(log.SN, fromDate)
        if (reqId !== requestIdRef.current) return
        if (res.success && res.item) {
          setDetail(res.item)
        } else {
          setLoadError(res.message ? `${t("detailLoadError")}: ${res.message}` : t("detailLoadError"))
        }
      } catch {
        if (reqId === requestIdRef.current) {
          setLoadError(t("detailLoadError"))
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false)
        }
      }
    }

    void run()
  }, [open, log, fromDate, t])

  const activeData: SystemAuditLogItem | null = detail ?? log

  const formattedTimestamp = React.useMemo(() => {
    if (!activeData?.timestamp) return "-"
    const date = new Date(activeData.timestamp)
    if (Number.isNaN(date.getTime())) return activeData.timestamp
    return date.toLocaleString(locale === "th" ? "th-TH" : "en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
  }, [activeData?.timestamp, locale])

  const statusKind = activeData
    ? classifyAuditStatus(activeData.status, activeData.statusCode, activeData.isSuccess)
    : "OTHER"

  const statusLabel =
    statusKind === "SUCCESS"
      ? t("statusSuccess")
      : statusKind === "FAILED"
        ? t("statusFailed")
        : statusKind === "WARNING"
          ? t("statusWarning")
          : activeData?.status || "-"

  const statusDisplay =
    activeData?.statusCode !== null && activeData?.statusCode !== undefined
      ? `${activeData.statusCode} ${statusLabel}`.trim()
      : statusLabel

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="text-base font-semibold">{t("detailTitle")}</DialogTitle>
            {activeData && (
              <Badge
                variant="outline"
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap",
                  statusKind === "SUCCESS" &&
                    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                  statusKind === "FAILED" && "border-destructive/30 bg-destructive/10 text-destructive",
                  statusKind === "WARNING" &&
                    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                  statusKind === "OTHER" && "border-border bg-muted/40 text-foreground"
                )}
              >
                {statusKind === "SUCCESS" && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                {statusKind === "FAILED" && <XCircle className="h-3 w-3 shrink-0" />}
                {statusKind === "WARNING" && <AlertTriangle className="h-3 w-3 shrink-0" />}
                <span>{statusDisplay}</span>
              </Badge>
            )}
          </div>
          <DialogDescription className="sr-only">{t("detailTitle")}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {loading && (
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
              <span>{t("detailLoading")}</span>
            </div>
          )}

          {loadError && !loading && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {activeData && (
            <>
              {/* Endpoint Summary Card */}
              <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground min-w-0">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{formattedTimestamp}</span>
                  </span>
                  {activeData.category && (
                    <Badge
                      variant="outline"
                      className="font-mono text-[11px] px-2 py-0.5 text-muted-foreground shrink-0"
                    >
                      {activeData.category}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  {activeData.httpMethod && (
                    <Badge
                      variant="secondary"
                      className="font-mono text-xs px-2.5 h-8 shrink-0"
                    >
                      {activeData.httpMethod}
                    </Badge>
                  )}
                  <div className="flex-1 min-w-0 rounded-md bg-background/80 border border-border/70 px-2.5 py-1.5 font-mono text-xs text-foreground break-all">
                    {activeData.resource}
                  </div>
                </div>
              </div>

              {/* Error Alert */}
              {activeData.errorMessage && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 space-y-1">
                  <p className="text-xs font-semibold text-destructive flex items-center gap-1.5">
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{t("detailError")}</span>
                  </p>
                  <p className="text-xs text-destructive whitespace-pre-wrap break-words leading-relaxed">
                    {activeData.errorMessage}
                  </p>
                </div>
              )}

              {/* Section 1: General Information */}
              <DetailSectionCard
                icon={<Info className="h-3.5 w-3.5" />}
                title={t("detailSectionGeneral")}
              >
                {activeData.SN && !activeData.SN.startsWith("audit-") && (
                  <DetailFieldRow label={t("detailLogId")} value={activeData.SN} mono />
                )}
                <DetailFieldRow label={t("colProject")} value={activeData.projectName || "-"} mono />
                {activeData.serviceName && (
                  <DetailFieldRow label={t("colService")} value={activeData.serviceName} mono />
                )}
                {detail?.resourceType && (
                  <DetailFieldRow label={t("detailResourceType")} value={detail.resourceType} mono />
                )}
                {activeData.resourceId && (
                  <DetailFieldRow label={t("detailResourceId")} value={activeData.resourceId} mono />
                )}
                <DetailFieldRow
                  label={t("colDuration")}
                  value={formatDuration(activeData.durationMs)}
                  mono
                />
              </DetailSectionCard>

              {/* Section 2: User & Network */}
              <DetailSectionCard
                icon={<User className="h-3.5 w-3.5" />}
                title={t("detailSectionActor")}
              >
                <DetailFieldRow label={t("colUser")} value={activeData.username} />
                {detail?.userId && (
                  <DetailFieldRow label={t("detailUserId")} value={detail.userId} mono />
                )}
                {detail?.userRole && (
                  <DetailFieldRow label={t("detailUserRole")} value={detail.userRole} />
                )}
                {activeData.ipAddress && (
                  <DetailFieldRow label={t("detailIpAddress")} value={activeData.ipAddress} mono />
                )}
                {detail?.correlationId && (
                  <DetailFieldRow
                    label={t("detailCorrelationId")}
                    value={detail.correlationId}
                    mono
                  />
                )}
                {detail?.userAgent && (
                  <DetailFieldRow label={t("detailUserAgent")} value={detail.userAgent} mono />
                )}
              </DetailSectionCard>

              {/* Structured Payload Sections */}
              {activeData.details && (
                <JsonSection label={t("colDetails")} data={activeData.details} />
              )}

              {detail?.requestBody !== null && detail?.requestBody !== undefined && (
                <JsonSection label={t("detailRequestBody")} data={detail.requestBody} />
              )}

              {detail?.responseBody !== null && detail?.responseBody !== undefined && (
                <JsonSection label={t("detailResponseBody")} data={detail.responseBody} />
              )}

              {detail?.oldValues !== null && detail?.oldValues !== undefined && (
                <JsonSection label={t("detailOldValues")} data={detail.oldValues} />
              )}

              {detail?.newValues !== null && detail?.newValues !== undefined && (
                <JsonSection label={t("detailNewValues")} data={detail.newValues} />
              )}

              {detail?.metadata !== null && detail?.metadata !== undefined && (
                <JsonSection label={t("detailMetadata")} data={detail.metadata} />
              )}

              {/* Payload Card (only shown when requestPayload is not null) */}
              {detail?.requestPayload !== null && detail?.requestPayload !== undefined && (
                <JsonSection label={t("detailPayload")} data={detail.requestPayload} />
              )}
            </>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t border-border shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            {t("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
