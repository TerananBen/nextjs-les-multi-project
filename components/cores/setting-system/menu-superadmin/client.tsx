"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BellRing, Clock, Code2, FileText, Folders, History, ShieldAlert } from "lucide-react"

import { ProjectsTab } from "./projects-tab"
import { PipelineScheduleClient } from "@/components/cores/setting-system/pipeline-schedule/client"
import { ApiTab } from "./api-tab"
import { DailyAlertsTab } from "./daily-alerts-tab"
import { AlertTemplatesTab } from "./alert-templates-tab"
import { AlertLogsAdminTab } from "./alert-logs-tab"

import type { DashboardPipelineItem, PipelineProjectItem } from "@/types/pipeline-schedule"
import type { ProjectConfig } from "@/config/projects/types"
import type { ApiMenuSetting } from "@/types/api-settings"
import type {
  DailyAlertAdminItem,
  DailyAlertLanguageOption,
  DailyAlertTemplateItem,
} from "@/types/setting-system"

interface MenuSuperadminClientProps {
  initialPipelineData: DashboardPipelineItem[]
  initialPipelineProjects?: PipelineProjectItem[]
  projects: ProjectConfig[]
  initialApiSettings: ApiMenuSetting[]
  initialAdminAlerts?: DailyAlertAdminItem[]
  initialAlertTemplates?: DailyAlertTemplateItem[]
  initialProjectId?: string
  isSuperAdmin?: boolean
}

export function MenuSuperadminClient({
  initialPipelineData = [],
  initialPipelineProjects = [],
  projects = [],
  initialApiSettings = [],
  initialAdminAlerts = [],
  initialAlertTemplates = [],
  initialProjectId,
  isSuperAdmin = false,
}: MenuSuperadminClientProps) {
  const t = useTranslations("MenuSuperadmin")
  const [activeTab, setActiveTab] = React.useState<string>("projects")
  const [alertTemplates, setAlertTemplates] =
    React.useState<DailyAlertTemplateItem[]>(initialAlertTemplates)

  React.useEffect(() => {
    setAlertTemplates(initialAlertTemplates)
  }, [initialAlertTemplates])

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
          </TabsList>
        </div>

        <TabsContent value="projects" className="mt-0 flex-1 flex flex-col">
          <ProjectsTab initialData={projects} />
        </TabsContent>

        <TabsContent value="pipeline" className="mt-0 flex-1 flex flex-col">
          <PipelineScheduleClient
            initialData={initialPipelineData}
            initialPipelineProjects={initialPipelineProjects}
            projects={projects}
            isSuperAdmin={isSuperAdmin}
          />
        </TabsContent>

        <TabsContent value="apiSettings" className="mt-0 flex-1 flex flex-col">
          <ApiTab
            initialData={initialApiSettings}
            projects={projects}
            initialProjectId={initialProjectId}
          />
        </TabsContent>

        <TabsContent value="alertSettings" className="mt-0 flex-1 flex flex-col">
          <DailyAlertsTab
            initialData={initialAdminAlerts}
            projects={projects}
            languageOptions={resolvedLanguageOptions}
          />
        </TabsContent>

        <TabsContent value="alertTemplates" className="mt-0 flex-1 flex flex-col">
          <AlertTemplatesTab
            initialData={alertTemplates}
            onTemplatesChange={setAlertTemplates}
          />
        </TabsContent>

        <TabsContent value="alertLogs" className="mt-0 flex-1 flex flex-col">
          <AlertLogsAdminTab projects={projects} isActive={activeTab === "alertLogs"} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
