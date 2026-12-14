import { GroupConfigClient } from "./client"
import { MOCK_INDOOR_GATEWAYS } from "./mock-gateways"

const IndoorGroupConfigView = async () => {
  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3 min-h-[calc(100vh-4rem)]">
      <GroupConfigClient initialData={MOCK_INDOOR_GATEWAYS} />
    </div>
  )
}

export default IndoorGroupConfigView
