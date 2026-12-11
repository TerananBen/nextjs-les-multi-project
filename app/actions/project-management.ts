"use server"

import { randomUUID } from "crypto"
import {
  registerProject,
  unregisterProject,
  DEFAULT_PROJECT,
  resolveProjectUuid,
} from "@/config/projects"
import type { ProjectConfig, ColorPreset, ProjectType } from "@/config/projects"
import { fetchNestJsDetailed } from "@/lib/nestjs"
import { fetchDbProjects, invalidateProjectsCache } from "@/lib/project"

export async function getProjectsList(forceRefresh = false): Promise<ProjectConfig[]> {
  try {
    const cachedProjects = await fetchDbProjects(undefined, { forceRefresh })
    if (cachedProjects.length > 0) {
      return cachedProjects
    }
  } catch (e) {
    console.error("Error fetching projects from backend:", e)
  }

  return []
}

export async function checkProjectId(id: string): Promise<{ result: boolean; exists: boolean }> {
  const cleanId = id.trim().toLowerCase()
  if (DEFAULT_PROJECT && cleanId === DEFAULT_PROJECT.toLowerCase()) {
    return { result: true, exists: true }
  }
  const projects = await getProjectsList(true)
  const exists = projects.some(
    (p) => p.id.toLowerCase() === cleanId || p.code?.toLowerCase() === cleanId
  )
  return { result: true, exists }
}

export interface SaveProjectPayload {
  id?: string
  code?: string
  name: string
  domain: string
  projectType?: ProjectType
  logo: string
  appIcon: string
  color: ColorPreset
  enableLoginOtp?: boolean
  actionData: "ADD" | "EDIT"
}

export async function saveProject(
  payload: SaveProjectPayload
): Promise<{ result: boolean; message?: string; project?: ProjectConfig }> {
  const enteredId = payload.id && payload.id.trim() ? payload.id.trim().toLowerCase() : ""
  const isEnteredUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(enteredId)
  const id = isEnteredUuid
    ? enteredId
    : payload.actionData === "EDIT"
      ? resolveProjectUuid(enteredId) || enteredId
      : randomUUID()
  const name = payload.name.trim()
  const code =
    payload.code && payload.code.trim()
      ? payload.code.trim().toLowerCase()
      : !isEnteredUuid && enteredId
        ? enteredId
        : payload.domain
          ? payload.domain.split(".")[0]
          : "project"
  const domain = payload.domain?.trim() || `${code}.localhost`
  const projectType: ProjectType = payload.projectType === "indoor" ? "indoor" : "outdoor"
  const logo = (payload.logo || "").trim()
  const appIcon = (payload.appIcon || "").trim()
  const color = payload.color || "blue"
  const enableLoginOtp = Boolean(payload.enableLoginOtp)

  if (!name) {
    return { result: false, message: "Project Name is required" }
  }

  const config: ProjectConfig = {
    id,
    uuid: id,
    code,
    name,
    domain: domain || `${code}.localhost`,
    projectType,
    logo,
    appIcon,
    color,
    enableLoginOtp,
  }

  // Save via Backend API (Backend API-IAM automatically syncs Keycloak client OTP flow)
  try {
    const body = {
      id,
      code,
      name,
      domain: domain || `${code}.localhost`,
      project_type: projectType,
      projectType,
      logo,
      sidebar_logo: logo,
      sidebarLogo: logo,
      app_icon: appIcon,
      appIcon,
      favicon_logo: appIcon,
      faviconLogo: appIcon,
      color,
      enable_login_otp: enableLoginOtp,
      enableLoginOtp,
    }

    const endpoint =
      payload.actionData === "ADD"
        ? "/api/projects"
        : `/api/projects/${encodeURIComponent(resolveProjectUuid(id) || id)}`

    const res = await fetchNestJsDetailed<{
      result?: boolean
      success?: boolean
      id?: string
      message?: string
      data?: { id?: string }
    }>(endpoint, {
      method: payload.actionData === "ADD" ? "POST" : "PUT",
      body: JSON.stringify(body),
      skipProject: true,
    })

    if (!res.ok) {
      return {
        result: false,
        message: res.message || `HTTP ${res.status}`,
      }
    }

    if (res.data && (res.data.result === false || res.data.success === false)) {
      return {
        result: false,
        message: res.data.message || "Failed to save project to backend",
      }
    }

    const finalId = res.data?.id || res.data?.data?.id || id
    const finalConfig: ProjectConfig = { ...config, id: finalId, uuid: finalId, code }
    registerProject(finalConfig)
    invalidateProjectsCache()

    // Auto-initialize default API settings (version 1) for newly added project
    if (payload.actionData === "ADD") {
      try {
        const { saveAllApiMenuSettingsAction } = await import("@/app/actions/api-settings")
        const { DEFAULT_SYSTEM_MENUS } = await import("@/config/menus")
        await saveAllApiMenuSettingsAction(
          DEFAULT_SYSTEM_MENUS.map((m) => ({ menu_id: m.menu_id, api_version: 1 })),
          code || finalId
        )
      } catch (seedErr) {
        console.warn("[Project Management] Auto-seed API settings warning:", seedErr)
      }
    }

    return { result: true, project: finalConfig }
  } catch (e) {
    console.error("Failed to save project to backend:", e)
    return {
      result: false,
      message: e instanceof Error ? e.message : "Failed to save project to backend",
    }
  }
}

