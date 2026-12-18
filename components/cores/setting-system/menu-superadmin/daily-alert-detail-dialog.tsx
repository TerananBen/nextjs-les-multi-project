"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Activity,
  AlertTriangle,
  Clock,
  Key,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  Users,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  getAdminAlertTemplatesAction,
  getAdminDailyAlertDetailAction,
  updateAdminDailyAlertAction,
} from "@/app/actions/daily-alerts-admin"
import type {
  DailyAlertAdminItem,
  DailyAlertConfig,
  DailyAlertEmail,
  DailyAlertLanguageOption,
} from "@/types/setting-system"
import { cn } from "@/lib/utils"

interface DailyAlertDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: DailyAlertAdminItem | null
  languageOptions: DailyAlertLanguageOption[]
  onSaved?: () => void
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const DEFAULT_LANGUAGES: DailyAlertLanguageOption[] = [
  { code: "th", label: "ไทย (TH)", isDefault: true },
  { code: "en", label: "English (EN)", isDefault: false },
]

const getCurrentTimeHHmm = (): string => {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  return `${hh}:${mm}`
}

interface EmailSlotState {
  id: string
  email: string
  isEnabled: boolean
}

const buildEmailSlots = (emails: DailyAlertEmail[] = []): EmailSlotState[] => {
  const slots: EmailSlotState[] = []
  for (let i = 0; i < 10; i++) {
    slots.push({
      id: `email${i + 1}`,
      email: emails[i]?.email || "",
      isEnabled: Boolean(emails[i]?.isEnabled),
    })
  }
  return slots
}

