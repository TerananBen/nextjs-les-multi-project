"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  Check,
  CheckCircle2,
  Cpu,
  Lightbulb,
  Loader2,
  Network,
  Radio,
  Router,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type {
  GatewayBrand,
  IndoorGatewayData,
  IpInputMode,
  ScannedGatewayDevice,
} from "./types"

interface AddScanGatewayDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGatewayAdded?: (gateway: IndoorGatewayData) => void
}

const DEFAULT_SUBNET = "255.255.255.0"

const isValidOctet = (part: string): boolean => {
  if (!/^(0|[1-9]\d{0,2})$/.test(part)) return false
  const num = Number(part)
  return num >= 0 && num <= 255
}

const isValidIpv4 = (value: string): boolean => {
  const trimmed = value.trim()
  const parts = trimmed.split(".")
  if (parts.length !== 4) return false
  return parts.every(isValidOctet)
}

const ipv4ToInt = (ip: string): number => {
  const [a, b, c, d] = ip.trim().split(".").map(Number)
  return (((a << 24) | (b << 16) | (c << 8) | d) >>> 0)
}

const isValidSubnetMask = (value: string): boolean => {
  if (!isValidIpv4(value)) return false
  const mask = ipv4ToInt(value)
  if (mask === 0 || mask === 0xffffffff) return false
  const inv = (~mask) >>> 0
  return (inv & (inv + 1)) === 0
}

const extractStartIpFromRange = (rangeValue: string): string | null => {
  const trimmed = rangeValue.trim()
  if (!trimmed) return null

  if (trimmed.includes("/")) {
    const [baseIp] = trimmed.split("/")
    return isValidIpv4(baseIp) ? baseIp.trim() : null
  }

  const [firstPart] = trimmed.split("-")
  if (!firstPart) return null
  return isValidIpv4(firstPart) ? firstPart.trim() : null
}

const validateIpRange = (value: string): "valid" | "invalid_format" | "invalid_order" => {
  const trimmed = value.trim()
  if (!trimmed) return "invalid_format"

  // Support CIDR notation e.g. 192.168.1.0/24
  if (trimmed.includes("/")) {
    const [baseIp, prefixStr] = trimmed.split("/")
    if (!isValidIpv4(baseIp)) return "invalid_format"
    if (!/^(0|[1-9]\d?)$/.test(prefixStr ?? "")) return "invalid_format"
    const prefix = Number(prefixStr)
    return prefix >= 8 && prefix <= 32 ? "valid" : "invalid_format"
  }

  // Support "192.168.1.10 - 192.168.1.20" or "192.168.1.10-20"
  const parts = trimmed.split("-").map((p) => p.trim())
  if (parts.length !== 2) return "invalid_format"
  const [startIp, endPart] = parts
  if (!isValidIpv4(startIp)) return "invalid_format"

  if (isValidIpv4(endPart)) {
    return ipv4ToInt(endPart) >= ipv4ToInt(startIp) ? "valid" : "invalid_order"
  }

  if (isValidOctet(endPart)) {
    const startLastOctet = Number(startIp.split(".")[3])
    return Number(endPart) >= startLastOctet ? "valid" : "invalid_order"
  }

  return "invalid_format"
}

const deriveDefaultGateway = (ipInput: string): string => {
  const trimmed = ipInput.trim()
  if (!trimmed) return ""
  const match = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\.\d{1,3})?/)
  if (!match) return ""
  const [, o1, o2, o3] = match
  if (!isValidOctet(o1) || !isValidOctet(o2) || !isValidOctet(o3)) return ""
  return `${o1}.${o2}.${o3}.1`
}

