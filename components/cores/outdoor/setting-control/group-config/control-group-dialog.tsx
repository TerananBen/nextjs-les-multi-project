"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  GroupConfigData,
  GroupDetailWithLocation,
  LatLongResponseControlData,
} from "@/types/group-config"
import {
  getListDataGroupDetailAction,
  getDataLatLongAction,
  sendCommandMqttMultiGroupV2Action,
  sendCommandMqttMultiRtuV2Action,
  resendCommandOnOffAction,
  getDataLatLongResponseControlAction,
} from "@/app/actions/group-config"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  Search,
  Sun,
  Wifi,
  WifiOff,
  RefreshCw,
  RotateCcw,
  Power,
  PowerOff,
  Settings2,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface ControlGroupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: GroupConfigData
}

interface DeviceStatus extends GroupDetailWithLocation {
  isOnline: boolean
  commandStatus?: "pending" | "success" | "failed" | null
}

type ControlSortKey =
  | "imsi"
  | "street_light_name"
  | "gov_name"
  | "latLng"
  | "lastWorkTime"
  | "isOnline"
  | "commandStatus"
type SortDirection = "asc" | "desc"

const COMMAND_STATUS_ORDER: Record<string, number> = {
  success: 3,
  pending: 2,
  failed: 1,
}

const compareNaturalString = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })

const parseCoord = (value: string | undefined): number | null => {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "-") return null
  const num = Number(trimmed)
  return Number.isFinite(num) ? num : null
}

function formatTimestamp(timestamp: string): string {
  if (!timestamp) return "-"
  // Check if timestamp is unix seconds (numbers only)
  if (/^\d+$/.test(timestamp)) {
    try {
      const date = new Date(parseInt(timestamp) * 1000) // 1769497613 * 1000
      // Format: YYYY-MM-DD HH:mm:ss
      const day = date.getDate().toString().padStart(2, "0")
      const month = (date.getMonth() + 1).toString().padStart(2, "0")
      const year = date.getFullYear()
      const hours = date.getHours().toString().padStart(2, "0")
      const minutes = date.getMinutes().toString().padStart(2, "0")
      const seconds = date.getSeconds().toString().padStart(2, "0")
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
    } catch {
      return timestamp
    }
  }
  return timestamp
}

function parseCustomDate(dateStr: string): Date | null {
  if (!dateStr) return null
  try {
    // If unix timestamp
    if (/^\d+$/.test(dateStr)) {
      return new Date(parseInt(dateStr) * 1000)
    }

    // Existing format check just in case: 27-01-2026 14:06:53
    const parts = dateStr.split(" ")
    if (parts.length === 2) {
      const [datePart, timePart] = parts
      if (datePart.includes("-")) {
        const [day, month, year] = datePart.split("-").map(Number)
        const [hour, minute, second] = timePart.split(":").map(Number)
        if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
          return new Date(year, month - 1, day, hour || 0, minute || 0, second || 0)
        }
      }
    }
    return new Date(dateStr) // Fallback
  } catch {
    return null
  }
}

const DeviceRow = React.memo(
  ({
    item,
    isSelected,
    onSelect,
    t,
  }: {
    item: DeviceStatus
    isSelected: boolean
    onSelect: (imsi: string, checked: boolean) => void
    t: (key: string) => string
  }) => {
    return (
      <TableRow key={item.imsi} className="whitespace-nowrap hover:bg-muted/40">
        <TableCell>
          <Checkbox
            className="cursor-pointer"
            checked={isSelected}
            onCheckedChange={(checked) => onSelect(item.imsi, !!checked)}
          />
        </TableCell>
        <TableCell className="font-mono text-xs max-w-[110px] truncate" title={item.imsi}>
          {item.imsi}
        </TableCell>
        <TableCell className="font-medium max-w-[160px] truncate" title={item.street_light_name}>
          {item.street_light_name}
        </TableCell>
        <TableCell
          className="max-w-[120px] truncate text-muted-foreground text-xs"
          title={item.gov_name}
        >
          {item.gov_name || "-"}
        </TableCell>
        <TableCell
          className="max-w-[130px] truncate font-mono text-xs text-muted-foreground"
          title={`${item.lat}, ${item.lng}`}
        >
          {item.lat && item.lat !== "-" && item.lng && item.lng !== "-"
            ? `${item.lat}, ${item.lng}`
            : "-"}
        </TableCell>

        <TableCell className="text-xs text-muted-foreground">
          {formatTimestamp(item.time_stamp || item.last_update)}
        </TableCell>
        <TableCell className="text-center">
          <div className="flex justify-center" title={item.isOnline ? t("online") : t("offline")}>
            {item.isOnline ? (
              <Wifi className="h-4 w-4 text-emerald-500" />
            ) : (
              <WifiOff className="h-4 w-4 text-muted-foreground/40" />
            )}
          </div>
        </TableCell>
        <TableCell className="text-center">
          {item.commandStatus === "success" && (
            <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs">
              {t("success")}
            </Badge>
          )}
          {item.commandStatus === "failed" && (
            <Badge variant="destructive" className="text-xs">
              {t("failed")}
            </Badge>
          )}
          {item.commandStatus === "pending" && (
            <Badge variant="outline" className="animate-pulse text-xs">
              {t("pending")}
            </Badge>
          )}
        </TableCell>
      </TableRow>
    )
  }
)
DeviceRow.displayName = "DeviceRow"

