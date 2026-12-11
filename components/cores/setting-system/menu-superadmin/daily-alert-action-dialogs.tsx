"use client"

import * as React from "react"
import { format } from "date-fns"
import { th, enUS } from "date-fns/locale"
import { useLocale, useTranslations } from "next-intl"
import {
  Calendar as CalendarIcon,
  FlaskConical,
  Loader2,
  Mail,
  MessageSquare,
  Play,
  Send,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import {
  testAdminDailyAlertAction,
  triggerAdminDailyAlertAction,
} from "@/app/actions/daily-alerts-admin"
import { cn } from "@/lib/utils"

type TestChannel = "line" | "telegram" | "email" | "all"

interface DailyAlertTestDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectCode: string | null
  projectLabel?: string
  canTestLine?: boolean
  canTestTelegram?: boolean
  canTestEmail?: boolean
  onSuccess?: () => void
}

export const DailyAlertTestDialog = ({
  open,
  onOpenChange,
  projectCode,
  projectLabel,
  canTestLine = true,
  canTestTelegram = true,
  canTestEmail = true,
  onSuccess,
}: DailyAlertTestDialogProps) => {
  const t = useTranslations("Alerts")
  const tAdmin = useTranslations("DailyAlertsAdmin")
  const [customMessage, setCustomMessage] = React.useState("")
  const [testingChannel, setTestingChannel] = React.useState<TestChannel | null>(null)
  const canTestAny = canTestLine || canTestTelegram || canTestEmail

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCustomMessage("")
    }
    onOpenChange(nextOpen)
  }

  const handleTest = async (channel: TestChannel) => {
    if (!projectCode) return
    const sendLine = (channel === "line" || channel === "all") && canTestLine
    const sendTelegram = (channel === "telegram" || channel === "all") && canTestTelegram
    const sendEmail = (channel === "email" || channel === "all") && canTestEmail
    if (!sendLine && !sendTelegram && !sendEmail) return

    setTestingChannel(channel)
    try {
      const trimmed = customMessage.trim()
      const res = await testAdminDailyAlertAction(projectCode, {
        sendLine,
        sendTelegram,
        sendEmail,
        customMessage: trimmed ? trimmed : null,
      })
      if (res.success) {
        toast.success(t("test.success"))
        onSuccess?.()
      } else {
        toast.error(res.message ? `${t("test.error")}: ${res.message}` : t("test.error"))
      }
    } catch {
      toast.error(t("test.error"))
    } finally {
      setTestingChannel(null)
    }
  }

  const isAnyTesting = testingChannel !== null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85dvh] flex flex-col overflow-hidden p-0 gap-0">
        <DialogHeader className="px-5 py-4 border-b border-border/40 text-left pr-10 shrink-0">
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <FlaskConical className="h-4 w-4" />
            </span>
            <span className="truncate">{tAdmin("testDialogTitle")}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground font-mono truncate">
            {projectLabel || projectCode || ""}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          <div className="space-y-1.5">
            <Label
              htmlFor="admin-alert-custom-message"
              className="text-xs sm:text-sm font-medium text-muted-foreground"
            >
              {t("test.customMessageLabel")}
            </Label>
            <Textarea
              id="admin-alert-custom-message"
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder={t("test.customMessagePlaceholder")}
              className="bg-background text-sm shadow-none resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canTestLine || isAnyTesting}
              onClick={() => handleTest("line")}
              className="h-9 text-xs font-medium cursor-pointer border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400"
            >
              {testingChannel === "line" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendLine")}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canTestTelegram || isAnyTesting}
              onClick={() => handleTest("telegram")}
              className="h-9 text-xs font-medium cursor-pointer border-sky-500/30 text-sky-700 hover:bg-sky-500/10 hover:text-sky-700 dark:text-sky-400"
            >
              {testingChannel === "telegram" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendTelegram")}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canTestEmail || isAnyTesting}
              onClick={() => handleTest("email")}
              className="h-9 text-xs font-medium cursor-pointer border-blue-500/30 text-blue-700 hover:bg-blue-500/10 hover:text-blue-700 dark:text-blue-400"
            >
              {testingChannel === "email" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mail className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendEmail")}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={!canTestAny || isAnyTesting}
              onClick={() => handleTest("all")}
              className="h-9 text-xs font-medium cursor-pointer"
            >
              {testingChannel === "all" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendAll")}
            </Button>
          </div>
        </div>

        <DialogFooter className="border-t border-border/40 bg-muted/20 px-5 py-3 flex flex-row items-center justify-end gap-2 shrink-0 rounded-b-lg">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isAnyTesting}
            onClick={() => handleOpenChange(false)}
            className="cursor-pointer h-9 px-4 text-xs shadow-2xs"
          >
            {tAdmin("cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface DailyAlertTriggerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectCode: string | null
  projectLabel?: string
  onSuccess?: () => void
}

export const DailyAlertTriggerDialog = ({
  open,
  onOpenChange,
  projectCode,
  projectLabel,
  onSuccess,
}: DailyAlertTriggerDialogProps) => {
  const t = useTranslations("Alerts")
  const tAdmin = useTranslations("DailyAlertsAdmin")
  const locale = useLocale()
  const [targetDate, setTargetDate] = React.useState<Date | undefined>(undefined)
  const [dateOpen, setDateOpen] = React.useState(false)
  const [isTriggering, setIsTriggering] = React.useState(false)

  const formatDayDisplay = React.useCallback(
    (d: Date) => {
      if (locale === "th") {
        return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })
      }
      return d.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
    },
    [locale]
  )

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTargetDate(undefined)
      setDateOpen(false)
    }
    onOpenChange(nextOpen)
  }

  const handleTrigger = async () => {
    if (!projectCode) return
    setIsTriggering(true)
    try {
      const res = await triggerAdminDailyAlertAction(projectCode, {
        targetDate: targetDate ? format(targetDate, "yyyy-MM-dd") : null,
      })
      if (res.success) {
        toast.success(t("trigger.success"))
        onSuccess?.()
        handleOpenChange(false)
      } else {
        toast.error(res.message ? `${t("trigger.error")}: ${res.message}` : t("trigger.error"))
      }
    } catch {
      toast.error(t("trigger.error"))
    } finally {
      setIsTriggering(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[85dvh] flex flex-col overflow-hidden p-0 gap-0">
        <DialogHeader className="px-5 py-4 border-b border-border/40 text-left pr-10 shrink-0">
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-orange-500/10 text-orange-600 dark:text-orange-400">
              <Play className="h-4 w-4" />
            </span>
            <span className="truncate">{tAdmin("triggerDialogTitle")}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground font-mono truncate">
            {projectLabel || projectCode || ""}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 space-y-1.5">
          <Label className="text-xs sm:text-sm font-medium text-muted-foreground">
            {t("trigger.targetDateLabel")}
          </Label>
          <div className="flex items-center gap-2">
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className={cn(
                    "cursor-pointer h-9 flex-1 pl-3 pr-2.5 text-left font-normal bg-background shadow-none text-sm flex items-center justify-between",
                    !targetDate && "text-muted-foreground"
                  )}
                >
                  <span className="truncate mr-2">
                    {targetDate ? formatDayDisplay(targetDate) : t("trigger.pickDate")}
                  </span>
                  <CalendarIcon className="h-4 w-4 opacity-50 shrink-0" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={targetDate}
                  onSelect={(day) => {
                    setTargetDate(day)
                    setDateOpen(false)
                  }}
                  locale={locale === "th" ? th : enUS}
                  defaultMonth={targetDate}
                />
              </PopoverContent>
            </Popover>

            {targetDate && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setTargetDate(undefined)}
                aria-label={t("trigger.clearDate")}
                title={t("trigger.clearDate")}
                className="h-9 w-9 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t("trigger.targetDateHint")}</p>
        </div>

        <DialogFooter className="border-t border-border/40 bg-muted/20 px-5 py-3 flex flex-row items-center justify-end gap-2 shrink-0 rounded-b-lg">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isTriggering}
            onClick={() => handleOpenChange(false)}
            className="cursor-pointer h-9 px-4 text-xs shadow-2xs"
          >
            {tAdmin("cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isTriggering}
            onClick={handleTrigger}
            className="cursor-pointer h-9 px-4 text-xs font-medium shadow-2xs"
          >
            {isTriggering ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                {t("trigger.sending")}
              </>
            ) : (
              t("trigger.button")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
