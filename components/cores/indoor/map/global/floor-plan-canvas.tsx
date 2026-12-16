"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  Check,
  Eraser,
  Lightbulb,
  MapPin,
  Maximize2,
  Minimize2,
  Move,
  PanelRightClose,
  PanelRightOpen,
  Pentagon,
  Radio,
  RotateCcw,
  Router,
  Undo2,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import {
  FLOOR_CANVAS_HEIGHT,
  FLOOR_CANVAS_WIDTH,
  formatSvgPoints,
  getGatewayAccent,
  getPolygonLabelAnchor,
  type CoverageZone,
  type FloorPlanGateway,
  type PolygonPoint,
} from "./types"

const ZOOM_STEPS = [60, 75, 85, 100, 125, 150, 175, 200, 250] as const
const DEFAULT_ZOOM_INDEX = 2

const MAX_PAN_X = FLOOR_CANVAS_WIDTH * 0.6
const MAX_PAN_Y = FLOOR_CANVAS_HEIGHT * 0.6

const PIN_MIN_X = 48
const PIN_MAX_X = FLOOR_CANVAS_WIDTH - 48
const PIN_MIN_Y = 48
const PIN_MAX_Y = FLOOR_CANVAS_HEIGHT - 48
const ZONE_MIN_X = 28
const ZONE_MAX_X = FLOOR_CANVAS_WIDTH - 28
const ZONE_MIN_Y = 28
const ZONE_MAX_Y = FLOOR_CANVAS_HEIGHT - 28
const DRAG_THRESHOLD_PX = 5
const CLOSE_SNAP_RADIUS = 16
const MIN_VERTEX_DISTANCE = 4
const TOOLTIP_WIDTH = 276
const TOOLTIP_HEIGHT = 216

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value))

const deduplicatePolygonPoints = (points: PolygonPoint[]): PolygonPoint[] => {
  const result: PolygonPoint[] = []
  for (const pt of points) {
    const prev = result[result.length - 1]
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= MIN_VERTEX_DISTANCE) {
      result.push(pt)
    }
  }
  if (result.length > 2) {
    const first = result[0]
    const last = result[result.length - 1]
    if (Math.hypot(last.x - first.x, last.y - first.y) < MIN_VERTEX_DISTANCE) {
      result.pop()
    }
  }
  return result
}

