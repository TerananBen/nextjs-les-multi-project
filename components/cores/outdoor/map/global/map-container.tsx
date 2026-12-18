"use client"

import { useEffect, useState, useCallback, useRef, useMemo } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import {
  LatLongData,
  getDataDetailIMSIAction,
  ImsiDetail,
  sendCommandMqttAction,
  readDataMqttAction,
  setModeMqttAction,
  type DeviceControlMode,
} from "@/app/actions/map-actions"
import {
  GoogleMap,
  useJsApiLoader,
  Marker as GoogleMarker,
  InfoWindow,
} from "@react-google-maps/api"
import {
  Loader2,
  Sun,
  RefreshCcw,
  ChevronDown,
  ChevronUp,
  MapPin,
  Radio,
} from "lucide-react"
import { getLeafletIconUrl, getGoogleMapsIconHtml, MarkerColor, MarkerBadge } from "@/lib/map-icons"
import { useTranslations, useLocale } from "next-intl"
import { createRoot } from "react-dom/client"
import { Slider } from "@/components/ui/slider"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { toast } from "sonner"
import { usePermission } from "@/components/providers/permission-provider"
import { isValidGPS, computeDevicesBounds } from "./map-utils"
import { cn } from "@/lib/utils"

const DefaultIcon = L.icon({
  iconUrl: "/images/marker-icon.png",
  shadowUrl: "/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})
L.Marker.prototype.options.icon = DefaultIcon

interface MapProps {
  mode?: "online" | "offline"
  offlineUrl?: string
  defaultLat?: string
  defaultLng?: string
  defaultZoom?: string
  iconScale?: string
  devices: LatLongData[]
  googleMapsApiKey?: string
  onDeviceSensorChange?: (imsi: string, enabled: boolean) => void
}

// Helpers
function getMarkerConfig(
  device: LatLongData,
  t: (key: string) => string
): { color: MarkerColor; badge: MarkerBadge; statusText: string } {
  const status = device.status
  const isAuto = device.type_schedule !== "manual" && device.using_sensor.toLowerCase() !== "false"
  const power = parseInt(device.last_power || "0")
  const isPowerAbnormal = power > 5

  switch (status) {
    case "0":
    case "2":
    case "1":
      return {
        color: status === "1" ? "green" : "gray",
        badge: isAuto ? "A" : "M",
        statusText: isAuto ? t("legend.auto") : t("legend.manual"),
      }
    case "3":
      return {
        color: isPowerAbnormal ? "green" : "gray",
        badge: "⚡",
        statusText: t("legend.abnormal"),
      }
    case "4":
      return { color: "red", badge: null, statusText: t("legend.failure") }
    case "5":
    case "6":
      return { color: "blue", badge: "A", statusText: t("legend.disconnect") }
    default:
      return { color: "gray", badge: null, statusText: t("legend.unknown") }
  }
}

function getDeviceMode(
  device: LatLongData,
  t: (key: string) => string,
  overrideTypeSchedule?: string
): string {
  if (device.using_sensor && device.using_sensor.toLowerCase() === "false") {
    return t("legend.manual")
  }
  const effectiveSchedule = overrideTypeSchedule || device.type_schedule || ""
  const rawType = effectiveSchedule.toLowerCase().trim()
  if (rawType === "manual" || rawType.includes("manual")) {
    return t("legend.manual")
  }
  if (rawType.includes("light") || rawType.includes("sensor") || rawType.includes("แสง")) {
    return t("popup.modeTypes.light")
  }
  if (rawType.includes("time") || rawType.includes("timer") || rawType.includes("เวลา")) {
    return t("popup.modeTypes.time")
  }
  return effectiveSchedule || t("legend.auto")
}

const resolveAutoScheduleMode = (typeSchedule?: string): "light" | "time" => {
  const raw = (typeSchedule || "").toLowerCase().trim()
  if (raw.includes("time") || raw.includes("timer") || raw.includes("เวลา")) {
    return "time"
  }
  if (raw.includes("light") || raw.includes("sensor") || raw.includes("แสง")) {
    return "light"
  }
  return "light"
}

function formatServiceData(text: string, t: (key: string) => string): string {
  if (!text) return "-"
  let formatted = text
  formatted = formatted.replace(/เปิด/g, t("serviceStatus.on"))
  formatted = formatted.replace(/ปิด/g, t("serviceStatus.off"))
  formatted = formatted.replace(/สว่าง/g, t("serviceStatus.brightness"))
  return formatted
}

const MIN_AUTO_ZOOM = 10
const MAX_AUTO_ZOOM = 20
const MIN_BASE_ICON_SIZE = 14
const MAX_BASE_ICON_SIZE = 56
const MIN_CLAMPED_ICON_SIZE = 12
const MAX_CLAMPED_ICON_SIZE = 72
const FIT_BOUNDS_PADDING = 48
const MAX_FIT_ZOOM = 18
const SINGLE_MARKER_ZOOM = 16

const svgIconUrlCache = new Map<string, string>()

const getCachedSvgIconUrl = (
  color: MarkerColor,
  badge: MarkerBadge,
  provider: "google" | "leaflet"
): string => {
  const cacheKey = `${provider}:${color}:${badge ?? "none"}`
  const cached = svgIconUrlCache.get(cacheKey)
  if (cached) return cached
  const url =
    provider === "google" ? getGoogleMapsIconHtml(color, badge) : getLeafletIconUrl(color, badge)
  svgIconUrlCache.set(cacheKey, url)
  return url
}

const getIconSizeForZoom = (zoom: number, iconScale?: string): number => {
  const normalized = Math.max(
    0,
    Math.min(1, (zoom - MIN_AUTO_ZOOM) / (MAX_AUTO_ZOOM - MIN_AUTO_ZOOM))
  )
  const baseSize =
    MIN_BASE_ICON_SIZE + (MAX_BASE_ICON_SIZE - MIN_BASE_ICON_SIZE) * Math.pow(normalized, 1.35)
  const parsedScale = Number.parseFloat(iconScale || "1")
  const scale = Number.isFinite(parsedScale) && parsedScale > 0 ? parsedScale : 1
  return Math.round(
    Math.max(MIN_CLAMPED_ICON_SIZE, Math.min(baseSize * scale, MAX_CLAMPED_ICON_SIZE))
  )
}

const customIconLeaflet = (color: MarkerColor, badge: MarkerBadge, size: number) =>
  L.divIcon({
    className: "custom-marker-svg",
    html: `<img src="${getCachedSvgIconUrl(color, badge, "leaflet")}" class="w-full h-full drop-shadow-sm" />`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  })

const containerStyle = { width: "100%", height: "100%" }

interface DeviceDetailPopupProps {
  device: LatLongData
  t: (key: string) => string
  onUpdatePosition?: () => void
  canControl: boolean
  onDeviceSensorChange?: (imsi: string, enabled: boolean) => void
}

function DeviceDetailPopup({
  device,
  t,
  onUpdatePosition,
  canControl,
  onDeviceSensorChange,
}: DeviceDetailPopupProps) {
  const [detail, setDetail] = useState<ImsiDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [sending, setSending] = useState(false)
  const [reading, setReading] = useState(false)
  const [togglingSensor, setTogglingSensor] = useState(false)
  const [dimValue, setDimValue] = useState<number>(() => {
    const initialPower = parseInt(device.last_power || "0", 10)
    return device.status === "1" || initialPower > 5 ? 100 : 0
  })
  const [sensorEnabled, setSensorEnabled] = useState<boolean>(() => {
    const raw = (device.using_sensor || "").toLowerCase().trim()
    return raw === "true" || raw === "1"
  })

  const fetchDetail = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const res = await getDataDetailIMSIAction(device.imsi)
      if (res) {
        setDetail(res)
        const isOff =
          res.last_command === "ปิด" || res.last_status === "ปิด" || res.last_status?.startsWith("ปิด")
        if (isOff) {
          setDimValue(0)
        } else if (res.last_status) {
          const match = res.last_status.match(/(\d+)\s*%/)
          if (match) {
            setDimValue(parseInt(match[1], 10))
          } else {
            setDimValue(100)
          }
        }
        if (res.using_sensor !== undefined) {
          const rawSensor = res.using_sensor.toLowerCase().trim()
          setSensorEnabled(rawSensor === "true" || rawSensor === "1")
        }
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      if (onUpdatePosition) onUpdatePosition()
    }
  }, [device.imsi, onUpdatePosition])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  const handleApplyDim = async () => {
    if (!canControl) {
      toast.error(t("control.permissionDenied") || t("control.error"))
      return
    }
    const commandType: "0" | "1" = dimValue === 0 ? "0" : "1"
    setSending(true)
    const res = await sendCommandMqttAction(device.imsi, commandType, dimValue.toString())
    setSending(false)

    if (res.success) {
      toast.success(t("control.success"))
      fetchDetail()
    } else {
      toast.error(res.message || t("control.error"))
    }
  }

  const handleReadPower = async () => {
    if (!canControl) {
      toast.error(t("control.permissionDenied") || t("control.error"))
      return
    }
    if (!device.imsi) {
      toast.error(t("control.readError"))
      return
    }
    setReading(true)
    const res = await readDataMqttAction(device.imsi)
    setReading(false)

    if (res.success) {
      toast.success(t("control.readSuccess"))
      fetchDetail()
    } else {
      toast.error(res.message || t("control.readError"))
    }
  }

  const handleToggleSensor = async (checked: boolean) => {
    if (!canControl) {
      toast.error(t("control.permissionDenied") || t("control.error"))
      return
    }
    if (!device.imsi) {
      toast.error(t("control.noGatewayId"))
      return
    }

    const prevValue = sensorEnabled
    const targetMode: DeviceControlMode = checked
      ? resolveAutoScheduleMode(detail?.type_schedule || device.type_schedule)
      : "manual"

    setSensorEnabled(checked)
    setTogglingSensor(true)
    const res = await setModeMqttAction(device.imsi, targetMode)
    setTogglingSensor(false)

    if (res.success) {
      onDeviceSensorChange?.(device.imsi, checked)
      toast.success(t("control.success"))
      fetchDetail()
    } else {
      setSensorEnabled(prevValue)
      toast.error(res.message || t("control.error"))
    }
  }

  if (loading && !detail) {
    return (
      <div className="flex flex-col items-center justify-center py-6 gap-2 min-w-[200px] sm:min-w-[280px]">
        <Loader2 className="animate-spin h-6 w-6 text-primary" />
        <span className="text-xs text-muted-foreground">{t("loading")}</span>
      </div>
    )
  }

  if (error || !detail) {
    return (
      <div className="space-y-2 w-full min-w-0 max-w-[250px] sm:w-auto sm:min-w-[280px] sm:max-w-none p-1">
        <h3 className="font-semibold text-xs sm:text-base text-foreground">
          {device.name_pole || device.street_light_name || "-"}
        </h3>
        <p className="text-[10px] sm:text-xs text-muted-foreground">
          {t("popup.imsi")} {device.imsi}
        </p>
        <p className="text-destructive text-[11px] sm:text-xs">
          {t("popup.failedToLoadDetailedData")}
        </p>
        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchDetail}
            className="h-7 sm:h-8 text-[11px] sm:text-xs cursor-pointer"
          >
            <RefreshCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 mr-1 sm:mr-1.5" />
            {t("popup.retry")}
          </Button>
          {isValidGPS(device.lat, device.lng) && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(device.lat)},${encodeURIComponent(device.lng)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-primary hover:text-primary/80 font-medium hover:underline transition-colors cursor-pointer"
            >
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>{t("popup.navigate")}</span>
            </a>
          )}
        </div>
      </div>
    )
  }

  const commandText = formatServiceData(detail.last_command, t)
  const statusText = formatServiceData(detail.last_status, t)
  const modeText = getDeviceMode(device, t, detail.type_schedule)
  const isManual = modeText === t("legend.manual")
  const config = getMarkerConfig(device, t)

  return (
    <div className="font-sans w-full min-w-0 max-w-[250px] sm:w-auto sm:min-w-[280px] sm:max-w-[340px] text-foreground space-y-1.5 sm:space-y-3 overflow-hidden">
      {/* Header */}
      <div className="border-b border-border/60 pb-1 sm:pb-1.5 mb-1 sm:mb-2 pr-6">
        <h3
          className="font-semibold text-xs sm:text-base text-foreground leading-tight truncate m-0"
          title={
            detail.street_light_name ||
            device.name_pole ||
            device.street_light_name ||
            t("popup.name")
          }
        >
          {detail.street_light_name ||
            device.name_pole ||
            device.street_light_name ||
            t("popup.name")}
        </h3>
        <p className="text-[10px] sm:text-xs text-muted-foreground m-0 mt-0.5 truncate">
          {t("popup.imsi")} <span className="font-mono">{detail.imsi || device.imsi}</span>
        </p>
      </div>

      {/* Info Grid */}
      <div className="grid grid-cols-2 gap-x-2 sm:gap-x-3 gap-y-1 sm:gap-y-2 text-[11px] sm:text-xs">
        <div className="flex flex-col min-w-0">
          <span className="text-muted-foreground text-[10px] sm:text-[11px]">
            {t("popup.group")}
          </span>
          <span className="font-medium truncate" title={detail.group_name || "-"}>
            {detail.group_name || "-"}
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-muted-foreground text-[10px] sm:text-[11px]">
            {t("popup.govName")}
          </span>
          <span className="font-medium truncate" title={detail.number_gov || "-"}>
            {detail.number_gov || "-"}
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-muted-foreground text-[10px] sm:text-[11px]">
            {t("popup.mode")}
          </span>
          <span
            className={cn(
              "font-medium truncate",
              isManual
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400"
            )}
            title={modeText}
          >
            {modeText}
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-muted-foreground text-[10px] sm:text-[11px]">
            {t("popup.status")}
          </span>
          <span className="font-medium text-foreground truncate">{config.statusText}</span>
        </div>
      </div>

      {/* Status Box */}
      <div className="bg-muted/40 p-1.5 sm:p-2.5 rounded-lg border border-border/60 text-[11px] sm:text-xs space-y-1 sm:space-y-1.5">
        <div className="flex justify-between items-center gap-1.5 sm:gap-2">
          <span className="text-muted-foreground shrink-0">{t("popup.lastCommand")}:</span>
          <span className="font-medium text-right truncate" title={commandText}>
            {commandText}
          </span>
        </div>
        <div className="flex justify-between items-center gap-1.5 sm:gap-2">
          <span className="text-muted-foreground shrink-0">{t("popup.lastStatus")}:</span>
          <span className="font-medium text-right truncate" title={statusText}>
            {statusText}
          </span>
        </div>
      </div>

      {/* Control Section */}
      <div className="space-y-1.5 sm:space-y-2.5 pt-0.5 sm:pt-1">
        <div className="flex justify-between items-center gap-1">
          <span className="font-semibold text-[11px] sm:text-xs text-foreground">
            {t("control.title")}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "h-5 sm:h-6 px-1.5 sm:px-2 text-[11px] sm:text-xs text-muted-foreground hover:text-foreground cursor-pointer shrink-0",
              !canControl && "opacity-50 cursor-not-allowed"
            )}
            onClick={() => {
              if (canControl) handleReadPower()
              else toast.error(t("control.permissionDenied") || t("control.error"))
            }}
            disabled={reading || sending || togglingSensor || !canControl}
          >
            {reading ? (
              <Loader2 className="w-3 h-3 animate-spin mr-1" />
            ) : (
              <RefreshCcw className="w-3 h-3 mr-1" />
            )}
            {t("control.readPower")}
          </Button>
        </div>

        {/* Brightness Slider */}
        <div className="bg-muted/30 p-1.5 sm:p-2 rounded-lg border border-border/60 space-y-1 sm:space-y-1.5">
          <div className="flex justify-between items-center text-[11px] sm:text-xs">
            <span className="flex items-center gap-1 text-muted-foreground text-[10px] sm:text-[11px]">
              <Sun className="w-3 h-3" /> {t("control.dim")}
            </span>
            <span className="font-semibold tabular-nums text-[11px] sm:text-xs">{dimValue}%</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div className="flex-1 min-w-0 relative">
              {!canControl && (
                <div
                  className="absolute inset-0 z-10 cursor-not-allowed"
                  onClick={() => toast.error(t("control.permissionDenied") || t("control.error"))}
                />
              )}
              <Slider
                value={[dimValue]}
                onValueChange={(vals) => setDimValue(vals[0])}
                max={100}
                step={1}
                className={cn(canControl ? "cursor-pointer" : "cursor-not-allowed opacity-50")}
                disabled={sending || reading || togglingSensor || !canControl}
              />
            </div>
            <Button
              size="sm"
              variant={dimValue === 0 ? "destructive" : "default"}
              className={cn(
                "h-6 sm:h-7 px-2.5 sm:px-3 text-[11px] sm:text-xs font-medium cursor-pointer shrink-0",
                dimValue > 0 &&
                  "bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-600 dark:hover:bg-emerald-700",
                !canControl && "opacity-50 cursor-not-allowed"
              )}
              disabled={sending || reading || togglingSensor || !canControl}
              onClick={handleApplyDim}
            >
              {sending && <Loader2 className="w-3 h-3 animate-spin mr-1 shrink-0" />}
              {dimValue === 0 ? t("control.off") : t("control.on")}
            </Button>
          </div>
        </div>

        {/* Sensor Status Toggle */}
        <div className="bg-muted/30 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border border-border/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Radio className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-muted-foreground shrink-0" />
            <label
              htmlFor={`sensor-status-${device.SN || device.imsi}`}
              className={cn(
                "text-[11px] sm:text-xs font-medium text-foreground truncate",
                canControl && !togglingSensor ? "cursor-pointer" : "cursor-not-allowed opacity-60"
              )}
            >
              {t("control.sensorStatus")}
            </label>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {togglingSensor && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
            <Switch
              id={`sensor-status-${device.SN || device.imsi}`}
              checked={sensorEnabled}
              disabled={!canControl || sending || reading || togglingSensor}
              onCheckedChange={handleToggleSensor}
              className={cn(
                canControl && !togglingSensor ? "cursor-pointer" : "cursor-not-allowed opacity-40",
                "data-[state=checked]:bg-emerald-600"
              )}
            />
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-1.5 sm:pt-2 border-t border-border/60">
        <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs">
          {isValidGPS(device.lat, device.lng) ? (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(device.lat)},${encodeURIComponent(device.lng)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:text-primary/80 font-medium transition-colors hover:underline cursor-pointer shrink-0"
            >
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>{t("popup.navigate")}</span>
            </a>
          ) : (
            <span />
          )}
          <span className="text-[10px] sm:text-[11px] text-muted-foreground text-right truncate">
            {t("popup.lastUpdate")} {detail.last_update || "-"}
          </span>
        </div>
      </div>
    </div>
  )
}

