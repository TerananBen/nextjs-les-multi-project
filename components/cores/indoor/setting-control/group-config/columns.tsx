"use client"

import * as React from "react"
import { ColumnDef } from "@tanstack/react-table"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowUpDown,
  Lightbulb,
  Loader2,
  Radio,
  Router,
  Settings2,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { usePermission } from "@/components/providers/permission-provider"
import { deleteGroupConfigAction } from "@/app/actions/group-config"
import { cn } from "@/lib/utils"
import { ControlGroupDialog } from "./control-group-dialog"
import type { IndoorGatewayData } from "./types"

const formatLastSeen = (value: string | null | undefined, locale: string): string => {
  if (!value) return "-"
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString(locale === "th" ? "th-TH" : "en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export const useGroupConfigColumns = (onDataChange?: () => void) => {
  const t = useTranslations("IndoorGateway.table")
  const locale = useLocale()

  return React.useMemo<ColumnDef<IndoorGatewayData>[]>(
    () => [
      {
        accessorKey: "gateway_name",
        header: ({ column }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="-ml-3 h-8 text-sm font-semibold hover:bg-muted/50 cursor-pointer"
          >
            {t("gateway")}
            <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        ),
        cell: ({ row }) => {
          const name = row.original.gateway_name || "-"
          const sn = row.original.SN
          return (
            <div className="flex items-center gap-2.5 min-w-0 text-left py-0.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Router className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-medium text-foreground truncate">{name}</span>
                {sn && (
                  <span className="font-mono text-xs text-muted-foreground truncate">SN: {sn}</span>
                )}
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: "location",
        header: ({ column }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="-ml-3 h-8 text-sm font-semibold hover:bg-muted/50 cursor-pointer"
          >
            {t("location")}
            <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        ),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground truncate block max-w-[220px]">
            {row.original.location || "-"}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: ({ column }) => (
          <Button
            variant="ghost"
            size="sm"
            className="mx-auto flex h-8 text-sm font-semibold hover:bg-muted/50 cursor-pointer"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {t("status")}
            <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        ),
        cell: ({ row }) => {
          const status = row.original.status
          if (status === "online") {
            return (
              <div className="flex justify-center">
                <Badge
                  variant="outline"
                  className="gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                >
                  <Wifi className="h-3 w-3" />
                  {t("online")}
                </Badge>
              </div>
            )
          }
          if (status === "offline") {
            return (
              <div className="flex justify-center">
                <Badge
                  variant="outline"
                  className="gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium bg-destructive/10 text-destructive border-destructive/20"
                >
                  <WifiOff className="h-3 w-3" />
                  {t("offline")}
                </Badge>
              </div>
            )
          }
          return (
            <div className="flex justify-center">
              <Badge
                variant="outline"
                className="gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-muted-foreground border-dashed"
              >
                {t("unknown")}
              </Badge>
            </div>
          )
        },
      },
      {
        accessorKey: "total_devices",
        header: ({ column }) => (
          <Button
            variant="ghost"
            size="sm"
            className="mx-auto flex h-8 text-sm font-semibold hover:bg-muted/50 cursor-pointer"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {t("connectedDevices")}
            <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        ),
        cell: ({ row }) => {
          const total = row.original.total_devices ?? 0
          const lights = row.original.light_count
          const sensors = row.original.sensor_count
          const hasBreakdown = lights !== undefined || sensors !== undefined

          return (
            <div className="flex flex-col items-center gap-1">
              <Badge
                variant={total > 0 ? "secondary" : "outline"}
                className={cn(
                  "font-mono text-xs px-2.5 py-0.5 rounded-full font-medium transition-colors",
                  total > 0
                    ? "bg-primary/10 text-primary border-primary/20"
                    : "text-muted-foreground/60 border-dashed"
                )}
              >
                {total} {t("devicesUnit")}
              </Badge>
              {hasBreakdown && (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  {lights !== undefined && (
                    <span className="inline-flex items-center gap-1">
                      <Lightbulb className="h-3 w-3" />
                      {lights} {t("lightsUnit")}
                    </span>
                  )}
                  {sensors !== undefined && (
                    <span className="inline-flex items-center gap-1">
                      <Radio className="h-3 w-3" />
                      {sensors} {t("sensorsUnit")}
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: "last_seen",
        header: ({ column }) => (
          <Button
            variant="ghost"
            size="sm"
            className="mx-auto flex h-8 text-sm font-semibold hover:bg-muted/50 cursor-pointer"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {t("lastSeen")}
            <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        ),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {formatLastSeen(row.original.last_seen, locale)}
          </span>
        ),
      },
      {
        id: "control",
        header: () => <div className="text-center text-sm font-semibold">{t("control")}</div>,
        cell: ({ row }) => <ControlGatewayCell row={row.original} />,
      },
      {
        id: "actions",
        header: () => <div className="text-center text-sm font-semibold">{t("delete")}</div>,
        cell: ({ row }) => <RowActionsCell row={row.original} onSuccess={onDataChange} />,
      },
    ],
    [t, locale, onDataChange]
  )
}

const ControlGatewayCell = ({ row }: { row: IndoorGatewayData }) => {
  const t = useTranslations("IndoorGateway.table")
  const { getPermission } = usePermission()
  const { control: canControl } = getPermission("V_GroupConfig")
  const [open, setOpen] = React.useState(false)

  return (
    <div className="flex justify-center">
      <Button
        variant="outline"
        size="sm"
        className={cn(
          "cursor-pointer h-8 px-3 gap-1.5 shadow-2xs hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors",
          !canControl && "opacity-50 cursor-not-allowed"
        )}
        onClick={() => {
          if (canControl) setOpen(true)
          else toast.error(t("permissionDenied"))
        }}
        disabled={!canControl}
      >
        <Settings2 className="h-3.5 w-3.5 text-current" />
        <span className="text-xs font-medium">{t("control")}</span>
      </Button>
      <ControlGroupDialog open={open} onOpenChange={setOpen} group={row} />
    </div>
  )
}

const RowActionsCell = ({
  row,
  onSuccess,
}: {
  row: IndoorGatewayData
  onSuccess?: () => void
}) => {
  const t = useTranslations("IndoorGateway.table")
  const tDelete = useTranslations("IndoorGateway.deleteDialog")
  const { getPermission } = usePermission()
  const { writable: canManage } = getPermission("V_GroupConfig")

  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      const result = await deleteGroupConfigAction(row.SN, row.gateway_name)
      if (result.result) {
        toast.success(tDelete("success"))
        setIsDeleteOpen(false)
        onSuccess?.()
      } else {
        toast.error(tDelete("error"))
      }
    } catch (error) {
      console.error("Delete gateway error:", error)
      toast.error(tDelete("error"))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("delete")}
        title={t("delete")}
        disabled={!canManage}
        onClick={() => {
          if (canManage) setIsDeleteOpen(true)
          else toast.error(t("permissionDenied"))
        }}
        className={cn(
          "h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10 transition-colors",
          canManage ? "cursor-pointer" : "opacity-50 cursor-not-allowed"
        )}
      >
        <Trash2 className="h-4 w-4" />
      </Button>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tDelete("title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tDelete("description", { name: row.gateway_name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={isDeleting}>
              {tDelete("cancel")}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              className="cursor-pointer"
              onClick={(e) => {
                e.preventDefault()
                void handleDelete()
              }}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isDeleting ? tDelete("deleting") : tDelete("confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
