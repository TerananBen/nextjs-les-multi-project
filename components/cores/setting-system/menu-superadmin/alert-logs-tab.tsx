"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  Minus,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { getAdminDailyAlertLogsAction } from "@/app/actions/daily-alerts-admin"
import type { ProjectConfig } from "@/config/projects/types"
import type { DailyAlertLogItem } from "@/types/setting-system"
import { cn } from "@/lib/utils"

interface AlertLogsAdminTabProps {
  projects: ProjectConfig[]
  isActive: boolean
}

const LOGS_FETCH_LIMIT = 100
const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100]

const formatDuration = (ms?: number): string => {
  if (ms === undefined || ms === null) return "-"
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`
  return `${ms.toLocaleString()} ms`
}

const classifyStatus = (
  status: string | null
): "SUCCESS" | "FAILED" | "PARTIAL" | "SKIPPED" | "OTHER" => {
  if (!status || status === "-") return "OTHER"
  const lower = status.toLowerCase()
  if (
    lower.includes("success") ||
    lower.includes("sent") ||
    lower.includes("ok") ||
    lower.includes("complete")
  ) {
    return "SUCCESS"
  }
  if (lower.includes("fail") || lower.includes("error")) return "FAILED"
  if (lower.includes("partial") || lower.includes("warn")) return "PARTIAL"
  if (lower.includes("skip")) return "SKIPPED"
  return "OTHER"
}

export const AlertLogsAdminTab = ({ projects = [], isActive }: AlertLogsAdminTabProps) => {
  const t = useTranslations("AlertLogsAdmin")
  const locale = useLocale()

  const [logs, setLogs] = React.useState<DailyAlertLogItem[]>([])
  const [loading, setLoading] = React.useState(false)
  const [selectedProject, setSelectedProject] = React.useState<string>("ALL")
  const [selectedStatus, setSelectedStatus] = React.useState<string>("ALL")
  const [search, setSearch] = React.useState("")
  const [pageSize, setPageSize] = React.useState(10)
  const [pageIndex, setPageIndex] = React.useState(0)

  const requestIdRef = React.useRef(0)

  const fetchLogs = React.useCallback(
    async (projectCode: string) => {
      const reqId = ++requestIdRef.current
      setLoading(true)
      try {
        const res = await getAdminDailyAlertLogsAction(projectCode, LOGS_FETCH_LIMIT)
        if (reqId !== requestIdRef.current) return
        if (res.success) {
          setLogs(res.logs)
        } else {
          setLogs([])
          toast.error(res.message ? `${t("loadError")}: ${res.message}` : t("loadError"))
        }
      } catch {
        if (reqId === requestIdRef.current) {
          setLogs([])
          toast.error(t("loadError"))
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false)
        }
      }
    },
    [t]
  )

  React.useEffect(() => {
    if (!isActive) return
    void fetchLogs(selectedProject)
  }, [isActive, selectedProject, fetchLogs])

  const projectSelectOptions = React.useMemo(() => {
    const seen = new Set<string>()
    const options: { code: string; label: string }[] = []
    for (const p of projects) {
      const code = (p.code || p.id || "").trim()
      const upper = code.toUpperCase()
      if (!code || seen.has(upper)) continue
      seen.add(upper)
      options.push({ code, label: p.name ? `${p.name} (${code})` : code })
    }
    for (const log of logs) {
      const code = (log.projectName || "").trim()
      const upper = code.toUpperCase()
      if (!code || seen.has(upper)) continue
      seen.add(upper)
      options.push({ code, label: code })
    }
    return options
  }, [projects, logs])

  const formatLogTime = React.useCallback(
    (value: string): string => {
      if (!value) return "-"
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      return date.toLocaleString(locale === "th" ? "th-TH" : "en-US", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    },
    [locale]
  )

  const renderStatusBadge = React.useCallback(
    (status: string | null) => {
      if (!status || status === "-") {
        return <span className="text-muted-foreground text-xs font-mono">-</span>
      }
      const category = classifyStatus(status)
      const isSuccess = category === "SUCCESS"
      const isFailed = category === "FAILED"
      const isPartial = category === "PARTIAL"
      const isSkipped = category === "SKIPPED"

      const label = isSuccess
        ? t("statusSuccess")
        : isFailed
          ? t("statusFailed")
          : isPartial
            ? t("statusPartial")
            : isSkipped
              ? t("statusSkipped")
              : status

      return (
        <Badge
          variant="outline"
          className={cn(
            "inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium whitespace-nowrap",
            isSuccess &&
              "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
            isFailed && "border-destructive/30 bg-destructive/10 text-destructive",
            isPartial &&
              "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
            isSkipped && "border-border bg-muted/40 text-muted-foreground",
            !isSuccess &&
              !isFailed &&
              !isPartial &&
              !isSkipped &&
              "border-border bg-muted/40 text-foreground"
          )}
        >
          {isSuccess && <CheckCircle2 className="h-3 w-3 shrink-0" />}
          {isFailed && <XCircle className="h-3 w-3 shrink-0" />}
          {isPartial && <AlertTriangle className="h-3 w-3 shrink-0" />}
          {isSkipped && <Minus className="h-3 w-3 shrink-0" />}
          <span>{label}</span>
        </Badge>
      )
    },
    [t]
  )

  const renderEmailCell = React.useCallback((successCount: number, failedCount: number) => {
    if (successCount === 0 && failedCount === 0) {
      return <span className="text-muted-foreground text-xs font-mono">-</span>
    }

    return (
      <div className="inline-flex items-center justify-center gap-1">
        {successCount > 0 && (
          <Badge
            variant="outline"
            className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 tabular-nums"
          >
            <CheckCircle2 className="h-3 w-3 shrink-0" />
            {successCount}
          </Badge>
        )}
        {failedCount > 0 && (
          <Badge
            variant="outline"
            className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium border-destructive/30 bg-destructive/10 text-destructive tabular-nums"
          >
            <XCircle className="h-3 w-3 shrink-0" />
            {failedCount}
          </Badge>
        )}
      </div>
    )
  }, [])

  const filteredLogs = React.useMemo(() => {
    const term = search.trim().toLowerCase()
    return logs.filter((item) => {
      if (selectedStatus !== "ALL" && classifyStatus(item.status) !== selectedStatus) {
        return false
      }
      if (term) {
        const match =
          (item.messagePreview || "").toLowerCase().includes(term) ||
          (item.errorMessage || "").toLowerCase().includes(term) ||
          item.projectName.toLowerCase().includes(term) ||
          item.targetDate.toLowerCase().includes(term) ||
          item.status.toLowerCase().includes(term) ||
          (item.lineStatus || "").toLowerCase().includes(term) ||
          (item.telegramStatus || "").toLowerCase().includes(term) ||
          item.executedAt.toLowerCase().includes(term)
        if (!match) return false
      }
      return true
    })
  }, [logs, selectedStatus, search])

  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / pageSize))
  const safePageIndex = Math.min(Math.max(0, pageIndex), pageCount - 1)

  const paginatedLogs = React.useMemo(() => {
    const start = safePageIndex * pageSize
    return filteredLogs.slice(start, start + pageSize)
  }, [filteredLogs, safePageIndex, pageSize])

  const handlePageSizeSelect = (value: string) => {
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed <= 0) return
    setPageIndex(0)
    setPageSize(parsed)
  }

  return (
    <div className="flex flex-1 flex-col gap-3 w-full h-full">
      {/* Filter Toolbar: Project, Delivery Status, Search Details, Refresh Button */}
      <div className="rounded-lg border bg-card text-card-foreground p-2 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
          {/* Project & Status Filters */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <Select
              value={selectedProject}
              onValueChange={(val) => {
                setSelectedProject(val)
                setPageIndex(0)
              }}
              disabled={loading}
            >
              <SelectTrigger className="h-9 w-full sm:w-[210px] bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
                <SelectValue placeholder={t("allProjects")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="cursor-pointer text-xs sm:text-sm">
                  {t("allProjects")}
                </SelectItem>
                {projectSelectOptions.map((opt) => (
                  <SelectItem
                    key={opt.code}
                    value={opt.code}
                    className="cursor-pointer text-xs sm:text-sm"
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedStatus}
              onValueChange={(val) => {
                setSelectedStatus(val)
                setPageIndex(0)
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-[170px] bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
                <SelectValue placeholder={t("allStatus")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="cursor-pointer text-xs sm:text-sm">
                  {t("allStatus")}
                </SelectItem>
                <SelectItem value="SUCCESS" className="cursor-pointer text-xs sm:text-sm">
                  {t("statusSuccess")}
                </SelectItem>
                <SelectItem value="FAILED" className="cursor-pointer text-xs sm:text-sm">
                  {t("statusFailed")}
                </SelectItem>
                <SelectItem value="PARTIAL" className="cursor-pointer text-xs sm:text-sm">
                  {t("statusPartial")}
                </SelectItem>
                <SelectItem value="SKIPPED" className="cursor-pointer text-xs sm:text-sm">
                  {t("statusSkipped")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Search Details + Refresh Button (Icon-only on mobile) */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPageIndex(0)
                }}
                placeholder={t("searchPlaceholder")}
                className="pl-9 pr-9 h-9 text-xs sm:text-sm bg-background border-input w-full shadow-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("")
                    setPageIndex(0)
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchLogs(selectedProject)}
              disabled={loading}
              aria-label={t("refresh")}
              title={t("refresh")}
              className="h-9 w-9 sm:w-auto px-0 sm:px-3.5 shrink-0 cursor-pointer text-xs sm:text-sm shadow-xs"
            >
              <RefreshCw className={cn("h-4 w-4 sm:mr-1.5", loading && "animate-spin")} />
              <span className="hidden sm:inline">{t("refresh")}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Logs Content + Pagination */}
      <div className="flex flex-1 flex-col justify-between gap-3 h-full">
        {/* Mobile Cards */}
        <div className="sm:hidden space-y-2">
          {loading ? (
            <div className="rounded-lg border bg-card text-card-foreground h-32 flex items-center justify-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>{t("loading")}</span>
            </div>
          ) : paginatedLogs.length === 0 ? (
            <div className="rounded-lg border bg-card text-card-foreground h-36 flex flex-col items-center justify-center gap-1.5 py-6 text-muted-foreground">
              <Inbox className="h-7 w-7 text-muted-foreground/40" />
              <p className="text-sm font-medium">{t("noData")}</p>
            </div>
          ) : (
            paginatedLogs.map((log) => {
              const detailText = log.errorMessage || log.messagePreview
              return (
                <div
                  key={log.id}
                  className="rounded-lg border border-border/70 bg-card p-2.5 space-y-2 text-xs shadow-2xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge variant="outline" className="font-mono text-[11px] shrink-0">
                          {log.projectName || "-"}
                        </Badge>
                        <span className="font-mono text-xs font-semibold text-foreground truncate">
                          {log.targetDate || "-"}
                        </span>
                      </div>
                      {renderStatusBadge(log.status)}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
                      <span className="truncate">{formatLogTime(log.executedAt)}</span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums">
                        {formatDuration(log.durationMs)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1">
                    <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <span>{t("colLine")}:</span>
                      {renderStatusBadge(log.lineStatus)}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <span>{t("colTelegram")}:</span>
                      {renderStatusBadge(log.telegramStatus)}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <span>{t("colEmail")}:</span>
                      {renderEmailCell(log.emailSuccessCount, log.emailFailedCount)}
                    </div>
                  </div>

                  {detailText && (
                    <p
                      className={cn(
                        "whitespace-pre-line text-[11px] break-words leading-relaxed",
                        log.errorMessage ? "text-destructive" : "text-muted-foreground"
                      )}
                    >
                      {detailText}
                    </p>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block rounded-lg border bg-card text-card-foreground shadow-2xs overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 pl-4 text-sm font-semibold text-muted-foreground w-[125px] whitespace-nowrap">
                  {t("colProject")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[160px] whitespace-nowrap">
                  {t("colTime")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[110px] text-center whitespace-nowrap">
                  {t("colTargetDate")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[105px] text-center whitespace-nowrap">
                  {t("colStatus")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[95px] text-center whitespace-nowrap">
                  {t("colLine")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[105px] text-center whitespace-nowrap">
                  {t("colTelegram")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[90px] text-center whitespace-nowrap">
                  {t("colEmail")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[95px] text-right whitespace-nowrap">
                  {t("colDuration")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground">
                  {t("colMessage")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center">
                    <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      <span>{t("loading")}</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedLogs.length > 0 ? (
                paginatedLogs.map((log) => {
                  const detailText = log.errorMessage || log.messagePreview || "-"

                  return (
                    <TableRow key={log.id} className="hover:bg-muted/40 transition-colors">
                      <TableCell className="py-2.5 px-3 pl-4 font-mono text-xs font-semibold text-foreground whitespace-nowrap align-top">
                        {log.projectName || "-"}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap align-top">
                        {formatLogTime(log.executedAt)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center font-mono text-xs font-medium text-foreground whitespace-nowrap align-top">
                        {log.targetDate || "-"}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center align-top">
                        {renderStatusBadge(log.status)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center align-top">
                        {renderStatusBadge(log.lineStatus)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center align-top">
                        {renderStatusBadge(log.telegramStatus)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center align-top">
                        {renderEmailCell(log.emailSuccessCount, log.emailFailedCount)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-right font-mono text-xs text-muted-foreground whitespace-nowrap tabular-nums align-top">
                        {formatDuration(log.durationMs)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs max-w-[360px] align-top">
                        <span
                          className={cn(
                            "whitespace-pre-line break-words block leading-relaxed",
                            log.errorMessage ? "text-destructive" : "text-muted-foreground"
                          )}
                        >
                          {detailText}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="h-36 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1.5 py-6">
                      <Inbox className="h-7 w-7 text-muted-foreground/40" />
                      <p className="text-sm font-medium">{t("noData")}</p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Section */}
        <div className="mt-auto flex flex-col sm:flex-row items-center justify-between gap-3 px-1 py-2 text-sm text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <span>{t("total", { count: filteredLogs.length })}</span>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-medium">{t("rowsPerPage")}</span>
              <Select value={`${pageSize}`} onValueChange={handlePageSizeSelect}>
                <SelectTrigger className="h-8 w-[76px] cursor-pointer">
                  <SelectValue placeholder={pageSize} />
                </SelectTrigger>
                <SelectContent side="top">
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <SelectItem key={size} value={`${size}`} className="cursor-pointer">
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center space-x-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 cursor-pointer"
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              disabled={safePageIndex <= 0}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-1">
              {(() => {
                const current = safePageIndex
                const maxVisible = 5
                let start = Math.max(0, current - Math.floor(maxVisible / 2))
                const end = Math.min(pageCount, start + maxVisible)
                start = Math.max(0, end - maxVisible)

                const pages: number[] = []
                for (let i = start; i < end; i++) pages.push(i)

                return (
                  <>
                    {start > 0 && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          onClick={() => setPageIndex(0)}
                        >
                          1
                        </Button>
                        {start > 1 && <span className="px-1 text-muted-foreground">...</span>}
                      </>
                    )}
                    {pages.map((p) => (
                      <Button
                        key={p}
                        type="button"
                        variant={current === p ? "default" : "outline"}
                        size="icon"
                        className="h-8 w-8 cursor-pointer"
                        onClick={() => setPageIndex(p)}
                      >
                        {p + 1}
                      </Button>
                    ))}
                    {end < pageCount && (
                      <>
                        {end < pageCount - 1 && (
                          <span className="px-1 text-muted-foreground">...</span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          onClick={() => setPageIndex(pageCount - 1)}
                        >
                          {pageCount}
                        </Button>
                      </>
                    )}
                  </>
                )
              })()}
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 cursor-pointer"
              onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
              disabled={safePageIndex >= pageCount - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
