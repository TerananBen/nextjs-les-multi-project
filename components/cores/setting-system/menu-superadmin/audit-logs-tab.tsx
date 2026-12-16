"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import { subDays } from "date-fns"
import { enUS, th } from "date-fns/locale"
import type { DateRange } from "react-day-picker"
import { toast } from "sonner"
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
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
import { getSystemAuditLogsAction } from "@/app/actions/audit-logs"
import type { ProjectConfig } from "@/config/projects/types"
import type { SystemAuditLogItem } from "@/types/audit-logs"
import { cn } from "@/lib/utils"
import { AuditLogDetailDialog, classifyAuditStatus } from "./audit-log-detail-dialog"

interface AuditLogsAdminTabProps {
  projects: ProjectConfig[]
  isActive: boolean
}

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100]
const PRESET_CATEGORIES = ["DEVICE_COMMAND", "AUTH", "PAGE_VIEW", "GENERAL"] as const

const buildUtcIsoFromLocal = (date: Date, timeStr: string, seconds: number): string => {
  const [rawHour, rawMinute] = timeStr.split(":")
  const hours = Number.isFinite(Number(rawHour)) ? Number(rawHour) : 0
  const minutes = Number.isFinite(Number(rawMinute)) ? Number(rawMinute) : 0
  const combined = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Math.min(23, Math.max(0, hours)),
    Math.min(59, Math.max(0, minutes)),
    seconds,
    0
  )
  return combined.toISOString().replace(/\.\d{3}Z$/, "Z")
}

interface AuditFetchQuery {
  fromIso: string
  toIso: string
  page: number
  pageSize: number
  projectId: string
  category: string
  statusFilter: "ALL" | "true" | "false"
}