export function ControlGroupDialog({ open, onOpenChange, group }: ControlGroupDialogProps) {
  const t = useTranslations("GroupConfig.controlDialog")

  // Data State
  const [data, setData] = React.useState<DeviceStatus[]>([])
  const [originalData, setOriginalData] = React.useState<DeviceStatus[]>([])
  const [loading, setLoading] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [sortConfig, setSortConfig] = React.useState<{
    key: ControlSortKey
    direction: SortDirection
  } | null>(null)

  // Command State
  const [selectedImsis, setSelectedImsis] = React.useState<Set<string>>(new Set())
  const [dimPercent, setDimPercent] = React.useState(100)
  const [isSending, setIsSending] = React.useState(false)
  const [isChecking, setIsChecking] = React.useState(false)
  const [commandToken, setCommandToken] = React.useState<string | null>(null)

  // Derived State
  const filteredData = React.useMemo(() => {
    if (!searchQuery) return data
    const lowerQuery = searchQuery.toLowerCase()
    return data.filter(
      (item) =>
        item.street_light_name.toLowerCase().includes(lowerQuery) ||
        item.imsi.toLowerCase().includes(lowerQuery) ||
        item.gov_name.toLowerCase().includes(lowerQuery)
    )
  }, [data, searchQuery])

  const sortedData = React.useMemo(() => {
    if (!sortConfig) return filteredData
    const { key, direction } = sortConfig
    const multiplier = direction === "asc" ? 1 : -1

    return [...filteredData].sort((a, b) => {
      if (key === "isOnline") {
        if (a.isOnline === b.isOnline) return 0
        return (a.isOnline ? 1 : -1) * multiplier
      }

      if (key === "commandStatus") {
        const rankA = a.commandStatus ? (COMMAND_STATUS_ORDER[a.commandStatus] ?? 0) : 0
        const rankB = b.commandStatus ? (COMMAND_STATUS_ORDER[b.commandStatus] ?? 0) : 0
        if (rankA === 0 && rankB === 0) return 0
        if (rankA === 0) return 1
        if (rankB === 0) return -1
        return (rankA - rankB) * multiplier
      }

      if (key === "lastWorkTime") {
        const timeA = parseCustomDate(a.time_stamp || a.last_update)?.getTime() ?? null
        const timeB = parseCustomDate(b.time_stamp || b.last_update)?.getTime() ?? null
        if (timeA === null && timeB === null) return 0
        if (timeA === null) return 1
        if (timeB === null) return -1
        return (timeA - timeB) * multiplier
      }

      if (key === "latLng") {
        const latA = parseCoord(a.lat)
        const latB = parseCoord(b.lat)
        if (latA === null && latB === null) return 0
        if (latA === null) return 1
        if (latB === null) return -1
        if (latA !== latB) return (latA - latB) * multiplier
        const lngA = parseCoord(a.lng) ?? 0
        const lngB = parseCoord(b.lng) ?? 0
        return (lngA - lngB) * multiplier
      }

      const strA = (a[key] || "").trim()
      const strB = (b[key] || "").trim()
      if (!strA && !strB) return 0
      if (!strA) return 1
      if (!strB) return -1
      return compareNaturalString(strA, strB) * multiplier
    })
  }, [filteredData, sortConfig])

  const handleSort = (key: ControlSortKey) => {
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" }
      if (prev.direction === "asc") return { key, direction: "desc" }
      return null
    })
  }

  const renderSortIcon = (key: ControlSortKey) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground shrink-0" />
    }
    return sortConfig.direction === "asc" ? (
      <ArrowUp className="ml-1.5 h-3.5 w-3.5 text-primary shrink-0" />
    ) : (
      <ArrowDown className="ml-1.5 h-3.5 w-3.5 text-primary shrink-0" />
    )
  }

  const allSelected = filteredData.length > 0 && selectedImsis.size === filteredData.length
  const isIndeterminate = selectedImsis.size > 0 && selectedImsis.size < filteredData.length

  const onlineCount = React.useMemo(() => data.filter((d) => d.isOnline).length, [data])
  const offlineCount = React.useMemo(() => data.filter((d) => !d.isOnline).length, [data])

  // Fetch Data
  const fetchData = React.useCallback(async () => {
    setLoading(true)
    try {
      const [groupDetails, latLongData] = await Promise.all([
        getListDataGroupDetailAction(group.group_name),
        getDataLatLongAction(group.group_code, group.group_name),
      ])

      if (groupDetails) {
        const now = new Date()
        const mergedData: DeviceStatus[] = groupDetails.map((item) => {
          const location = latLongData?.find((l) => l.imsi === item.imsi)

          // Check online status: < 24 hours
          // Format: 27-01-2026 14:06:53 or 2026-10-07 14:00:00
          let isOnline = false
          const timeToCheck = item.time_stamp || item.last_update
          if (timeToCheck) {
            const date = parseCustomDate(timeToCheck)
            if (date) {
              const diffMs = now.getTime() - date.getTime()
              const diffHours = diffMs / (1000 * 60 * 60)
              isOnline = diffHours < 24 && diffHours >= 0
            }
          }

          return {
            ...item,
            lat: location?.lat && location.lat !== "-" ? location.lat : "-",
            lng: location?.lng && location.lng !== "-" ? location.lng : "-",
            isOnline,
            commandStatus: null,
          }
        })
        setOriginalData(mergedData)
        setData(mergedData)

        // Select All by default
        const allImsis = mergedData.map((d) => d.imsi)
        setSelectedImsis(new Set(allImsis))
      }
    } catch (error) {
      console.error("Failed to fetch group details", error)
      toast.error(t("fetchError"))
    } finally {
      setLoading(false)
    }
  }, [group.group_name, group.group_code, t])

  React.useEffect(() => {
    if (open) {
      fetchData()
    } else {
      setCommandToken(null)
      setSelectedImsis(new Set())
      setSearchQuery("")
      setSortConfig(null)
    }
  }, [open, fetchData])

  const handleCheckStatus = async () => {
    if (!commandToken) return
    setIsChecking(true)
    try {
      const result = await getDataLatLongResponseControlAction(commandToken, group.group_code)
      if (result.result && result.dataReturn) {
        let successCount = 0
        let failCount = 0
        const statusData = result.dataReturn as LatLongResponseControlData[]
        setData((prev) =>
          prev.map((item) => {
            const statusItem = statusData?.find((r) => r.imsi === item.imsi)
            if (statusItem) {
              if (statusItem.status === "1") successCount++
              if (statusItem.status === "0") failCount++
              return {
                ...item,
                commandStatus: statusItem.status === "1" ? "success" : "failed",
              }
            }
            return item
          })
        )
        toast.success(t("statusUpdated", { success: successCount, failed: failCount }))
      }
    } catch (error) {
      console.error("Check status error", error)
    } finally {
      setIsChecking(false)
    }
  }

  // Handlers
  // Handlers
  const handleSelectAll = React.useCallback(
    (checked: boolean | "indeterminate") => {
      if (checked === true) {
        const allImsis = filteredData.map((d) => d.imsi)
        setSelectedImsis(new Set(allImsis))
      } else {
        setSelectedImsis(new Set())
      }
    },
    [filteredData]
  )

  const handleSelectRow = React.useCallback((imsi: string, checked: boolean) => {
    setSelectedImsis((prev) => {
      const newSelected = new Set(prev)
      if (checked) {
        newSelected.add(imsi)
      } else {
        newSelected.delete(imsi)
      }
      return newSelected
    })
  }, [])

  const handleSendCommand = async () => {
    if (selectedImsis.size === 0) {
      toast.warning(t("selectDeviceWarning"))
      return
    }

    const commandType: "0" | "1" = dimPercent === 0 ? "0" : "1"
    setIsSending(true)
    setCommandToken(null) // Reset previous token

    // Clear previous status for selected
    setData((prev) =>
      prev.map((d) => (selectedImsis.has(d.imsi) ? { ...d, commandStatus: "pending" } : d))
    )

    try {
      let result
      // Check if we are selecting ALL visible devices AND the selection matches the full group
      // OR the user specifically wants to use group command?
      // The user requirement said: "2.1 api ส่งความคุมทั้งกลุ่ม (group)" vs "2.2 choose specific".
      // If user clicks "Select All" and it covers the whole group, we could use group command.
      // But robust way is:
      // If (selected count == total group count) -> Use Group API (more efficient?)
      // Actually, filtered data might hide some.
      // Let's logic: If selectedImsis.size === originalData.length -> Use Group API.
      // Else -> Use MultiRtu API.

      if (selectedImsis.size === originalData.length) {
        // Use Group API
        result = await sendCommandMqttMultiGroupV2Action({
          group_code: group.group_code, // Note: user said group_code but showed array in example `["CODE"]`.
          // However, action logic I wrote wraps it in array.
          command_type: commandType,
          dim_percent: dimPercent.toString(),
        })
      } else {
        // Use Specific Device API
        result = await sendCommandMqttMultiRtuV2Action({
          list_imsi: Array.from(selectedImsis),
          command_type: commandType,
          dim_percent: dimPercent.toString(),
        })
      }

      if (result.result && result.dataReturn) {
        toast.success(t("commandSent"))
        setCommandToken(result.dataReturn)
      } else {
        toast.error(result.message || t("commandFailed"))
        // Reset status
        setData((prev) =>
          prev.map((d) => (selectedImsis.has(d.imsi) ? { ...d, commandStatus: null } : d))
        )
      }
    } catch (error) {
      console.error("Command error", error)
      toast.error(t("commandFailed"))
    } finally {
      setIsSending(false)
    }
  }

  const handleResend = async () => {
    if (!commandToken) return
    try {
      const result = await resendCommandOnOffAction(commandToken)
      if (result.result) {
        toast.success(t("resendSuccess"))
      } else {
        toast.error(t("resendFailed"))
      }
    } catch {
      toast.error(t("resendError"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-[85vw] lg:max-w-[60vw] xl:max-w-[50vw] h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b shrink-0 text-left">
          <DialogTitle className="text-lg font-semibold flex items-center justify-start gap-2 text-left">
            <Settings2 className="h-5 w-5 text-primary shrink-0" />
            {t("title")}
          </DialogTitle>
          <DialogDescription className="sr-only">{t("title")}</DialogDescription>
          <div className="text-sm text-muted-foreground text-left">
            {t("groupLabel", { defaultValue: "กลุ่ม" })}:{" "}
            <span className="font-medium text-foreground">{group.group_name}</span>
            {group.sub_district && group.sub_district !== "-" ? (
              <span className="text-muted-foreground"> ({group.sub_district})</span>
            ) : null}
          </div>
        </DialogHeader>

        <div className="p-3 sm:p-5 flex flex-col flex-1 min-h-0 gap-3 sm:gap-4 overflow-hidden">
          {/* Control Panel */}
          <div className="flex flex-col gap-3 shrink-0">
            {/* Brightness Slider & On/Off Action (matching map/global) */}
            <div className="bg-muted/30 p-2.5 sm:p-3 rounded-lg border border-border/60 space-y-2">
              <div className="flex justify-between items-center text-xs sm:text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <Sun className="w-3.5 h-3.5" /> {t("brightness")}
                </span>
                <span className="font-semibold tabular-nums">{dimPercent}%</span>
              </div>
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="flex-1 min-w-0">
                  <Slider
                    value={[dimPercent]}
                    onValueChange={(vals) => setDimPercent(vals[0])}
                    max={100}
                    step={1}
                    className="cursor-pointer"
                    disabled={isSending}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={dimPercent === 0 ? "destructive" : "default"}
                  onClick={handleSendCommand}
                  disabled={isSending || selectedImsis.size === 0}
                  className={cn(
                    "h-8 sm:h-9 px-3 sm:px-4 text-xs sm:text-sm font-medium cursor-pointer shrink-0",
                    dimPercent > 0 &&
                      "bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-600 dark:hover:bg-emerald-700"
                  )}
                >
                  {isSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5 shrink-0" />
                  ) : dimPercent === 0 ? (
                    <PowerOff className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                  ) : (
                    <Power className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                  )}
                  {dimPercent === 0 ? t("off") : t("on")}
                </Button>
              </div>
            </div>

            {/* Bottom Row: Search & Advanced Actions */}
            <div className="flex flex-col md:flex-row md:items-center gap-4 w-full">
              {commandToken && (
                <div className="flex items-center gap-2 w-full md:flex-1">
                  <Button
                    onClick={handleResend}
                    variant="outline"
                    className="flex-1 cursor-pointer"
                    title={t("resend")}
                  >
                    <RotateCcw className="w-4 h-4 mr-2" />
                    {t("resend")}
                  </Button>
                  <Button
                    onClick={handleCheckStatus}
                    disabled={isChecking}
                    variant="outline"
                    className="flex-1 cursor-pointer"
                  >
                    <RefreshCw className={cn("w-4 h-4 mr-2", isChecking && "animate-spin")} />
                    {t("checkStatus")}
                  </Button>
                </div>
              )}

              <div className={cn("relative w-full", commandToken && "md:flex-1")}>
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("searchPlaceholder")}
                  className="pl-9 h-9 w-full"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Table Header Summary */}
          <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 px-0.5 sm:px-1 text-[11px] sm:text-xs text-muted-foreground shrink-0">
            <div className="flex items-center min-w-0">
              <Badge
                variant="outline"
                className="text-[11px] sm:text-xs font-normal px-2 py-0.5 max-w-full truncate"
              >
                {t("selectedCount", { count: selectedImsis.size })} /{" "}
                {t("totalCount", { count: filteredData.length })}
              </Badge>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0 whitespace-nowrap">
              <span className="flex items-center gap-1 sm:gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block shrink-0" />
                <span>
                  {onlineCount} {t("online")}
                </span>
              </span>
              <span className="flex items-center gap-1 sm:gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-muted-foreground/40 inline-block shrink-0" />
                <span>
                  {offlineCount} {t("offline")}
                </span>
              </span>
            </div>
          </div>

          {/* Device Table */}
          <div className="flex-1 overflow-hidden border rounded-md min-h-0 flex flex-col">
            <div className="flex-1 overflow-auto">
              <Table className="relative w-full">
                <TableHeader className="bg-muted/50 sticky top-0 z-10 shadow-sm">
                  <TableRow>
                    <TableHead className="w-[50px]">
                      <Checkbox
                        className="cursor-pointer"
                        checked={isIndeterminate ? "indeterminate" : allSelected}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                    <TableHead>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("imsi")}
                        className={cn(
                          "-ml-3 h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "imsi" && "text-foreground"
                        )}
                      >
                        {t("table.imsi")}
                        {renderSortIcon("imsi")}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("street_light_name")}
                        className={cn(
                          "-ml-3 h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "street_light_name" && "text-foreground"
                        )}
                      >
                        {t("table.name")}
                        {renderSortIcon("street_light_name")}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("gov_name")}
                        className={cn(
                          "-ml-3 h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "gov_name" && "text-foreground"
                        )}
                      >
                        {t("table.asset")}
                        {renderSortIcon("gov_name")}
                      </Button>
                    </TableHead>
                    <TableHead className="min-w-[130px]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("latLng")}
                        className={cn(
                          "-ml-3 h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "latLng" && "text-foreground"
                        )}
                      >
                        {t("table.lat")}, {t("table.lng")}
                        {renderSortIcon("latLng")}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("lastWorkTime")}
                        className={cn(
                          "-ml-3 h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "lastWorkTime" && "text-foreground"
                        )}
                      >
                        {t("table.lastWorkTime")}
                        {renderSortIcon("lastWorkTime")}
                      </Button>
                    </TableHead>
                    <TableHead className="text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("isOnline")}
                        className={cn(
                          "mx-auto flex h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "isOnline" && "text-foreground"
                        )}
                      >
                        {t("table.status")}
                        {renderSortIcon("isOnline")}
                      </Button>
                    </TableHead>
                    <TableHead className="text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSort("commandStatus")}
                        className={cn(
                          "mx-auto flex h-8 text-xs sm:text-sm font-semibold hover:bg-muted/50 cursor-pointer",
                          sortConfig?.key === "commandStatus" && "text-foreground"
                        )}
                      >
                        {t("table.cmdStatus")}
                        {renderSortIcon("commandStatus")}
                      </Button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center">
                        <div className="flex items-center justify-center gap-2 text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{t("loading", { defaultValue: "Loading..." })}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : sortedData.length ? (
                    sortedData.map((item) => (
                      <DeviceRow
                        key={item.imsi}
                        item={item}
                        isSelected={selectedImsis.has(item.imsi)}
                        onSelect={handleSelectRow}
                        t={t}
                      />
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center">
                        {t("noData")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