let loadedMapLang: string | null = null

// Google Map Component
function GoogleMapComponent({
  googleMapsApiKey,
  devices,
  defaultLat,
  defaultLng,
  defaultZoom,
  iconScale,
  onDeviceSensorChange,
}: {
  googleMapsApiKey?: string
  devices: LatLongData[]
  defaultLat?: string
  defaultLng?: string
  defaultZoom?: string
  iconScale?: string
  onDeviceSensorChange?: (imsi: string, enabled: boolean) => void
}) {
  const t = useTranslations("MapGlobal")
  const { getPermission } = usePermission()
  const { control: hasControl, writable: hasWritable } = getPermission("V_MapGlobal")
  const canControl = hasControl || hasWritable
  const locale = useLocale()
  const mapLang = loadedMapLang || locale

  useEffect(() => {
    if (loadedMapLang === null) {
      loadedMapLang = locale
    }
  }, [locale])

  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: googleMapsApiKey || "",
    language: mapLang,
  })
  const [map, setMap] = useState<google.maps.Map | null>(null)
  const devicesBounds = useMemo(() => computeDevicesBounds(devices), [devices])
  const parsedDefaultZoom = useMemo(() => {
    const parsed = parseFloat(defaultZoom || "13")
    return Number.isFinite(parsed) ? parsed : 13
  }, [defaultZoom])
  const [initialCenter] = useState(() => {
    if (devicesBounds) {
      return { lat: devicesBounds.centerLat, lng: devicesBounds.centerLng }
    }
    return {
      lat: parseFloat(defaultLat || "14.031733520666636"),
      lng: parseFloat(defaultLng || "100.34418227799854"),
    }
  })
  const [initialZoom] = useState(() => parsedDefaultZoom)
  const lastFittedBoundsKeyRef = useRef<string | null>(null)
  const mapOptions = useMemo(() => ({ rotateControl: true }), [])
  const [zoom, setZoom] = useState(initialZoom)
  const [selectedDevice, setSelectedDevice] = useState<LatLongData | null>(null)
  const [infoWindowKey, setInfoWindowKey] = useState(0)

  const activeSelectedDevice = useMemo(() => {
    if (!selectedDevice) return null
    return (
      devices.find((d) =>
        selectedDevice.SN && d.SN ? d.SN === selectedDevice.SN : d.imsi === selectedDevice.imsi
      ) || selectedDevice
    )
  }, [devices, selectedDevice])

  const onLoad = useCallback((mapInstance: google.maps.Map) => {
    setMap(mapInstance)
    const currentMapZoom = mapInstance.getZoom()
    if (typeof currentMapZoom === "number") {
      setZoom(currentMapZoom)
    }
  }, [])

  const onZoomChanged = useCallback(() => {
    if (!map) return
    const z = map.getZoom()
    if (typeof z === "number") setZoom(z)
  }, [map])

  const onUnmount = useCallback(() => {
    lastFittedBoundsKeyRef.current = null
    setMap(null)
  }, [])

  useEffect(() => {
    if (!map || !devicesBounds) return
    if (lastFittedBoundsKeyRef.current === devicesBounds.key) return
    lastFittedBoundsKeyRef.current = devicesBounds.key

    if (
      devicesBounds.minLat === devicesBounds.maxLat &&
      devicesBounds.minLng === devicesBounds.maxLng
    ) {
      map.setCenter({ lat: devicesBounds.centerLat, lng: devicesBounds.centerLng })
      const singleZoom = Math.min(MAX_FIT_ZOOM, Math.max(parsedDefaultZoom, SINGLE_MARKER_ZOOM))
      map.setZoom(singleZoom)
      return
    }

    if (typeof window === "undefined" || !window.google?.maps) return
    const bounds = new window.google.maps.LatLngBounds(
      { lat: devicesBounds.minLat, lng: devicesBounds.minLng },
      { lat: devicesBounds.maxLat, lng: devicesBounds.maxLng }
    )
    map.fitBounds(bounds, FIT_BOUNDS_PADDING)
    const idleListener = window.google.maps.event.addListenerOnce(map, "idle", () => {
      const currentMapZoom = map.getZoom()
      if (typeof currentMapZoom === "number" && currentMapZoom > MAX_FIT_ZOOM) {
        map.setZoom(MAX_FIT_ZOOM)
      }
    })
    return () => {
      window.google.maps.event.removeListener(idleListener)
    }
  }, [map, devicesBounds, parsedDefaultZoom])

  const handleMapClick = useCallback(() => {
    setSelectedDevice(null)
  }, [])

  const handleMarkerClick = useCallback((device: LatLongData) => {
    setSelectedDevice(device)
    setInfoWindowKey((prev) => prev + 1)
  }, [])

  const iconSize = useMemo(() => getIconSizeForZoom(zoom, iconScale), [zoom, iconScale])

  const googleIconMetrics = useMemo(() => {
    if (!isLoaded || typeof window === "undefined" || !window.google?.maps) return null
    return {
      scaledSize: new window.google.maps.Size(iconSize, iconSize),
      anchor: new window.google.maps.Point(iconSize / 2, iconSize),
    }
  }, [isLoaded, iconSize])

  if (!isLoaded)
    return (
      <div className="h-full w-full flex items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    )

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      mapContainerClassName="google-map-root font-sans"
      center={initialCenter}
      zoom={initialZoom}
      onLoad={onLoad}
      onUnmount={onUnmount}
      onZoomChanged={onZoomChanged}
      onClick={handleMapClick}
      options={mapOptions}
    >
      {devices.map((device, idx) => {
        if (!isValidGPS(device.lat, device.lng)) return null
        const config = getMarkerConfig(device, t)
        const markerKey = device.SN || device.imsi || device.id || String(idx)
        return (
          <GoogleMarker
            key={`${markerKey}-${idx}`}
            position={{ lat: parseFloat(device.lat), lng: parseFloat(device.lng) }}
            icon={{
              url: getCachedSvgIconUrl(config.color, config.badge, "google"),
              scaledSize: googleIconMetrics?.scaledSize,
              anchor: googleIconMetrics?.anchor,
            }}
            onClick={() => handleMarkerClick(device)}
          />
        )
      })}
      {activeSelectedDevice && (
        <InfoWindow
          key={`${activeSelectedDevice.SN || activeSelectedDevice.imsi}-${infoWindowKey}`}
          position={{
            lat: parseFloat(activeSelectedDevice.lat),
            lng: parseFloat(activeSelectedDevice.lng),
          }}
          onCloseClick={() => setSelectedDevice(null)}
        >
          <DeviceDetailPopup
            device={activeSelectedDevice}
            t={t}
            canControl={canControl}
            onDeviceSensorChange={onDeviceSensorChange}
          />
        </InfoWindow>
      )}
    </GoogleMap>
  )
}

