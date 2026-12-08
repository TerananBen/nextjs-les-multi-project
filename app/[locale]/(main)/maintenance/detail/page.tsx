import { getTranslations } from "next-intl/server"
import { PageUnavailable } from "@/components/common/page-unavailable"
import { ProjectComponent } from "@/lib/component-loader"
import { getProjectConfig } from "@/lib/project"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Sidebar" })
  return {
    title: t("menu.maintenanceDetail"),
  }
}

export default async function MaintenanceDetailPage() {
  const project = await getProjectConfig()

  return (
    <ProjectComponent
      name="maintenance/detail"
      projectType={project.projectType}
      projectCode={project.code || project.id}
      fallback={
        <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3">
          <PageUnavailable />
        </div>
      }
    />
  )
}
