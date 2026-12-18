import type { GroupConfigData } from "@/types/group-config"

export type GatewayConnectionStatus = "online" | "offline" | "unknown"
export type GatewayBrand = "tridonic" | "logic_link"
export type IpInputMode = "single" | "range"

export interface ScannedGatewayDevice {
  SN: string
  name: string
  deviceType: "light" | "sensor" | "driver"
  address: string
  status: "online" | "ready"
}

export interface IndoorGatewayData extends GroupConfigData {
  SN: string
  gateway_name: string
  location: string
  status: GatewayConnectionStatus
  total_devices: number
  light_count?: number
  sensor_count?: number
  last_seen?: string | null
}

export const mapGroupToGateway = (item: GroupConfigData): IndoorGatewayData => {
  const totalDevices = Number.parseInt(item.total_rtu, 10) || 0
  const onlineCount =
    item.online_rtu !== undefined ? Number.parseInt(String(item.online_rtu), 10) : undefined
  const offlineCount =
    item.offline_rtu !== undefined ? Number.parseInt(String(item.offline_rtu), 10) : undefined

  let status: GatewayConnectionStatus = "unknown"
  if (onlineCount !== undefined && !Number.isNaN(onlineCount) && onlineCount > 0) {
    status = "online"
  } else if (
    (onlineCount !== undefined && onlineCount === 0) ||
    (offlineCount !== undefined && offlineCount > 0)
  ) {
    status = "offline"
  }

  return {
    ...item,
    SN: item.group_code || item.group_name,
    gateway_name: item.group_name,
    location: item.sub_district && item.sub_district !== "-" ? item.sub_district : "-",
    status,
    total_devices: totalDevices,
    last_seen: null,
  }
}
