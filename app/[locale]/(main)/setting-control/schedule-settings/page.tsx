import { getTranslations } from "next-intl/server"
import { getDataScheduleAction } from "@/app/actions/schedule-settings"
import { getListDataGroupAction } from "@/app/actions/street-light"
import { ScheduleSettingsClient } from "@/components/cores/setting-control/schedule-settings/client"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Sidebar" })
  return {
    title: t("menu.scheduleSettings"),
  }
}

export default async function Page() {
  const [initialData, initialGroups] = await Promise.all([
    getDataScheduleAction(),
    getListDataGroupAction(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3 min-h-[calc(100vh-4rem)]">
      <ScheduleSettingsClient
        versionLightSensor={process.env.VERSION_LIGHT_SENSOR || "2"}
        initialData={initialData}
        initialGroups={initialGroups}
      />
    </div>
  )
}
