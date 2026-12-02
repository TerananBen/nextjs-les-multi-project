import { getTranslations } from "next-intl/server"
import { GroupDashboardClient } from "@/components/cores/dashboard/group/client"
import { getDefaultGroupCodeAllProject } from "@/lib/project"
import { getListDataGroupAll } from "@/app/actions/dashboard"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Sidebar" })
  return {
    title: t("menu.groupDashboard"),
  }
}

export default async function Page() {
  const startDate = process.env.START_DATE_PROJECT
  const [defaultGroupCode, initialGroups] = await Promise.all([
    getDefaultGroupCodeAllProject(),
    getListDataGroupAll(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:gap-3 md:p-3">
      <GroupDashboardClient
        groups={initialGroups}
        startDate={startDate}
        defaultGroupCode={defaultGroupCode}
      />
    </div>
  )
}
