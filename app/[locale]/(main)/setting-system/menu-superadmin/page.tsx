import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUser } from "@/app/actions/auth"
import { getProjectsList } from "@/app/actions/project-management"
import { getActiveProjectCode } from "@/lib/project"
import { MenuSuperadminClient } from "@/components/cores/setting-system/menu-superadmin/client"

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "Sidebar" })
  return {
    title: t("menu.superadmin", { defaultValue: "SuperAdmin Settings" }),
  }
}

export default async function MenuSuperadminPage() {
  const currentUser = await getCurrentUser()
  const roleStr = (currentUser?.userRole || "").toLowerCase()
  const isSuperAdmin =
    roleStr.includes("superadmin") ||
    roleStr.includes("super_admin") ||
    roleStr.includes("super-admin")

  // Role superadmin restriction
  if (!isSuperAdmin) {
    redirect("/dashboard/group")
  }

  const [activeProject, projects] = await Promise.all([
    getActiveProjectCode(),
    getProjectsList(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-3 p-3 md:p-3">
      <MenuSuperadminClient
        projects={projects}
        initialProjectId={activeProject}
        isSuperAdmin={isSuperAdmin}
      />
    </div>
  )
}