const formatLastSeen = (value: string | null | undefined, locale: string): string => {
  if (!value) return "-"
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString(locale === "th" ? "th-TH" : "en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

interface FloorPlanCanvasProps {
  gateways: FloorPlanGateway[]
  selectedSN: string | null
  isDrawZoneMode: boolean
  isSidebarOpen: boolean
  onToggleSidebar: () => void
  onSelectGateway: (sn: string | null, enableDraw?: boolean) => void
  onToggleDrawMode: () => void
  onMoveGateway: (sn: string, x: number, y: number) => void
  onPlaceGateway: (sn: string, x: number, y: number) => void
  onUpdateZone: (sn: string, zone: CoverageZone | null) => void
}

interface DragState {
  sn: string
  startClientX: number
  startClientY: number
  offsetX: number
  offsetY: number
  moved: boolean
}

interface VertexDragState {
  sn: string
  vertexIndex: number
  points: PolygonPoint[]
}

interface PanState {
  startClientX: number
  startClientY: number
  startPanX: number
  startPanY: number
  scaleX: number
  scaleY: number
}

export const FloorPlanCanvas = ({
  gateways,
  selectedSN,
  isDrawZoneMode,
  isSidebarOpen,
  onToggleSidebar,
  onSelectGateway,
  onToggleDrawMode,
  onMoveGateway,
  onPlaceGateway,
  onUpdateZone,
}: FloorPlanCanvasProps) => {
  const t = useTranslations("IndoorFloorMap")
  const locale = useLocale()

  const viewportRef = React.useRef<HTMLDivElement>(null)
  const svgRef = React.useRef<SVGSVGElement>(null)
  const dragStateRef = React.useRef<DragState | null>(null)
  const vertexDragRef = React.useRef<VertexDragState | null>(null)
  const panStateRef = React.useRef<PanState | null>(null)
  const draftPointsRef = React.useRef<PolygonPoint[]>([])

  const [zoomIndex, setZoomIndex] = React.useState<number>(DEFAULT_ZOOM_INDEX)
  const [panOffset, setPanOffset] = React.useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = React.useState(false)
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [hoveredSN, setHoveredSN] = React.useState<string | null>(null)
  const [draggingSN, setDraggingSN] = React.useState<string | null>(null)
  const [isDraggingVertex, setIsDraggingVertex] = React.useState(false)
  const [draftPoints, setDraftPoints] = React.useState<PolygonPoint[]>([])
  const [cursorPoint, setCursorPoint] = React.useState<PolygonPoint | null>(null)
  const [isDragOverCanvas, setIsDragOverCanvas] = React.useState(false)

  const zoomPercent = ZOOM_STEPS[zoomIndex] ?? 100

  const placedGateways = React.useMemo(() => gateways.filter((gw) => gw.placed), [gateways])
  const unplacedCount = gateways.length - placedGateways.length

  const selectedGateway = React.useMemo(
    () => placedGateways.find((gw) => gw.SN === selectedSN) ?? null,
    [placedGateways, selectedSN]
  )

  const hoveredGateway = React.useMemo(() => {
    if (!hoveredSN || draggingSN || isDraggingVertex || draftPoints.length > 0 || isPanning) {
      return null
    }
    return placedGateways.find((gw) => gw.SN === hoveredSN) ?? null
  }, [placedGateways, hoveredSN, draggingSN, isDraggingVertex, draftPoints.length, isPanning])

  const clearDraft = React.useCallback(() => {
    draftPointsRef.current = []
    setDraftPoints([])
    setCursorPoint(null)
  }, [])

  const commitDraftPolygon = React.useCallback(
    (sn: string) => {
      const cleaned = deduplicatePolygonPoints(draftPointsRef.current)
      if (cleaned.length < 3) return
      clearDraft()
      onUpdateZone(sn, { points: cleaned })
    },
    [clearDraft, onUpdateZone]
  )

  const handleUndoPoint = React.useCallback(() => {
    if (draftPointsRef.current.length === 0) return
    const next = draftPointsRef.current.slice(0, -1)
    draftPointsRef.current = next
    setDraftPoints(next)
    if (next.length === 0) {
      setCursorPoint(null)
    }
  }, [])

  // Reset active draft polygon when switching gateway or exiting draw mode
  React.useEffect(() => {
    clearDraft()
  }, [selectedSN, isDrawZoneMode, clearDraft])

  // Keyboard controls: Escape cancels draft or selection, Enter closes polygon, Backspace/Ctrl+Z undoes last point
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }
      if (e.key === "Escape") {
        if (draftPointsRef.current.length > 0) {
          clearDraft()
        } else if (selectedSN) {
          onSelectGateway(null, false)
        }
        return
      }
      if (!selectedGateway || !isDrawZoneMode) return
      if (e.key === "Enter" && draftPointsRef.current.length >= 3) {
        e.preventDefault()
        commitDraftPolygon(selectedGateway.SN)
      } else if (
        (e.key === "Backspace" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) &&
        draftPointsRef.current.length > 0
      ) {
        e.preventDefault()
        handleUndoPoint()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    selectedSN,
    selectedGateway,
    isDrawZoneMode,
    clearDraft,
    commitDraftPolygon,
    handleUndoPoint,
    onSelectGateway,
  ])

  React.useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange)
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange)
    }
  }, [])

  React.useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.deltaY < 0) {
        setZoomIndex((idx) => Math.min(ZOOM_STEPS.length - 1, idx + 1))
      } else if (e.deltaY > 0) {
        setZoomIndex((idx) => Math.max(0, idx - 1))
      }
    }
    svg.addEventListener("wheel", handleWheel, { passive: false })
    return () => {
      svg.removeEventListener("wheel", handleWheel)
    }
  }, [])

  const getSvgPoint = React.useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return null
    const ctm = svg.getScreenCTM()
    if (!ctm) return null
    const point = svg.createSVGPoint()
    point.x = clientX
    point.y = clientY
    const svgPoint = point.matrixTransform(ctm.inverse())
    return {
      x: clamp(svgPoint.x, 0, FLOOR_CANVAS_WIDTH),
      y: clamp(svgPoint.y, 0, FLOOR_CANVAS_HEIGHT),
    }
  }, [])

  const computedViewBox = React.useMemo(() => {
    const scale = zoomPercent / 100
    const vbWidth = FLOOR_CANVAS_WIDTH / scale
    const vbHeight = FLOOR_CANVAS_HEIGHT / scale
    const vbX = (FLOOR_CANVAS_WIDTH - vbWidth) / 2 + panOffset.x
    const vbY = (FLOOR_CANVAS_HEIGHT - vbHeight) / 2 + panOffset.y
    return `${vbX} ${vbY} ${vbWidth} ${vbHeight}`
  }, [zoomPercent, panOffset])

  const handleResetView = React.useCallback(() => {
    setZoomIndex(DEFAULT_ZOOM_INDEX)
    setPanOffset({ x: 0, y: 0 })
  }, [])

  const handleToggleFullscreen = React.useCallback(async () => {
    const container = viewportRef.current
    if (!container) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await container.requestFullscreen()
      }
    } catch {
      // Ignore fullscreen rejection by browser policy
    }
  }, [])

  const handlePinPointerDown = React.useCallback(
    (e: React.PointerEvent<SVGGElement>, gateway: FloorPlanGateway) => {
      e.stopPropagation()
      const pt = getSvgPoint(e.clientX, e.clientY)
      if (!pt) return
      dragStateRef.current = {
        sn: gateway.SN,
        startClientX: e.clientX,
        startClientY: e.clientY,
        offsetX: gateway.x - pt.x,
        offsetY: gateway.y - pt.y,
        moved: false,
      }
      svgRef.current?.setPointerCapture(e.pointerId)
    },
    [getSvgPoint]
  )

  const handleVertexPointerDown = React.useCallback(
    (e: React.PointerEvent<SVGCircleElement>, gateway: FloorPlanGateway, vertexIndex: number) => {
      if (e.button !== 0 || !gateway.zone) return
      e.stopPropagation()
      setHoveredSN(null)
      setIsDraggingVertex(true)
      vertexDragRef.current = {
        sn: gateway.SN,
        vertexIndex,
        points: gateway.zone.points.map((p) => ({ ...p })),
      }
      svgRef.current?.setPointerCapture(e.pointerId)
    },
    []
  )

  const handleSvgPointerDown = React.useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const shouldDrawPolygon = Boolean(selectedGateway && isDrawZoneMode && e.button === 0)
      if (shouldDrawPolygon && selectedGateway) {
        const rawPt = getSvgPoint(e.clientX, e.clientY)
        if (!rawPt) return
        const pt: PolygonPoint = {
          x: Math.round(clamp(rawPt.x, ZONE_MIN_X, ZONE_MAX_X)),
          y: Math.round(clamp(rawPt.y, ZONE_MIN_Y, ZONE_MAX_Y)),
        }
        setHoveredSN(null)

        const current = draftPointsRef.current
        // Close polygon on double-click when at least 3 vertices exist
        if (e.detail >= 2 && current.length >= 3) {
          commitDraftPolygon(selectedGateway.SN)
          return
        }

        // Snap & close when clicking near the starting vertex with at least 3 points
        if (current.length >= 3) {
          const first = current[0]
          if (Math.hypot(pt.x - first.x, pt.y - first.y) <= CLOSE_SNAP_RADIUS) {
            commitDraftPolygon(selectedGateway.SN)
            return
          }
        }

        // Ignore near-duplicate consecutive clicks
        const last = current[current.length - 1]
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < MIN_VERTEX_DISTANCE) {
          return
        }

        const next = [...current, pt]
        draftPointsRef.current = next
        setDraftPoints(next)
        setCursorPoint(pt)
        return
      }

      if (e.button !== 0 && e.button !== 1) return
      const svg = svgRef.current
      if (!svg) return
      const ctm = svg.getScreenCTM()
      if (!ctm || ctm.a === 0 || ctm.d === 0) return

      setHoveredSN(null)
      setIsPanning(true)
      panStateRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: panOffset.x,
        startPanY: panOffset.y,
        scaleX: ctm.a,
        scaleY: ctm.d,
      }
      svg.setPointerCapture(e.pointerId)
    },
    [selectedGateway, isDrawZoneMode, getSvgPoint, commitDraftPolygon, panOffset.x, panOffset.y]
  )

  const handleSvgPointerMove = React.useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const drag = dragStateRef.current
      if (drag) {
        const dx = e.clientX - drag.startClientX
        const dy = e.clientY - drag.startClientY
        if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
          drag.moved = true
          setHoveredSN(null)
          setDraggingSN(drag.sn)
        }
        if (drag.moved) {
          const pt = getSvgPoint(e.clientX, e.clientY)
          if (!pt) return
          const nextX = clamp(pt.x + drag.offsetX, PIN_MIN_X, PIN_MAX_X)
          const nextY = clamp(pt.y + drag.offsetY, PIN_MIN_Y, PIN_MAX_Y)
          onMoveGateway(drag.sn, Math.round(nextX), Math.round(nextY))
        }
        return
      }

      const vertexDrag = vertexDragRef.current
      if (vertexDrag) {
        const pt = getSvgPoint(e.clientX, e.clientY)
        if (!pt) return
        const nextPoints = vertexDrag.points.map((p, idx) =>
          idx === vertexDrag.vertexIndex
            ? {
                x: Math.round(clamp(pt.x, ZONE_MIN_X, ZONE_MAX_X)),
                y: Math.round(clamp(pt.y, ZONE_MIN_Y, ZONE_MAX_Y)),
              }
            : p
        )
        vertexDrag.points = nextPoints
        onUpdateZone(vertexDrag.sn, { points: nextPoints })
        return
      }

      const pan = panStateRef.current
      if (pan) {
        const deltaSvgX = (e.clientX - pan.startClientX) / pan.scaleX
        const deltaSvgY = (e.clientY - pan.startClientY) / pan.scaleY
        setPanOffset({
          x: clamp(pan.startPanX - deltaSvgX, -MAX_PAN_X, MAX_PAN_X),
          y: clamp(pan.startPanY - deltaSvgY, -MAX_PAN_Y, MAX_PAN_Y),
        })
        return
      }

      if (selectedGateway && isDrawZoneMode && draftPointsRef.current.length > 0) {
        const pt = getSvgPoint(e.clientX, e.clientY)
        if (!pt) return
        setCursorPoint({
          x: Math.round(clamp(pt.x, ZONE_MIN_X, ZONE_MAX_X)),
          y: Math.round(clamp(pt.y, ZONE_MIN_Y, ZONE_MAX_Y)),
        })
      }
    },
    [getSvgPoint, onMoveGateway, onUpdateZone, selectedGateway, isDrawZoneMode]
  )

  const finishPointerInteraction = React.useCallback(
    (pointerId?: number) => {
      if (pointerId !== undefined && svgRef.current?.hasPointerCapture(pointerId)) {
        svgRef.current.releasePointerCapture(pointerId)
      }

      const drag = dragStateRef.current
      if (drag) {
        dragStateRef.current = null
        setDraggingSN(null)
        if (!drag.moved) {
          if (selectedSN === drag.sn && isDrawZoneMode) {
            onSelectGateway(null, false)
          } else {
            onSelectGateway(drag.sn, true)
          }
        }
        return
      }

      if (vertexDragRef.current) {
        vertexDragRef.current = null
        setIsDraggingVertex(false)
        return
      }

      if (panStateRef.current) {
        panStateRef.current = null
        setIsPanning(false)
      }
    },
    [selectedSN, isDrawZoneMode, onSelectGateway]
  )

  const handleDropOnCanvas = React.useCallback(
    (e: React.DragEvent<SVGSVGElement>) => {
      e.preventDefault()
      setIsDragOverCanvas(false)
      const sn = e.dataTransfer.getData("text/plain")
      if (!sn) return
      const pt = getSvgPoint(e.clientX, e.clientY)
      if (!pt) return
      onPlaceGateway(
        sn,
        Math.round(clamp(pt.x, PIN_MIN_X, PIN_MAX_X)),
        Math.round(clamp(pt.y, PIN_MIN_Y, PIN_MAX_Y))
      )
    },
    [getSvgPoint, onPlaceGateway]
  )

  const tooltipPos = React.useMemo(() => {
    if (!hoveredGateway) return null
    const placeLeft = hoveredGateway.x > FLOOR_CANVAS_WIDTH - TOOLTIP_WIDTH - 48
    const placeBelow = hoveredGateway.y < TOOLTIP_HEIGHT + 36
    const rawX = placeLeft ? hoveredGateway.x - TOOLTIP_WIDTH - 28 : hoveredGateway.x + 28
    const rawY = placeBelow ? hoveredGateway.y + 24 : hoveredGateway.y - TOOLTIP_HEIGHT - 16
    return {
      x: clamp(rawX, 16, FLOOR_CANVAS_WIDTH - TOOLTIP_WIDTH - 16),
      y: clamp(rawY, 16, FLOOR_CANVAS_HEIGHT - TOOLTIP_HEIGHT - 16),
    }
  }, [hoveredGateway])

  return (
    <div
      ref={viewportRef}
      className={cn(
        "relative flex-1 min-h-0 rounded-xl border border-border bg-muted/70 overflow-hidden shadow-xs flex flex-col select-none",
        isDragOverCanvas && "ring-2 ring-primary/60"
      )}
    >
      {/* Top-left Floor Info Pill */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2.5 rounded-xl bg-foreground/90 text-background px-3.5 py-2 shadow-lg backdrop-blur-md max-w-[calc(100%-15rem)]">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-semibold truncate">{t("planTitle")}</span>
            <Badge
              variant="secondary"
              className="h-5 px-1.5 font-mono text-[10px] bg-background/15 text-background border-0 shrink-0"
            >
              {t("planCode")}
            </Badge>
          </div>
          <p className="text-[11px] text-background/75 truncate">
            {t("summaryCount", { placed: placedGateways.length, unplaced: unplacedCount })} •{" "}
            {t("planArea")}
          </p>
        </div>
      </div>

      {/* Top-right Zoom & View Controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-0.5 rounded-xl bg-foreground/90 text-background p-1 shadow-lg backdrop-blur-md">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setZoomIndex((idx) => Math.max(0, idx - 1))}
          disabled={zoomIndex <= 0}
          aria-label={t("zoomOut")}
          title={t("zoomOut")}
          className="h-7 w-7 cursor-pointer text-background hover:bg-background/15 hover:text-background"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <span className="px-1.5 text-xs font-mono font-medium min-w-[42px] text-center">
          {zoomPercent}%
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setZoomIndex((idx) => Math.min(ZOOM_STEPS.length - 1, idx + 1))}
          disabled={zoomIndex >= ZOOM_STEPS.length - 1}
          aria-label={t("zoomIn")}
          title={t("zoomIn")}
          className="h-7 w-7 cursor-pointer text-background hover:bg-background/15 hover:text-background"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        <div className="mx-0.5 h-4 w-px bg-background/20" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleResetView}
          aria-label={t("resetView")}
          title={t("resetView")}
          className="h-7 w-7 cursor-pointer text-background hover:bg-background/15 hover:text-background"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void handleToggleFullscreen()}
          aria-label={isFullscreen ? t("exitFullscreen") : t("fullscreen")}
          title={isFullscreen ? t("exitFullscreen") : t("fullscreen")}
          className="h-7 w-7 cursor-pointer text-background hover:bg-background/15 hover:text-background"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </Button>
        <div className="mx-0.5 h-4 w-px bg-background/20" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label={isSidebarOpen ? t("hidePanel") : t("showPanel")}
          title={isSidebarOpen ? t("hidePanel") : t("showPanel")}
          className="h-7 w-7 cursor-pointer text-background hover:bg-background/15 hover:text-background"
        >
          {isSidebarOpen ? (
            <PanelRightClose className="h-3.5 w-3.5" />
          ) : (
            <PanelRightOpen className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>

      {/* 2D Floor Plan Canvas (No Scrollbars) */}
      <div className="flex-1 min-h-0 overflow-hidden px-5 pt-14 pb-12">
        <div className="relative w-full h-full">
          <svg
            ref={svgRef}
            viewBox={computedViewBox}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={(e) => finishPointerInteraction(e.pointerId)}
            onPointerCancel={(e) => finishPointerInteraction(e.pointerId)}
            onDragOver={(e) => {
              e.preventDefault()
              if (!isDragOverCanvas) setIsDragOverCanvas(true)
            }}
            onDragLeave={() => setIsDragOverCanvas(false)}
            onDrop={handleDropOnCanvas}
            className={cn(
              "absolute inset-0 w-full h-full drop-shadow-lg touch-none",
              selectedGateway && isDrawZoneMode
                ? "cursor-crosshair"
                : isPanning
                  ? "cursor-grabbing"
                  : "cursor-grab"
            )}
          >
          {/* Floor Plan Paper Surface */}
          <rect
            x={4}
            y={4}
            width={FLOOR_CANVAS_WIDTH - 8}
            height={FLOOR_CANVAS_HEIGHT - 8}
            rx={18}
            className="fill-card stroke-foreground/80"
            strokeWidth={3}
          />

          {/* Inner Architectural Floor Plan Walls */}
          <rect
            x={28}
            y={28}
            width={944}
            height={594}
            rx={16}
            className="fill-card stroke-foreground/75"
            strokeWidth={3}
          />

            {/* Subtle Blueprint Grid */}
            <g className="stroke-border/40" strokeWidth={1}>
              {[150, 250, 350, 450, 550, 650, 750, 850].map((gx) => (
                <line key={`gx-${gx}`} x1={gx} y1={32} x2={gx} y2={618} strokeDasharray="4 6" />
              ))}
              {[130, 230, 330, 430, 530].map((gy) => (
                <line key={`gy-${gy}`} x1={32} y1={gy} x2={968} y2={gy} strokeDasharray="4 6" />
              ))}
            </g>

            {/* Reception Desk Curved Area */}
            <path
              d="M 360 120 Q 500 175 640 120 L 656 156 Q 500 220 344 156 Z"
              className="fill-muted/70 stroke-foreground/45"
              strokeWidth={2}
            />
            <text
              x={500}
              y={156}
              textAnchor="middle"
              className="fill-muted-foreground text-[13px] font-semibold tracking-wider pointer-events-none"
            >
              {t("rooms.reception")}
            </text>

            {/* Visitor Lounge A */}
            <g>
              <rect
                x={105}
                y={235}
                width={220}
                height={265}
                rx={12}
                className="fill-muted/35 stroke-border"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
              <text
                x={215}
                y={262}
                textAnchor="middle"
                className="fill-muted-foreground text-[12px] font-semibold tracking-wider pointer-events-none"
              >
                {t("rooms.loungeA")}
              </text>
              <rect
                x={135}
                y={290}
                width={160}
                height={62}
                rx={8}
                className="fill-muted/60 stroke-border/80"
                strokeWidth={1.5}
              />
              <rect
                x={135}
                y={395}
                width={160}
                height={62}
                rx={8}
                className="fill-muted/60 stroke-border/80"
                strokeWidth={1.5}
              />
            </g>

            {/* Visitor Lounge B */}
            <g>
              <rect
                x={675}
                y={235}
                width={220}
                height={265}
                rx={12}
                className="fill-muted/35 stroke-border"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
              <text
                x={785}
                y={262}
                textAnchor="middle"
                className="fill-muted-foreground text-[12px] font-semibold tracking-wider pointer-events-none"
              >
                {t("rooms.loungeB")}
              </text>
              <rect
                x={705}
                y={290}
                width={160}
                height={62}
                rx={8}
                className="fill-muted/60 stroke-border/80"
                strokeWidth={1.5}
              />
              <rect
                x={705}
                y={395}
                width={160}
                height={62}
                rx={8}
                className="fill-muted/60 stroke-border/80"
                strokeWidth={1.5}
              />
            </g>

            {/* Feature Center Area */}
            <g>
              <circle
                cx={500}
                cy={375}
                r={68}
                className="fill-amber-500/10 stroke-amber-500/60"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
              <text
                x={500}
                y={380}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] font-semibold tracking-wider pointer-events-none"
              >
                {t("rooms.feature")}
              </text>
            </g>

            {/* Main Entrance Semi-Circle */}
            <g>
              <circle
                cx={500}
                cy={585}
                r={62}
                className="fill-sky-500/10 stroke-sky-500/60"
                strokeWidth={2}
              />
              <text
                x={500}
                y={604}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] font-semibold tracking-wider pointer-events-none"
              >
                {t("rooms.entrance")}
              </text>
            </g>

            {/* Layer 1: Saved Polygon Coverage Zones for Placed Gateways */}
            {placedGateways.map((gw) => {
              if (!gw.zone || gw.zone.points.length < 3) return null
              const accent = getGatewayAccent(gw.accentIndex)
              const isSelected = gw.SN === selectedSN
              const isHovered = gw.SN === hoveredSN
              const labelAnchor = getPolygonLabelAnchor(gw.zone.points)
              const pillWidth = Math.max(gw.SN.length * 7.2 + 16, 86)
              const showEditableVertices = isSelected && draftPoints.length === 0

              return (
                <g key={`zone-${gw.SN}`}>
                  <polygon
                    points={formatSvgPoints(gw.zone.points)}
                    className={cn(
                      "pointer-events-none transition-opacity",
                      accent.zoneStroke,
                      isSelected || isHovered ? accent.zoneFillSelected : accent.zoneFill
                    )}
                    strokeWidth={isSelected ? 2.5 : 1.75}
                    strokeLinejoin="round"
                    strokeDasharray={isSelected ? undefined : "7 4"}
                  />
                  {/* Zone label pill */}
                  <g className="pointer-events-none">
                    <rect
                      x={labelAnchor.x - pillWidth / 2}
                      y={labelAnchor.y - 11}
                      width={pillWidth}
                      height={22}
                      rx={6}
                      className="fill-foreground/85"
                    />
                    <text
                      x={labelAnchor.x}
                      y={labelAnchor.y + 4}
                      textAnchor="middle"
                      className="fill-background font-mono text-[10px] font-medium"
                    >
                      {gw.SN}
                    </text>
                  </g>
                  {showEditableVertices &&
                    gw.zone.points.map((pt, idx) => (
                      <circle
                        key={`zone-${gw.SN}-pt-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={5.5}
                        onPointerDown={(e) => handleVertexPointerDown(e, gw, idx)}
                        className={cn("fill-card cursor-move", accent.pinRing)}
                        strokeWidth={2.25}
                      />
                    ))}
                </g>
              )
            })}

            {/* Live Draft Polygon Coverage Zone Preview */}
            {selectedGateway && isDrawZoneMode && draftPoints.length > 0 && (() => {
              const accent = getGatewayAccent(selectedGateway.accentIndex)
              const previewPoints = cursorPoint ? [...draftPoints, cursorPoint] : draftPoints
              const firstPoint = draftPoints[0]
              const isSnapReady =
                draftPoints.length >= 3 &&
                Boolean(
                  cursorPoint &&
                    Math.hypot(cursorPoint.x - firstPoint.x, cursorPoint.y - firstPoint.y) <=
                      CLOSE_SNAP_RADIUS
                )

              return (
                <g className="pointer-events-none">
                  {previewPoints.length >= 3 && (
                    <polygon
                      points={formatSvgPoints(previewPoints)}
                      className={accent.zoneFillSelected}
                    />
                  )}
                  <polyline
                    points={formatSvgPoints(previewPoints)}
                    fill="none"
                    className={accent.zoneStroke}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeDasharray="6 4"
                  />
                  {draftPoints.map((pt, idx) => {
                    const isFirst = idx === 0
                    return (
                      <g key={`draft-pt-${idx}`}>
                        {isFirst && isSnapReady && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={12}
                            className={cn(accent.pinGlow, accent.pinRing)}
                            strokeWidth={1.5}
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isFirst && isSnapReady ? 7 : isFirst ? 6 : 4.5}
                          className={cn(
                            isFirst && isSnapReady ? accent.pinBg : "fill-card",
                            accent.pinRing
                          )}
                          strokeWidth={2.25}
                        />
                      </g>
                    )
                  })}
                </g>
              )
            })()}

            {/* Layer 2: Draggable Gateway Pins */}
            {placedGateways.map((gw) => {
              const accent = getGatewayAccent(gw.accentIndex)
              const isSelected = gw.SN === selectedSN
              const isDragging = gw.SN === draggingSN
              const statusDotClass =
                gw.status === "online"
                  ? "fill-emerald-500"
                  : gw.status === "offline"
                    ? "fill-destructive"
                    : "fill-muted-foreground"

              return (
                <g
                  key={gw.SN}
                  transform={`translate(${gw.x}, ${gw.y})`}
                  onPointerDown={(e) => handlePinPointerDown(e, gw)}
                  onPointerEnter={() => {
                    if (!draggingSN && !isDraggingVertex && draftPoints.length === 0) {
                      setHoveredSN(gw.SN)
                    }
                  }}
                  onPointerLeave={() => {
                    setHoveredSN((cur) => (cur === gw.SN ? null : cur))
                  }}
                  className={cn(isDragging ? "cursor-grabbing" : "cursor-grab")}
                >
                  {/* Soft glow halo */}
                  <circle
                    cx={0}
                    cy={0}
                    r={isSelected ? 34 : 28}
                    className={accent.pinGlow}
                  />
                  {/* Selected focus ring */}
                  {isSelected && (
                    <circle
                      cx={0}
                      cy={0}
                      r={28}
                      className={cn("fill-none", accent.pinRing)}
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                    />
                  )}
                  {/* Rounded pin body */}
                  <rect
                    x={-20}
                    y={-20}
                    width={40}
                    height={40}
                    rx={12}
                    className={cn(accent.pinBg, "stroke-card")}
                    strokeWidth={2.5}
                  />
                  {/* Router icon inside pin */}
                  <foreignObject
                    x={-12}
                    y={-12}
                    width={24}
                    height={24}
                    className="pointer-events-none"
                  >
                    <div className="flex h-full w-full items-center justify-center text-primary-foreground">
                      <Router className="h-4.5 w-4.5" />
                    </div>
                  </foreignObject>
                  {/* Connected devices pill on top-right */}
                  <rect
                    x={4}
                    y={-28}
                    width={28}
                    height={16}
                    rx={8}
                    className="fill-foreground stroke-card"
                    strokeWidth={1.5}
                  />
                  <text
                    x={18}
                    y={-17}
                    textAnchor="middle"
                    className="fill-background font-mono text-[9px] font-bold pointer-events-none"
                  >
                    {gw.total_devices}
                  </text>
                  {/* Status dot on bottom-right */}
                  <circle
                    cx={16}
                    cy={16}
                    r={6}
                    className={cn(statusDotClass, "stroke-card")}
                    strokeWidth={2}
                  />
                </g>
              )
            })}

            {/* Layer 3: Hover Detail Card */}
            {hoveredGateway && tooltipPos && (
              <foreignObject
                x={tooltipPos.x}
                y={tooltipPos.y}
                width={TOOLTIP_WIDTH}
                height={TOOLTIP_HEIGHT}
                className="pointer-events-none overflow-visible"
              >
                <div className="w-full rounded-xl border border-border bg-popover/95 text-popover-foreground p-3 shadow-xl backdrop-blur-md space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {hoveredGateway.gateway_name}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground truncate">
                        {hoveredGateway.SN}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                        hoveredGateway.status === "online"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                          : hoveredGateway.status === "offline"
                            ? "bg-destructive/10 text-destructive border-destructive/20"
                            : "text-muted-foreground border-dashed"
                      )}
                    >
                      {hoveredGateway.status === "online" ? (
                        <Wifi className="h-2.5 w-2.5" />
                      ) : hoveredGateway.status === "offline" ? (
                        <WifiOff className="h-2.5 w-2.5" />
                      ) : null}
                      {t(`status.${hoveredGateway.status}`)}
                    </Badge>
                  </div>

                  <div className="space-y-1 text-[11px] border-t border-border/70 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground inline-flex items-center gap-1 shrink-0">
                        <MapPin className="h-3 w-3" />
                        {t("tooltip.location")}
                      </span>
                      <span className="font-medium text-foreground truncate">
                        {hoveredGateway.location}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">{t("tooltip.devices")}</span>
                      <span className="font-medium text-foreground">
                        {t("devicesCount", { count: hoveredGateway.total_devices })}
                      </span>
                    </div>
                    {(hoveredGateway.light_count !== undefined ||
                      hoveredGateway.sensor_count !== undefined) && (
                      <div className="flex items-center justify-end gap-2.5 text-[10px] text-muted-foreground">
                        {hoveredGateway.light_count !== undefined && (
                          <span className="inline-flex items-center gap-1">
                            <Lightbulb className="h-3 w-3 text-amber-500" />
                            {t("lightsCount", { count: hoveredGateway.light_count })}
                          </span>
                        )}
                        {hoveredGateway.sensor_count !== undefined && (
                          <span className="inline-flex items-center gap-1">
                            <Radio className="h-3 w-3 text-sky-500" />
                            {t("sensorsCount", { count: hoveredGateway.sensor_count })}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">
                        {t("tooltip.coverage")}
                      </span>
                      <span
                        className={cn(
                          "font-medium",
                          hoveredGateway.zone ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                        )}
                      >
                        {hoveredGateway.zone ? t("hasZone") : t("noZone")}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">
                        {t("tooltip.lastSeen")}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {formatLastSeen(hoveredGateway.last_seen, locale)}
                      </span>
                    </div>
                  </div>

                  <p className="text-[10px] text-primary font-medium border-t border-border/70 pt-1.5">
                    {t("tooltip.clickToDraw")}
                  </p>
                </div>
              </foreignObject>
            )}
          </svg>
        </div>
      </div>

      {/* Selected Gateway Coverage Zone Action Bar */}
      {selectedGateway && (
        <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card/95 text-card-foreground px-3 py-1.5 shadow-lg backdrop-blur-md max-w-[calc(100%-1.5rem)]">
          <div className="flex items-center gap-1.5 pr-1 max-w-[200px]">
            <Router className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="text-xs font-semibold truncate">{selectedGateway.gateway_name}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant={isDrawZoneMode ? "default" : "outline"}
            onClick={onToggleDrawMode}
            className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
          >
            <Pentagon className="h-3.5 w-3.5" />
            <span>{isDrawZoneMode ? t("drawingZone") : t("drawZone")}</span>
          </Button>
          {isDrawZoneMode && draftPoints.length > 0 && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUndoPoint}
                className="h-7 px-2 text-xs gap-1 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>{t("undoPoint")}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={draftPoints.length < 3}
                onClick={() => commitDraftPolygon(selectedGateway.SN)}
                className="h-7 px-2.5 text-xs gap-1 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{t("finishPolygon", { count: draftPoints.length })}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={clearDraft}
                className="h-7 px-2 text-xs cursor-pointer text-muted-foreground"
              >
                {t("cancelDraw")}
              </Button>
            </>
          )}
          {selectedGateway.zone && draftPoints.length === 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onUpdateZone(selectedGateway.SN, null)}
              className="h-7 px-2.5 text-xs gap-1 cursor-pointer text-destructive hover:text-destructive"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>{t("clearZone")}</span>
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => onSelectGateway(null, false)}
            aria-label={t("closeSelection")}
            title={t("closeSelection")}
            className="h-7 w-7 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Bottom-right Hint Pill */}
      <div className="hidden sm:flex absolute bottom-3 right-3 z-20 items-center gap-1.5 rounded-lg bg-foreground/90 text-background px-3 py-1.5 text-xs shadow-md backdrop-blur-md pointer-events-none">
        {selectedGateway && isDrawZoneMode ? (
          <>
            <Pentagon className="h-3.5 w-3.5 shrink-0" />
            <span>{t("drawHint")}</span>
          </>
        ) : (
          <>
            <Move className="h-3.5 w-3.5 shrink-0" />
            <span>{t("dragHint")}</span>
          </>
        )}
      </div>
    </div>
  )
}