export const AuditLogsAdminTab = ({ projects = [], isActive }: AuditLogsAdminTabProps) => {
  const t = useTranslations("SystemAuditLogs")
  const locale = useLocale()

  const [logs, setLogs] = React.useState<SystemAuditLogItem[]>([])
  const [loading, setLoading] = React.useState(false)
  const [selectedProject, setSelectedProject] = React.useState<string>("ALL")
  const [selectedCategory, setSelectedCategory] = React.useState<string>("ALL")
  const [discoveredCategories, setDiscoveredCategories] = React.useState<string[]>([])
  const [selectedStatus, setSelectedStatus] = React.useState<"ALL" | "true" | "false">("ALL")
  const [dateRange, setDateRange] = React.useState<DateRange>(() => ({
    from: subDays(new Date(), 30),
    to: new Date(),
  }))
  const [draftDateRange, setDraftDateRange] = React.useState<DateRange | undefined>(undefined)
  const [datePopoverOpen, setDatePopoverOpen] = React.useState(false)
  const [pageSize, setPageSize] = React.useState(10)
  const [pageIndex, setPageIndex] = React.useState(0)
  const [totalCount, setTotalCount] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [selectedDetailLog, setSelectedDetailLog] = React.useState<SystemAuditLogItem | null>(null)
  const [detailDialogOpen, setDetailDialogOpen] = React.useState(false)

  const requestIdRef = React.useRef(0)
  const awaitingEndDateRef = React.useRef(false)

  const effectiveFromDate = React.useMemo(
    () => dateRange.from ?? subDays(new Date(), 30),
    [dateRange.from]
  )
  const effectiveToDate = React.useMemo(
    () => dateRange.to ?? effectiveFromDate,
    [dateRange.to, effectiveFromDate]
  )

  const fromIso = React.useMemo(
    () => buildUtcIsoFromLocal(effectiveFromDate, "00:00", 0),
    [effectiveFromDate]
  )
  const toIso = React.useMemo(
    () => buildUtcIsoFromLocal(effectiveToDate, "23:59", 59),
    [effectiveToDate]
  )

  const handleDatePopoverOpenChange = (open: boolean) => {
    if (open) {
      awaitingEndDateRef.current = false
      setDraftDateRange(dateRange)
      setDatePopoverOpen(true)
      return
    }
    setDatePopoverOpen(false)
    awaitingEndDateRef.current = false
    if (draftDateRange?.from) {
      const nextFrom = draftDateRange.from
      const nextTo = draftDateRange.to ?? draftDateRange.from
      const changed =
        dateRange.from?.getTime() !== nextFrom.getTime() ||
        dateRange.to?.getTime() !== nextTo.getTime()
      if (changed) {
        setDateRange({ from: nextFrom, to: nextTo })
        setPageIndex(0)
      }
    }
    setDraftDateRange(undefined)
  }

  const handleCalendarSelect = (_range: DateRange | undefined, triggerDate: Date) => {
    if (!triggerDate) return
    if (!awaitingEndDateRef.current || !draftDateRange?.from) {
      awaitingEndDateRef.current = true
      setDraftDateRange({ from: triggerDate, to: triggerDate })
      return
    }

    const start = draftDateRange.from
    const [nextFrom, nextTo] =
      start.getTime() <= triggerDate.getTime() ? [start, triggerDate] : [triggerDate, start]

    awaitingEndDateRef.current = false
    setDateRange({ from: nextFrom, to: nextTo })
    setPageIndex(0)
    setDatePopoverOpen(false)
    setDraftDateRange(undefined)
  }

  const fetchLogs = React.useCallback(
    async (query: AuditFetchQuery) => {
      if (query.toIso && new Date(query.fromIso).getTime() > new Date(query.toIso).getTime()) {
        toast.error(t("invalidDateRange"))
        return
      }

      const reqId = ++requestIdRef.current
      setLoading(true)
      try {
        const res = await getSystemAuditLogsAction({
          fromDate: query.fromIso,
          toDate: query.toIso,
          page: query.page,
          pageSize: query.pageSize,
          projectId: query.projectId !== "ALL" ? query.projectId : undefined,
          category: query.category !== "ALL" ? query.category : undefined,
          isSuccess:
            query.statusFilter === "true"
              ? true
              : query.statusFilter === "false"
                ? false
                : undefined,
        })
        if (reqId !== requestIdRef.current) return
        if (res.success) {
          setLogs(res.items)
          setTotalCount(res.totalCount)
          setTotalPages(Math.max(1, res.totalPages))
          const incomingCategories = res.items
            .map((item) => item.category?.trim() || "")
            .filter(Boolean)
          if (incomingCategories.length > 0) {
            setDiscoveredCategories((prev) => {
              const seen = new Set(prev.map((c) => c.toUpperCase()))
              let changed = false
              const merged = [...prev]
              for (const cat of incomingCategories) {
                const upper = cat.toUpperCase()
                if (!seen.has(upper)) {
                  seen.add(upper)
                  merged.push(cat)
                  changed = true
                }
              }
              return changed ? merged : prev
            })
          }
        } else {
          setLogs([])
          setTotalCount(0)
          setTotalPages(1)
          toast.error(res.message ? `${t("loadError")}: ${res.message}` : t("loadError"))
        }
      } catch {
        if (reqId === requestIdRef.current) {
          setLogs([])
          setTotalCount(0)
          setTotalPages(1)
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
    void fetchLogs({
      fromIso,
      toIso,
      page: pageIndex + 1,
      pageSize,
      projectId: selectedProject,
      category: selectedCategory,
      statusFilter: selectedStatus,
    })
  }, [
    isActive,
    fromIso,
    toIso,
    pageIndex,
    pageSize,
    selectedProject,
    selectedCategory,
    selectedStatus,
    fetchLogs,
  ])

  const categoryOptions = React.useMemo(() => {
    const seen = new Set<string>()
    const options: { value: string; label: string }[] = []
    const getLabel = (value: string): string => {
      if (value === "DEVICE_COMMAND") return t("categoryDeviceCommand")
      if (value === "AUTH") return t("categoryAuth")
      if (value === "PAGE_VIEW") return t("categoryPageView")
      if (value === "GENERAL") return t("categoryGeneral")
      return value
    }
    for (const preset of PRESET_CATEGORIES) {
      seen.add(preset.toUpperCase())
      options.push({ value: preset, label: getLabel(preset) })
    }
    for (const cat of discoveredCategories) {
      const upper = cat.toUpperCase()
      if (seen.has(upper)) continue
      seen.add(upper)
      options.push({ value: cat, label: getLabel(cat) })
    }
    return options
  }, [discoveredCategories, t])

  const handleOpenDetail = (log: SystemAuditLogItem) => {
    setSelectedDetailLog(log)
    setDetailDialogOpen(true)
  }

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

  const formatDateLabel = React.useCallback(
    (date: Date): string =>
      date.toLocaleDateString(locale === "th" ? "th-TH" : "en-US", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    [locale]
  )

  const formatLogDateParts = React.useCallback(
    (value: string): { date: string; time: string } => {
      if (!value) return { date: "-", time: "" }
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return { date: value, time: "" }
      const localeCode = locale === "th" ? "th-TH" : "en-US"
      return {
        date: date.toLocaleDateString(localeCode, {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        time: date.toLocaleTimeString(localeCode, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      }
    },
    [locale]
  )

  const formatLogTime = React.useCallback(
    (value: string): string => {
      const parts = formatLogDateParts(value)
      return parts.time ? `${parts.date} ${parts.time}` : parts.date
    },
    [formatLogDateParts]
  )

  const renderStatusBadge = React.useCallback(
    (status: string | null, statusCode: number | null, isSuccessFlag: boolean | null) => {
      if (!status && statusCode === null && isSuccessFlag === null) {
        return <span className="text-muted-foreground text-xs font-mono">-</span>
      }
      const category = classifyAuditStatus(status, statusCode, isSuccessFlag)
      const isSuccess = category === "SUCCESS"
      const isFailed = category === "FAILED"
      const isWarning = category === "WARNING"

      const statusLabel = isSuccess
        ? t("statusSuccess")
        : isFailed
          ? t("statusFailed")
          : isWarning
            ? t("statusWarning")
            : status || "-"

      const displayText =
        statusCode !== null ? `${statusCode} ${statusLabel}`.trim() : statusLabel

      return (
        <Badge
          variant="outline"
          className={cn(
            "inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium whitespace-nowrap",
            isSuccess &&
              "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
            isFailed && "border-destructive/30 bg-destructive/10 text-destructive",
            isWarning &&
              "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
            !isSuccess && !isFailed && !isWarning && "border-border bg-muted/40 text-foreground"
          )}
        >
          {isSuccess && <CheckCircle2 className="h-3 w-3 shrink-0" />}
          {isFailed && <XCircle className="h-3 w-3 shrink-0" />}
          {isWarning && <AlertTriangle className="h-3 w-3 shrink-0" />}
          <span>{displayText}</span>
        </Badge>
      )
    },
    [t]
  )

  const dateRangeDisplay = React.useMemo(() => {
    if (!dateRange.from) return t("pickDate")
    if (!dateRange.to || dateRange.from.toDateString() === dateRange.to.toDateString()) {
      return formatDateLabel(dateRange.from)
    }
    return `${formatDateLabel(dateRange.from)} - ${formatDateLabel(dateRange.to)}`
  }, [dateRange.from, dateRange.to, formatDateLabel, t])

  const safePageIndex = Math.min(pageIndex, Math.max(0, totalPages - 1))

  const handlePageSizeSelect = (value: string) => {
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed <= 0) return
    setPageIndex(0)
    setPageSize(parsed)
  }

  return (
    <div className="flex flex-1 flex-col gap-3 w-full h-full">
      {/* Filter Toolbar: Web (3-3-2-2-2) / Mobile (6-6 / 5-5-2) */}
      <div className="rounded-lg border bg-card text-card-foreground p-2.5 shadow-2xs">
        <div className="grid grid-cols-12 gap-2 items-center w-full">
          {/* Project: Mobile col-6 / Web col-3 */}
          <div className="col-span-6 lg:col-span-3 min-w-0">
            <Select
              value={selectedProject}
              onValueChange={(val) => {
                setSelectedProject(val)
                setPageIndex(0)
              }}
              disabled={loading}
            >
              <SelectTrigger className="h-9 w-full bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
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
          </div>

          {/* Category: Mobile col-6 / Web col-3 */}
          <div className="col-span-6 lg:col-span-3 min-w-0">
            <Select
              value={selectedCategory}
              onValueChange={(val) => {
                setSelectedCategory(val)
                setPageIndex(0)
              }}
              disabled={loading}
            >
              <SelectTrigger className="h-9 w-full bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
                <SelectValue placeholder={t("allCategories")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="cursor-pointer text-xs sm:text-sm">
                  {t("allCategories")}
                </SelectItem>
                {categoryOptions.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                    className="cursor-pointer text-xs sm:text-sm"
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Status: Mobile col-5 / Web col-2 */}
          <div className="col-span-5 lg:col-span-2 min-w-0">
            <Select
              value={selectedStatus}
              onValueChange={(val) => {
                setSelectedStatus(val as "ALL" | "true" | "false")
                setPageIndex(0)
              }}
              disabled={loading}
            >
              <SelectTrigger className="h-9 w-full bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
                <SelectValue placeholder={t("allStatuses")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="cursor-pointer text-xs sm:text-sm">
                  {t("allStatuses")}
                </SelectItem>
                <SelectItem value="true" className="cursor-pointer text-xs sm:text-sm">
                  {t("statusSuccess")}
                </SelectItem>
                <SelectItem value="false" className="cursor-pointer text-xs sm:text-sm">
                  {t("statusFailed")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Date Range: Mobile col-5 / Web col-2 */}
          <div className="col-span-5 lg:col-span-2 min-w-0">
            <Popover open={datePopoverOpen} onOpenChange={handleDatePopoverOpenChange}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  title={dateRangeDisplay}
                  className="h-9 w-full justify-between px-2.5 text-xs sm:text-sm font-normal bg-background cursor-pointer shadow-xs min-w-0"
                >
                  <span className="truncate">{dateRangeDisplay}</span>
                  <CalendarIcon className="h-3.5 w-3.5 opacity-60 shrink-0 ml-1.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  selected={draftDateRange ?? dateRange}
                  onSelect={handleCalendarSelect}
                  locale={locale === "th" ? th : enUS}
                  defaultMonth={(draftDateRange ?? dateRange).from}
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Refresh: Mobile col-2 / Web col-2 */}
          <div className="col-span-2 lg:col-span-2 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void fetchLogs({
                  fromIso,
                  toIso,
                  page: safePageIndex + 1,
                  pageSize,
                  projectId: selectedProject,
                  category: selectedCategory,
                  statusFilter: selectedStatus,
                })
              }
              disabled={loading}
              aria-label={t("refresh")}
              title={t("refresh")}
              className="h-9 w-full px-0 lg:px-3 min-w-0 cursor-pointer text-xs sm:text-sm shadow-xs"
            >
              <RefreshCw className={cn("h-4 w-4 shrink-0 lg:mr-1.5", loading && "animate-spin")} />
              <span className="hidden lg:inline truncate">{t("refresh")}</span>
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
          ) : logs.length === 0 ? (
            <div className="rounded-lg border bg-card text-card-foreground h-36 flex flex-col items-center justify-center gap-1.5 py-6 text-muted-foreground">
              <Inbox className="h-7 w-7 text-muted-foreground/40" />
              <p className="text-sm font-medium">{t("noData")}</p>
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.SN}
                className="rounded-lg border border-border/70 bg-card p-2.5 space-y-2 text-xs shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {log.projectName && (
                        <Badge variant="outline" className="font-mono text-[11px] shrink-0">
                          {log.projectName}
                        </Badge>
                      )}
                      {log.category && (
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px] px-1.5 py-0 h-5 truncate"
                        >
                          {log.category}
                        </Badge>
                      )}
                    </div>
                    {renderStatusBadge(log.status, log.statusCode, log.isSuccess)}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground truncate">
                    {formatLogTime(log.timestamp)}
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
                  <span>
                    {t("colUser")}: <span className="text-foreground">{log.username}</span>
                  </span>
                </div>

                {log.resource !== "-" && (
                  <p className="font-mono text-[11px] text-foreground break-all">{log.resource}</p>
                )}

                <div className="pt-1 border-t border-border/60 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenDetail(log)}
                    className="h-7 px-2.5 text-xs cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5 mr-1.5" />
                    <span>{t("viewDetail")}</span>
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block rounded-lg border bg-card text-card-foreground shadow-2xs overflow-x-auto">
          <Table className="table-fixed w-full min-w-[960px]">
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 pl-4 text-sm font-semibold text-muted-foreground w-[112px] whitespace-nowrap">
                  {t("colTime")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[115px] whitespace-nowrap">
                  {t("colProject")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[155px] whitespace-nowrap">
                  {t("colUser")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[175px] whitespace-nowrap">
                  {t("colCategory")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground whitespace-nowrap">
                  {t("colResource")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[115px] text-center whitespace-nowrap">
                  {t("colStatus")}
                </TableHead>
                <TableHead className="h-10 px-3 pr-4 text-sm font-semibold text-muted-foreground w-[136px] text-center whitespace-nowrap">
                  {t("colDetails")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center">
                    <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      <span>{t("loading")}</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : logs.length > 0 ? (
                logs.map((log) => {
                  const timeParts = formatLogDateParts(log.timestamp)
                  return (
                    <TableRow key={log.SN} className="hover:bg-muted/40 transition-colors">
                      <TableCell className="py-2.5 px-3 pl-4 font-mono text-xs align-top">
                        <div className="flex flex-col leading-snug">
                          <span className="text-foreground whitespace-nowrap">
                            {timeParts.date}
                          </span>
                          {timeParts.time && (
                            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                              {timeParts.time}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 font-mono text-xs font-semibold text-foreground align-top">
                        <span className="block truncate" title={log.projectName || undefined}>
                          {log.projectName || "-"}
                        </span>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs align-top">
                        <span
                          className="block font-medium text-foreground truncate"
                          title={log.username}
                        >
                          {log.username}
                        </span>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-xs align-top overflow-hidden">
                        {log.category ? (
                          <Badge
                            variant="outline"
                            className="font-mono text-[11px] px-2 py-0.5 max-w-full truncate text-foreground"
                            title={log.category}
                          >
                            {log.category}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 font-mono text-xs text-foreground align-top overflow-hidden">
                        <span
                          className="block break-all line-clamp-2 leading-relaxed"
                          title={log.resource !== "-" ? log.resource : undefined}
                        >
                          {log.resource}
                        </span>
                      </TableCell>
                      <TableCell className="py-2.5 px-3 text-center align-top">
                        {renderStatusBadge(log.status, log.statusCode, log.isSuccess)}
                      </TableCell>
                      <TableCell className="py-2.5 px-3 pr-4 text-center align-top">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDetail(log)}
                          className="h-7 px-2.5 text-xs cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                          <span>{t("viewDetail")}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="h-36 text-center text-muted-foreground">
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
            <span>{t("total", { count: totalCount })}</span>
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
              disabled={loading || safePageIndex <= 0}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-1">
              {(() => {
                const current = safePageIndex
                const maxVisible = 5
                let start = Math.max(0, current - Math.floor(maxVisible / 2))
                const end = Math.min(totalPages, start + maxVisible)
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
                          disabled={loading}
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
                        disabled={loading}
                        onClick={() => setPageIndex(p)}
                      >
                        {p + 1}
                      </Button>
                    ))}
                    {end < totalPages && (
                      <>
                        {end < totalPages - 1 && (
                          <span className="px-1 text-muted-foreground">...</span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          disabled={loading}
                          onClick={() => setPageIndex(totalPages - 1)}
                        >
                          {totalPages}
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
              onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
              disabled={loading || safePageIndex >= totalPages - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <AuditLogDetailDialog
        open={detailDialogOpen}
        onOpenChange={setDetailDialogOpen}
        log={selectedDetailLog}
        fromDate={fromIso}
      />
    </div>
  )
}
