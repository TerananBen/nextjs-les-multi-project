"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  CheckCircle2,
  EyeOff,
  PanelRightClose,
  Plus,
  Router,
  Search,
  SquareDashed,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { getGatewayAccent, type FloorPlanGateway } from "./types"

interface GatewaySidebarProps {
  gateways: FloorPlanGateway[]
  selectedSN: string | null
  isDrawZoneMode: boolean
  onClosePanel: () => void
  onSelectGateway: (sn: string | null, enableDraw?: boolean) => void
  onPlaceGateway: (sn: string) => void
  onRemoveGateway: (sn: string) => void
  onRemoveAll: () => void
}

export const GatewaySidebar = ({
  gateways,
  selectedSN,
  isDrawZoneMode,
  onClosePanel,
  onSelectGateway,
  onPlaceGateway,
  onRemoveGateway,
  onRemoveAll,
}: GatewaySidebarProps) => {
  const t = useTranslations("IndoorFloorMap")
  const [searchQuery, setSearchQuery] = React.useState("")
  const [activeTab, setActiveTab] = React.useState<"placed" | "unplaced">("placed")

  const filteredGateways = React.useMemo(() => {
    const term = searchQuery.trim().toLowerCase()
    if (!term) return gateways
    return gateways.filter(
      (gw) =>
        gw.gateway_name.toLowerCase().includes(term) ||
        gw.SN.toLowerCase().includes(term) ||
        gw.location.toLowerCase().includes(term)
    )
  }, [gateways, searchQuery])

  const placedGateways = React.useMemo(
    () => filteredGateways.filter((gw) => gw.placed),
    [filteredGateways]
  )
  const unplacedGateways = React.useMemo(
    () => filteredGateways.filter((gw) => !gw.placed),
    [filteredGateways]
  )

  const totalPlaced = React.useMemo(() => gateways.filter((gw) => gw.placed).length, [gateways])
  const totalUnplaced = gateways.length - totalPlaced

  return (
    <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 rounded-xl border border-border bg-card text-card-foreground shadow-xs flex flex-col min-h-0 h-[40%] lg:h-full overflow-hidden">
      {/* Panel Header */}
      <div className="p-3 pb-2.5 space-y-2 border-b border-border/70 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Router className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{t("sidebarTitle")}</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("summaryCount", { placed: totalPlaced, unplaced: totalUnplaced })}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClosePanel}
            aria-label={t("hidePanel")}
            title={t("hidePanel")}
            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <PanelRightClose className="h-4 w-4" />
          </Button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-8 pl-8 pr-8 text-xs bg-background"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs: Placed vs Unplaced */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val === "unplaced" ? "unplaced" : "placed")}
        className="flex-1 flex flex-col min-h-0 gap-0"
      >
        <div className="px-3 pt-2.5 pb-2 shrink-0">
          <TabsList className="grid grid-cols-2 w-full h-8">
            <TabsTrigger value="placed" className="text-xs cursor-pointer">
              {t("tabPlaced", { count: placedGateways.length })}
            </TabsTrigger>
            <TabsTrigger value="unplaced" className="text-xs cursor-pointer">
              {t("tabUnplaced", { count: unplacedGateways.length })}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Placed Gateways */}
        <TabsContent value="placed" className="flex-1 min-h-0 flex flex-col mt-0">
          {totalPlaced > 0 && (
            <div className="flex items-center justify-between gap-2 px-3 pb-1.5 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t("placedSection", { count: placedGateways.length })}</span>
              </div>
              <button
                type="button"
                onClick={onRemoveAll}
                className="text-[11px] text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              >
                {t("removeAll")}
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-2">
            {placedGateways.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6 rounded-lg border border-dashed border-border">
                {searchQuery.trim() ? t("noResults") : t("emptyPlaced")}
              </p>
            ) : (
              placedGateways.map((gw) => {
                const accent = getGatewayAccent(gw.accentIndex)
                const isSelected = gw.SN === selectedSN
                const statusDotClass =
                  gw.status === "online"
                    ? "bg-emerald-500"
                    : gw.status === "offline"
                      ? "bg-destructive"
                      : "bg-muted-foreground"

                return (
                  <div
                    key={gw.SN}
                    onClick={() => onSelectGateway(gw.SN, true)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border p-2.5 transition-all cursor-pointer",
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border/80 bg-background hover:bg-muted/40"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-2xs",
                        accent.sidebarIconBg
                      )}
                    >
                      <Router className="h-4.5 w-4.5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {gw.gateway_name}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground truncate">
                        {gw.SN}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", statusDotClass)} />
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          {t("devicesCount", { count: gw.total_devices })}
                        </span>
                        {gw.zone && (
                          <Badge
                            variant="outline"
                            className="h-4 px-1.5 text-[10px] font-normal text-muted-foreground"
                          >
                            {t("hasZone")}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant={isSelected && isDrawZoneMode ? "default" : "outline"}
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectGateway(gw.SN, true)
                        }}
                        aria-label={t("drawZone")}
                        title={t("drawZone")}
                        className="h-7 w-7 rounded-full cursor-pointer"
                      >
                        <SquareDashed className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemoveGateway(gw.SN)
                        }}
                        aria-label={t("removeFromMap")}
                        title={t("removeFromMap")}
                        className="h-7 w-7 rounded-full text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </TabsContent>

        {/* Tab 2: Unplaced Gateways */}
        <TabsContent value="unplaced" className="flex-1 min-h-0 flex flex-col mt-0">
          <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-2">
            {unplacedGateways.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6 rounded-lg border border-dashed border-border">
                {searchQuery.trim() ? t("noResults") : t("emptyUnplaced")}
              </p>
            ) : (
              unplacedGateways.map((gw) => {
                const statusDotClass =
                  gw.status === "online"
                    ? "bg-emerald-500"
                    : gw.status === "offline"
                      ? "bg-destructive"
                      : "bg-muted-foreground"

                return (
                  <div
                    key={gw.SN}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", gw.SN)
                      e.dataTransfer.effectAllowed = "move"
                    }}
                    className="flex items-center gap-2.5 rounded-xl border border-dashed border-border bg-muted/20 hover:bg-muted/40 p-2.5 transition-colors cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Router className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground truncate">
                        {gw.gateway_name}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground truncate">
                        {gw.SN}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", statusDotClass)} />
                        <span className="text-[11px] text-muted-foreground">
                          {t("devicesCount", { count: gw.total_devices })}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => onPlaceGateway(gw.SN)}
                      aria-label={t("placeOnMap")}
                      title={t("placeOnMap")}
                      className="h-7 w-7 rounded-full shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )
              })
            )}
          </div>
        </TabsContent>
      </Tabs>
    </aside>
  )
}