function LeafletMapComponent({
  offlineUrl,
  devices,
  defaultLat,
  defaultLng,
  defaultZoom,
  iconScale,
  onDeviceSensorChange,
}: {
  offlineUrl?: string
  devices: LatLongData[]
  defaultLat?: string
  defaultLng?: string
  defaultZoom?: string
  iconScale?: string
  onDeviceSensorChange?: (imsi: string, enabled: boolean) => void
}) {
  const t = useTranslations("MapGlobal")
  const { getPermission } = usePermission()
  const { control: hasControl, writable: hasWritable } = getPermission("V_MapGlobal")
  const canControl = hasControl || hasWritable
  const containerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersRef = useRef<{ marker: L.Marker; color: MarkerColor; badge: MarkerBadge }[]>([])
  const lastFittedBoundsKeyRef = useRef<string | null>(null)
  const devicesBounds = useMemo(() => computeDevicesBounds(devices), [devices])
  const parsedDefaultZoom = useMemo(() => {
    const parsed = parseFloat(defaultZoom || "13")
    return Number.isFinite(parsed) ? parsed : 13
  }, [defaultZoom])
  const [currentZoom, setCurrentZoom] = useState(parsedDefaultZoom)
  const iconSize = useMemo(
    () => getIconSizeForZoom(currentZoom, iconScale),
    [currentZoom, iconScale]
  )
  const iconSizeRef = useRef(iconSize)

  useEffect(() => {
    iconSizeRef.current = iconSize
  }, [iconSize])

  useEffect(() => {
    if (!containerRef.current || mapInstanceRef.current) return
    const map = L.map(containerRef.current).setView(
      [
        parseFloat(defaultLat || "14.031733520666636"),
        parseFloat(defaultLng || "100.34418227799854"),
      ],
      parsedDefaultZoom
    )
    L.tileLayer(offlineUrl || "http://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 20,
    }).addTo(map)

    map.on("zoomend", () => {
      setCurrentZoom(map.getZoom())
    })

    mapInstanceRef.current = map
    return () => {
      lastFittedBoundsKeyRef.current = null
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [offlineUrl, defaultLat, defaultLng, parsedDefaultZoom])

  // Auto-center and fit zoom to cover all visible markers when bounds change
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !devicesBounds) return
    if (lastFittedBoundsKeyRef.current === devicesBounds.key) return
    lastFittedBoundsKeyRef.current = devicesBounds.key

    if (
      devicesBounds.minLat === devicesBounds.maxLat &&
      devicesBounds.minLng === devicesBounds.maxLng
    ) {
      const singleZoom = Math.min(MAX_FIT_ZOOM, Math.max(parsedDefaultZoom, SINGLE_MARKER_ZOOM))
      map.setView([devicesBounds.centerLat, devicesBounds.centerLng], singleZoom, { animate: false })
    } else {
      map.fitBounds(
        [
          [devicesBounds.minLat, devicesBounds.minLng],
          [devicesBounds.maxLat, devicesBounds.maxLng],
        ],
        {
          padding: [FIT_BOUNDS_PADDING, FIT_BOUNDS_PADDING],
          maxZoom: MAX_FIT_ZOOM,
          animate: false,
        }
      )
    }
    setCurrentZoom(map.getZoom())
  }, [devicesBounds, parsedDefaultZoom])

  // Recreate markers only when devices or permission/translations change
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    markersRef.current.forEach(({ marker }) => marker.remove())
    markersRef.current = []

    const initialSize = iconSizeRef.current

    devices.forEach((device) => {
      if (!isValidGPS(device.lat, device.lng)) return
      const config = getMarkerConfig(device, t)
      const markerIcon = customIconLeaflet(config.color, config.badge, initialSize)

      const marker = L.marker([parseFloat(device.lat), parseFloat(device.lng)], {
        icon: markerIcon,
      }).addTo(map)

      const container = document.createElement("div")
      marker.bindPopup(container)

      marker.on("popupopen", (e) => {
        const popup = e.popup
        const content = popup.getContent()

        if (content instanceof HTMLElement) {
          const c = content as HTMLElement & { _reactRoot?: import("react-dom/client").Root }
          let root = c._reactRoot

          if (!root) {
            root = createRoot(c)
            c._reactRoot = root
          }

          root.render(
            <DeviceDetailPopup
              device={device}
              t={t}
              canControl={canControl}
              onDeviceSensorChange={onDeviceSensorChange}
              onUpdatePosition={() => {
                marker.getPopup()?.update()
              }}
            />
          )
        }
      })

      marker.on("popupclose", (e) => {
        const popup = e.popup
        const content = popup.getContent()
        if (content instanceof HTMLElement) {
          const c = content as HTMLElement & { _reactRoot?: import("react-dom/client").Root }
          if (c._reactRoot) {
            setTimeout(() => {
              if (c._reactRoot) {
                c._reactRoot.unmount()
                delete c._reactRoot
              }
            }, 100)
          }
        }
      })

      markersRef.current.push({ marker, color: config.color, badge: config.badge })
    })
  }, [devices, t, canControl, onDeviceSensorChange])

  // Smoothly update existing marker icon sizes when zoom or iconScale changes without closing popups
  useEffect(() => {
    markersRef.current.forEach(({ marker, color, badge }) => {
      marker.setIcon(customIconLeaflet(color, badge, iconSize))
    })
  }, [iconSize])

  return <div ref={containerRef} className="h-full w-full z-0" />
}

