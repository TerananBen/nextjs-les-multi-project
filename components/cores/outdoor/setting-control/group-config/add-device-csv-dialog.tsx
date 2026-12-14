"use client"

import { useState, useMemo, useCallback, useEffect } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { GroupConfigData } from "@/types/group-config"
import { addRtuToGroupAction } from "@/app/actions/group-config"
import { toast } from "sonner"
import {
  AlertTriangle,
  Loader2,
  FileSpreadsheet,
  Upload,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react"
import {
  decodeCsvBuffer,
  detectCsvDelimiter,
  normalizeDeviceId,
  parseCsvLine,
  splitCsvLines,
} from "./csv-utils"

interface AddDeviceCsvDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
  group: GroupConfigData
}

const PREVIEW_PAGE_SIZE = 5

const DEVICE_ID_HEADERS = new Set([
  "device id",
  "device_id",
  "deviceid",
  "imsi",
  "imei",
  "sn",
  "serial",
  "serial number",
  "serial_number",
  "rtu",
  "rtu_id",
  "id",
  "รหัสอุปกรณ์",
])

const GENERIC_HEADER_KEYWORDS = new Set([
  "latitude",
  "longitude",
  "lat",
  "lng",
  "long",
  "pole name",
  "name_pole",
  "gov name",
  "name_gov",
  "group",
  "group_name",
  "name",
])

