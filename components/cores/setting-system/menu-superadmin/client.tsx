"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  BellRing,
  Clock,
  Code2,
  FileText,
  Folders,
  History,
  ScrollText,
  ShieldAlert,
} from "lucide-react"

import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getApiMenuSettingsAction } from "@/app/actions/api-settings"
import {
  getAdminAlertTemplatesAction,
  getAdminDailyAlertsAction,
} from "@/app/actions/daily-alerts-admin"
import { getPipelineProjects, getPipelineSchedules } from "@/app/actions/pipeline-schedule"
import { PipelineScheduleClient } from "@/components/cores/setting-system/pipeline-schedule/client"
import type { ProjectConfig } from "@/config/projects/types"
import type { ApiMenuSetting } from "@/types/api-settings"
import type { DashboardPipelineItem, PipelineProjectItem } from "@/types/pipeline-schedule"
import type {
  DailyAlertAdminItem,
  DailyAlertLanguageOption,
  DailyAlertTemplateItem,
} from "@/types/setting-system"
import { ProjectsTab } from "./projects-tab"
import { ApiTab } from "./api-tab"
import { DailyAlertsTab } from "./daily-alerts-tab"
import { AlertTemplatesTab } from "./alert-templates-tab"
import { AlertLogsAdminTab } from "./alert-logs-tab"
import { AuditLogsAdminTab } from "./audit-logs-tab"

interface MenuSuperadminClientProps {
  initialPipelineData?: DashboardPipelineItem[]
  initialPipelineProjects?: PipelineProjectItem[]
  projects: ProjectConfig[]
  initialApiSettings?: ApiMenuSetting[]
  initialAdminAlerts?: DailyAlertAdminItem[]
  initialAlertTemplates?: DailyAlertTemplateItem[]
  initialProjectId?: string
  isSuperAdmin?: boolean
}

const TabLoadingSkeleton = () => (
  <div className="flex flex-1 flex-col gap-3 w-full">
    <div className="rounded-lg border border-border bg-card p-2.5 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 w-40 rounded-md" />
        <Skeleton className="h-9 w-36 rounded-md" />
      </div>
      <Skeleton className="h-9 w-24 rounded-md" />
    </div>
    <div className="rounded-lg border border-border bg-card p-4 space-y-3 flex-1">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={`tab-skeleton-${idx}`} className="flex items-center gap-3 py-1">
          <Skeleton className="h-5 w-28 shrink-0" />
          <Skeleton className="h-5 flex-1" />
          <Skeleton className="h-5 w-24 shrink-0" />
        </div>
      ))}
    </div>
  </div>
)