const buildScannedDevices = (
  brand: GatewayBrand,
  targetIp: string,
  mode: IpInputMode
): ScannedGatewayDevice[] => {
  const prefix = brand === "tridonic" ? "TRI" : "LLK"
  const brandShort = brand === "tridonic" ? "Tridonic" : "Logic Link"
  const baseIp =
    mode === "single" ? targetIp.trim() : extractStartIpFromRange(targetIp) || "192.168.1.10"
  const octets = baseIp.split(".")
  const tail = octets[3] || "10"

  const templates: {
    suffix: string
    name: string
    deviceType: ScannedGatewayDevice["deviceType"]
    address: string
    status: ScannedGatewayDevice["status"]
  }[] = [
    {
      suffix: "01",
      name: `${brandShort} Downlight Panel #1`,
      deviceType: "light",
      address: `${baseIp} / DALI-01`,
      status: "online",
    },
    {
      suffix: "02",
      name: `${brandShort} Downlight Panel #2`,
      deviceType: "light",
      address: `${baseIp} / DALI-02`,
      status: "online",
    },
    {
      suffix: "03",
      name: `${brandShort} Linear Highbay #3`,
      deviceType: "light",
      address: `${baseIp} / DALI-03`,
      status: "online",
    },
    {
      suffix: "04",
      name: `${brandShort} Linear Highbay #4`,
      deviceType: "light",
      address: `${baseIp} / DALI-04`,
      status: "ready",
    },
    {
      suffix: "05",
      name: `${brandShort} Presence & Lux Sensor #1`,
      deviceType: "sensor",
      address: `${baseIp} / SENS-01`,
      status: "online",
    },
    {
      suffix: "06",
      name: `${brandShort} DALI-2 Driver Module #1`,
      deviceType: "driver",
      address: `${baseIp} / DRV-01`,
      status: "ready",
    },
  ]

  return templates.map((item) => ({
    SN: `${prefix}-${tail.padStart(3, "0")}-${item.suffix}`,
    name: item.name,
    deviceType: item.deviceType,
    address: item.address,
    status: item.status,
  }))
}

