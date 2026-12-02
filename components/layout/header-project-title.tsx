"use client"

import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"
import { useProject } from "@/components/providers/project-provider"

export function HeaderProjectTitle({ className }: { className?: string }) {
  const t = useTranslations()
  const { config } = useProject()
  const title = config?.name || config?.code || t("ProjectName")

  return (
    <h1
      className={cn(
        "text-base font-semibold text-project-primary truncate min-w-0 max-w-[160px] sm:max-w-[300px] md:max-w-[400px]",
        className
      )}
      title={title}
    >
      {title}
    </h1>
  )
}