export default function MapContainerComponent({
  mode,
  offlineUrl,
  devices,
  defaultLat,
  defaultLng,
  defaultZoom,
  iconScale,
  googleMapsApiKey,
  onDeviceSensorChange,
}: MapProps) {
  if (mode === "online") {
    return (
      <div className="h-full w-full relative isolate z-0">
        <GoogleMapComponent
          googleMapsApiKey={googleMapsApiKey}
          devices={devices}
          defaultLat={defaultLat}
          defaultLng={defaultLng}
          defaultZoom={defaultZoom}
          iconScale={iconScale}
          onDeviceSensorChange={onDeviceSensorChange}
        />
        <MapLegend />
      </div>
    )
  }
  return (
    <div className="h-full w-full relative isolate z-0">
      <LeafletMapComponent
        offlineUrl={offlineUrl}
        devices={devices}
        defaultLat={defaultLat}
        defaultLng={defaultLng}
        defaultZoom={defaultZoom}
        iconScale={iconScale}
        onDeviceSensorChange={onDeviceSensorChange}
      />
      <MapLegend />
    </div>
  )
}

function MapLegend() {
  const t = useTranslations("MapGlobal")
  const [isExpanded, setIsExpanded] = useState(
    () => (typeof window !== "undefined" ? window.innerWidth >= 768 : true)
  )

  return (
    <div className="absolute bottom-3 left-3 bg-background/95 text-foreground backdrop-blur-md rounded-lg shadow-lg border border-border/60 text-xs z-[450] max-w-[280px] sm:max-w-[320px] transition-all duration-200">
      {/* Header / Toggle */}
      <div
        className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-muted/50 rounded-t-lg select-none"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <h4 className="font-semibold text-foreground text-xs m-0">{t("legend.title")}</h4>
        <Button
          variant="ghost"
          size="sm"
          className="h-5 w-5 p-0 hover:bg-transparent text-muted-foreground"
        >
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>

      {/* Content */}
      {isExpanded && (
        <div className="px-3 pb-2.5 space-y-1.5 max-h-[180px] overflow-y-auto border-t border-border/60">
          <div className="pt-1.5 space-y-1">
            <LegendItem
              icons={[
                { color: "green", badge: "A" },
                { color: "gray", badge: "A" },
              ]}
              text={t("legend.auto")}
            />
            <LegendItem
              icons={[
                { color: "green", badge: "M" },
                { color: "gray", badge: "M" },
              ]}
              text={t("legend.manual")}
            />
            <LegendItem icons={[{ color: "blue", badge: "A" }]} text={t("legend.disconnect")} />
            <LegendItem
              icons={[
                { color: "green", badge: "⚡" },
                { color: "gray", badge: "⚡" },
              ]}
              text={t("legend.abnormal")}
            />
            <LegendItem icons={[{ color: "red", badge: null }]} text={t("legend.failure")} />
          </div>
        </div>
      )}
    </div>
  )
}

function LegendItem({
  icons,
  text,
}: {
  icons: { color: MarkerColor; badge: MarkerBadge }[]
  text: string
}) {
  return (
    <div className="flex items-center gap-2 py-0.5 text-[11px] text-muted-foreground">
      <div className="flex items-center gap-1 min-w-[46px] shrink-0">
        {icons.map((icon, idx) => (
          <div key={idx} className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getLeafletIconUrl(icon.color, icon.badge)}
              className="w-5 h-5 drop-shadow-xs"
              alt=""
            />
            {idx < icons.length - 1 && <span className="text-muted-foreground/50 mx-0.5">|</span>}
          </div>
        ))}
      </div>
      <span className="truncate">{text}</span>
    </div>
  )
}
