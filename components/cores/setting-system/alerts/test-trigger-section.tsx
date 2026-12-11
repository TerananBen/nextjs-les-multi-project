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

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import { testDailyAlertAction, triggerDailyAlertAction } from "@/app/actions/setting-system"
import { cn } from "@/lib/utils"

type TestChannel = "line" | "telegram" | "email" | "all"

interface AlertTestTriggerSectionProps {
  hiddenTypes: string[]
  isWritable?: boolean
  canTestLine?: boolean
  canTestTelegram?: boolean
  canTestEmail?: boolean
  canTrigger?: boolean
  onDeliverySuccess?: () => void
}

export const AlertTestTriggerSection = ({
  hiddenTypes,
  isWritable = true,
  canTestLine = true,
  canTestTelegram = true,
  canTestEmail = true,
  canTrigger = true,
  onDeliverySuccess,
}: AlertTestTriggerSectionProps) => {
  const t = useTranslations("Alerts")
  const locale = useLocale()
  const [customMessage, setCustomMessage] = React.useState("")
  const [testingChannel, setTestingChannel] = React.useState<TestChannel | null>(null)
  const [targetDate, setTargetDate] = React.useState<Date | undefined>(undefined)
  const [dateOpen, setDateOpen] = React.useState(false)
  const [isTriggering, setIsTriggering] = React.useState(false)
  const canTestAny = canTestLine || canTestTelegram || canTestEmail

  const formatDayDisplay = React.useCallback(
    (d: Date) => {
      if (locale === "th") {
        return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })
      }
      return d.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
    },
    [locale]
  )

  const handleTest = async (channel: TestChannel) => {
    setTestingChannel(channel)
    try {
      const trimmedMessage = customMessage.trim()
      const res = await testDailyAlertAction({
        sendLine: channel === "line" || channel === "all",
        sendTelegram: channel === "telegram" || channel === "all",
        sendEmail: channel === "email" || channel === "all",
        customMessage: trimmedMessage ? trimmedMessage : null,
      })

      if (res.success) {
        toast.success(t("test.success"))
        onDeliverySuccess?.()
      } else {
        toast.error(res.message ? `${t("test.error")}: ${res.message}` : t("test.error"))
      }
    } catch {
      toast.error(t("test.error"))
    } finally {
      setTestingChannel(null)
    }
  }

  const handleTrigger = async () => {
    setIsTriggering(true)
    try {
      const res = await triggerDailyAlertAction({
        targetDate: targetDate ? format(targetDate, "yyyy-MM-dd") : null,
      })

      if (res.success) {
        toast.success(t("trigger.success"))
        onDeliverySuccess?.()
      } else {
        toast.error(res.message ? `${t("trigger.error")}: ${res.message}` : t("trigger.error"))
      }
    } catch {
      toast.error(t("trigger.error"))
    } finally {
      setIsTriggering(false)
    }
  }

  const isAnyTesting = testingChannel !== null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-stretch">
      {/* Left Card: Test Alert Delivery */}
      <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col justify-between">
        <div className="flex items-center gap-2 pb-2 border-b border-border/50">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <FlaskConical className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="text-sm sm:text-base font-semibold text-foreground">
              {t("test.title")}
            </span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">
              {t("test.description")}
            </span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1">
          <Label
            htmlFor="alert-custom-message"
            className="text-xs sm:text-sm font-medium text-muted-foreground"
          >
            {t("test.customMessageLabel")}
          </Label>
          <Textarea
            id="alert-custom-message"
            rows={2}
            value={customMessage}
            disabled={!isWritable || !canTestAny || isAnyTesting}
            onChange={(e) => setCustomMessage(e.target.value)}
            placeholder={t("test.customMessagePlaceholder")}
            className="min-h-[68px] bg-background text-sm shadow-none resize-none"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-0.5">
          {!hiddenTypes.includes("lineToken") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isWritable || !canTestLine || isAnyTesting}
              onClick={() => handleTest("line")}
              className="h-8 px-3 text-xs font-medium cursor-pointer border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400"
            >
              {testingChannel === "line" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendLine")}
            </Button>
          )}

          {!hiddenTypes.includes("telegramToken") && !hiddenTypes.includes("telegram") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isWritable || !canTestTelegram || isAnyTesting}
              onClick={() => handleTest("telegram")}
              className="h-8 px-3 text-xs font-medium cursor-pointer border-sky-500/30 text-sky-700 hover:bg-sky-500/10 hover:text-sky-700 dark:text-sky-400"
            >
              {testingChannel === "telegram" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendTelegram")}
            </Button>
          )}

          {!hiddenTypes.includes("email") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isWritable || !canTestEmail || isAnyTesting}
              onClick={() => handleTest("email")}
              className="h-8 px-3 text-xs font-medium cursor-pointer border-blue-500/30 text-blue-700 hover:bg-blue-500/10 hover:text-blue-700 dark:text-blue-400"
            >
              {testingChannel === "email" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mail className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("test.sendEmail")}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={!isWritable || !canTestAny || isAnyTesting}
            onClick={() => handleTest("all")}
            className="h-8 px-3 text-xs font-medium cursor-pointer sm:ml-auto"
          >
            {testingChannel === "all" ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="mr-1.5 h-3.5 w-3.5" />
            )}
            {t("test.sendAll")}
          </Button>
        </div>
      </Card>

      {/* Right Card: Trigger Alert Immediately */}
      <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col justify-between">
        <div className="flex items-center gap-2 pb-2 border-b border-border/50">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-orange-500/10 text-orange-600 dark:text-orange-400">
            <Play className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="text-sm sm:text-base font-semibold text-foreground">
              {t("trigger.title")}
            </span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">
              {t("trigger.description")}
            </span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1">
          <Label className="text-xs sm:text-sm font-medium text-muted-foreground">
            {t("trigger.targetDateLabel")}
          </Label>
          <div className="flex items-center gap-2">
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!isWritable || !canTrigger || isTriggering}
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
                disabled={!isWritable || !canTrigger || isTriggering}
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

        <div className="flex justify-end pt-0.5">
          <Button
            type="button"
            size="sm"
            disabled={!isWritable || !canTrigger || isTriggering}
            onClick={handleTrigger}
            className="h-8 px-4 text-xs font-medium cursor-pointer w-full sm:w-auto"
          >
            {isTriggering ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                {t("trigger.sending")}
              </>
            ) : (
              <>
                <Play className="mr-1.5 h-3.5 w-3.5" />
                {t("trigger.button")}
              </>
            )}
          </Button>
        </div>
      </Card>
    </div>
  )
}
