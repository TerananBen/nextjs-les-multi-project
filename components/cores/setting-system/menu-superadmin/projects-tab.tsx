"use client"

import * as React from "react"
import { Search, Plus, X, ShieldAlert, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

import type { ProjectConfig, ProjectType } from "@/config/projects/types"
import { saveProject, deleteProject, SaveProjectPayload } from "@/app/actions/project-management"
import { DataTable } from "./projects-data-table"
import { getColumns } from "./projects-columns"
import { ProjectForm } from "./projects-form"
import { usePermission } from "@/components/providers/permission-provider"
import { cn } from "@/lib/utils"

const PROJECT_TYPE_OPTIONS: ProjectType[] = ["outdoor", "indoor"]

interface ProjectsTabProps {
  initialData: ProjectConfig[]
}

export function ProjectsTab({ initialData }: ProjectsTabProps) {
  const router = useRouter()
  const t = useTranslations("ProjectSettings")
  const { getPermission, permissions } = usePermission()

  const perm = React.useMemo(() => {
    if (!permissions.length) return { readable: true, writable: true, control: true }
    return getPermission("system_project")
  }, [getPermission, permissions])

  const canWrite = perm.writable
  const canControl = perm.control
  const isReadable = perm.readable

  const [data, setData] = React.useState<ProjectConfig[]>(initialData)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [projectTypeFilter, setProjectTypeFilter] = React.useState<"ALL" | ProjectType>("ALL")
  const [otpFilter, setOtpFilter] = React.useState<string>("ALL")

  const [isEditOpen, setIsEditOpen] = React.useState(false)
  const [editingProject, setEditingProject] = React.useState<ProjectConfig | null>(null)
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false)
  const [deletingProject, setDeletingProject] = React.useState<ProjectConfig | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)

  React.useEffect(() => {
    setData(initialData)
  }, [initialData])

  const filteredData = React.useMemo(() => {
    return data.filter((item) => {
      if (searchQuery.trim()) {
        const lower = searchQuery.toLowerCase().trim()
        const matches =
          item.id.toLowerCase().includes(lower) ||
          (item.code && item.code.toLowerCase().includes(lower)) ||
          item.name.toLowerCase().includes(lower) ||
          item.domain.toLowerCase().includes(lower) ||
          (item.projectType || "outdoor").toLowerCase().includes(lower) ||
          item.color.toLowerCase().includes(lower)
        if (!matches) return false
      }

      if (projectTypeFilter !== "ALL") {
        const itemType = item.projectType || "outdoor"
        if (itemType !== projectTypeFilter) return false
      }

      if (otpFilter !== "ALL") {
        const isEnabled = Boolean(item.enableLoginOtp)
        if (otpFilter === "ENABLED" && !isEnabled) return false
        if (otpFilter === "DISABLED" && isEnabled) return false
      }

      return true
    })
  }, [data, searchQuery, projectTypeFilter, otpFilter])

  const handleEdit = React.useCallback(
    (project: ProjectConfig) => {
      if (!canWrite) {
        toast.error(t("messages.permissionDenied"))
        return
      }
      setEditingProject(project)
      setIsEditOpen(true)
    },
    [canWrite, t]
  )

  const handleAdd = React.useCallback(() => {
    if (!canWrite) {
      toast.error(t("messages.permissionDenied"))
      return
    }
    setEditingProject(null)
    setIsEditOpen(true)
  }, [canWrite, t])

  const handleDeleteClick = React.useCallback(
    (project: ProjectConfig) => {
      if (!canControl) {
        toast.error(t("messages.permissionDenied"))
        return
      }
      setDeletingProject(project)
      setIsDeleteOpen(true)
    },
    [canControl, t]
  )

  const handleSave = async (values: SaveProjectPayload) => {
    if (!canWrite) {
      toast.error(t("messages.permissionDenied"))
      return
    }
    setIsLoading(true)
    try {
      const res = await saveProject(values)
      if (res && res.result) {
        toast.success(editingProject ? t("messages.successUpdate") : t("messages.successAdd"))
        setIsEditOpen(false)
        setData((prev) => {
          const targetId = res.project?.id || editingProject?.id || values.id || ""
          const existingIndex = prev.findIndex(
            (p) => p.id === targetId || (editingProject && p.id === editingProject.id)
          )
          const updatedItem: ProjectConfig = res.project || {
            id: targetId,
            code:
              values.code ||
              editingProject?.code ||
              (values.domain ? values.domain.split(".")[0] : targetId),
            name: values.name,
            domain: values.domain,
            projectType: values.projectType || editingProject?.projectType || "outdoor",
            logo: values.logo,
            appIcon: values.appIcon,
            color: values.color,
            enableLoginOtp: Boolean(values.enableLoginOtp),
          }
          if (existingIndex >= 0) {
            const copy = [...prev]
            copy[existingIndex] = { ...copy[existingIndex], ...updatedItem }
            return copy
          }
          return [...prev, updatedItem]
        })
        router.refresh()
      } else {
        toast.error(res?.message || t("messages.errorSave"))
      }
    } catch {
      toast.error(t("messages.errorGeneric"))
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deletingProject || !canControl) return

    const deletedId = deletingProject.id
    setIsLoading(true)
    try {
      const res = await deleteProject(deletedId)
      if (res && res.result) {
        toast.success(t("messages.successDelete"))
        setIsDeleteOpen(false)
        setData((prev) => prev.filter((p) => p.id !== deletedId))
        router.refresh()
      } else {
        toast.error(res?.message || t("messages.errorDelete"))
      }
    } catch {
      toast.error(t("messages.errorGeneric"))
    } finally {
      setIsLoading(false)
    }
  }

  const columns = React.useMemo(
    () =>
      getColumns(
        {
          onEdit: handleEdit,
          onDelete: handleDeleteClick,
          canWrite,
          canControl,
        },
        t
      ),
    [t, handleEdit, handleDeleteClick, canWrite, canControl]
  )

  if (!isReadable) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
        <ShieldAlert className="h-12 w-12 text-muted-foreground/60" />
        <p className="text-base font-medium">
          {t("noAccess", { defaultValue: "You do not have permission to access this page" })}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-3 w-full h-full">
      {/* Header Toolbar: Compact Container */}
      <div className="rounded-lg border bg-card text-card-foreground p-2 shadow-2xs">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 w-full">
          {/* Left: Filters & Search */}
          <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Project Type & OTP Status Filters */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
              {/* Project Type Filter */}
              <Select
                value={projectTypeFilter}
                onValueChange={(value) => setProjectTypeFilter(value as "ALL" | ProjectType)}
              >
                <SelectTrigger className="h-9 w-full sm:w-[170px] bg-background cursor-pointer text-xs min-w-0">
                  <SelectValue placeholder={t("filter.allProjectTypes")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="cursor-pointer text-xs">
                    {t("filter.allProjectTypes")}
                  </SelectItem>
                  {PROJECT_TYPE_OPTIONS.map((type) => (
                    <SelectItem key={type} value={type} className="cursor-pointer text-xs">
                      {t(`form.projectTypes.${type}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* 2FA Email OTP Status Filter */}
              <Select value={otpFilter} onValueChange={setOtpFilter}>
                <SelectTrigger className="h-9 w-full sm:w-[170px] bg-background cursor-pointer text-xs min-w-0">
                  <SelectValue placeholder={t("filter.allStatus")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="cursor-pointer text-xs">
                    {t("filter.allStatus")}
                  </SelectItem>
                  <SelectItem value="ENABLED" className="cursor-pointer text-xs">
                    {t("filter.enabled")}
                  </SelectItem>
                  <SelectItem value="DISABLED" className="cursor-pointer text-xs">
                    {t("filter.disabled")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Search Input + Add Project Action */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder={t("searchPlaceholder")}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="pl-9 pr-9 h-9 text-xs sm:text-sm bg-background border-input w-full shadow-2xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <Button
                onClick={handleAdd}
                disabled={!canWrite}
                aria-label={t("addProject")}
                title={t("addProject")}
                className={cn(
                  "cursor-pointer shrink-0 h-9 w-9 sm:w-auto px-0 sm:px-3.5 text-xs font-medium shadow-2xs",
                  !canWrite && "opacity-50 cursor-not-allowed"
                )}
              >
                <Plus className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden sm:inline">{t("addProject")}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Middle & Bottom Table Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <DataTable columns={columns} data={filteredData} loading={isLoading} />
      </div>

      {/* Create/Edit Dialog */}
      <Dialog
        open={isEditOpen && canWrite}
        onOpenChange={(open) => {
          if (!isLoading) setIsEditOpen(open)
        }}
      >
        <DialogContent className="sm:max-w-[550px] max-h-[85vh] p-0 gap-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/40 shrink-0">
            <DialogTitle>{editingProject ? t("form.editTitle") : t("form.addTitle")}</DialogTitle>
          </DialogHeader>
          <ProjectForm
            initialData={editingProject}
            onSubmit={handleSave}
            onCancel={() => {
              if (!isLoading) setIsEditOpen(false)
            }}
            isLoading={isLoading}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert */}
      <AlertDialog
        open={isDeleteOpen && canControl}
        onOpenChange={(open) => {
          if (!isLoading) setIsDeleteOpen(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("form.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("form.deleteDescription")}{" "}
              <strong>
                {deletingProject?.name} ({deletingProject?.code || deletingProject?.id})
              </strong>
              ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoading} className="cursor-pointer">
              {t("form.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleDeleteConfirm()
              }}
              disabled={isLoading}
              className="bg-destructive text-white hover:bg-destructive/90 cursor-pointer"
            >
              {isLoading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {t("form.deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
