import { getDataScheduleAction } from "@/app/actions/schedule-settings"
import { getListDataGroupAction } from "@/app/actions/street-light"
import { ScheduleSettingsClient } from "./client"

const OutdoorScheduleSettingsView = async () => {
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

export default OutdoorScheduleSettingsView