export async function deleteProject(id: string): Promise<{ result: boolean; message?: string }> {
  const cleanId = id.trim().toLowerCase()
  if (cleanId === DEFAULT_PROJECT.toLowerCase()) {
    return { result: false, message: "Cannot delete default project" }
  }

  // Delete via Backend API
  try {
    const targetId = resolveProjectUuid(cleanId) || cleanId
    const res = await fetchNestJsDetailed<{
      result?: boolean
      success?: boolean
      message?: string
    }>(`/api/projects/${encodeURIComponent(targetId)}`, {
      method: "DELETE",
      skipProject: true,
    })

    if (!res.ok) {
      return {
        result: false,
        message: res.message || `HTTP ${res.status}`,
      }
    }

    if (res.data && (res.data.result === false || res.data.success === false)) {
      return {
        result: false,
        message: res.data.message || "Failed to delete project from backend",
      }
    }

    unregisterProject(cleanId)
    unregisterProject(targetId)
    invalidateProjectsCache()
    return { result: true }
  } catch (e) {
    console.error("Failed to delete project from backend:", e)
    return {
      result: false,
      message: e instanceof Error ? e.message : "Failed to delete project from backend",
    }
  }
}

interface UploadAssetApiResponse {
  result?: boolean
  success?: boolean
  url?: string
  dataReturn?: string
  data?: {
    url?: string
  }
  message?: string
}

const ALLOWED_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".svg", ".webp", ".ico"])
const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024

export async function uploadProjectAsset(
  formData: FormData
): Promise<{ success: boolean; url?: string; message?: string }> {
  try {
    const file = formData.get("file") as File | null
    const assetType = String(formData.get("type") || "asset")
    const projectCode = String(formData.get("projectCode") || "").trim()

    if (!file) {
      return { success: false, message: "No file provided" }
    }

    const originalName = file.name || "image.png"
    const dotIndex = originalName.lastIndexOf(".")
    const ext = dotIndex >= 0 ? originalName.slice(dotIndex).toLowerCase() : ".png"

    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      return {
        success: false,
        message: "Unsupported file format. Please upload PNG, JPG, SVG, WEBP, or ICO.",
      }
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return { success: false, message: "File size exceeds 5MB limit" }
    }

    const cleanType = assetType.replace(/[^a-zA-Z0-9_-]/g, "") || "asset"
    const outboundFormData = new FormData()
    outboundFormData.append("file", file, originalName)
    outboundFormData.append("type", cleanType)
    if (projectCode) {
      outboundFormData.append("projectCode", projectCode)
    }

    const res = await fetchNestJsDetailed<UploadAssetApiResponse>("/api/projects/upload-asset", {
      method: "POST",
      body: outboundFormData,
      skipProject: true,
    })

    if (!res.ok) {
      return {
        success: false,
        message: res.message || `Upload failed (HTTP ${res.status})`,
      }
    }

    const uploadedUrl = res.data?.url || res.data?.data?.url || res.data?.dataReturn
    if (!uploadedUrl) {
      return {
        success: false,
        message: res.data?.message || "Backend did not return uploaded file URL",
      }
    }

    return { success: true, url: uploadedUrl }
  } catch (error) {
    console.error("Failed to upload project asset:", error)
    return { success: false, message: "Failed to upload file" }
  }
}
