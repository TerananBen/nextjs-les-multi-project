import { AppSidebar } from "@/components/layout/app-sidebar"
import { SiteHeader } from "@/components/layout/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getAuthorizedMenu, getCurrentUser } from "@/app/actions/auth"
import { PermissionProvider } from "@/components/providers/permission-provider"
import { getProjectConfig, getUserProjectIds } from "@/lib/project"
import { getProjectById } from "@/config/projects"
import { getProjectsList } from "@/app/actions/project-management"
import { TokenRefresher } from "@/components/common/token-refresher"
import packageJson from "@/package.json"

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const [menuItems, user, projectConfig, userProjectIds, allProjects] = await Promise.all([
    getAuthorizedMenu(),
    getCurrentUser(),
    getProjectConfig(),
    getUserProjectIds(),
    getProjectsList(),
  ])

  const isSuperAdmin = Boolean(
    user?.userRole &&
    (user.userRole.toLowerCase().includes("superadmin") ||
      user.userRole.toLowerCase().includes("super_admin") ||
      user.userRole.toLowerCase().includes("super-admin"))
  )

  const allProjectsMap = new Map<string, (typeof allProjects)[0]>()
  allProjects.forEach((p) => {
    allProjectsMap.set(p.id, p)
    allProjectsMap.set(p.id.toLowerCase(), p)
    if (p.uuid) {
      allProjectsMap.set(p.uuid, p)
      allProjectsMap.set(p.uuid.toLowerCase(), p)
    }
    if (p.code) {
      allProjectsMap.set(p.code, p)
      allProjectsMap.set(p.code.toLowerCase(), p)
    }
  })

  const projectList =
    isSuperAdmin && allProjects.length > 0
      ? allProjects.map((p) => ({
          id: p.id,
          code: p.code || p.id,
          name: p.name || p.code || p.id,
          projectType: p.projectType || ("outdoor" as const),
        }))
      : userProjectIds.map((id) => {
          const cleanId = id.toLowerCase()
          const conf = allProjectsMap.get(id) || allProjectsMap.get(cleanId) || getProjectById(id)
          const code = conf?.code || id
          return {
            id,
            code,
            name: conf?.name || id,
            projectType: conf?.projectType || ("outdoor" as const),
          }
        })

  const sidebarUser = {
    userId: user?.userId || "",
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    userName: user?.userName || "",
    name:
      user?.firstName && user?.lastName
        ? `${user.firstName} ${user.lastName}`
        : user?.userName || "User",
    email: user?.userName || "",
    role: user?.userRole,
    avatar: user?.avatar || "/avatars/user-avatar.svg",
  }

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <TokenRefresher />
      <AppSidebar
        variant="inset"
        menuItems={menuItems}
        user={sidebarUser}
        sidebarLogo={projectConfig.logo}
        projectName={projectConfig.name}
      />
      <PermissionProvider initialPermissions={menuItems} isSuperAdmin={isSuperAdmin}>
        <SidebarInset className="overflow-hidden">
          <SiteHeader
            currentProjectId={projectConfig.code || projectConfig.id}
            projects={projectList}
            user={sidebarUser}
            appVersion={(process.env.APP_VERSION || packageJson.version || "").trim()}
          />
          <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">{children}</div>
          </div>
        </SidebarInset>
      </PermissionProvider>
    </SidebarProvider>
  )
}
