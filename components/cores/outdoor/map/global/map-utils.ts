export interface DeviceBounds {
  minLat: number
  maxLat: number
  minLng: number
  maxLng: number
  centerLat: number
  centerLng: number
  count: number
  key: string
}

/**
 * Checks if the GPS coordinates are valid.
 * Returns false for "LES", "RES", null, undefined, empty string, out-of-range, or non-numeric values.
 * Returns true only if both lat and lng are finite numbers within valid geographic bounds.
 */
export const isValidGPS = (lat: string, lng: string): boolean => {
  if (!lat || !lng) return false

  if (lat === "LES" || lng === "LES" || lat === "RES" || lng === "RES") return false

  const l = parseFloat(lat)
  const g = parseFloat(lng)

  return (
    Number.isFinite(l) &&
    Number.isFinite(g) &&
    l >= -90 &&
    l <= 90 &&
    g >= -180 &&
    g <= 180 &&
    (l !== 0 || g !== 0)
  )
}

/**
 * Computes the bounding box and center of all devices with valid GPS coordinates in a single O(N) pass.
 * Returns null if no devices have valid coordinates.
 */
export const computeDevicesBounds = (
  devices: ReadonlyArray<{ lat: string; lng: string }>
): DeviceBounds | null => {
  let minLat = Infinity
  let maxLat = -Infinity
  let minLng = Infinity
  let maxLng = -Infinity
  let count = 0

  for (const device of devices) {
    if (!isValidGPS(device.lat, device.lng)) continue
    const lat = parseFloat(device.lat)
    const lng = parseFloat(device.lng)
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    count += 1
  }

  if (count === 0) return null

  const centerLat = (minLat + maxLat) / 2
  const centerLng = (minLng + maxLng) / 2
  const key = `${count}:${minLat.toFixed(6)},${maxLat.toFixed(6)},${minLng.toFixed(6)},${maxLng.toFixed(6)}`

  return {
    minLat,
    maxLat,
    minLng,
    maxLng,
    centerLat,
    centerLng,
    count,
    key,
  }
}
