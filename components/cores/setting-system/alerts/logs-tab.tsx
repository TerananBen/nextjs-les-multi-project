"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Inbox,
  Loader2,
  Minus,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
import { cn } from "@/lib/utils"
import type { DailyAlertLogItem } from "@/types/setting-system"

interface AlertLogsTabProps {
  logs: DailyAlertLogItem[]
  loading: boolean
  onRefresh: () => void
}

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100]

const formatDuration = (ms?: number): string => {
  if (ms === undefined || ms === null) return "-"
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`
  return `${ms.toLocaleString()} ms`
}

export const AlertLogsTab = ({ logs, loading, onRefresh }: AlertLogsTabProps) => {
  const t = useTranslations("Alerts.logs")
  const locale = useLocale()
  const [search, setSearch] = React.useState("")
  const [pageIndex, setPageIndex] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(10)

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
      const lower = status.toLowerCase()
      const isSuccess =
        lower.includes("success") ||
        lower.includes("sent") ||
        lower.includes("ok") ||
        lower.includes("complete")
      const isFailed = lower.includes("fail") || lower.includes("error")
      const isPartial = lower.includes("partial") || lower.includes("warn")
      const isSkipped = lower.includes("skip")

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
    if (!term) return logs
    return logs.filter(
      (item) =>
        item.targetDate.toLowerCase().includes(term) ||
        item.projectName.toLowerCase().includes(term) ||
        item.status.toLowerCase().includes(term) ||
        (item.lineStatus || "").toLowerCase().includes(term) ||
        (item.telegramStatus || "").toLowerCase().includes(term) ||
        (item.messagePreview || "").toLowerCase().includes(term) ||
        (item.errorMessage || "").toLowerCase().includes(term) ||
        item.executedAt.toLowerCase().includes(term)
    )
  }, [logs, search])

  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / pageSize))
  const safePageIndex = Math.min(Math.max(0, pageIndex), pageCount - 1)

  const paginatedLogs = React.useMemo(() => {
    const start = safePageIndex * pageSize
    return filteredLogs.slice(start, start + pageSize)
  }, [filteredLogs, safePageIndex, pageSize])

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value)
    setPageIndex(0)
  }

  const handlePageSizeSelect = (value: string) => {
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed <= 0) return
    setPageSize(parsed)
    setPageIndex(0)
  }

  return (
    <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col">
      {/* Header */}
      <div className="flex flex-row items-center justify-between gap-2 pb-2 border-b border-border/50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <History className="h-4 w-4" />
          </div>
          <span className="text-sm sm:text-base font-semibold text-foreground truncate">
            {t("title")}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            aria-label={t("refresh")}
            title={t("refresh")}
            className="h-8 w-8 p-0 sm:w-auto sm:px-2.5 text-xs cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 sm:mr-1.5", loading && "animate-spin")} />
            <span className="hidden sm:inline">{t("refresh")}</span>
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          value={search}
          onChange={handleSearchChange}
          placeholder={t("searchPlaceholder")}
          className="pl-9 pr-9 h-9 text-xs sm:text-sm bg-background shadow-none"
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
            <p className="text-sm font-medium">{t("noLogs")}</p>
          </div>
        ) : (
          paginatedLogs.map((log) => {
            const detailText = log.errorMessage || log.messagePreview
            return (
              <div
                key={log.id}
                className="rounded-lg border border-border/70 bg-background p-2.5 space-y-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {log.targetDate || "-"}
                    </span>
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
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[165px]">
                {t("colTime")}
              </TableHead>
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[115px] text-center">
                {t("colTargetDate")}
              </TableHead>
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[105px] text-center">
                {t("colStatus")}
              </TableHead>
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[95px] text-center">
                {t("colLine")}
              </TableHead>
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[105px] text-center">
                {t("colTelegram")}
              </TableHead>
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[95px] text-center">
                {t("colEmail")}
              </TableHead>
              <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground w-[95px] text-right">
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
                <TableCell colSpan={8} className="h-32 text-center">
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
                <TableCell colSpan={8} className="h-36 text-center text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-1.5 py-6">
                    <Inbox className="h-7 w-7 text-muted-foreground/40" />
                    <p className="text-sm font-medium">{t("noLogs")}</p>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination Section (Matching Personal DataTable) */}
      <div className="mt-auto flex flex-col sm:flex-row items-center justify-between gap-4 px-1 py-2 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-4">
          <span>{t("total", { count: filteredLogs.length })}</span>
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium">{t("rowsPerPage")}</span>
            <Select value={`${pageSize}`} onValueChange={handlePageSizeSelect} disabled={loading}>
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
    </Card>
  )
}
