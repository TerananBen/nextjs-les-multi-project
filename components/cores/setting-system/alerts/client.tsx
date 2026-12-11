"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { usePermission } from "@/components/providers/permission-provider"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  getDailyAlertLogsAction,
  updateDailyAlertConfigAction,
} from "@/app/actions/setting-system"
import type {
  AlertSetting,
  DailyAlertConfig,
  DailyAlertLanguageOption,
  DailyAlertLogItem,
} from "@/types/setting-system"
import {
  Loader2,
  Save,
  MessageSquare,
  Send,
  Mail,
  AlertTriangle,
  Clock,
  Battery,
  Zap,
  Activity,
  BellRing,
  Key,
  Users,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { AlertLogsTab } from "./logs-tab"
import { AlertTestTriggerSection } from "./test-trigger-section"

const DEFAULT_LANGUAGE_OPTIONS: DailyAlertLanguageOption[] = [
  { code: "th", label: "ไทย (TH)", isDefault: true },
  { code: "en", label: "English (EN)", isDefault: false },
]

const getCurrentTimeHHmm = (): string => {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  return `${hh}:${mm}`
}

const buildInitialAlertsState = (
  dailyConfig: DailyAlertConfig | null,
  legacyResult: AlertSetting[]
) => {
  const mergedData: AlertSetting[] = [...legacyResult]

  const upsertSetting = (name: string, value: string, checkBox: string, type: string) => {
    const idx = mergedData.findIndex((item) => item.name === name)
    if (idx >= 0) {
      mergedData[idx] = { ...mergedData[idx], value, check_box: checkBox, type }
    } else {
      mergedData.push({
        name,
        value,
        check_box: checkBox,
        last_update: "",
        type,
      })
    }
  }

  let lineParts = { token: "", groupId: "" }
  let telegramParts = { botToken: "", chatId: "" }
  const isConfigured = Boolean(dailyConfig && dailyConfig.isConfigured !== false)

  if (dailyConfig && isConfigured) {
    upsertSetting("wattOver", String(dailyConfig.wattOver), "1", "system")
    upsertSetting("wattLess", String(dailyConfig.wattLess), "1", "system")
    upsertSetting("voltOver", String(dailyConfig.voltOver), "1", "system")
    upsertSetting("voltLess", String(dailyConfig.voltLess), "1", "system")
    upsertSetting("timeAlert", dailyConfig.notifyTime || "", "1", "time")

    lineParts = {
      token: dailyConfig.lineAccessToken || "",
      groupId: dailyConfig.lineGroupId || "",
    }
    upsertSetting(
      "lineToken",
      `${lineParts.token}channel_access_token_group_id${lineParts.groupId}`,
      dailyConfig.isLineEnabled ? "1" : "0",
      "line"
    )

    telegramParts = {
      botToken: dailyConfig.telegramBotToken || "",
      chatId: dailyConfig.telegramChatId || "",
    }
    upsertSetting(
      "telegramToken",
      `${telegramParts.botToken}telegram_bot_token_chat_id${telegramParts.chatId}`,
      dailyConfig.isTelegramEnabled ? "1" : "0",
      "telegram"
    )

    const nonEmailData = mergedData.filter((item) => item.type !== "email")
    mergedData.length = 0
    mergedData.push(...nonEmailData)

    for (let i = 0; i < 10; i++) {
      const emailEntry = dailyConfig.emails[i]
      mergedData.push({
        name: `email${i + 1}`,
        value: emailEntry?.email || "",
        check_box: emailEntry?.isEnabled ? "1" : "0",
        last_update: "",
        type: "email",
      })
    }
  } else {
    upsertSetting("wattOver", "", "1", "system")
    upsertSetting("wattLess", "", "1", "system")
    upsertSetting("voltOver", "", "1", "system")
    upsertSetting("voltLess", "", "1", "system")
    upsertSetting("timeAlert", "", "1", "time")
    upsertSetting("lineToken", "channel_access_token_group_id", "0", "line")
    upsertSetting("telegramToken", "telegram_bot_token_chat_id", "0", "telegram")
  }

  return { mergedData, lineParts, telegramParts }
}

interface Props {
  hiddenConfigAlerts: string
  initialDailyConfig: DailyAlertConfig | null
  initialLanguages: DailyAlertLanguageOption[]
  initialLegacyData: AlertSetting[]
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LOGS_FETCH_LIMIT = 100

export function AlertsClient({
  hiddenConfigAlerts,
  initialDailyConfig,
  initialLanguages,
  initialLegacyData,
}: Props) {
  const router = useRouter()
  const t = useTranslations("Alerts")
  const { getPermission, permissions } = usePermission()

  const perm = React.useMemo(() => {
    if (!permissions.length) return { readable: true, writable: true, control: true }
    return getPermission("system_alert")
  }, [getPermission, permissions])

  const isReadable = perm.readable
  const isWritable = perm.writable

  const isConfiguredConfig = Boolean(
    initialDailyConfig && initialDailyConfig.isConfigured !== false
  )
  const languageOptions = React.useMemo(
    () => (initialLanguages.length > 0 ? initialLanguages : DEFAULT_LANGUAGE_OPTIONS),
    [initialLanguages]
  )
  const defaultLanguageCode = React.useMemo(() => {
    const found = languageOptions.find((opt) => opt.isDefault) || languageOptions[0]
    return found?.code || "th"
  }, [languageOptions])

  const initialState = React.useMemo(
    () => buildInitialAlertsState(initialDailyConfig, initialLegacyData),
    [initialDailyConfig, initialLegacyData]
  )

  const [data, setData] = React.useState<AlertSetting[]>(() => initialState.mergedData)
  const [savedConfig, setSavedConfig] = React.useState<DailyAlertConfig | null>(initialDailyConfig)
  const [isPending, startTransition] = React.useTransition()
  const [showConfirmation, setShowConfirmation] = React.useState(false)

  // Daily alert metadata state
  const [isEnabled, setIsEnabled] = React.useState(() =>
    isConfiguredConfig ? Boolean(initialDailyConfig?.isEnabled) : false
  )
  const timeZoneId = initialDailyConfig?.timeZoneId || "SE Asia Standard Time"
  const [language, setLanguage] = React.useState(() =>
    isConfiguredConfig && initialDailyConfig?.language
      ? initialDailyConfig.language
      : defaultLanguageCode
  )
  const rootGroupCode = initialDailyConfig?.rootGroupCode ?? null

  // Tabs & Logs state
  const [activeTab, setActiveTab] = React.useState("all")
  const [logs, setLogs] = React.useState<DailyAlertLogItem[]>([])
  const [logsLoading, setLogsLoading] = React.useState(false)
  const logsLoadedRef = React.useRef(false)

  // Line & Telegram Token split state
  const [lineTokenParts, setLineTokenParts] = React.useState(() => initialState.lineParts)
  const [telegramTokenParts, setTelegramTokenParts] = React.useState(
    () => initialState.telegramParts
  )

  // Sync local state whenever server props change (e.g., project switch / router.refresh)
  // and populate current local time when unconfigured or empty (hydration-safe)
  const isFirstMountRef = React.useRef(true)
  React.useEffect(() => {
    const existingTime =
      isConfiguredConfig && initialDailyConfig?.notifyTime ? initialDailyConfig.notifyTime : ""
    const fallbackTime = existingTime || getCurrentTimeHHmm()

    if (isFirstMountRef.current) {
      isFirstMountRef.current = false
      if (!existingTime) {
        setData((prev) => {
          const hasTime = prev.some((item) => item.name === "timeAlert")
          if (hasTime) {
            return prev.map((item) =>
              item.name === "timeAlert" && !item.value ? { ...item, value: fallbackTime } : item
            )
          }
          return [
            ...prev,
            { name: "timeAlert", value: fallbackTime, check_box: "1", last_update: "", type: "time" },
          ]
        })
      }
      return
    }

    const syncedData = initialState.mergedData.map((item) =>
      item.name === "timeAlert" && !item.value ? { ...item, value: fallbackTime } : item
    )
    setData(syncedData)
    setSavedConfig(initialDailyConfig)
    setLineTokenParts(initialState.lineParts)
    setTelegramTokenParts(initialState.telegramParts)
    setIsEnabled(isConfiguredConfig ? Boolean(initialDailyConfig?.isEnabled) : false)
    setLanguage(
      isConfiguredConfig && initialDailyConfig?.language
        ? initialDailyConfig.language
        : defaultLanguageCode
    )
    setLogs([])
    logsLoadedRef.current = false
  }, [
    initialState,
    initialDailyConfig,
    isConfiguredConfig,
    defaultLanguageCode,
  ])

  const hiddenTypes = React.useMemo(
    () =>
      (hiddenConfigAlerts || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    [hiddenConfigAlerts]
  )

  const logsReqSeqRef = React.useRef(0)

  const fetchLogs = React.useCallback(async () => {
    const seq = ++logsReqSeqRef.current
    setLogsLoading(true)
    try {
      const result = await getDailyAlertLogsAction(LOGS_FETCH_LIMIT)
      if (logsReqSeqRef.current !== seq) return
      setLogs(result)
      logsLoadedRef.current = true
    } catch (error) {
      if (logsReqSeqRef.current !== seq) return
      console.error("Failed to fetch alert logs", error)
      toast.error(t("logs.loadError"))
    } finally {
      if (logsReqSeqRef.current === seq) {
        setLogsLoading(false)
      }
    }
  }, [t])

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab)
    if (nextTab === "logs" && !logsLoadedRef.current) {
      void fetchLogs()
    }
  }

  const getFieldItem = React.useCallback(
    (name: string, defaultType: string = "system"): AlertSetting => {
      const found = data.find((item) => item.name === name)
      if (found) return found
      return {
        name,
        value: "",
        check_box: "0",
        last_update: "",
        type: defaultType,
      }
    },
    [data]
  )

  const handleFieldChange = React.useCallback(
    (
      name: string,
      field: "value" | "check_box",
      newValue: string,
      defaultType: string = "system"
    ) => {
      setData((currentData) => {
        const exists = currentData.some((item) => item.name === name)
        if (exists) {
          return currentData.map((item) =>
            item.name === name ? { ...item, [field]: newValue } : item
          )
        }
        return [
          ...currentData,
          {
            name,
            value: field === "value" ? newValue : "",
            check_box: field === "check_box" ? newValue : "0",
            last_update: "",
            type: defaultType,
          },
        ]
      })
    },
    []
  )

  const handleLineTokenChange = (part: "token" | "groupId", value: string) => {
    const newParts = { ...lineTokenParts, [part]: value }
    setLineTokenParts(newParts)
    const combined = `${newParts.token}channel_access_token_group_id${newParts.groupId}`
    handleFieldChange("lineToken", "value", combined, "line")
    if (!newParts.token.trim() || !newParts.groupId.trim()) {
      handleFieldChange("lineToken", "check_box", "0", "line")
    }
  }

  const handleTelegramTokenChange = (part: "botToken" | "chatId", value: string) => {
    const newParts = { ...telegramTokenParts, [part]: value }
    setTelegramTokenParts(newParts)
    const combined = `${newParts.botToken}telegram_bot_token_chat_id${newParts.chatId}`
    handleFieldChange("telegramToken", "value", combined, "telegram")
    if (!newParts.botToken.trim() || !newParts.chatId.trim()) {
      handleFieldChange("telegramToken", "check_box", "0", "telegram")
    }
  }

  const handleEmailSlotValueChange = React.useCallback(
    (name: string, value: string) => {
      handleFieldChange(name, "value", value, "email")
      if (!value.trim()) {
        handleFieldChange(name, "check_box", "0", "email")
      }
    },
    [handleFieldChange]
  )

  // Ensure 10 email slots are always available
  const emailSlots = React.useMemo(() => {
    const existingEmails = data.filter(
      (item) => item.type === "email" && !hiddenTypes.includes("email")
    )
    const slots: AlertSetting[] = []
    for (let i = 0; i < 10; i++) {
      const slotName = `email${i + 1}`
      const found = existingEmails.find((e) => e.name === slotName) || existingEmails[i]
      if (found) {
        slots.push(found)
      } else {
        slots.push({
          name: slotName,
          value: "",
          check_box: "0",
          last_update: "",
          type: "email",
        })
      }
    }
    return slots
  }, [data, hiddenTypes])

  const activeEmailCount = React.useMemo(() => {
    return emailSlots.filter((e) => e.check_box === "1" && e.value.trim() !== "").length
  }, [emailSlots])

  const resolvedLanguageOptions = React.useMemo(() => {
    if (!language || languageOptions.some((opt) => opt.code === language)) {
      return languageOptions
    }
    return [...languageOptions, { code: language, label: language.toUpperCase() }]
  }, [language, languageOptions])

  // Main alert threshold items
  const lineToken = getFieldItem("lineToken", "line")
  const telegramToken = getFieldItem("telegramToken", "telegram")
  const wattOver = getFieldItem("wattOver", "system")
  const wattLess = getFieldItem("wattLess", "system")
  const voltOver = getFieldItem("voltOver", "system")
  const voltLess = getFieldItem("voltLess", "system")
  const timeAlert = getFieldItem("timeAlert", "time")

  const canEnableLine =
    lineTokenParts.token.trim().length > 0 && lineTokenParts.groupId.trim().length > 0
  const canEnableTelegram =
    telegramTokenParts.botToken.trim().length > 0 && telegramTokenParts.chatId.trim().length > 0
  const isLineBadgeActive = lineToken.check_box === "1" && canEnableLine
  const isTelegramBadgeActive = telegramToken.check_box === "1" && canEnableTelegram

  const validateBeforeSave = (): boolean => {
    if (!isWritable) {
      toast.error(t("noPermission"))
      return false
    }

    const seenEmails = new Set<string>()
    for (const slot of emailSlots) {
      const trimmed = slot.value.trim()
      if (!trimmed) continue
      if (!EMAIL_REGEX.test(trimmed)) {
        toast.error(t("validation.invalidEmail", { email: trimmed }))
        return false
      }
      const lower = trimmed.toLowerCase()
      if (seenEmails.has(lower)) {
        toast.error(t("validation.duplicateEmail", { email: trimmed }))
        return false
      }
      seenEmails.add(lower)
    }

    const wOver = Number(wattOver.value || 0)
    const wLess = Number(wattLess.value || 0)
    const vOver = Number(voltOver.value || 0)
    const vLess = Number(voltLess.value || 0)

    if (wOver < 0 || wLess < 0 || vOver < 0 || vLess < 0) {
      toast.error(t("validation.negativeThreshold"))
      return false
    }
    if (wattOver.value !== "" && wattLess.value !== "" && wOver > 0 && wOver < wLess) {
      toast.error(t("validation.wattRangeInvalid"))
      return false
    }
    if (voltOver.value !== "" && voltLess.value !== "" && vOver > 0 && vOver < vLess) {
      toast.error(t("validation.voltRangeInvalid"))
      return false
    }

    return true
  }

  const handleOpenSaveConfirm = () => {
    if (!validateBeforeSave()) return
    setShowConfirmation(true)
  }

  const handleSave = () => {
    if (!validateBeforeSave()) {
      setShowConfirmation(false)
      return
    }

    const payload: DailyAlertConfig = {
      isEnabled,
      notifyTime: timeAlert.value || getCurrentTimeHHmm(),
      timeZoneId: timeZoneId || "SE Asia Standard Time",
      language: language || defaultLanguageCode,
      rootGroupCode: rootGroupCode ?? null,
      wattOver: Number(wattOver.value || 0),
      wattLess: Number(wattLess.value || 0),
      voltOver: Number(voltOver.value || 0),
      voltLess: Number(voltLess.value || 0),
      isLineEnabled: isLineBadgeActive,
      lineAccessToken: lineTokenParts.token.trim(),
      lineGroupId: lineTokenParts.groupId.trim(),
      isTelegramEnabled: isTelegramBadgeActive,
      telegramBotToken: telegramTokenParts.botToken.trim(),
      telegramChatId: telegramTokenParts.chatId.trim(),
      emails: emailSlots
        .filter((e) => e.value.trim() !== "")
        .map((e) => ({
          email: e.value.trim(),
          isEnabled: e.check_box === "1",
        })),
    }

    startTransition(async () => {
      try {
        const result = await updateDailyAlertConfigAction(payload)
        if (result.success) {
          setSavedConfig({ ...payload, isConfigured: true })
          toast.success(t("saveSuccess"))
          setShowConfirmation(false)
          router.refresh()
        } else {
          toast.error(result.message ? `${t("saveError")}: ${result.message}` : t("saveError"))
        }
      } catch {
        toast.error(t("saveError"))
      }
    })
  }

  // Saved-backend eligibility for Test & Trigger actions (only enabled when saved in backend DB)
  const hasSavedConfig = Boolean(savedConfig && savedConfig.isConfigured !== false)
  const canTestLine =
    hasSavedConfig &&
    Boolean(
      savedConfig?.isLineEnabled &&
        savedConfig.lineAccessToken.trim().length > 0 &&
        savedConfig.lineGroupId.trim().length > 0
    )
  const canTestTelegram =
    hasSavedConfig &&
    Boolean(
      savedConfig?.isTelegramEnabled &&
        savedConfig.telegramBotToken.trim().length > 0 &&
        savedConfig.telegramChatId.trim().length > 0
    )
  const canTestEmail =
    hasSavedConfig &&
    Boolean(savedConfig?.emails.some((e) => e.isEnabled && e.email.trim().length > 0))
  const canTrigger =
    hasSavedConfig &&
    Boolean(savedConfig?.isEnabled) &&
    (canTestLine || canTestTelegram || canTestEmail)

  // Optional legacy items if not hidden
  const showBattery = !hiddenTypes.includes("batt") && data.some((d) => d.name === "minBattery")
  const battery = showBattery ? getFieldItem("minBattery", "system") : null

  const showSchedule =
    !hiddenTypes.includes("timeControlAllSystem") &&
    (data.some((d) => d.name === "onAllSystem") || data.some((d) => d.name === "offAllSystem"))
  const onAllSystem = showSchedule ? getFieldItem("onAllSystem", "time") : null
  const offAllSystem = showSchedule ? getFieldItem("offAllSystem", "time") : null

  if (!isReadable) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
        <ShieldAlert className="h-12 w-12 text-muted-foreground/60" />
        <p className="text-base font-medium">{t("noAccess")}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full h-full">
      {/* Header Toolbar: Standard Compact Container */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-2 rounded-lg border bg-card text-card-foreground shadow-2xs">
        {/* Left: Title (+ Mobile Save) & Quick Badges */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 mr-1">
              <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <BellRing className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
              <span className="font-semibold text-sm sm:text-base tracking-tight text-foreground truncate">
                {t("title")}
              </span>
            </div>

            <div className="flex sm:hidden items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background px-2 py-0.5 text-[11px] font-medium">
                <span className="text-muted-foreground">{t("dailyAlertStatus")}</span>
                <Switch
                  size="sm"
                  checked={isEnabled}
                  disabled={!isWritable}
                  onCheckedChange={setIsEnabled}
                  className={cn(isWritable ? "cursor-pointer" : "cursor-not-allowed")}
                  aria-label={t("dailyAlertStatus")}
                />
              </div>

              <Button
                size="icon"
                disabled={!isWritable || isPending}
                onClick={handleOpenSaveConfirm}
                aria-label={t("save")}
                title={t("save")}
                className="cursor-pointer h-8 w-8 shadow-xs shrink-0"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span className="sr-only">{t("save")}</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 sm:gap-2 overflow-x-auto pb-0.5 sm:pb-0">
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background px-2.5 py-0.5 text-xs font-medium shrink-0">
              <span className="text-muted-foreground">{t("dailyAlertStatus")}:</span>
              <Switch
                size="sm"
                checked={isEnabled}
                disabled={!isWritable}
                onCheckedChange={setIsEnabled}
                className={cn(isWritable ? "cursor-pointer" : "cursor-not-allowed")}
                aria-label={t("dailyAlertStatus")}
              />
            </div>

            {!hiddenTypes.includes("lineToken") && (
              <Badge
                variant="outline"
                className={cn(
                  "gap-1 sm:gap-1.5 py-0.5 px-1.5 sm:px-2.5 text-[10px] sm:text-xs font-medium bg-background shrink-0",
                  isLineBadgeActive
                    ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    isLineBadgeActive ? "bg-emerald-500" : "bg-muted-foreground/40"
                  )}
                />
                <span>LINE</span>
                <span className="hidden sm:inline">
                  : {isLineBadgeActive ? t("statusActive") : t("statusInactive")}
                </span>
              </Badge>
            )}

            {!hiddenTypes.includes("telegramToken") && !hiddenTypes.includes("telegram") && (
              <Badge
                variant="outline"
                className={cn(
                  "gap-1 sm:gap-1.5 py-0.5 px-1.5 sm:px-2.5 text-[10px] sm:text-xs font-medium bg-background shrink-0",
                  isTelegramBadgeActive
                    ? "border-sky-500/30 text-sky-600 dark:text-sky-400"
                    : "text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    isTelegramBadgeActive ? "bg-sky-500" : "bg-muted-foreground/40"
                  )}
                />
                <span>Telegram</span>
                <span className="hidden sm:inline">
                  : {isTelegramBadgeActive ? t("statusActive") : t("statusInactive")}
                </span>
              </Badge>
            )}

            {!hiddenTypes.includes("email") && (
              <Badge
                variant="outline"
                className={cn(
                  "gap-1 sm:gap-1.5 py-0.5 px-1.5 sm:px-2.5 text-[10px] sm:text-xs font-medium bg-background shrink-0",
                  activeEmailCount > 0
                    ? "border-blue-500/30 text-blue-600 dark:text-blue-400"
                    : "text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    activeEmailCount > 0 ? "bg-blue-500" : "bg-muted-foreground/40"
                  )}
                />
                <span>
                  Email <span className="hidden sm:inline">: </span>
                  {activeEmailCount}/10
                </span>
              </Badge>
            )}

            <Badge
              variant="outline"
              className="gap-1 sm:gap-1.5 py-0.5 px-1.5 sm:px-2.5 text-[10px] sm:text-xs font-medium bg-background border-amber-500/30 text-amber-600 dark:text-amber-400 shrink-0"
            >
              <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-amber-500" />
              <span>Thresholds</span>
              <span className="hidden sm:inline">: {t("statusActive")}</span>
            </Badge>
          </div>
        </div>

        {/* Right (Desktop): Info notice & Save button */}
        <div className="hidden sm:flex items-center justify-end gap-2.5 shrink-0">
          <span className="hidden xl:flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            {t("autoNotice")}
          </span>
          <Button
            size="sm"
            disabled={!isWritable || isPending}
            onClick={handleOpenSaveConfirm}
            className="cursor-pointer h-9 px-4 text-xs sm:text-sm font-medium shadow-xs"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                {t("save")}...
              </>
            ) : (
              <>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {t("save")}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Main Tabs Navigation & Views */}
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="w-full flex-1 flex flex-col gap-2"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 w-full max-w-full">
          <div className="w-full sm:w-auto max-w-full overflow-x-auto">
            <TabsList className="h-8.5 p-0.5 bg-muted/60 w-full sm:w-auto max-w-full">
              <TabsTrigger
                value="all"
                className="h-7.5 text-[11px] sm:text-sm px-2 sm:px-3 cursor-pointer min-w-0 flex-1 sm:flex-initial"
              >
                <span className="truncate">{t("tabs.all")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="logs"
                className="h-7.5 text-[11px] sm:text-sm px-2 sm:px-3 cursor-pointer min-w-0 flex-1 sm:flex-initial"
              >
                <span className="truncate">{t("tabs.logs")}</span>
              </TabsTrigger>
            </TabsList>
          </div>
          <span className="text-xs text-muted-foreground hidden sm:inline">{t("subtitle")}</span>
        </div>

        {/* Tab: All Settings */}
        <TabsContent value="all" className="mt-0">
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-stretch">
              <div className="flex flex-col gap-2.5 h-full">
                <LineTokenCard
                  t={t}
                  lineToken={lineToken}
                  lineTokenParts={lineTokenParts}
                  onLineTokenChange={handleLineTokenChange}
                  onFieldChange={handleFieldChange}
                  hiddenTypes={hiddenTypes}
                  isWritable={isWritable}
                  className="flex-1"
                />
                <TelegramTokenCard
                  t={t}
                  telegramToken={telegramToken}
                  telegramTokenParts={telegramTokenParts}
                  onTelegramTokenChange={handleTelegramTokenChange}
                  onFieldChange={handleFieldChange}
                  hiddenTypes={hiddenTypes}
                  isWritable={isWritable}
                  className="flex-1"
                />
              </div>
              <EmailSettingsCard
                t={t}
                emailSlots={emailSlots}
                activeEmailCount={activeEmailCount}
                onEmailValueChange={handleEmailSlotValueChange}
                onFieldChange={handleFieldChange}
                hiddenTypes={hiddenTypes}
                isWritable={isWritable}
                className="h-full"
              />
            </div>

            <AlertThresholdsCard
              t={t}
              wattOver={wattOver}
              wattLess={wattLess}
              voltOver={voltOver}
              voltLess={voltLess}
              timeAlert={timeAlert}
              language={language}
              languageOptions={resolvedLanguageOptions}
              onLanguageChange={setLanguage}
              battery={battery}
              onAllSystem={onAllSystem}
              offAllSystem={offAllSystem}
              onFieldChange={handleFieldChange}
              isWritable={isWritable}
              layout="horizontal"
            />

            <AlertTestTriggerSection
              hiddenTypes={hiddenTypes}
              isWritable={isWritable}
              canTestLine={canTestLine}
              canTestTelegram={canTestTelegram}
              canTestEmail={canTestEmail}
              canTrigger={canTrigger}
              onDeliverySuccess={() => {
                logsLoadedRef.current = false
              }}
            />
          </div>
        </TabsContent>

        {/* Tab: Delivery Logs */}
        <TabsContent value="logs" className="mt-0">
          <AlertLogsTab logs={logs} loading={logsLoading} onRefresh={() => void fetchLogs()} />
        </TabsContent>
      </Tabs>

      {/* Confirmation Dialog */}
      <AlertDialog
        open={showConfirmation}
        onOpenChange={(open) => {
          if (!isPending) setShowConfirmation(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmSaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("confirmSaveDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={isPending}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="cursor-pointer"
              onClick={(e) => {
                e.preventDefault()
                handleSave()
              }}
              disabled={isPending}
            >
              {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// -----------------------------------------------------------------------------
// Component: Line Token Card (Compact)
// -----------------------------------------------------------------------------
interface LineTokenCardProps {
  t: ReturnType<typeof useTranslations>
  lineToken: AlertSetting
  lineTokenParts: { token: string; groupId: string }
  onLineTokenChange: (part: "token" | "groupId", value: string) => void
  onFieldChange: (name: string, field: "value" | "check_box", value: string, type?: string) => void
  hiddenTypes: string[]
  isWritable?: boolean
  className?: string
}

function LineTokenCard({
  t,
  lineToken,
  lineTokenParts,
  onLineTokenChange,
  onFieldChange,
  hiddenTypes,
  isWritable = true,
  className,
}: LineTokenCardProps) {
  if (hiddenTypes.includes("lineToken")) return null
  const canEnableLine =
    lineTokenParts.token.trim().length > 0 && lineTokenParts.groupId.trim().length > 0
  const isLineActive = lineToken.check_box === "1" && canEnableLine
  const canToggleLine = isWritable && canEnableLine

  return (
    <Card
      className={cn(
        "rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col justify-between",
        className
      )}
    >
      <div className="flex items-center justify-between pb-2 border-b border-border/50">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm sm:text-base font-semibold text-foreground">
              {t("lineToken")}
            </span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">
              {t("description")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-medium text-muted-foreground">
            {isLineActive ? t("statusActive") : t("statusInactive")}
          </span>
          <Switch
            size="sm"
            checked={isLineActive}
            disabled={!canToggleLine}
            onCheckedChange={(checked) =>
              onFieldChange("lineToken", "check_box", checked ? "1" : "0", "line")
            }
            className={cn(canToggleLine ? "cursor-pointer" : "cursor-not-allowed")}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <Label
            htmlFor="line-token"
            className="text-xs sm:text-sm font-medium text-muted-foreground"
          >
            {t("accessToken")}
          </Label>
          <div className="relative">
            <Key className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="line-token"
              disabled={!isWritable}
              placeholder={t("enterAccessToken")}
              value={lineTokenParts.token}
              onChange={(e) => onLineTokenChange("token", e.target.value)}
              className="pl-8.5 h-9 bg-background text-sm shadow-none"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label
            htmlFor="group-id"
            className="text-xs sm:text-sm font-medium text-muted-foreground"
          >
            {t("groupID")}
          </Label>
          <div className="relative">
            <Users className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="group-id"
              disabled={!isWritable}
              placeholder={t("enterGroupID")}
              value={lineTokenParts.groupId}
              onChange={(e) => onLineTokenChange("groupId", e.target.value)}
              className="pl-8.5 h-9 bg-background text-sm shadow-none"
            />
          </div>
        </div>
      </div>
    </Card>
  )
}

// -----------------------------------------------------------------------------
// Component: Telegram Token Card (Compact)
// -----------------------------------------------------------------------------
interface TelegramTokenCardProps {
  t: ReturnType<typeof useTranslations>
  telegramToken: AlertSetting
  telegramTokenParts: { botToken: string; chatId: string }
  onTelegramTokenChange: (part: "botToken" | "chatId", value: string) => void
  onFieldChange: (name: string, field: "value" | "check_box", value: string, type?: string) => void
  hiddenTypes: string[]
  isWritable?: boolean
  className?: string
}

function TelegramTokenCard({
  t,
  telegramToken,
  telegramTokenParts,
  onTelegramTokenChange,
  onFieldChange,
  hiddenTypes,
  isWritable = true,
  className,
}: TelegramTokenCardProps) {
  if (hiddenTypes.includes("telegramToken") || hiddenTypes.includes("telegram")) return null
  const canEnableTelegram =
    telegramTokenParts.botToken.trim().length > 0 &&
    telegramTokenParts.chatId.trim().length > 0
  const isTelegramActive = telegramToken.check_box === "1" && canEnableTelegram
  const canToggleTelegram = isWritable && canEnableTelegram

  return (
    <Card
      className={cn(
        "rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col justify-between",
        className
      )}
    >
      <div className="flex items-center justify-between pb-2 border-b border-border/50">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <Send className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm sm:text-base font-semibold text-foreground">
              {t("telegramToken")}
            </span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">
              {t("telegramDescription")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-medium text-muted-foreground">
            {isTelegramActive ? t("statusActive") : t("statusInactive")}
          </span>
          <Switch
            size="sm"
            checked={isTelegramActive}
            disabled={!canToggleTelegram}
            onCheckedChange={(checked) =>
              onFieldChange("telegramToken", "check_box", checked ? "1" : "0", "telegram")
            }
            className={cn(canToggleTelegram ? "cursor-pointer" : "cursor-not-allowed")}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <Label
            htmlFor="telegram-bot-token"
            className="text-xs sm:text-sm font-medium text-muted-foreground"
          >
            {t("telegramBotToken")}
          </Label>
          <div className="relative">
            <Key className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="telegram-bot-token"
              disabled={!isWritable}
              placeholder={t("enterTelegramBotToken")}
              value={telegramTokenParts.botToken}
              onChange={(e) => onTelegramTokenChange("botToken", e.target.value)}
              className="pl-8.5 h-9 bg-background text-sm shadow-none"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label
            htmlFor="telegram-chat-id"
            className="text-xs sm:text-sm font-medium text-muted-foreground"
          >
            {t("telegramChatId")}
          </Label>
          <div className="relative">
            <Users className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="telegram-chat-id"
              disabled={!isWritable}
              placeholder={t("enterTelegramChatId")}
              value={telegramTokenParts.chatId}
              onChange={(e) => onTelegramTokenChange("chatId", e.target.value)}
              className="pl-8.5 h-9 bg-background text-sm shadow-none"
            />
          </div>
        </div>
      </div>
    </Card>
  )
}

// -----------------------------------------------------------------------------
// Component: Email Settings Card (Compact)
// -----------------------------------------------------------------------------
interface EmailSettingsCardProps {
  t: ReturnType<typeof useTranslations>
  emailSlots: AlertSetting[]
  activeEmailCount: number
  onEmailValueChange: (name: string, value: string) => void
  onFieldChange: (name: string, field: "value" | "check_box", value: string, type?: string) => void
  hiddenTypes: string[]
  isWritable?: boolean
  className?: string
}

function EmailSettingsCard({
  t,
  emailSlots,
  activeEmailCount,
  onEmailValueChange,
  onFieldChange,
  hiddenTypes,
  isWritable = true,
  className,
}: EmailSettingsCardProps) {
  if (hiddenTypes.includes("email")) return null

  return (
    <Card
      className={cn(
        "rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 gap-2.5 flex flex-col",
        className
      )}
    >
      <div className="flex items-center justify-between pb-2 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <Mail className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm sm:text-base font-semibold text-foreground">{t("email")}</span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">
              {t("emailFormat")}
            </span>
          </div>
        </div>

        <Badge variant="secondary" className="text-xs font-medium py-0.5 px-2.5">
          {t("activeCount", { count: activeEmailCount, total: 10 })}
        </Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 flex-1 content-between">
        {emailSlots.map((item, index) => {
          const hasEmail = item.value.trim().length > 0
          const isChecked = item.check_box === "1" && hasEmail
          const canToggleEmail = isWritable && hasEmail
          return (
            <div
              key={item.name}
              className={cn(
                "flex items-center gap-2 rounded-md border px-2.5 py-1.5 shadow-2xs transition-all",
                isChecked
                  ? "border-border/80 bg-background"
                  : "border-border/40 bg-muted/20 opacity-70"
              )}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded bg-muted text-xs font-mono font-medium text-muted-foreground shrink-0">
                {String(index + 1).padStart(2, "0")}
              </span>
              <Input
                type="email"
                disabled={!isWritable}
                placeholder={`${t("emailPlaceholder")} ${index + 1}`}
                value={item.value}
                onChange={(e) => onEmailValueChange(item.name, e.target.value)}
                className="h-7 border-0 bg-transparent p-0 text-xs sm:text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground flex-1 min-w-0"
              />
              <Switch
                size="sm"
                checked={isChecked}
                disabled={!canToggleEmail}
                onCheckedChange={(checked) =>
                  onFieldChange(item.name, "check_box", checked ? "1" : "0", "email")
                }
                className={cn("shrink-0", canToggleEmail ? "cursor-pointer" : "cursor-not-allowed")}
                aria-label={`Toggle ${item.name}`}
              />
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// -----------------------------------------------------------------------------
// Component: Alert Thresholds & Schedule Card (Compact)
// -----------------------------------------------------------------------------
interface AlertThresholdsCardProps {
  t: ReturnType<typeof useTranslations>
  wattOver: AlertSetting
  wattLess: AlertSetting
  voltOver: AlertSetting
  voltLess: AlertSetting
  timeAlert: AlertSetting
  language: string
  languageOptions: DailyAlertLanguageOption[]
  onLanguageChange: (value: string) => void
  battery: AlertSetting | null
  onAllSystem: AlertSetting | null
  offAllSystem: AlertSetting | null
  onFieldChange: (name: string, field: "value" | "check_box", value: string, type?: string) => void
  isWritable?: boolean
  className?: string
  layout?: "vertical" | "horizontal"
}

function AlertThresholdsCard({
  t,
  wattOver,
  wattLess,
  voltOver,
  voltLess,
  timeAlert,
  language,
  languageOptions,
  onLanguageChange,
  battery,
  onAllSystem,
  offAllSystem,
  onFieldChange,
  isWritable = true,
  className,
  layout = "vertical",
}: AlertThresholdsCardProps) {
  const isHorizontal = layout === "horizontal"

  return (
    <Card
      className={cn(
        "rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs py-2.5 px-3 flex flex-col justify-between gap-2.5",
        className
      )}
    >
      <div className="flex items-center justify-between pb-1.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm sm:text-base font-semibold text-foreground">
              {t("alertCondition")}
            </span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">
              {t("alertConditionDescription")}
            </span>
          </div>
        </div>
      </div>

      <div
        className={cn(
          isHorizontal ? "grid grid-cols-1 lg:grid-cols-3 gap-2.5" : "flex flex-col gap-2.5 flex-1"
        )}
      >
        {/* Section 1: Power Monitoring (Watt) */}
        <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 space-y-1.5 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground">
            <Zap className="h-4 w-4 text-amber-500" />
            <span>{t("energyMonitor")}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-0.5">
              <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                {t("wattOver")}
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  disabled={!isWritable}
                  placeholder="0"
                  value={wattOver.value}
                  onChange={(e) => onFieldChange("wattOver", "value", e.target.value)}
                  className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                  W
                </span>
              </div>
            </div>
            <div className="space-y-0.5">
              <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                {t("wattLess")}
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  disabled={!isWritable}
                  placeholder="0"
                  value={wattLess.value}
                  onChange={(e) => onFieldChange("wattLess", "value", e.target.value)}
                  className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                  W
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Voltage Monitoring (Volt) */}
        <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 space-y-1.5 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground">
            <Activity className="h-4 w-4 text-blue-500" />
            <span>{t("voltageMonitor")}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-0.5">
              <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                {t("voltOver")}
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  disabled={!isWritable}
                  placeholder="0"
                  value={voltOver.value}
                  onChange={(e) => onFieldChange("voltOver", "value", e.target.value)}
                  className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                  V
                </span>
              </div>
            </div>
            <div className="space-y-0.5">
              <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                {t("voltLess")}
              </Label>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  disabled={!isWritable}
                  placeholder="0"
                  value={voltLess.value}
                  onChange={(e) => onFieldChange("voltLess", "value", e.target.value)}
                  className="pr-8 h-9 text-sm bg-background shadow-none font-mono"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                  V
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Time, Language, Battery & System Schedule */}
        <div className="rounded-md border border-border/60 bg-muted/20 p-2.5 space-y-1.5 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground">
            <Clock className="h-4 w-4 text-purple-500" />
            <span>{t("otherSettings")}</span>
          </div>
          <div
            className={cn(
              "grid gap-2",
              battery || onAllSystem || offAllSystem
                ? isHorizontal
                  ? "grid-cols-2"
                  : "grid-cols-2 sm:grid-cols-4"
                : "grid-cols-2"
            )}
          >
            <div className="space-y-0.5">
              <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                {t("timeAlert")}
              </Label>
              <Input
                type="time"
                disabled={!isWritable}
                value={timeAlert.value}
                onChange={(e) => onFieldChange("timeAlert", "value", e.target.value, "time")}
                className="h-9 text-sm bg-background cursor-pointer shadow-none font-mono"
              />
            </div>

            <div className="space-y-0.5">
              <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                {t("notifyLanguage")}
              </Label>
              <Select value={language} onValueChange={onLanguageChange} disabled={!isWritable}>
                <SelectTrigger className="h-9 w-full bg-background text-sm shadow-none cursor-pointer">
                  <SelectValue placeholder={t("selectLanguage")} />
                </SelectTrigger>
                <SelectContent>
                  {languageOptions.map((opt) => (
                    <SelectItem key={opt.code} value={opt.code} className="cursor-pointer text-sm">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {battery && (
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                  {t("battery")}
                </Label>
                <div className="relative">
                  <Battery className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!isWritable}
                    value={battery.value}
                    onChange={(e) => onFieldChange("minBattery", "value", e.target.value)}
                    className="pl-8.5 pr-8 h-9 text-sm bg-background shadow-none font-mono"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold pointer-events-none">
                    %
                  </span>
                </div>
              </div>
            )}

            {onAllSystem && (
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                  {t("onAllSystem")}
                </Label>
                <Input
                  type="time"
                  disabled={!isWritable}
                  value={onAllSystem.value}
                  onChange={(e) => onFieldChange("onAllSystem", "value", e.target.value, "time")}
                  className="h-9 text-sm bg-background shadow-none cursor-pointer font-mono"
                />
              </div>
            )}

            {offAllSystem && (
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm text-muted-foreground font-medium">
                  {t("offAllSystem")}
                </Label>
                <Input
                  type="time"
                  disabled={!isWritable}
                  value={offAllSystem.value}
                  onChange={(e) => onFieldChange("offAllSystem", "value", e.target.value, "time")}
                  className="h-9 text-sm bg-background shadow-none cursor-pointer font-mono"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}
