import { MOCK_INDOOR_GATEWAYS } from "@/components/cores/indoor/setting-control/street-light/mock-gateways"
import type { IndoorGatewayData } from "@/components/cores/indoor/setting-control/street-light/types"

export const FLOOR_CANVAS_WIDTH = 1000
export const FLOOR_CANVAS_HEIGHT = 650

export interface PolygonPoint {
  x: number
  y: number
}

export interface CoverageZone {
  points: PolygonPoint[]
}

export const formatSvgPoints = (points: PolygonPoint[]): string =>
  points.map((p) => `${p.x},${p.y}`).join(" ")

export const getPolygonLabelAnchor = (points: PolygonPoint[]): PolygonPoint => {
  if (points.length === 0) return { x: 0, y: 0 }
  let minX = points[0].x
  let maxX = points[0].x
  let minY = points[0].y
  let maxY = points[0].y
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return {
    x: Math.round((minX + maxX) / 2),
    y: Math.round(minY + Math.min(20, (maxY - minY) * 0.25)),
  }
}

export interface FloorPlanGateway extends IndoorGatewayData {
  placed: boolean
  x: number
  y: number
  zone: CoverageZone | null
  accentIndex: number
}

interface GatewayAccentPalette {
  pinBg: string
  pinGlow: string
  pinRing: string
  zoneFill: string
  zoneFillSelected: string
  zoneStroke: string
  badgeBg: string
  sidebarIconBg: string
}

export const GATEWAY_ACCENT_PALETTES: GatewayAccentPalette[] = [
  {
    pinBg: "fill-amber-500",
    pinGlow: "fill-amber-500/25",
    pinRing: "stroke-amber-500",
    zoneFill: "fill-amber-500/10",
    zoneFillSelected: "fill-amber-500/20",
    zoneStroke: "stroke-amber-500",
    badgeBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    sidebarIconBg: "bg-amber-500 text-primary-foreground",
  },
  {
    pinBg: "fill-blue-600",
    pinGlow: "fill-blue-500/25",
    pinRing: "stroke-blue-500",
    zoneFill: "fill-blue-500/10",
    zoneFillSelected: "fill-blue-500/20",
    zoneStroke: "stroke-blue-500",
    badgeBg: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
    sidebarIconBg: "bg-blue-600 text-primary-foreground",
  },
  {
    pinBg: "fill-violet-600",
    pinGlow: "fill-violet-500/25",
    pinRing: "stroke-violet-500",
    zoneFill: "fill-violet-500/10",
    zoneFillSelected: "fill-violet-500/20",
    zoneStroke: "stroke-violet-500",
    badgeBg: "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30",
    sidebarIconBg: "bg-violet-600 text-primary-foreground",
  },
  {
    pinBg: "fill-rose-600",
    pinGlow: "fill-rose-500/25",
    pinRing: "stroke-rose-500",
    zoneFill: "fill-rose-500/10",
    zoneFillSelected: "fill-rose-500/20",
    zoneStroke: "stroke-rose-500",
    badgeBg: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
    sidebarIconBg: "bg-rose-600 text-primary-foreground",
  },
  {
    pinBg: "fill-emerald-600",
    pinGlow: "fill-emerald-500/25",
    pinRing: "stroke-emerald-500",
    zoneFill: "fill-emerald-500/10",
    zoneFillSelected: "fill-emerald-500/20",
    zoneStroke: "stroke-emerald-500",
    badgeBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    sidebarIconBg: "bg-emerald-600 text-primary-foreground",
  },
  {
    pinBg: "fill-cyan-600",
    pinGlow: "fill-cyan-500/25",
    pinRing: "stroke-cyan-500",
    zoneFill: "fill-cyan-500/10",
    zoneFillSelected: "fill-cyan-500/20",
    zoneStroke: "stroke-cyan-500",
    badgeBg: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30",
    sidebarIconBg: "bg-cyan-600 text-primary-foreground",
  },
]

export const getGatewayAccent = (accentIndex: number): GatewayAccentPalette =>
  GATEWAY_ACCENT_PALETTES[Math.abs(accentIndex) % GATEWAY_ACCENT_PALETTES.length]

const INITIAL_PLACEMENTS: Record<
  string,
  { x: number; y: number; zone: CoverageZone | null }
> = {
  "GW-IN-2026-0001": {
    x: 500,
    y: 165,
    zone: {
      points: [
        { x: 345, y: 98 },
        { x: 655, y: 98 },
        { x: 675, y: 175 },
        { x: 500, y: 218 },
        { x: 325, y: 175 },
      ],
    },
  },
  "GW-IN-2026-0002": {
    x: 215,
    y: 330,
    zone: {
      points: [
        { x: 110, y: 245 },
        { x: 320, y: 245 },
        { x: 320, y: 490 },
        { x: 110, y: 490 },
      ],
    },
  },
  "GW-IN-2026-0003": {
    x: 785,
    y: 330,
    zone: {
      points: [
        { x: 680, y: 245 },
        { x: 890, y: 245 },
        { x: 890, y: 490 },
        { x: 680, y: 490 },
      ],
    },
  },
  "GW-IN-2026-0004": {
    x: 500,
    y: 375,
    zone: {
      points: [
        { x: 455, y: 295 },
        { x: 545, y: 295 },
        { x: 595, y: 375 },
        { x: 545, y: 455 },
        { x: 455, y: 455 },
        { x: 405, y: 375 },
      ],
    },
  },
  "GW-IN-2026-0005": {
    x: 500,
    y: 560,
    zone: null,
  },
}

export const INITIAL_FLOOR_GATEWAYS: FloorPlanGateway[] = MOCK_INDOOR_GATEWAYS.map((gw, idx) => {
  const initial = INITIAL_PLACEMENTS[gw.SN]
  return {
    ...gw,
    placed: Boolean(initial),
    x: initial?.x ?? 500,
    y: initial?.y ?? 325,
    zone: initial?.zone ?? null,
    accentIndex: idx,
  }
})
