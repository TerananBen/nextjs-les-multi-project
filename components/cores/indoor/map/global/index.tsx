import IndoorFloorMapClient from "./client"
import { INITIAL_FLOOR_GATEWAYS } from "./types"

const IndoorMapGlobalView = async () => {
  return (
    <div className="flex flex-col grow-0 shrink-0 p-2.5 h-[calc(100dvh-var(--header-height,3rem)-0.5rem)] max-h-[calc(100dvh-var(--header-height,3rem)-0.5rem)] md:h-[calc(100dvh-var(--header-height,3rem)-1.5rem)] md:max-h-[calc(100dvh-var(--header-height,3rem)-1.5rem)] min-h-0 overflow-hidden">
      <IndoorFloorMapClient initialGateways={INITIAL_FLOOR_GATEWAYS} />
    </div>
  )
}

export default IndoorMapGlobalView
