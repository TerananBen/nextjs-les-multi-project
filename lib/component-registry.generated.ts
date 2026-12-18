// ⚠️ AUTO-GENERATED FILE BY scripts/codegen-registry.mjs. DO NOT EDIT DIRECTLY.
import type { ElementType } from "react"

export type LazyComponentLoader = () => Promise<{ default: ElementType }>

// Core Components by Project Type (components/cores/[projectType]/[module]/index.tsx)
export const generatedTypeCores: Record<string, Record<string, LazyComponentLoader>> = {
  "outdoor": {
    "dashboard/group": () => import("@/components/cores/outdoor/dashboard/group/index"),
    "maintenance/config": () => import("@/components/cores/outdoor/maintenance/config/index"),
    "maintenance/dashboard": () => import("@/components/cores/outdoor/maintenance/dashboard/index"),
    "maintenance/detail": () => import("@/components/cores/outdoor/maintenance/detail/index"),
    "map/global": () => import("@/components/cores/outdoor/map/global/index"),
    "setting-control/group-config": () => import("@/components/cores/outdoor/setting-control/group-config/index"),
    "setting-control/schedule-settings": () => import("@/components/cores/outdoor/setting-control/schedule-settings/index"),
    "setting-control/street-light": () => import("@/components/cores/outdoor/setting-control/street-light/index"),
  },
  "indoor": {
    "map/global": () => import("@/components/cores/indoor/map/global/index"),
    "setting-control/group-config": () => import("@/components/cores/indoor/setting-control/group-config/index"),
    "setting-control/street-light": () => import("@/components/cores/indoor/setting-control/street-light/index"),
  },
}

// Project Custom Components (components/customs/[projectType]/[projectCode]/[module]/index.tsx)
export const generatedCustoms: Record<
  string,
  Record<string, Record<string, LazyComponentLoader>>
> = {
}

// Backward compatibility aliases
export const generatedOverrides = generatedCustoms
export const generatedSharedRegistry: Record<string, LazyComponentLoader> = {}
