import { getListDataGroupAllAction } from "@/app/actions/group-config"
import { GroupConfigClient } from "./client"

const OutdoorGroupConfigView = async () => {
  const initialData = await getListDataGroupAllAction()

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3 min-h-[calc(100vh-4rem)]">
      <GroupConfigClient initialData={initialData} />
    </div>
  )
}

export default OutdoorGroupConfigView
