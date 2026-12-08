"use client"
import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import dynamic from "next/dynamic"
import FilterSidebar from "./filter-sidebar"
import { getDataLatLongSearchAction, LatLongData } from "@/app/actions/map-actions"
import { Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"

const EMPTY_GROUPS: { groupCode: string; groupName: string }[] = []
const EMPTY_DEVICES: LatLongData[] = []

interface MapGlobalClientProps {
  defaultLat?: string
  defaultLng?: string
  defaultZoom?: string
  iconScale?: string
  mapMode?: "online" | "offline"
  mapOfflineUrl?: string
  googleMapsApiKey?: string
  initialGroups?: { groupCode: string; groupName: string }[]
  initialDevices?: LatLongData[]
}

// Dynamic import for MapContainer to avoid SSR issues with Leaflet
const MapContainerComponent = dynamic(() => import("./map-container"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-muted/20">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  ),
})

export default function MapGlobalClient({
  googleMapsApiKey,
  defaultLat,
  defaultLng,
  defaultZoom,
  iconScale,
  mapMode,
  mapOfflineUrl,
  initialGroups = EMPTY_GROUPS,
  initialDevices = EMPTY_DEVICES,
}: MapGlobalClientProps) {
  const t = useTranslations("MapGlobal")
  const [searchType, setSearchType] = useState<"group" | "imsi" | "street_light_name">("group")
  const [searchValue, setSearchValue] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("all")

  // Derive IMSI and Name options directly from SSR initialDevices (same logic as server helpers)
  const groupOptions = initialGroups
  const imsiOptions = useMemo(() => {
    const imsis = initialDevices
      .map((d) => d.imsi?.trim())
      .filter((imsi): imsi is string => Boolean(imsi))
    return Array.from(new Set(imsis))
  }, [initialDevices])
  const nameOptions = useMemo(() => {
    const names = initialDevices
      .map((d) => (d.street_light_name || d.name_pole || "").trim())
      .filter((name): name is string => Boolean(name))
    return Array.from(new Set(names))
  }, [initialDevices])

  // Map Data
  const [devices, setDevices] = useState<LatLongData[]>(initialDevices)
  const [isLoading, setIsLoading] = useState(false)
  const searchSeqRef = useRef(0)

  useEffect(() => {
    setDevices(initialDevices)
    setSearchType("group")
    setSearchValue("ALL")
  }, [initialDevices])

  const executeSearch = useCallback(
    async (nextType: "group" | "imsi" | "street_light_name", nextValue: string) => {
      const seq = ++searchSeqRef.current
      setIsLoading(true)
      try {
        let searchValues = [nextValue]
        let skipGroupLookup = false
        if (nextType === "group" && nextValue !== "ALL") {
          const matched = groupOptions.find(
            (g) => g.groupName === nextValue || g.groupCode === nextValue
          )
          if (matched) {
            searchValues = Array.from(
              new Set([matched.groupCode, matched.groupName].filter(Boolean))
            )
            skipGroupLookup = true
          }
        }
        const result = await getDataLatLongSearchAction(nextType, searchValues, "all", "rtu", {
          skipGroupLookup,
        })
        if (searchSeqRef.current !== seq) return
        setDevices(result)
      } catch (error) {
        if (searchSeqRef.current !== seq) return
        console.error("Search failed", error)
      } finally {
        if (searchSeqRef.current === seq) {
          setIsLoading(false)
        }
      }
    },
    [groupOptions]
  )

  const handleSearchTypeChange = useCallback(
    (nextType: "group" | "imsi" | "street_light_name") => {
      setSearchType(nextType)
      if (searchValue !== "ALL") {
        setSearchValue("ALL")
        executeSearch(nextType, "ALL")
      }
    },
    [searchValue, executeSearch]
  )

  const handleSearchValueChange = useCallback(
    (nextValue: string) => {
      if (nextValue === searchValue) return
      setSearchValue(nextValue)
      executeSearch(searchType, nextValue)
    },
    [searchType, searchValue, executeSearch]
  )

  const handleDeviceSensorChange = useCallback((imsi: string, enabled: boolean) => {
    setDevices((prev) =>
      prev.map((d) =>
        d.imsi === imsi ? { ...d, using_sensor: enabled ? "true" : "false" } : d
      )
    )
  }, [])

  const filteredDevices = useMemo(() => {
    if (!statusFilter || statusFilter === "all") return devices
    if (statusFilter === "normal") {
      return devices.filter(
        (d) => d.status === "0" || d.status === "1" || d.status === "2" || d.status === "3"
      )
    }
    if (statusFilter === "4") {
      return devices.filter((d) => d.status === "4")
    }
    if (statusFilter === "5") {
      return devices.filter((d) => d.status === "5" || d.status === "6")
    }
    return devices.filter((d) => d.status === statusFilter)
  }, [devices, statusFilter])

  const currentOptions = () => {
    switch (searchType) {
      case "group":
        return groupOptions
      case "imsi":
        return imsiOptions
      case "street_light_name":
        return nameOptions
      default:
        return []
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-2.5 h-full min-h-0 overflow-hidden">
      {/* Header / Filter Bar */}
      <FilterSidebar
        searchType={searchType}
        setSearchType={handleSearchTypeChange}
        searchValue={searchValue}
        setSearchValue={handleSearchValueChange}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        dataOptions={currentOptions()}
        devices={devices}
      />

      {/* Map Area */}
      <div className="flex-1 relative isolate z-0 order-2 min-h-0 rounded-lg overflow-hidden border border-border shadow-xs">
        <MapContainerComponent
          mode={mapMode}
          offlineUrl={mapOfflineUrl}
          devices={filteredDevices}
          defaultLat={defaultLat}
          defaultLng={defaultLng}
          defaultZoom={defaultZoom}
          iconScale={iconScale}
          googleMapsApiKey={googleMapsApiKey}
          onDeviceSensorChange={handleDeviceSensorChange}
        />

        {/* Floating Loading Indicator */}
        {isLoading && (
          <div className="absolute inset-0 bg-background/50 backdrop-blur-xs z-[460] flex items-center justify-center">
            <div className="bg-card text-card-foreground border border-border p-3.5 rounded-lg shadow-lg flex items-center gap-2.5">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span className="text-sm font-medium">{t("loading")}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
