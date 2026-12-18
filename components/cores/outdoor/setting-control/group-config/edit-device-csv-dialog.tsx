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
import { configLatLongLampAndPoleAction } from "@/app/actions/group-config"
import { toast } from "sonner"
import {
  AlertTriangle,
  Loader2,
  FileSpreadsheet,
  Edit,
  Upload,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import {
  decodeCsvBuffer,
  detectCsvDelimiter,
  normalizeDeviceId,
  parseCsvLine,
  splitCsvLines,
} from "./csv-utils"

interface EditDeviceCsvDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
  group: GroupConfigData
}

interface DeviceUpdateData {
  imsi: string
  lat_lamp: string
  long_lamp: string
  name_pole: string
  name_gov: string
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
  "รหัสอุปกรณ์",
])

const LAT_HEADERS = new Set(["latitude", "lat", "lat_lamp", "ละติจูด"])
const LNG_HEADERS = new Set(["longitude", "long", "lng", "long_lamp", "lng_lamp", "ลองจิจูด"])
const POLE_HEADERS = new Set([
  "pole name",
  "pole_name",
  "pole",
  "name_pole",
  "street_light_name",
  "ชื่อเสา",
])
const GOV_HEADERS = new Set(["gov name", "gov_name", "gov", "name_gov", "ครุภัณฑ์"])

const EDIT_CSV_HEADER_KEYWORDS = new Set([
  ...DEVICE_ID_HEADERS,
  ...LAT_HEADERS,
  ...LNG_HEADERS,
  ...POLE_HEADERS,
  ...GOV_HEADERS,
])