export const AddScanGatewayDialog = ({
  open,
  onOpenChange,
  onGatewayAdded,
}: AddScanGatewayDialogProps) => {
  const t = useTranslations("IndoorGateway.addScanDialog")

  const [step, setStep] = React.useState<1 | 2 | 3>(1)
  const [brand, setBrand] = React.useState<GatewayBrand>("tridonic")
  const [ipMode, setIpMode] = React.useState<IpInputMode>("single")
  const [singleIp, setSingleIp] = React.useState("")
  const [ipRange, setIpRange] = React.useState("")
  const [subnet, setSubnet] = React.useState(DEFAULT_SUBNET)
  const [gateway, setGateway] = React.useState("")
  const [isGatewayManual, setIsGatewayManual] = React.useState(false)
  const [formError, setFormError] = React.useState<string | null>(null)

  const [scannedDevices, setScannedDevices] = React.useState<ScannedGatewayDevice[]>([])
  const [syncStatus, setSyncStatus] = React.useState<"idle" | "syncing" | "completed">("idle")

  const resetState = React.useCallback(() => {
    setStep(1)
    setBrand("tridonic")
    setIpMode("single")
    setSingleIp("")
    setIpRange("")
    setSubnet(DEFAULT_SUBNET)
    setGateway("")
    setIsGatewayManual(false)
    setFormError(null)
    setScannedDevices([])
    setSyncStatus("idle")
  }, [])

  const isSyncing = step === 3 && syncStatus === "syncing"

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSyncing) return
    if (!nextOpen) {
      resetState()
    }
    onOpenChange(nextOpen)
  }

  // Trigger simulated API sync when entering Step 3
  React.useEffect(() => {
    if (!open || step !== 3) return
    setSyncStatus("syncing")
    const timer = window.setTimeout(() => {
      setSyncStatus("completed")
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [open, step])

  const handleSingleIpChange = (val: string) => {
    setSingleIp(val)
    setFormError(null)
    if (!isGatewayManual) {
      setGateway(deriveDefaultGateway(val))
    }
  }

  const handleIpRangeChange = (val: string) => {
    setIpRange(val)
    setFormError(null)
    if (!isGatewayManual) {
      setGateway(deriveDefaultGateway(val))
    }
  }

  const handleModeChange = (nextMode: IpInputMode) => {
    setIpMode(nextMode)
    setFormError(null)
    if (!isGatewayManual) {
      const source = nextMode === "single" ? singleIp : ipRange
      setGateway(deriveDefaultGateway(source))
    }
  }

  const handleGatewayChange = (val: string) => {
    setGateway(val)
    setFormError(null)
    setIsGatewayManual(val.trim().length > 0)
  }

  const handleStep1Next = () => {
    if (ipMode === "single") {
      if (!isValidIpv4(singleIp)) {
        setFormError(t("errorIpRequired"))
        return
      }
    } else {
      const rangeStatus = validateIpRange(ipRange)
      if (rangeStatus === "invalid_order") {
        setFormError(t("errorIpRangeOrder"))
        return
      }
      if (rangeStatus !== "valid") {
        setFormError(t("errorIpRangeRequired"))
        return
      }
    }

    if (!isValidSubnetMask(subnet)) {
      setFormError(t("errorSubnetRequired"))
      return
    }

    const resolvedGateway = gateway.trim() || deriveDefaultGateway(ipMode === "single" ? singleIp : ipRange)
    if (!isValidIpv4(resolvedGateway)) {
      setFormError(t("errorGatewayRequired"))
      return
    }

    if (!gateway.trim()) {
      setGateway(resolvedGateway)
    }

    setFormError(null)
    const targetInput = ipMode === "single" ? singleIp : ipRange
    setScannedDevices(buildScannedDevices(brand, targetInput, ipMode))
    setStep(2)
  }

  const handleStep2Next = () => {
    setStep(3)
  }

  const handleConfirmSync = () => {
    const brandLabel = brand === "tridonic" ? t("brandTridonic") : t("brandLogicLink")
    const targetDisplay = ipMode === "single" ? singleIp.trim() : ipRange.trim()
    const lightCount = scannedDevices.filter((d) => d.deviceType === "light").length
    const sensorCount = scannedDevices.filter((d) => d.deviceType === "sensor").length
    const totalDevices = scannedDevices.length
    const prefix = brand === "tridonic" ? "GW-TRI" : "GW-LLK"
    const snCode = `${prefix}-${Date.now().toString().slice(-4)}`

    const newGateway: IndoorGatewayData = {
      SN: snCode,
      gateway_name: `${brandLabel} Gateway (${targetDisplay})`,
      location: `${targetDisplay} • GW ${gateway.trim()}`,
      status: "online",
      total_devices: totalDevices,
      light_count: lightCount,
      sensor_count: sensorCount,
      last_seen: new Date().toISOString(),
      group_code: snCode,
      group_name: `${brandLabel} Gateway (${targetDisplay})`,
      sub_district: `${targetDisplay} • GW ${gateway.trim()}`,
      total_rtu: String(totalDevices),
      online_rtu: totalDevices,
      offline_rtu: 0,
    }

    onGatewayAdded?.(newGateway)
    toast.success(t("syncSuccessToast"))
    resetState()
    onOpenChange(false)
  }

  const brandDisplayName = brand === "tridonic" ? t("brandTridonic") : t("brandLogicLink")
  const activeIpDisplay = ipMode === "single" ? singleIp.trim() : ipRange.trim()

  const steps: { id: 1 | 2 | 3; label: string }[] = [
    { id: 1, label: t("step1Title") },
    { id: 2, label: t("step2Title") },
    { id: 3, label: t("step3Title") },
  ]

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={!isSyncing}
        onInteractOutside={(e) => {
          if (isSyncing) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (isSyncing) e.preventDefault()
        }}
        className="sm:max-w-2xl max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden"
      >
        <DialogHeader className="px-5 pt-5 pb-4 border-b border-border shrink-0 space-y-3">
          <div className="space-y-1">
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <Router className="h-4 w-4 text-primary shrink-0" />
              <span>{t("title")}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("description")}
            </DialogDescription>
          </div>

          {/* Stepper Indicator */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {steps.map((s) => {
              const isCurrent = step === s.id
              const isCompleted = step > s.id || (step === 3 && s.id === 3 && syncStatus === "completed")
              return (
                <div
                  key={s.id}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors",
                    isCurrent && "border-primary bg-primary/5 text-foreground font-semibold",
                    isCompleted &&
                      !isCurrent &&
                      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium",
                    !isCurrent && !isCompleted && "border-border bg-muted/30 text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                      isCompleted
                        ? "bg-emerald-500 text-primary-foreground"
                        : isCurrent
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                    )}
                  >
                    {isCompleted ? <Check className="h-3 w-3" /> : s.id}
                  </span>
                  <span className="truncate">{s.label}</span>
                </div>
              )
            })}
          </div>
        </DialogHeader>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* STEP 1: Network & Brand Form */}
          {step === 1 && (
            <div className="space-y-4">
              {/* 1. Brand Select Option */}
              <div className="space-y-1.5">
                <Label htmlFor="gateway-brand" className="text-sm font-medium">
                  {t("brandLabel")}
                </Label>
                <Select
                  value={brand}
                  onValueChange={(val) => setBrand(val as GatewayBrand)}
                >
                  <SelectTrigger
                    id="gateway-brand"
                    className="h-9 w-full bg-background border-input cursor-pointer"
                  >
                    <SelectValue placeholder={t("brandPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tridonic" className="cursor-pointer">
                      {t("brandTridonic")}
                    </SelectItem>
                    <SelectItem value="logic_link" className="cursor-pointer">
                      {t("brandLogicLink")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* 2. Checkbox Mode Selector: Single IP vs IP Range */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">{t("modeLabel")}</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    htmlFor="mode-single-ip"
                    className={cn(
                      "flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors",
                      ipMode === "single"
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border bg-card hover:bg-muted/40"
                    )}
                  >
                    <Checkbox
                      id="mode-single-ip"
                      checked={ipMode === "single"}
                      onCheckedChange={() => handleModeChange("single")}
                      className="mt-0.5 cursor-pointer"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        {t("modeSingleIp")}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t("modeSingleIpDesc")}
                      </span>
                    </div>
                  </label>

                  <label
                    htmlFor="mode-ip-range"
                    className={cn(
                      "flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors",
                      ipMode === "range"
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border bg-card hover:bg-muted/40"
                    )}
                  >
                    <Checkbox
                      id="mode-ip-range"
                      checked={ipMode === "range"}
                      onCheckedChange={() => handleModeChange("range")}
                      className="mt-0.5 cursor-pointer"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        {t("modeIpRange")}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t("modeIpRangeDesc")}
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* 3 & 4. Single IP Form OR IP Range Form */}
              <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3.5">
                {ipMode === "single" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="single-ip-input" className="text-sm font-medium">
                      {t("ipLabel")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="single-ip-input"
                      value={singleIp}
                      onChange={(e) => handleSingleIpChange(e.target.value)}
                      placeholder={t("ipPlaceholder")}
                      className="h-9 bg-background font-mono text-sm"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="ip-range-input" className="text-sm font-medium">
                      {t("ipRangeLabel")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="ip-range-input"
                      value={ipRange}
                      onChange={(e) => handleIpRangeChange(e.target.value)}
                      placeholder={t("ipRangePlaceholder")}
                      className="h-9 bg-background font-mono text-sm"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="subnet-input" className="text-sm font-medium">
                      {t("subnetLabel")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="subnet-input"
                      value={subnet}
                      onChange={(e) => {
                        setSubnet(e.target.value)
                        setFormError(null)
                      }}
                      placeholder={t("subnetPlaceholder")}
                      className="h-9 bg-background font-mono text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="gateway-input" className="text-sm font-medium">
                      {t("gatewayLabel")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="gateway-input"
                      value={gateway}
                      onChange={(e) => handleGatewayChange(e.target.value)}
                      placeholder={t("gatewayPlaceholder")}
                      className="h-9 bg-background font-mono text-sm"
                    />
                    <p className="text-[11px] text-muted-foreground">{t("gatewayAutoHint")}</p>
                  </div>
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-destructive rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2">
                  {formError}
                </p>
              )}
            </div>
          )}

          {/* STEP 2: Connected Devices Table */}
          {step === 2 && (
            <div className="space-y-3">
              {/* Connection Summary Card */}
              <div className="rounded-lg border border-border bg-muted/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-medium">
                    {brandDisplayName}
                  </Badge>
                  <span className="inline-flex items-center gap-1 font-mono text-foreground">
                    <Network className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span>{activeIpDisplay}</span>
                  </span>
                  <span className="text-muted-foreground font-mono">
                    ({t("subnetLabel")}: {subnet} / {t("gatewayLabel")}: {gateway})
                  </span>
                </div>
                <Badge variant="outline" className="font-medium">
                  {t("step2Summary", { count: scannedDevices.length })}
                </Badge>
              </div>

              {/* Connected Devices Table */}
              <div className="rounded-lg border border-border overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-9 px-3 text-xs font-semibold text-muted-foreground whitespace-nowrap">
                        {t("colSn")}
                      </TableHead>
                      <TableHead className="h-9 px-3 text-xs font-semibold text-muted-foreground whitespace-nowrap">
                        {t("colDeviceName")}
                      </TableHead>
                      <TableHead className="h-9 px-3 text-xs font-semibold text-muted-foreground whitespace-nowrap">
                        {t("colType")}
                      </TableHead>
                      <TableHead className="h-9 px-3 text-xs font-semibold text-muted-foreground whitespace-nowrap">
                        {t("colAddress")}
                      </TableHead>
                      <TableHead className="h-9 px-3 text-xs font-semibold text-muted-foreground text-center whitespace-nowrap">
                        {t("colStatus")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scannedDevices.map((device) => (
                      <TableRow key={device.SN} className="hover:bg-muted/30">
                        <TableCell className="py-2 px-3 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                          {device.SN}
                        </TableCell>
                        <TableCell className="py-2 px-3 text-xs text-foreground">
                          {device.name}
                        </TableCell>
                        <TableCell className="py-2 px-3 text-xs whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className="inline-flex items-center gap-1 text-[11px] font-normal"
                          >
                            {device.deviceType === "light" && (
                              <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                            )}
                            {device.deviceType === "sensor" && (
                              <Radio className="h-3 w-3 text-sky-500 shrink-0" />
                            )}
                            {device.deviceType === "driver" && (
                              <Cpu className="h-3 w-3 text-violet-500 shrink-0" />
                            )}
                            <span>
                              {device.deviceType === "light"
                                ? t("typeLight")
                                : device.deviceType === "sensor"
                                  ? t("typeSensor")
                                  : t("typeDriver")}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                          {device.address}
                        </TableCell>
                        <TableCell className="py-2 px-3 text-center whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] font-medium",
                              device.status === "online"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                            )}
                          >
                            {device.status === "online" ? t("statusOnline") : t("statusReady")}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* STEP 3: Loading Sync & Confirm */}
          {step === 3 && (
            <div className="flex flex-col items-center justify-center text-center py-10 px-4 space-y-4">
              {syncStatus === "syncing" ? (
                <>
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Loader2 className="h-8 w-8 animate-spin" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h4 className="text-base font-semibold text-foreground">{t("syncingTitle")}</h4>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {t("syncingDesc", { count: scannedDevices.length })}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs font-mono text-muted-foreground">
                    <Badge variant="secondary">{brandDisplayName}</Badge>
                    <Badge variant="outline">{activeIpDisplay}</Badge>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-9 w-9" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h4 className="text-base font-semibold text-foreground">
                      {t("syncDoneTitle")}
                    </h4>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {t("syncDoneDesc", {
                        brand: brandDisplayName,
                        count: scannedDevices.length,
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs font-mono text-muted-foreground">
                    <Badge variant="secondary">{brandDisplayName}</Badge>
                    <Badge variant="outline">{activeIpDisplay}</Badge>
                    <Badge variant="outline">
                      {t("gatewayLabel")}: {gateway}
                    </Badge>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <DialogFooter className="px-5 py-3.5 border-t border-border shrink-0 gap-2 sm:gap-2">
          {step === 1 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleOpenChange(false)}
                className="cursor-pointer"
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleStep1Next}
                className="cursor-pointer"
              >
                {t("next")}
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep(1)}
                className="cursor-pointer"
              >
                {t("back")}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleStep2Next}
                className="cursor-pointer"
              >
                {t("next")}
              </Button>
            </>
          )}

          {step === 3 && (
            <Button
              type="button"
              size="sm"
              disabled={syncStatus !== "completed"}
              onClick={handleConfirmSync}
              className="cursor-pointer"
            >
              {syncStatus === "syncing" && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              <span>{t("confirm")}</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
