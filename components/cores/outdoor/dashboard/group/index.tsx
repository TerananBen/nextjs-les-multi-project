import { getListDataGroupAll } from "@/app/actions/dashboard"
import { getDefaultGroupCodeAllProject } from "@/lib/project"
import { GroupDashboardClient } from "./client"

const OutdoorGroupDashboardView = async () => {
  const startDate = process.env.START_DATE_PROJECT
  const [defaultGroupCode, initialGroups] = await Promise.all([
    getDefaultGroupCodeAllProject(),
    getListDataGroupAll(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3">
      <GroupDashboardClient
        groups={initialGroups}
        startDate={startDate}
        defaultGroupCode={defaultGroupCode}
      />
    </div>
  )
}

export default OutdoorGroupDashboardView