export function EditDeviceCsvDialog({
  open,
  onOpenChange,
  onSuccess,
  group,
}: EditDeviceCsvDialogProps) {
  const t = useTranslations("GroupConfig.editCsvDialog")
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [deviceData, setDeviceData] = useState<DeviceUpdateData[]>([])
  const [progress, setProgress] = useState(0)
  const [previewPage, setPreviewPage] = useState(0)
  const [hasScientificNotation, setHasScientificNotation] = useState(false)

  const resetDialogState = useCallback(() => {
    setFile(null)
    setDeviceData([])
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
    () => Math.max(1, Math.ceil(deviceData.length / PREVIEW_PAGE_SIZE)),
    [deviceData.length]
  )

  const paginatedData = useMemo(
    () => deviceData.slice(previewPage * PREVIEW_PAGE_SIZE, (previewPage + 1) * PREVIEW_PAGE_SIZE),
    [deviceData, previewPage]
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
          toast.error(t("noDataFound"))
          setFile(null)
          setDeviceData([])
          return
        }

        const delimiter = detectCsvDelimiter(lines[0])
        const firstRowCells = parseCsvLine(lines[0], delimiter).map((cell) => cell.toLowerCase())
        const isHeaderRow = firstRowCells.some((cell) => EDIT_CSV_HEADER_KEYWORDS.has(cell))
        const startIndex = isHeaderRow ? 1 : 0

        let imsiIdx = 0
        let latIdx = 1
        let lngIdx = 2
        let poleIdx = 3
        let govIdx = 4

        if (isHeaderRow) {
          const matchedImsi = firstRowCells.findIndex((cell) => DEVICE_ID_HEADERS.has(cell))
          const matchedLat = firstRowCells.findIndex((cell) => LAT_HEADERS.has(cell))
          const matchedLng = firstRowCells.findIndex((cell) => LNG_HEADERS.has(cell))
          const matchedPole = firstRowCells.findIndex((cell) => POLE_HEADERS.has(cell))
          const matchedGov = firstRowCells.findIndex((cell) => GOV_HEADERS.has(cell))

          if (matchedImsi !== -1) {
            imsiIdx = matchedImsi
            latIdx = matchedLat
            lngIdx = matchedLng
            poleIdx = matchedPole
            govIdx = matchedGov
          }
        }

        const extractedData: DeviceUpdateData[] = []
        let foundScientificNotation = false

        for (let i = startIndex; i < lines.length; i++) {
          const parts = parseCsvLine(lines[i], delimiter)
          const rawImsi = imsiIdx >= 0 ? (parts[imsiIdx] ?? "") : ""
          const lat_lamp = latIdx >= 0 ? (parts[latIdx] ?? "").trim() : ""
          const long_lamp = lngIdx >= 0 ? (parts[lngIdx] ?? "").trim() : ""
          const name_pole = poleIdx >= 0 ? (parts[poleIdx] ?? "").trim() : ""
          const name_gov = govIdx >= 0 ? (parts[govIdx] ?? "").trim() : ""

          const normalizedImsi = normalizeDeviceId(rawImsi)
          const imsi = normalizedImsi.value
          const hasAnyUpdateField = Boolean(lat_lamp || long_lamp || name_pole || name_gov)

          if (
            imsi &&
            !DEVICE_ID_HEADERS.has(imsi.toLowerCase()) &&
            /^[a-zA-Z0-9._-]+$/.test(imsi) &&
            hasAnyUpdateField
          ) {
            if (normalizedImsi.wasScientificNotation) {
              foundScientificNotation = true
            }
            extractedData.push({
              imsi,
              lat_lamp,
              long_lamp,
              name_pole,
              name_gov,
            })
          }
        }

        if (extractedData.length === 0) {
          toast.error(t("noDataFound"))
          setFile(null)
          setDeviceData([])
          setHasScientificNotation(false)
          return
        }

        setDeviceData(extractedData)
        setHasScientificNotation(foundScientificNotation)
        setPreviewPage(0)
      } finally {
        inputEl.value = ""
      }
    },
    [t]
  )

  const handleUpload = useCallback(async () => {
    if (!deviceData.length) return
    setUploading(true)
    setProgress(0)

    let successCount = 0
    let failureCount = 0

    for (let i = 0; i < deviceData.length; i++) {
      const data = deviceData[i]
      try {
        const result = await configLatLongLampAndPoleAction(data)
        if (result.result) {
          successCount++
        } else {
          failureCount++
        }
      } catch (error) {
        console.error("Error updating device:", data.imsi, error)
        failureCount++
      }
      setProgress(Math.round(((i + 1) / deviceData.length) * 100))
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
      setDeviceData([])
    } else {
      toast.warning(t("uploadPartial", { success: successCount, failed: failureCount }))
    }
  }, [deviceData, onOpenChange, onSuccess, t])

  const handleDownloadTemplate = useCallback(() => {
    const header = "Device ID,Latitude,Longitude,Pole Name,Gov Name"
    const row1 = '="IMEI000002",14.030682,100.321522,LES-SOLAR-01,="0001"'
    const csvContent = `\uFEFF${header}\n${row1}`
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)
    link.setAttribute("href", url)
    link.setAttribute("download", "template_update_devices.csv")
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
        className="w-[calc(100%-2rem)] sm:max-w-2xl max-h-[calc(100dvh-2.5rem)] sm:max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden"
      >
        <DialogHeader className="px-6 py-4 pr-12 border-b shrink-0 text-left">
          <DialogTitle className="text-lg font-semibold flex items-center justify-start gap-2 text-left">
            <Edit className="h-5 w-5 text-primary shrink-0" />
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
            <Label htmlFor="csv-update-file" className="text-sm">
              {t("selectFile")}
            </Label>
            <div className="flex gap-2 items-center min-w-0">
              <div className="relative flex-1 min-w-0">
                <Input
                  id="csv-update-file"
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

          {deviceData.length > 0 && (
            <div className="rounded-lg border border-border/60 bg-muted/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("totalFound", { count: deviceData.length })}</span>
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
                      <TableHead className="h-8 px-2.5 text-xs">
                        {t("previewHeaders.latitude")}
                      </TableHead>
                      <TableHead className="h-8 px-2.5 text-xs">
                        {t("previewHeaders.longitude")}
                      </TableHead>
                      <TableHead className="h-8 px-2.5 text-xs">
                        {t("previewHeaders.poleName")}
                      </TableHead>
                      <TableHead className="h-8 px-2.5 text-xs">
                        {t("previewHeaders.govName")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedData.map((row, idx) => (
                      <TableRow key={`${row.imsi}-${previewPage}-${idx}`}>
                        <TableCell className="py-1.5 px-2.5 text-center text-xs text-muted-foreground">
                          {previewPage * PREVIEW_PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="py-1.5 px-2.5 font-mono text-xs">
                          {row.imsi}
                        </TableCell>
                        <TableCell className="py-1.5 px-2.5 text-xs">
                          {row.lat_lamp || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2.5 text-xs">
                          {row.long_lamp || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2.5 text-xs">
                          {row.name_pole || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2.5 text-xs">
                          {row.name_gov || "-"}
                        </TableCell>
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
            className="cursor-pointer"
            onClick={handleUpload}
            disabled={!file || deviceData.length === 0 || uploading}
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
