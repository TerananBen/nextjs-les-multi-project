"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  ChevronLeft,
  ChevronRight,
  Edit,
  Inbox,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  deleteAdminAlertTemplateAction,
  getAdminAlertTemplatesAction,
} from "@/app/actions/daily-alerts-admin"
import type { DailyAlertTemplateItem } from "@/types/setting-system"
import { cn } from "@/lib/utils"
import { AlertTemplateDialog } from "./alert-template-dialog"

interface AlertTemplatesTabProps {
  initialData: DailyAlertTemplateItem[]
  onTemplatesChange?: (templates: DailyAlertTemplateItem[]) => void
}

export const AlertTemplatesTab = ({
  initialData = [],
  onTemplatesChange,
}: AlertTemplatesTabProps) => {
  const t = useTranslations("AlertTemplatesAdmin")
  const locale = useLocale()

  const [data, setData] = React.useState<DailyAlertTemplateItem[]>(initialData)
  const [loading, setLoading] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [pageIndex, setPageIndex] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(10)

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [selectedTemplate, setSelectedTemplate] = React.useState<DailyAlertTemplateItem | null>(
    null
  )
  const [deleteTarget, setDeleteTarget] = React.useState<DailyAlertTemplateItem | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  React.useEffect(() => {
    setData(initialData)
  }, [initialData])

  const refreshList = React.useCallback(async () => {
    setLoading(true)
    try {
      const fresh = await getAdminAlertTemplatesAction()
      setData(fresh)
      onTemplatesChange?.(fresh)
    } finally {
      setLoading(false)
    }
  }, [onTemplatesChange])

  const formatTimestamp = React.useCallback(
    (dateStr?: string | null) => {
      if (!dateStr) return "-"
      const d = new Date(dateStr)
      if (Number.isNaN(d.getTime())) return dateStr
      return d.toLocaleString(locale === "th" ? "th-TH" : "en-US", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    },
    [locale]
  )

  const filteredData = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return data
    return data.filter(
      (item) =>
        item.languageCode.toLowerCase().includes(q) ||
        item.languageName.toLowerCase().includes(q)
    )
  }, [data, searchQuery])

  const pageCount = Math.max(1, Math.ceil(filteredData.length / pageSize))
  const safePageIndex = Math.min(Math.max(0, pageIndex), pageCount - 1)

  const paginatedData = React.useMemo(() => {
    const start = safePageIndex * pageSize
    return filteredData.slice(start, start + pageSize)
  }, [filteredData, safePageIndex, pageSize])

  const handleOpenAdd = () => {
    setSelectedTemplate(null)
    setDialogOpen(true)
  }

  const handleOpenDetail = (item: DailyAlertTemplateItem) => {
    setSelectedTemplate(item)
    setDialogOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await deleteAdminAlertTemplateAction(deleteTarget.languageCode)
      if (res.success) {
        toast.success(t("deleteSuccess"))
        setDeleteTarget(null)
        await refreshList()
      } else {
        toast.error(res.message || t("deleteError"))
      }
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3 w-full h-full">
      {/* Filter Toolbar: Search Input + Add Template Button */}
      <div className="rounded-lg border bg-card text-card-foreground p-2 shadow-2xs">
        <div className="flex items-center gap-2 sm:gap-2.5 w-full">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder={t("searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPageIndex(0)
              }}
              className="pl-9 pr-9 h-9 text-sm bg-background border-input w-full shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setPageIndex(0)
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <Button
            type="button"
            onClick={handleOpenAdd}
            aria-label={t("addTemplate")}
            title={t("addTemplate")}
            className="h-9 w-9 sm:w-auto px-0 sm:px-3.5 shrink-0 cursor-pointer sm:gap-1.5 text-sm"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">{t("addTemplate")}</span>
          </Button>
        </div>
      </div>

      {/* Table + Pagination (Matching api-data-table.tsx) */}
      <div className="flex flex-1 flex-col justify-between gap-3 h-full">
        <div className="rounded-lg border bg-card text-card-foreground shadow-2xs overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 pl-4 text-sm font-semibold text-muted-foreground text-left w-[150px]">
                  {t("colCode")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-left w-[180px]">
                  {t("colName")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[120px]">
                  {t("colStatus")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-left">
                  {t("colSubject")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[170px]">
                  {t("colUpdatedAt")}
                </TableHead>
                <TableHead className="h-10 px-3 text-sm font-semibold text-muted-foreground text-center w-[120px] whitespace-nowrap">
                  {t("colActions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center">
                    <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      <span>{t("loading")}</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedData.length > 0 ? (
                paginatedData.map((item) => (
                  <TableRow
                    key={item.languageCode || String(item.id)}
                    className="hover:bg-muted/40 transition-colors"
                  >
                    <TableCell className="py-2.5 px-3 pl-4 text-left">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold uppercase text-foreground">
                          {item.languageCode}
                        </span>
                        {item.isDefault && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 h-5 border-primary/40 bg-primary/10 text-primary"
                          >
                            {t("defaultBadge")}
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="py-2.5 px-3 text-left text-sm font-medium text-foreground">
                      {item.languageName}
                    </TableCell>

                    <TableCell className="py-2.5 px-3 text-center">
                      <Badge
                        variant={item.isEnabled ? "default" : "secondary"}
                        className={cn(
                          "text-xs font-normal",
                          item.isEnabled &&
                            "bg-emerald-600 hover:bg-emerald-700 text-white border-transparent"
                        )}
                      >
                        {item.isEnabled ? t("enabled") : t("disabled")}
                      </Badge>
                    </TableCell>

                    <TableCell className="py-2.5 px-3 text-left max-w-[340px]">
                      <p
                        title={item.emailSubjectTemplate || undefined}
                        className="text-xs text-muted-foreground truncate"
                      >
                        {item.emailSubjectTemplate || "-"}
                      </p>
                    </TableCell>

                    <TableCell className="py-2.5 px-3 text-center">
                      <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                        {formatTimestamp(item.updatedAt || item.createdAt)}
                      </span>
                    </TableCell>

                    <TableCell className="py-2.5 px-3 text-center">
                      <div className="flex justify-center">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0 cursor-pointer">
                              <span className="sr-only">Open menu</span>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => handleOpenDetail(item)}
                              className="cursor-pointer text-xs"
                            >
                              <Edit className="mr-2 h-3.5 w-3.5" />
                              {t("viewDetail")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              disabled={item.isDefault}
                              onClick={() => {
                                if (!item.isDefault) setDeleteTarget(item)
                              }}
                              className={cn(
                                "text-destructive focus:text-destructive text-xs",
                                item.isDefault
                                  ? "opacity-50 cursor-not-allowed"
                                  : "cursor-pointer"
                              )}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5 text-destructive" />
                              {t("delete")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="h-36 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1.5 py-6">
                      <Inbox className="h-7 w-7 text-muted-foreground/40" />
                      <p className="text-sm font-medium">{t("noData")}</p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Section */}
        <div className="mt-auto flex flex-col sm:flex-row items-center justify-between gap-3 px-1 py-2 text-sm text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              {t("totalItems")} {filteredData.length}
            </span>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-medium">{t("rowsPerPage")}</span>
              <Select
                value={`${pageSize}`}
                onValueChange={(value) => {
                  setPageSize(Number(value))
                  setPageIndex(0)
                }}
              >
                <SelectTrigger className="h-8 w-[70px] cursor-pointer">
                  <SelectValue placeholder={pageSize} />
                </SelectTrigger>
                <SelectContent side="top">
                  {[10, 20, 30, 40, 50].map((size) => (
                    <SelectItem key={size} value={`${size}`} className="cursor-pointer">
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center space-x-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 cursor-pointer"
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              disabled={safePageIndex <= 0}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-1">
              {(() => {
                const current = safePageIndex
                const maxVisible = 5
                let start = Math.max(0, current - Math.floor(maxVisible / 2))
                const end = Math.min(pageCount, start + maxVisible)
                start = Math.max(0, end - maxVisible)

                const pages: number[] = []
                for (let i = start; i < end; i++) pages.push(i)

                return (
                  <>
                    {start > 0 && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          onClick={() => setPageIndex(0)}
                        >
                          1
                        </Button>
                        {start > 1 && <span className="px-1 text-muted-foreground">...</span>}
                      </>
                    )}
                    {pages.map((p) => (
                      <Button
                        key={p}
                        type="button"
                        variant={current === p ? "default" : "outline"}
                        size="icon"
                        className="h-8 w-8 cursor-pointer"
                        onClick={() => setPageIndex(p)}
                      >
                        {p + 1}
                      </Button>
                    ))}
                    {end < pageCount && (
                      <>
                        {end < pageCount - 1 && (
                          <span className="px-1 text-muted-foreground">...</span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          onClick={() => setPageIndex(pageCount - 1)}
                        >
                          {pageCount}
                        </Button>
                      </>
                    )}
                  </>
                )
              })()}
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 cursor-pointer"
              onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
              disabled={safePageIndex >= pageCount - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Add / Edit Template Dialog */}
      <AlertTemplateDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        template={selectedTemplate}
        existingCodes={data.map((d) => d.languageCode.trim().toLowerCase())}
        onSaved={refreshList}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteDescription")}{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.languageName} ({deleteTarget?.languageCode.toUpperCase()})
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={deleting}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmDelete()
              }}
              disabled={deleting}
              className="cursor-pointer bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {t("deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
