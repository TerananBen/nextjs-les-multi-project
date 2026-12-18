import type { JSX, ReactNode } from "react"
import type { ProjectType } from "@/config/projects/types"
import {
  generatedCustoms,
  generatedTypeCores,
  generatedSharedRegistry,
  type LazyComponentLoader,
} from "./component-registry.generated"

const normalizeComponentKey = (componentName: string): string =>
  componentName
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .replace(/\.(tsx|jsx)$/, "")
    .replace(/\/index$/, "")

const normalizeProjectType = (projectType?: ProjectType | string): string => {
  const cleanType = projectType?.trim().toLowerCase()
  return cleanType || "outdoor"
}

export const resolveProjectComponentLoader = (
  componentName: string,
  projectCodeOrId?: string,
  projectType?: ProjectType | string
): LazyComponentLoader | null => {
  const key = normalizeComponentKey(componentName)
  if (!key) return null

  const normalizedType = normalizeProjectType(projectType)

  // 1. Check project-specific custom component:
  //    components/customs/[projectType]/[projectCode]/[module]/index.tsx
  const cleanCode = projectCodeOrId?.trim()
  if (cleanCode) {
    const typeCustoms = generatedCustoms[normalizedType]
    const projectCustoms =
      typeCustoms?.[cleanCode] ||
      typeCustoms?.[cleanCode.toUpperCase()] ||
      typeCustoms?.[cleanCode.toLowerCase()]

    if (projectCustoms?.[key]) {
      return projectCustoms[key]
    }
  }

  // 2. Check projectType core component:
  //    components/cores/[projectType]/[module]/index.tsx
  const typeCoreLoader = generatedTypeCores[normalizedType]?.[key]
  if (typeCoreLoader) {
    return typeCoreLoader
  }

  // 3. Fall back to shared registry (if defined)
  const sharedLoader = generatedSharedRegistry[key]
  if (sharedLoader) {
    return sharedLoader
  }

  return null
}

export const renderProjectComponent = async <
  P extends Record<string, unknown> = Record<string, unknown>,
>(
  componentName: string,
  projectCodeOrId?: string,
  props?: P,
  projectType?: ProjectType | string
): Promise<JSX.Element | null> => {
  const loader = resolveProjectComponentLoader(componentName, projectCodeOrId, projectType)
  if (!loader) {
    return null
  }

  const loadedModule = await loader()
  const ResolvedComponent = loadedModule?.default
  if (!ResolvedComponent) {
    return null
  }

  return <ResolvedComponent {...(props || ({} as P))} />
}

interface ProjectComponentProps<P extends Record<string, unknown>> {
  name: string
  projectType?: ProjectType | string
  projectCode?: string
  projectId?: string
  tenantId?: string
  props?: P
  fallback?: ReactNode
}

export const ProjectComponent = async <P extends Record<string, unknown> = Record<string, unknown>>({
  name,
  projectType = "outdoor",
  projectCode,
  projectId,
  tenantId,
  props,
  fallback = null,
}: ProjectComponentProps<P>): Promise<JSX.Element | null> => {
  const activeIdentifier = projectCode || projectId || tenantId || ""
  const rendered = await renderProjectComponent(name, activeIdentifier, props, projectType)
  if (rendered) {
    return rendered
  }
  return fallback as JSX.Element | null
}
