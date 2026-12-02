import MapGlobalClient from "@/components/cores/map/global/client"
import { getDataLatLongSearchAction, getListDataGroupAction } from "@/app/actions/map-actions"
import { getTranslations } from "next-intl/server"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Sidebar" })
  return {
    title: t("menu.mapGlobal"),
  }
}

const mapMode = process.env.MAP_MODE || "offline"
const mapOfflineUrl = process.env.MAP_OFFLINE_URL || ""
const defaultLat = process.env.MAP_DEFAULT_LAT || "14.031733520666636"
const defaultLng = process.env.MAP_DEFAULT_LNG || "100.34418227799854"
const defaultZoom = process.env.MAP_DEFAULT_ZOOM || "14"
const iconScale = process.env.MAP_ICON_SCALE || "1"
const googleMapsApiKey = process.env.GOOGLE_MAPS_KEY || ""

export default async function MapGlobalPage() {
  const [initialGroups, initialDevices] = await Promise.all([
    getListDataGroupAction(),
    getDataLatLongSearchAction("group", ["ALL"], "all"),
  ])

  return (
    <div className="flex flex-1 flex-col p-3 md:p-3 h-[calc(100vh-var(--header-height,3rem))] min-h-0 overflow-hidden">
      <MapGlobalClient
        googleMapsApiKey={googleMapsApiKey}
        mapMode={mapMode as "offline" | "online"}
        mapOfflineUrl={mapOfflineUrl}
        defaultLat={defaultLat}
        defaultLng={defaultLng}
        defaultZoom={defaultZoom}
        iconScale={iconScale}
        initialGroups={initialGroups}
        initialDevices={initialDevices}
      />
    </div>
  )
}