export function AddDeviceCsvDialog({
  open,
  onOpenChange,
  onSuccess,
  group,
}: AddDeviceCsvDialogProps) {
  const t = useTranslations("GroupConfig.csvDialog")
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [imsis, setImsis] = useState<string[]>([])
  const [progress, setProgress] = useState(0)
  const [previewPage, setPreviewPage] = useState(0)
  const [hasScientificNotation, setHasScientificNotation] = useState(false)

  const resetDialogState = useCallback(() => {
    setFile(null)
    setImsis([])
    setProgress(0)
    setPreviewPage(0)
    setHasScientificNotation(false)
  }, [])

  useEffect(() => {
    if (!open) {
      resetDialogState()
    }
  }, [open, resetDialogState])

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (uploading && !nextOpen) return
      if (!nextOpen) {
        resetDialogState()
      }
      onOpenChange(nextOpen)
    },
    [uploading, resetDialogState, onOpenChange]
  )

  const previewTotalPages = useMemo(
    () => Math.max(1, Math.ceil(imsis.length / PREVIEW_PAGE_SIZE)),
    [imsis.length]
  )

  const paginatedImsis = useMemo(
    () => imsis.slice(previewPage * PREVIEW_PAGE_SIZE, (previewPage + 1) * PREVIEW_PAGE_SIZE),
    [imsis, previewPage]
  )

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const inputEl = e.target
      const selectedFile = inputEl.files?.[0]
      if (!selectedFile) return

      try {
        setFile(selectedFile)

        const buffer = await selectedFile.arrayBuffer()
        const text = decodeCsvBuffer(buffer)
        const lines = splitCsvLines(text)

        if (lines.length === 0) {
          toast.error(t("noDeviceIdFound"))
          setFile(null)
          setImsis([])
          return
        }

        const delimiter = detectCsvDelimiter(lines[0])
        const firstRowCells = parseCsvLine(lines[0], delimiter)
        const normalizedFirstRow = firstRowCells.map((cell) => cell.toLowerCase())

        const matchedHeaderCol = normalizedFirstRow.findIndex((cell) =>
          DEVICE_ID_HEADERS.has(cell)
        )
        const isGenericHeaderRow =
          matchedHeaderCol !== -1 ||
          normalizedFirstRow.some((cell) => GENERIC_HEADER_KEYWORDS.has(cell))

        const targetColIndex = matchedHeaderCol !== -1 ? matchedHeaderCol : 0
        const startRow = isGenericHeaderRow ? 1 : 0

        const seen = new Set<string>()
        const extractedIds: string[] = []
        let foundScientificNotation = false

        for (let i = startRow; i < lines.length; i++) {
          const cells = parseCsvLine(lines[i], delimiter)
          const normalized = normalizeDeviceId(cells[targetColIndex] ?? "")
          const rawId = normalized.value
          if (!rawId) continue
          if (DEVICE_ID_HEADERS.has(rawId.toLowerCase())) continue
          if (!/^[a-zA-Z0-9._-]+$/.test(rawId)) continue
          if (normalized.wasScientificNotation) {
            foundScientificNotation = true
          }
          if (!seen.has(rawId)) {
            seen.add(rawId)
            extractedIds.push(rawId)
          }
        }

        if (extractedIds.length === 0) {
          toast.error(t("noDeviceIdFound"))
          setFile(null)
          setImsis([])
          setHasScientificNotation(false)
          return
        }

        setImsis(extractedIds)
        setHasScientificNotation(foundScientificNotation)
        setPreviewPage(0)
      } finally {
        inputEl.value = ""
      }
    },
    [t]
  )

  const handleUpload = useCallback(async () => {
    if (!imsis.length) return
    setUploading(true)
    setProgress(0)

    let successCount = 0
    let failureCount = 0

    for (let i = 0; i < imsis.length; i++) {
      const imsi = imsis[i]
      try {
        const result = await addRtuToGroupAction({
          group_code: group.group_code,
          group_name: group.group_name,
          imsi: imsi,
        })
        if (result.result) {
          successCount++
        } else {
          failureCount++
        }
      } catch (error) {
        console.error("Error adding IMSI:", imsi, error)
        failureCount++
      }
      setProgress(Math.round(((i + 1) / imsis.length) * 100))
      await new Promise((resolve) => setTimeout(resolve, 250))
    }

    setUploading(false)
    if (successCount > 0) {
      onSuccess?.()
    }
    if (failureCount === 0) {
      toast.success(t("uploadSuccess", { count: successCount }))
      onOpenChange(false)
      setFile(null)
      setImsis([])
    } else {
      toast.warning(t("uploadPartial", { success: successCount, failed: failureCount }))
    }
  }, [imsis, group.group_code, group.group_name, onOpenChange, onSuccess, t])

  const handleDownloadTemplate = useCallback(() => {
    const csvContent = '\uFEFFDevice ID\n="123456789012345"\n="987654321098765"'
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)
    link.setAttribute("href", url)
    link.setAttribute("download", "template_devices.csv")
    link.style.visibility = "hidden"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, [])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={!uploading}
        onInteractOutside={(e) => {
          if (uploading) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (uploading) e.preventDefault()
        }}
        className="w-[calc(100%-2rem)] sm:max-w-xl max-h-[calc(100dvh-2.5rem)] sm:max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden"
      >
        <DialogHeader className="px-6 py-4 pr-12 border-b shrink-0 text-left">
          <DialogTitle className="text-lg font-semibold flex items-center justify-start gap-2 text-left">
            <Plus className="h-5 w-5 text-primary shrink-0" />
            {t("title")}
          </DialogTitle>
          <DialogDescription className="sr-only">{t("title")}</DialogDescription>
          <div className="text-sm text-muted-foreground text-left">
            {t("groupLabel", { defaultValue: "กลุ่ม" })}:{" "}
            <span className="font-medium text-foreground">{group.group_name}</span>
            {group.sub_district && group.sub_district !== "-" ? (
              <span className="text-muted-foreground"> ({group.sub_district})</span>
            ) : null}
          </div>
        </DialogHeader>

        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden flex-1 space-y-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="csv-file" className="text-sm">
              {t("selectFile")}
            </Label>
            <div className="flex gap-2 items-center min-w-0">
              <div className="relative flex-1 min-w-0">
                <Input
                  id="csv-file"
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 disabled:opacity-0 cursor-pointer z-10"
                  disabled={uploading}
                />
                <div
                  className={`flex h-9 w-full min-w-0 items-center overflow-hidden rounded-md border border-input bg-background px-2.5 py-1.5 text-sm ring-offset-background ${uploading ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <div className="shrink-0 bg-secondary text-secondary-foreground hover:bg-secondary/80 px-2.5 py-1 rounded-md text-xs font-medium mr-2.5 whitespace-nowrap transition-colors">
                    {t("chooseFile")}
                  </div>
                  <span
                    className="min-w-0 flex-1 text-xs sm:text-sm text-muted-foreground truncate"
                    title={file ? file.name : undefined}
                  >
                    {file ? file.name : t("noFileChosen")}
                  </span>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={handleDownloadTemplate}
                className="cursor-pointer shrink-0 px-3 whitespace-nowrap h-9 text-xs sm:text-sm"
                title={t("downloadTemplate")}
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                <span className="ml-1.5 hidden sm:inline">{t("downloadTemplate")}</span>
              </Button>
            </div>
          </div>

          {imsis.length > 0 && (
            <div className="rounded-lg border border-border/60 bg-muted/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("totalFound", { count: imsis.length })}</span>
                </div>
                {previewTotalPages > 1 && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span>
                      {t("previewPagination", {
                        page: previewPage + 1,
                        totalPages: previewTotalPages,
                      })}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-6 w-6 cursor-pointer"
                        disabled={previewPage === 0}
                        onClick={() => setPreviewPage((p) => p - 1)}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-6 w-6 cursor-pointer"
                        disabled={previewPage >= previewTotalPages - 1}
                        onClick={() => setPreviewPage((p) => p + 1)}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Scientific notation warning */}
              {hasScientificNotation && (
                <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{t("scientificNotationWarning")}</span>
                </div>
              )}

              {/* Preview Table */}
              <div className="rounded-md border bg-background overflow-auto max-h-[200px]">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-[40px] h-8 px-2.5 text-center text-xs">#</TableHead>
                      <TableHead className="h-8 px-2.5 text-xs">
                        {t("previewHeaders.deviceId")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedImsis.map((imsi, idx) => (
                      <TableRow key={`${imsi}-${previewPage}-${idx}`}>
                        <TableCell className="py-1.5 px-2.5 text-center text-xs text-muted-foreground">
                          {previewPage * PREVIEW_PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="py-1.5 px-2.5 font-mono text-xs">{imsi}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {uploading && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground text-center">{progress}%</p>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-4 border-t shrink-0 bg-muted/20">
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={uploading}
          >
            {t("cancel")}
          </Button>
          <Button
            onClick={handleUpload}
            className="cursor-pointer"
            disabled={!file || imsis.length === 0 || uploading}
          >
            {uploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("uploading")}
              </>
            ) : (
              <>
                <Upload className="cursor-pointer mr-2 h-4 w-4" />
                {t("upload")}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
