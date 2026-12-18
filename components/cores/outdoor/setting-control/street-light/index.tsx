import {
  getListDataGroupAction,
  searchStreetLightFromGroupAction,
} from "@/app/actions/street-light"
import { getDefaultGroupCodeAllProject } from "@/lib/project"
import { StreetLightClient } from "./client"

const OutdoorStreetLightView = async () => {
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

export default OutdoorStreetLightView