export const DailyAlertDetailDialog = ({
  open,
  onOpenChange,
  item,
  languageOptions,
  onSaved,
}: DailyAlertDetailDialogProps) => {
  const t = useTranslations("Alerts")
  const tAdmin = useTranslations("DailyAlertsAdmin")

  const [loadingDetail, setLoadingDetail] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [liveLanguageOptions, setLiveLanguageOptions] =
    React.useState<DailyAlertLanguageOption[]>(languageOptions)

  const defaultLangCode = React.useMemo(() => {
    const source = liveLanguageOptions.length > 0 ? liveLanguageOptions : DEFAULT_LANGUAGES
    const found = source.find((opt) => opt.isDefault) || source[0]
    return found?.code || "th"
  }, [liveLanguageOptions])

  const [isEnabled, setIsEnabled] = React.useState(false)
  const [notifyTime, setNotifyTime] = React.useState("")
  const [timeZoneId, setTimeZoneId] = React.useState("SE Asia Standard Time")
  const [language, setLanguage] = React.useState(defaultLangCode)
  const [rootGroupCode, setRootGroupCode] = React.useState<string | null>(null)
  const [wattOver, setWattOver] = React.useState("")
  const [wattLess, setWattLess] = React.useState("")
  const [voltOver, setVoltOver] = React.useState("")
  const [voltLess, setVoltLess] = React.useState("")
  const [isLineEnabled, setIsLineEnabled] = React.useState(false)
  const [lineAccessToken, setLineAccessToken] = React.useState("")
  const [lineGroupId, setLineGroupId] = React.useState("")
  const [isTelegramEnabled, setIsTelegramEnabled] = React.useState(false)
  const [telegramBotToken, setTelegramBotToken] = React.useState("")
  const [telegramChatId, setTelegramChatId] = React.useState("")
  const [emailSlots, setEmailSlots] = React.useState<EmailSlotState[]>(() => buildEmailSlots())

  React.useEffect(() => {
    setLiveLanguageOptions(languageOptions)
  }, [languageOptions])

  const applyConfig = React.useCallback(
    (cfg: DailyAlertAdminItem, fallbackLang: string) => {
      const configured = cfg.isConfigured !== false
      setIsEnabled(configured ? cfg.isEnabled : false)
      setNotifyTime(configured && cfg.notifyTime ? cfg.notifyTime : getCurrentTimeHHmm())
      setTimeZoneId(cfg.timeZoneId || "SE Asia Standard Time")
      setLanguage(configured && cfg.language ? cfg.language : fallbackLang)
      setRootGroupCode(cfg.rootGroupCode ?? null)
      setWattOver(configured ? String(cfg.wattOver ?? "") : "")
      setWattLess(configured ? String(cfg.wattLess ?? "") : "")
      setVoltOver(configured ? String(cfg.voltOver ?? "") : "")
      setVoltLess(configured ? String(cfg.voltLess ?? "") : "")
      setIsLineEnabled(configured ? cfg.isLineEnabled : false)
      setLineAccessToken(configured ? cfg.lineAccessToken || "" : "")
      setLineGroupId(configured ? cfg.lineGroupId || "" : "")
      setIsTelegramEnabled(configured ? cfg.isTelegramEnabled : false)
      setTelegramBotToken(configured ? cfg.telegramBotToken || "" : "")
      setTelegramChatId(configured ? cfg.telegramChatId || "" : "")
      setEmailSlots(configured ? buildEmailSlots(cfg.emails) : buildEmailSlots())
    },
    []
  )

  React.useEffect(() => {
    if (!open || !item?.projectName) return
    let cancelled = false

    const loadLanguages = async () => {
      try {
        const templates = await getAdminAlertTemplatesAction()
        if (cancelled || templates.length === 0) return
        const enabledTemplates = templates.filter((tpl) => tpl.isEnabled)
        const source = enabledTemplates.length > 0 ? enabledTemplates : templates
        const mappedOptions: DailyAlertLanguageOption[] = source.map((tpl) => ({
          code: tpl.languageCode,
          label: tpl.languageName,
          isDefault: tpl.isDefault,
        }))
        setLiveLanguageOptions(mappedOptions)
        if (item.isConfigured === false) {
          const def = mappedOptions.find((o) => o.isDefault) || mappedOptions[0]
          if (def) setLanguage(def.code)
        }
      } catch {
        // Keep initial languageOptions as fallback
      }
    }

    void loadLanguages()
    applyConfig(item, defaultLangCode)

    const loadLatest = async () => {
      setLoadingDetail(true)
      try {
        const fresh = await getAdminDailyAlertDetailAction(item.projectName)
        if (!cancelled && fresh) {
          applyConfig(fresh, defaultLangCode)
        }
      } catch {
        if (!cancelled) {
          toast.error(tAdmin("loadDetailError"))
        }
      } finally {
        if (!cancelled) {
          setLoadingDetail(false)
        }
      }
    }

    void loadLatest()
    return () => {
      cancelled = true
    }
  }, [open, item, applyConfig, defaultLangCode, tAdmin])

  const activeEmailCount = React.useMemo(
    () => emailSlots.filter((s) => s.isEnabled && s.email.trim() !== "").length,
    [emailSlots]
  )

  const resolvedLanguageOptions = React.useMemo(() => {
    const base = liveLanguageOptions.length > 0 ? liveLanguageOptions : DEFAULT_LANGUAGES
    if (!language || base.some((opt) => opt.code === language)) return base
    return [...base, { code: language, label: language.toUpperCase() }]
  }, [language, liveLanguageOptions])

  const canEnableLine = lineAccessToken.trim().length > 0 && lineGroupId.trim().length > 0
  const canEnableTelegram = telegramBotToken.trim().length > 0 && telegramChatId.trim().length > 0

  const handleLineAccessTokenChange = (value: string) => {
    setLineAccessToken(value)
    if (!value.trim()) setIsLineEnabled(false)
  }

  const handleLineGroupIdChange = (value: string) => {
    setLineGroupId(value)
    if (!value.trim()) setIsLineEnabled(false)
  }

  const handleTelegramBotTokenChange = (value: string) => {
    setTelegramBotToken(value)
    if (!value.trim()) setIsTelegramEnabled(false)
  }

  const handleTelegramChatIdChange = (value: string) => {
    setTelegramChatId(value)
    if (!value.trim()) setIsTelegramEnabled(false)
  }

  const handleEmailChange = (idx: number, field: "email" | "isEnabled", value: string | boolean) => {
    setEmailSlots((prev) =>
      prev.map((slot, i) => {
        if (i !== idx) return slot
        if (field === "email") {
          const nextEmail = String(value)
          return {
            ...slot,
            email: nextEmail,
            isEnabled: nextEmail.trim() ? slot.isEnabled : false,
          }
        }
        return { ...slot, isEnabled: Boolean(value) }
      })
    )
  }

  const handleSave = async () => {
    if (!item?.projectName) return

    const seenEmails = new Set<string>()
    for (const slot of emailSlots) {
      const trimmed = slot.email.trim()
      if (!trimmed) continue
      if (!EMAIL_REGEX.test(trimmed)) {
        toast.error(t("validation.invalidEmail", { email: trimmed }))
        return
      }
      const lower = trimmed.toLowerCase()
      if (seenEmails.has(lower)) {
        toast.error(t("validation.duplicateEmail", { email: trimmed }))
        return
      }
      seenEmails.add(lower)
    }

    const wOver = Number(wattOver || 0)
    const wLess = Number(wattLess || 0)
    const vOver = Number(voltOver || 0)
    const vLess = Number(voltLess || 0)

    if (wOver < 0 || wLess < 0 || vOver < 0 || vLess < 0) {
      toast.error(t("validation.negativeThreshold"))
      return
    }
    if (wattOver !== "" && wattLess !== "" && wOver > 0 && wOver < wLess) {
      toast.error(t("validation.wattRangeInvalid"))
      return
    }
    if (voltOver !== "" && voltLess !== "" && vOver > 0 && vOver < vLess) {
      toast.error(t("validation.voltRangeInvalid"))
      return
    }

    setSaving(true)
    try {
      const payload: DailyAlertConfig = {
        isEnabled,
        notifyTime: notifyTime || getCurrentTimeHHmm(),
        timeZoneId: timeZoneId || "SE Asia Standard Time",
        language: language || defaultLangCode,
        rootGroupCode: rootGroupCode ?? null,
        wattOver: wOver,
        wattLess: wLess,
        voltOver: vOver,
        voltLess: vLess,
        isLineEnabled: isLineEnabled && canEnableLine,
        lineAccessToken: lineAccessToken.trim(),
        lineGroupId: lineGroupId.trim(),
        isTelegramEnabled: isTelegramEnabled && canEnableTelegram,
        telegramBotToken: telegramBotToken.trim(),
        telegramChatId: telegramChatId.trim(),
        emails: emailSlots
          .filter((s) => s.email.trim() !== "")
          .map((s) => ({ email: s.email.trim(), isEnabled: s.isEnabled })),
      }

      const res = await updateAdminDailyAlertAction(item.projectName, payload)
      if (res.success) {
        toast.success(tAdmin("saveSuccess"))
        onSaved?.()
        onOpenChange(false)
      } else {
        toast.error(res.message ? `${tAdmin("saveError")}: ${res.message}` : tAdmin("saveError"))
      }
    } catch {
      toast.error(tAdmin("saveError"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="w-[calc(100%-1.5rem)] sm:max-w-5xl max-h-[90dvh] flex flex-col overflow-hidden p-0 gap-0 rounded-xl"
      >
        {/* Header: Clean Title only (no icon, no subtitle, no project code, no status badges) */}
        <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-border/70 shrink-0 text-left pr-11">
          <DialogTitle className="flex items-center gap-2 text-sm sm:text-base font-semibold">
            <span>{tAdmin("editTitle")}</span>
            {loadingDetail && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
          </DialogTitle>
        </DialogHeader>

        {/* Scrollable Body: Exact layout of setting-system/alerts (6:6 + 12) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-muted/10 space-y-2.5">
          {/* Top-right Enable Alert Switch inside Body */}
          <div className="flex items-center justify-end">
            <div className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs font-medium shadow-2xs">
              <span className="text-muted-foreground">{t("dailyAlertStatus")}:</span>
              <Switch
                size="sm"
                checked={isEnabled}
                onCheckedChange={setIsEnabled}
                className="cursor-pointer"
              />
            </div>
          </div>
          {/* Row 1 (6:6): LINE + Telegram on left, Email on right */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-stretch">
            <div className="flex flex-col gap-2.5 h-full">
              {/* LINE Card */}
              <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col justify-between flex-1">
                <div className="flex items-center justify-between pb-2 border-b border-border/50">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <MessageSquare className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-semibold text-foreground">{t("lineToken")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {isLineEnabled && canEnableLine ? t("statusActive") : t("statusInactive")}
                    </span>
                    <Switch
                      size="sm"
                      checked={isLineEnabled && canEnableLine}
                      disabled={!canEnableLine}
                      onCheckedChange={setIsLineEnabled}
                      className={cn(canEnableLine ? "cursor-pointer" : "cursor-not-allowed")}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground">
                      {t("accessToken")}
                    </Label>
                    <div className="relative">
                      <Key className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder={t("enterAccessToken")}
                        value={lineAccessToken}
                        onChange={(e) => handleLineAccessTokenChange(e.target.value)}
                        className="pl-8.5 h-9 bg-background text-sm shadow-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground">
                      {t("groupID")}
                    </Label>
                    <div className="relative">
                      <Users className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder={t("enterGroupID")}
                        value={lineGroupId}
                        onChange={(e) => handleLineGroupIdChange(e.target.value)}
                        className="pl-8.5 h-9 bg-background text-sm shadow-none"
                      />
                    </div>
                  </div>
                </div>
              </Card>

              {/* Telegram Card */}
              <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col justify-between flex-1">
                <div className="flex items-center justify-between pb-2 border-b border-border/50">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">
                      <Send className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-semibold text-foreground">
                      {t("telegramToken")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {isTelegramEnabled && canEnableTelegram
                        ? t("statusActive")
                        : t("statusInactive")}
                    </span>
                    <Switch
                      size="sm"
                      checked={isTelegramEnabled && canEnableTelegram}
                      disabled={!canEnableTelegram}
                      onCheckedChange={setIsTelegramEnabled}
                      className={cn(canEnableTelegram ? "cursor-pointer" : "cursor-not-allowed")}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground">
                      {t("telegramBotToken")}
                    </Label>
                    <div className="relative">
                      <Key className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder={t("enterTelegramBotToken")}
                        value={telegramBotToken}
                        onChange={(e) => handleTelegramBotTokenChange(e.target.value)}
                        className="pl-8.5 h-9 bg-background text-sm shadow-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground">
                      {t("telegramChatId")}
                    </Label>
                    <div className="relative">
                      <Users className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder={t("enterTelegramChatId")}
                        value={telegramChatId}
                        onChange={(e) => handleTelegramChatIdChange(e.target.value)}
                        className="pl-8.5 h-9 bg-background text-sm shadow-none"
                      />
                    </div>
                  </div>
                </div>
              </Card>
            </div>

            {/* Email Card */}
            <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col h-full">
              <div className="flex items-center justify-between pb-2 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">{t("email")}</span>
                </div>
                <Badge variant="secondary" className="text-xs font-medium py-0.5 px-2.5">
                  {t("activeCount", { count: activeEmailCount, total: 10 })}
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 flex-1 content-between">
                {emailSlots.map((slot, index) => {
                  const hasEmail = slot.email.trim().length > 0
                  const isSlotEnabled = slot.isEnabled && hasEmail
                  return (
                    <div
                      key={slot.id}
                      className={cn(
                        "flex items-center gap-2 rounded-md border px-2.5 py-1.5 shadow-2xs transition-all",
                        isSlotEnabled
                          ? "border-border/80 bg-background"
                          : "border-border/40 bg-muted/20 opacity-70"
                      )}
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-muted text-xs font-mono font-medium text-muted-foreground shrink-0">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <Input
                        type="email"
                        placeholder={`${t("emailPlaceholder")} ${index + 1}`}
                        value={slot.email}
                        onChange={(e) => handleEmailChange(index, "email", e.target.value)}
                        className="h-7 border-0 bg-transparent p-0 text-xs sm:text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground flex-1 min-w-0"
                      />
                      <Switch
                        size="sm"
                        checked={isSlotEnabled}
                        disabled={!hasEmail}
                        onCheckedChange={(checked) => handleEmailChange(index, "isEnabled", checked)}
                        className={cn("shrink-0", hasEmail ? "cursor-pointer" : "cursor-not-allowed")}
                      />
                    </div>
                  )
                })}
              </div>
            </Card>
          </div>

          {/* Row 2 (12 cols): Thresholds + Schedule & Language */}
          <Card className="rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 pb-1.5 border-b border-border/50">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold text-foreground">{t("alertCondition")}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
              {/* Watt */}
              <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground">
                  <Zap className="h-4 w-4 text-amber-500" />
                  <span>{t("energyMonitor")}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <Label className="text-xs text-muted-foreground font-medium">
                      {t("wattOver")}
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={wattOver}
                        onChange={(e) => setWattOver(e.target.value)}
                        className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                        W
                      </span>
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <Label className="text-xs text-muted-foreground font-medium">
                      {t("wattLess")}
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={wattLess}
                        onChange={(e) => setWattLess(e.target.value)}
                        className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                        W
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Volt */}
              <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground">
                  <Activity className="h-4 w-4 text-blue-500" />
                  <span>{t("voltageMonitor")}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <Label className="text-xs text-muted-foreground font-medium">
                      {t("voltOver")}
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={voltOver}
                        onChange={(e) => setVoltOver(e.target.value)}
                        className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                        V
                      </span>
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <Label className="text-xs text-muted-foreground font-medium">
                      {t("voltLess")}
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={voltLess}
                        onChange={(e) => setVoltLess(e.target.value)}
                        className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                        V
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Time & Language */}
              <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground">
                  <Clock className="h-4 w-4 text-purple-500" />
                  <span>{t("otherSettings")}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <Label className="text-xs text-muted-foreground font-medium">
                      {t("timeAlert")}
                    </Label>
                    <Input
                      type="time"
                      value={notifyTime}
                      onChange={(e) => setNotifyTime(e.target.value)}
                      className="h-9 text-sm bg-background cursor-pointer shadow-none font-mono"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <Label className="text-xs text-muted-foreground font-medium">
                      {t("notifyLanguage")}
                    </Label>
                    <Select value={language} onValueChange={setLanguage}>
                      <SelectTrigger className="h-9 w-full bg-background text-sm shadow-none cursor-pointer">
                        <SelectValue placeholder={t("selectLanguage")} />
                      </SelectTrigger>
                      <SelectContent>
                        {resolvedLanguageOptions.map((opt) => (
                          <SelectItem
                            key={opt.code}
                            value={opt.code}
                            className="cursor-pointer text-sm"
                          >
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Footer */}
        <DialogFooter className="border-t border-border/40 bg-muted/20 px-5 py-3 flex flex-row items-center justify-end gap-2 shrink-0 rounded-b-lg">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="cursor-pointer h-9 px-4 text-xs shadow-2xs"
          >
            {tAdmin("cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving || loadingDetail}
            onClick={handleSave}
            className="cursor-pointer h-9 px-4 text-xs font-medium shadow-2xs"
          >
            {saving ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                {tAdmin("saving")}
              </>
            ) : (
              tAdmin("save")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
