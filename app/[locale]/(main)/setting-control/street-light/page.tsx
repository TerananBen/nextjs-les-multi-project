import { getTranslations } from "next-intl/server"
import { StreetLightClient } from "@/components/cores/setting-control/street-light/client"
import { getDefaultGroupCodeAllProject } from "@/lib/project"
import {
  getListDataGroupAction,
  searchStreetLightFromGroupAction,
} from "@/app/actions/street-light"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Sidebar" })
  return {
    title: t("menu.streetLight"),
  }
}

export default async function Page() {
  const [defaultGroupCode, initialGroups, initialDevices] = await Promise.all([
    getDefaultGroupCodeAllProject(),
    getListDataGroupAction(),
    searchStreetLightFromGroupAction("ALL"),
  ])

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3 min-h-[calc(100vh-4rem)]">
      <StreetLightClient
        defaultGroupCode={defaultGroupCode}
        initialGroups={initialGroups}
        initialDevices={initialDevices}
      />
    </div>
  )
}
