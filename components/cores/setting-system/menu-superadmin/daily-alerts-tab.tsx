"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  ChevronLeft,
  ChevronRight,
  Edit,
  FlaskConical,
  Inbox,
  Loader2,
  Play,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  getAdminDailyAlertsAction,
  toggleAdminDailyAlertAction,
} from "@/app/actions/daily-alerts-admin"
import type { ProjectConfig } from "@/config/projects/types"
import type { DailyAlertAdminItem, DailyAlertLanguageOption } from "@/types/setting-system"
import { cn } from "@/lib/utils"
import { DailyAlertDetailDialog } from "./daily-alert-detail-dialog"
import { DailyAlertTestDialog, DailyAlertTriggerDialog } from "./daily-alert-action-dialogs"

interface DailyAlertsTabProps {
  initialData: DailyAlertAdminItem[]
  projects: ProjectConfig[]
  languageOptions: DailyAlertLanguageOption[]
}

export const DailyAlertsTab = ({
  initialData = [],
  projects = [],
  languageOptions = [],
}: DailyAlertsTabProps) => {
  const t = useTranslations("DailyAlertsAdmin")

  const [data, setData] = React.useState<DailyAlertAdminItem[]>(initialData)
  const [loading, setLoading] = React.useState(false)
  const [togglingProject, setTogglingProject] = React.useState<string | null>(null)
  const [selectedProject, setSelectedProject] = React.useState<string>("ALL")
  const [selectedLanguage, setSelectedLanguage] = React.useState<string>("ALL")
  const [selectedStatus, setSelectedStatus] = React.useState<string>("ALL")
  const [pageIndex, setPageIndex] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(10)

  const [detailTarget, setDetailTarget] = React.useState<DailyAlertAdminItem | null>(null)
  const [testTarget, setTestTarget] = React.useState<DailyAlertAdminItem | null>(null)
  const [triggerTarget, setTriggerTarget] = React.useState<DailyAlertAdminItem | null>(null)

  React.useEffect(() => {
    setData(initialData)
  }, [initialData])

  const projectNameMap = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const p of projects) {
      const code = (p.code || p.id || "").trim().toUpperCase()
      if (code) map.set(code, p.name)
    }
    return map
  }, [projects])

  const refreshList = React.useCallback(async () => {
    setLoading(true)
    try {
      const fresh = await getAdminDailyAlertsAction()
      setData(fresh)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleToggleAlert = React.useCallback(
    async (item: DailyAlertAdminItem, checked: boolean) => {
      const projectKey = item.projectName
      setTogglingProject(projectKey)
      setData((prev) =>
        prev.map((row) =>
          row.projectName === projectKey ? { ...row, isEnabled: checked } : row
        )
      )
      try {
        const res = await toggleAdminDailyAlertAction(projectKey, checked)
        if (res.success) {
          const finalEnabled = res.isEnabled !== undefined ? res.isEnabled : checked
          setData((prev) =>
            prev.map((row) =>
              row.projectName === projectKey ? { ...row, isEnabled: finalEnabled } : row
            )
          )
          toast.success(t("toggleSuccess"))
        } else {
          setData((prev) =>
            prev.map((row) =>
              row.projectName === projectKey ? { ...row, isEnabled: item.isEnabled } : row
            )
          )
          toast.error(res.message ? `${t("toggleError")}: ${res.message}` : t("toggleError"))
        }
      } catch {
        setData((prev) =>
          prev.map((row) =>
            row.projectName === projectKey ? { ...row, isEnabled: item.isEnabled } : row
          )
        )
        toast.error(t("toggleError"))
      } finally {
        setTogglingProject(null)
      }
    },
    [t]
  )

  const filteredData = React.useMemo(() => {
    return data.filter((item) => {
      const codeUpper = item.projectName.trim().toUpperCase()
      if (selectedProject !== "ALL" && codeUpper !== selectedProject) {
        return false
      }
      if (
        selectedLanguage !== "ALL" &&
        (item.language || "").trim().toLowerCase() !== selectedLanguage.toLowerCase()
      ) {
        return false
      }
      if (selectedStatus === "ENABLED" && !item.isEnabled) {
        return false
      }
      if (selectedStatus === "DISABLED" && item.isEnabled) {
        return false
      }
      return true
    })
  }, [data, selectedProject, selectedLanguage, selectedStatus])

  const pageCount = Math.max(1, Math.ceil(filteredData.length / pageSize))
  const safePageIndex = Math.min(Math.max(0, pageIndex), pageCount - 1)

  const paginatedData = React.useMemo(() => {
    const start = safePageIndex * pageSize
    return filteredData.slice(start, start + pageSize)
  }, [filteredData, safePageIndex, pageSize])

  const projectSelectOptions = React.useMemo(() => {
    const seen = new Set<string>()
    const options: { code: string; label: string }[] = []
    for (const p of projects) {
      const code = (p.code || p.id || "").trim().toUpperCase()
      if (!code || seen.has(code)) continue
      seen.add(code)
      options.push({ code, label: `${p.name} (${code})` })
    }
    for (const item of data) {
      const code = item.projectName.trim().toUpperCase()
      if (!code || seen.has(code)) continue
      seen.add(code)
      options.push({ code, label: code })
    }
    return options
  }, [projects, data])

  const languageSelectOptions = React.useMemo(() => {
    const seen = new Set<string>()
    const options: { code: string; label: string }[] = []
    for (const opt of languageOptions) {
      const code = opt.code.trim().toLowerCase()
      if (!code || seen.has(code)) continue
      seen.add(code)
      options.push({ code, label: opt.label })
    }
    for (const item of data) {
      const code = (item.language || "").trim().toLowerCase()
      if (!code || seen.has(code)) continue
      seen.add(code)
      options.push({ code, label: code.toUpperCase() })
    }
    return options
  }, [languageOptions, data])

  return (
    <div className="flex flex-1 flex-col gap-3 w-full h-full">
      {/* Filter Toolbar: Equal-width Project, Language, Status Filters */}
      <div className="rounded-lg border bg-card text-card-foreground p-2 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 w-full">
          {/* Project Filter */}
          <div className="col-span-2 sm:col-span-1 min-w-0">
            <Select
              value={selectedProject}
              onValueChange={(val) => {
                setSelectedProject(val)
                setPageIndex(0)
              }}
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

          {/* Language Filter */}
          <Select
            value={selectedLanguage}
            onValueChange={(val) => {
              setSelectedLanguage(val)
              setPageIndex(0)
            }}
          >
            <SelectTrigger className="h-9 w-full bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
              <SelectValue placeholder={t("allLanguages")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="cursor-pointer text-xs sm:text-sm">
                {t("allLanguages")}
              </SelectItem>
              {languageSelectOptions.map((opt) => (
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

          {/* Status Filter */}
          <Select
            value={selectedStatus}
            onValueChange={(val) => {
              setSelectedStatus(val)
              setPageIndex(0)
            }}
          >
            <SelectTrigger className="h-9 w-full bg-background border-input text-xs sm:text-sm cursor-pointer shadow-xs min-w-0">
              <SelectValue placeholder={t("allStatus")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="cursor-pointer text-xs sm:text-sm">
                {t("allStatus")}
              </SelectItem>
              <SelectItem value="ENABLED" className="cursor-pointer text-xs sm:text-sm">
                {t("enabled")}
              </SelectItem>
              <SelectItem value="DISABLED" className="cursor-pointer text-xs sm:text-sm">
                {t("disabled")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table + Pagination */}
      <div className="flex flex-1 flex-col justify-between gap-3 h-full">
        <div className="rounded-lg border bg-card text-card-foreground shadow-2xs overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 pl-4 text-sm font-semibold text-muted-foreground text-left">
                  {t("colProject")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[210px]">
                  {t("colChannels")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[80px]">
                  {t("colLanguage")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[90px]">
                  {t("colTime")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[105px] whitespace-nowrap">
                  {t("colTest")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[95px] whitespace-nowrap">
                  {t("colTrigger")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[95px] whitespace-nowrap">
                  {t("colToggle")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[115px] whitespace-nowrap">
                  {t("colStatus")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[95px] whitespace-nowrap">
                  {t("colEdit")}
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
              ) : paginatedData.length > 0 ? (
                paginatedData.map((item) => {
                  const isConfigured = item.isConfigured !== false
                  const activeEmails = item.emails.filter(
                    (e) => e.email.trim() !== "" && e.isEnabled
                  ).length
                  const canTestLine =
                    isConfigured &&
                    item.isLineEnabled &&
                    item.lineAccessToken.trim().length > 0 &&
                    item.lineGroupId.trim().length > 0
                  const canTestTelegram =
                    isConfigured &&
                    item.isTelegramEnabled &&
                    item.telegramBotToken.trim().length > 0 &&
                    item.telegramChatId.trim().length > 0
                  const canTestEmail = isConfigured && activeEmails > 0
                  const canTestAny = canTestLine || canTestTelegram || canTestEmail
                  const canTrigger = isConfigured && item.isEnabled && canTestAny
                  const isToggling = togglingProject === item.projectName

                  return (
                    <TableRow
                      key={String(item.id)}
                      className="hover:bg-muted/40 transition-colors"
                    >
                      {/* 1. โปรเจกต์ */}
                      <TableCell className="py-2.5 px-3 pl-4 text-left">
                        <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
                          {item.projectName}
                        </span>
                      </TableCell>

                      {/* 2. ช่องทางแจ้งเตือน */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] px-1.5 py-0 h-5",
                              canTestLine
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "text-muted-foreground opacity-60"
                            )}
                          >
                            LINE
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] px-1.5 py-0 h-5",
                              canTestTelegram
                                ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                : "text-muted-foreground opacity-60"
                            )}
                          >
                            Telegram
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] px-1.5 py-0 h-5 tabular-nums",
                              canTestEmail
                                ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                                : "text-muted-foreground opacity-60"
                            )}
                          >
                            Email {activeEmails}/10
                          </Badge>
                        </div>
                      </TableCell>

                      {/* 3. ภาษา */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <Badge variant="outline" className="text-[11px] uppercase font-mono">
                          {item.language || "th"}
                        </Badge>
                      </TableCell>

                      {/* 4. เวลา */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {item.notifyTime || "-"}
                        </span>
                      </TableCell>

                      {/* 5. ทดสอบส่ง */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!canTestAny}
                            onClick={() => setTestTarget(item)}
                            className="cursor-pointer h-7 px-2.5 text-xs font-medium text-violet-600 dark:text-violet-400 hover:text-violet-700 hover:bg-violet-500/10 border-violet-500/30 shadow-2xs"
                          >
                            <FlaskConical className="mr-1 h-3 w-3" />
                            {t("testAlert")}
                          </Button>
                        </div>
                      </TableCell>

                      {/* 6. Trigger */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!canTrigger}
                            onClick={() => setTriggerTarget(item)}
                            className="cursor-pointer h-7 px-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 hover:bg-emerald-500/10 border-emerald-500/30 shadow-2xs"
                          >
                            <Play className="mr-1 h-3 w-3 fill-current" />
                            {t("triggerAlert")}
                          </Button>
                        </div>
                      </TableCell>

                      {/* 7. เปิด-ปิด (Toggle Switch) */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center">
                          <Switch
                            size="sm"
                            checked={item.isEnabled}
                            disabled={isToggling || !isConfigured}
                            onCheckedChange={(checked) => void handleToggleAlert(item, checked)}
                            aria-label={t("colToggle")}
                            className={cn(
                              isToggling || !isConfigured ? "cursor-not-allowed" : "cursor-pointer"
                            )}
                          />
                        </div>
                      </TableCell>

                      {/* 8. สถานะ */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <Badge
                            variant={item.isEnabled ? "default" : "secondary"}
                            className={cn(
                              "text-xs font-normal",
                              item.isEnabled &&
                                "bg-emerald-600 hover:bg-emerald-700 text-white border-transparent"
                            )}
                          >
                            {item.isEnabled ? t("enabled") : t("disabled")}
                          </Badge>
                          {!item.isConfigured && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400">
                              {t("notConfigured")}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* 10. แก้ไข */}
                      <TableCell className="py-2.5 px-3 text-center">
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDetailTarget(item)}
                            className="cursor-pointer h-7 px-2.5 text-xs font-medium shadow-2xs"
                          >
                            <Edit className="mr-1 h-3 w-3" />
                            {t("viewDetail")}
                          </Button>
                        </div>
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
            <span>
              {t("totalItems")} {filteredData.length}
            </span>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-medium">{t("rowsPerPage")}</span>
              <Select
                value={`${pageSize}`}
                onValueChange={(value) => {
                  setPageSize(Number(value))
                  setPageIndex(0)
                }}
              >
                <SelectTrigger className="h-8 w-[70px] cursor-pointer">
                  <SelectValue placeholder={pageSize} />
                </SelectTrigger>
                <SelectContent side="top">
                  {[10, 20, 30, 40, 50].map((size) => (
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

      {/* Dialogs */}
      <DailyAlertDetailDialog
        open={detailTarget !== null}
        onOpenChange={(open) => !open && setDetailTarget(null)}
        item={detailTarget}
        languageOptions={languageOptions}
        onSaved={refreshList}
      />

      <DailyAlertTestDialog
        open={testTarget !== null}
        onOpenChange={(open) => !open && setTestTarget(null)}
        projectCode={testTarget?.projectName || null}
        projectLabel={
          testTarget
            ? `${projectNameMap.get(testTarget.projectName.trim().toUpperCase()) || testTarget.projectName} (${testTarget.projectName})`
            : undefined
        }
        canTestLine={Boolean(
          testTarget &&
            testTarget.isConfigured !== false &&
            testTarget.isLineEnabled &&
            testTarget.lineAccessToken.trim().length > 0 &&
            testTarget.lineGroupId.trim().length > 0
        )}
        canTestTelegram={Boolean(
          testTarget &&
            testTarget.isConfigured !== false &&
            testTarget.isTelegramEnabled &&
            testTarget.telegramBotToken.trim().length > 0 &&
            testTarget.telegramChatId.trim().length > 0
        )}
        canTestEmail={Boolean(
          testTarget &&
            testTarget.isConfigured !== false &&
            testTarget.emails.some((e) => e.email.trim() !== "" && e.isEnabled)
        )}
        onSuccess={refreshList}
      />

      <DailyAlertTriggerDialog
        open={triggerTarget !== null}
        onOpenChange={(open) => !open && setTriggerTarget(null)}
        projectCode={triggerTarget?.projectName || null}
        projectLabel={
          triggerTarget
            ? `${projectNameMap.get(triggerTarget.projectName.trim().toUpperCase()) || triggerTarget.projectName} (${triggerTarget.projectName})`
            : undefined
        }
        onSuccess={refreshList}
      />
    </div>
  )
}
