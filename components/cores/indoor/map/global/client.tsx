"use client"

import * as React from "react"
import { FloorPlanCanvas } from "./floor-plan-canvas"
import { GatewaySidebar } from "./gateway-sidebar"
import {
  FLOOR_CANVAS_HEIGHT,
  FLOOR_CANVAS_WIDTH,
  type CoverageZone,
  type FloorPlanGateway,
} from "./types"

interface IndoorFloorMapClientProps {
  initialGateways: FloorPlanGateway[]
}

export default function IndoorFloorMapClient({ initialGateways }: IndoorFloorMapClientProps) {
  const [gateways, setGateways] = React.useState<FloorPlanGateway[]>(initialGateways)
  const [selectedSN, setSelectedSN] = React.useState<string | null>(null)
  const [isDrawZoneMode, setIsDrawZoneMode] = React.useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(true)

  React.useEffect(() => {
    setGateways(initialGateways)
    setSelectedSN(null)
    setIsDrawZoneMode(false)
  }, [initialGateways])

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedSN(null)
        setIsDrawZoneMode(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  const handleSelectGateway = React.useCallback((sn: string | null, enableDraw = false) => {
    setSelectedSN(sn)
    setIsDrawZoneMode(Boolean(sn && enableDraw))
  }, [])

  const handleToggleDrawMode = React.useCallback(() => {
    setIsDrawZoneMode((prev) => !prev)
  }, [])

  const handleMoveGateway = React.useCallback((sn: string, x: number, y: number) => {
    setGateways((prev) => prev.map((gw) => (gw.SN === sn ? { ...gw, x, y } : gw)))
  }, [])

  const handlePlaceGateway = React.useCallback((sn: string, x?: number, y?: number) => {
    setGateways((prev) => {
      const placedCount = prev.filter((item) => item.placed).length
      const defaultX = Math.round(FLOOR_CANVAS_WIDTH * 0.25 + ((placedCount * 95) % 520))
      const defaultY = Math.round(FLOOR_CANVAS_HEIGHT * 0.3 + ((placedCount * 65) % 280))
      return prev.map((gw) =>
        gw.SN === sn
          ? {
              ...gw,
              placed: true,
              x: x ?? defaultX,
              y: y ?? defaultY,
            }
          : gw
      )
    })
    setSelectedSN(sn)
    setIsDrawZoneMode(true)
  }, [])

  const handleRemoveGateway = React.useCallback((sn: string) => {
    setGateways((prev) =>
      prev.map((gw) => (gw.SN === sn ? { ...gw, placed: false, zone: null } : gw))
    )
    setSelectedSN((curr) => {
      if (curr === sn) {
        setIsDrawZoneMode(false)
        return null
      }
      return curr
    })
  }, [])

  const handleRemoveAll = React.useCallback(() => {
    setGateways((prev) => prev.map((gw) => ({ ...gw, placed: false, zone: null })))
    setSelectedSN(null)
    setIsDrawZoneMode(false)
  }, [])

  const handleUpdateZone = React.useCallback((sn: string, zone: CoverageZone | null) => {
    setGateways((prev) => prev.map((gw) => (gw.SN === sn ? { ...gw, zone } : gw)))
  }, [])

  const handleToggleSidebar = React.useCallback(() => {
    setIsSidebarOpen((prev) => !prev)
  }, [])

  const handleCloseSidebar = React.useCallback(() => {
    setIsSidebarOpen(false)
  }, [])

  return (
    <div className="flex flex-1 flex-col lg:flex-row gap-3 h-full min-h-0 overflow-hidden">
      <FloorPlanCanvas
        gateways={gateways}
        selectedSN={selectedSN}
        isDrawZoneMode={isDrawZoneMode}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={handleToggleSidebar}
        onSelectGateway={handleSelectGateway}
        onToggleDrawMode={handleToggleDrawMode}
        onMoveGateway={handleMoveGateway}
        onPlaceGateway={handlePlaceGateway}
        onUpdateZone={handleUpdateZone}
      />

      {isSidebarOpen && (
        <GatewaySidebar
          gateways={gateways}
          selectedSN={selectedSN}
          isDrawZoneMode={isDrawZoneMode}
          onClosePanel={handleCloseSidebar}
          onSelectGateway={handleSelectGateway}
          onPlaceGateway={handlePlaceGateway}
          onRemoveGateway={handleRemoveGateway}
          onRemoveAll={handleRemoveAll}
        />
      )}
    </div>
  )
}