export function MenuSuperadminClient({
  initialPipelineData,
  initialPipelineProjects,
  projects = [],
  initialApiSettings,
  initialAdminAlerts,
  initialAlertTemplates,
  initialProjectId,
  isSuperAdmin = false,
}: MenuSuperadminClientProps) {
  const t = useTranslations("MenuSuperadmin")
  const [activeTab, setActiveTab] = React.useState<string>("projects")

  // Lazy-loaded tab states
  const [pipelineData, setPipelineData] = React.useState<DashboardPipelineItem[]>(
    initialPipelineData ?? []
  )
  const [pipelineProjects, setPipelineProjects] = React.useState<PipelineProjectItem[]>(
    initialPipelineProjects ?? []
  )
  const [pipelineLoaded, setPipelineLoaded] = React.useState<boolean>(
    initialPipelineData !== undefined
  )

  const [apiSettings, setApiSettings] = React.useState<ApiMenuSetting[]>(initialApiSettings ?? [])
  const [apiLoaded, setApiLoaded] = React.useState<boolean>(initialApiSettings !== undefined)

  const [adminAlerts, setAdminAlerts] = React.useState<DailyAlertAdminItem[]>(
    initialAdminAlerts ?? []
  )
  const [alertsLoaded, setAlertsLoaded] = React.useState<boolean>(initialAdminAlerts !== undefined)

  const [alertTemplates, setAlertTemplates] = React.useState<DailyAlertTemplateItem[]>(
    initialAlertTemplates ?? []
  )
  const [templatesLoaded, setTemplatesLoaded] = React.useState<boolean>(
    initialAlertTemplates !== undefined
  )

  const pipelineFetchingRef = React.useRef(false)
  const apiFetchingRef = React.useRef(false)
  const alertsFetchingRef = React.useRef(false)
  const templatesFetchingRef = React.useRef(false)

  const loadPipelineData = React.useCallback(async () => {
    if (pipelineFetchingRef.current) return
    pipelineFetchingRef.current = true
    try {
      const [schedules, pipeProjects] = await Promise.all([
        getPipelineSchedules(),
        getPipelineProjects("ALL"),
      ])
      setPipelineProjects(pipeProjects)
      setPipelineData(
        schedules.map((s) => ({
          ...s,
          projects: pipeProjects,
        }))
      )
      setPipelineLoaded(true)
    } finally {
      pipelineFetchingRef.current = false
    }
  }, [])

  const loadApiSettings = React.useCallback(async () => {
    if (apiFetchingRef.current) return
    apiFetchingRef.current = true
    try {
      const settings = await getApiMenuSettingsAction(initialProjectId)
      setApiSettings(settings)
      setApiLoaded(true)
    } finally {
      apiFetchingRef.current = false
    }
  }, [initialProjectId])

  const loadAlertTemplates = React.useCallback(async () => {
    if (templatesFetchingRef.current) return
    templatesFetchingRef.current = true
    try {
      const templates = await getAdminAlertTemplatesAction()
      setAlertTemplates(templates)
      setTemplatesLoaded(true)
    } finally {
      templatesFetchingRef.current = false
    }
  }, [])

  const loadAdminAlerts = React.useCallback(async () => {
    if (alertsFetchingRef.current) return
    alertsFetchingRef.current = true
    try {
      const alerts = await getAdminDailyAlertsAction()
      setAdminAlerts(alerts)
      setAlertsLoaded(true)
    } finally {
      alertsFetchingRef.current = false
    }
  }, [])

  React.useEffect(() => {
    if (!isSuperAdmin) return
    if (activeTab === "pipeline" && !pipelineLoaded) {
      void loadPipelineData()
    } else if (activeTab === "apiSettings" && !apiLoaded) {
      void loadApiSettings()
    } else if (activeTab === "alertSettings") {
      if (!alertsLoaded) {
        void loadAdminAlerts()
      }
      if (!templatesLoaded) {
        void loadAlertTemplates()
      }
    } else if (activeTab === "alertTemplates" && !templatesLoaded) {
      void loadAlertTemplates()
    }
  }, [
    isSuperAdmin,
    activeTab,
    pipelineLoaded,
    apiLoaded,
    alertsLoaded,
    templatesLoaded,
    loadPipelineData,
    loadApiSettings,
    loadAdminAlerts,
    loadAlertTemplates,
  ])

  const resolvedLanguageOptions = React.useMemo<DailyAlertLanguageOption[]>(() => {
    const enabledTemplates = alertTemplates.filter((tpl) => tpl.isEnabled)
    const source = enabledTemplates.length > 0 ? enabledTemplates : alertTemplates
    return source.map((tpl) => ({
      code: tpl.languageCode,
      label: tpl.languageName,
      isDefault: tpl.isDefault,
    }))
  }, [alertTemplates])

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[400px] gap-3 text-muted-foreground">
        <ShieldAlert className="h-12 w-12 text-muted-foreground/60" />
        <p className="text-base font-medium">{t("noAccess")}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full h-full">
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="w-full flex-1 flex flex-col gap-2.5"
      >
        <div className="flex items-center justify-start sm:justify-center w-full max-w-full overflow-x-auto">
          <TabsList className="h-9 p-1 bg-muted/60 w-max sm:w-auto">
            <TabsTrigger
              value="projects"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <Folders className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.projects")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="pipeline"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.pipeline")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="apiSettings"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <Code2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.apiSettings")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="alertSettings"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <BellRing className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.alertSettings")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="alertTemplates"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <FileText className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.alertTemplates")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="alertLogs"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <History className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.alertLogs")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="auditLogs"
              className="h-7.5 text-[11px] sm:text-sm px-2.5 sm:px-4 cursor-pointer gap-1 sm:gap-2 shrink-0 data-[state=active]:bg-background"
            >
              <ScrollText className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="whitespace-nowrap">{t("tabs.auditLogs")}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="projects" className="mt-0 flex-1 flex flex-col">
          <ProjectsTab initialData={projects} />
        </TabsContent>

        <TabsContent value="pipeline" className="mt-0 flex-1 flex flex-col">
          {pipelineLoaded ? (
            <PipelineScheduleClient
              initialData={pipelineData}
              initialPipelineProjects={pipelineProjects}
              projects={projects}
              isSuperAdmin={isSuperAdmin}
              onRefresh={loadPipelineData}
            />
          ) : (
            <TabLoadingSkeleton />
          )}
        </TabsContent>

        <TabsContent value="apiSettings" className="mt-0 flex-1 flex flex-col">
          {apiLoaded ? (
            <ApiTab
              initialData={apiSettings}
              projects={projects}
              initialProjectId={initialProjectId}
            />
          ) : (
            <TabLoadingSkeleton />
          )}
        </TabsContent>

        <TabsContent value="alertSettings" className="mt-0 flex-1 flex flex-col">
          {alertsLoaded && templatesLoaded ? (
            <DailyAlertsTab
              initialData={adminAlerts}
              projects={projects}
              languageOptions={resolvedLanguageOptions}
            />
          ) : (
            <TabLoadingSkeleton />
          )}
        </TabsContent>

        <TabsContent value="alertTemplates" className="mt-0 flex-1 flex flex-col">
          {templatesLoaded ? (
            <AlertTemplatesTab
              initialData={alertTemplates}
              onTemplatesChange={setAlertTemplates}
            />
          ) : (
            <TabLoadingSkeleton />
          )}
        </TabsContent>

        <TabsContent value="alertLogs" className="mt-0 flex-1 flex flex-col">
          <AlertLogsAdminTab projects={projects} isActive={activeTab === "alertLogs"} />
        </TabsContent>

        <TabsContent value="auditLogs" className="mt-0 flex-1 flex flex-col">
          <AuditLogsAdminTab projects={projects} isActive={activeTab === "auditLogs"} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
