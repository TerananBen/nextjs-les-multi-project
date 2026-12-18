"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { useGroupConfigColumns } from "./columns"
import { DataTable } from "./data-table"
import { MOCK_INDOOR_GATEWAYS } from "./mock-gateways"
import type { IndoorGatewayData } from "./types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Search, RefreshCw, X, Radar } from "lucide-react"
import { cn } from "@/lib/utils"
import { AddScanGatewayDialog } from "./add-scan-gateway-dialog"

interface GroupConfigClientProps {
  initialData?: IndoorGatewayData[]
}

export function GroupConfigClient({ initialData = MOCK_INDOOR_GATEWAYS }: GroupConfigClientProps) {
  const t = useTranslations("IndoorGateway")

  // State
  const [data, setData] = React.useState<IndoorGatewayData[]>(initialData)
  const [loading, setLoading] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [addScanOpen, setAddScanOpen] = React.useState(false)

  React.useEffect(() => {
    setData(initialData)
  }, [initialData])

  const fetchData = React.useCallback(async () => {
    setLoading(true)
    try {
      setData(MOCK_INDOOR_GATEWAYS)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleGatewayAdded = React.useCallback((newGateway: IndoorGatewayData) => {
    setData((prev) => [newGateway, ...prev])
  }, [])

  // Columns
  const columns = useGroupConfigColumns(fetchData)

  // Local Filtering
  const filteredData = React.useMemo(() => {
    if (!searchQuery.trim()) return data
    const lowerQuery = searchQuery.toLowerCase().trim()
    return data.filter(
      (gateway) =>
        gateway.gateway_name.toLowerCase().includes(lowerQuery) ||
        gateway.SN.toLowerCase().includes(lowerQuery) ||
        gateway.location.toLowerCase().includes(lowerQuery)
    )
  }, [data, searchQuery])

  return (
    <div className="flex flex-1 flex-col gap-4 w-full h-full">
      {/* Filter & Action Bar */}
      <div className="flex items-center gap-2 p-2 rounded-lg border bg-card text-card-foreground shadow-2xs">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-9 h-9 text-sm bg-background w-full shadow-2xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Add / Scan Button */}
        <Button
          type="button"
          size="sm"
          onClick={() => setAddScanOpen(true)}
          disabled={loading}
          aria-label={t("addScan")}
          title={t("addScan")}
          className="h-9 px-3 sm:px-3.5 shrink-0 cursor-pointer text-sm font-medium shadow-2xs"
        >
          <Radar className="h-4 w-4 mr-1.5 shrink-0" />
          <span>{t("addScan")}</span>
        </Button>

        {/* Refresh Button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void fetchData()}
          disabled={loading}
          aria-label={t("refresh")}
          title={t("refresh")}
          className="h-9 w-9 sm:w-auto px-0 sm:px-3.5 shrink-0 cursor-pointer text-sm font-medium shadow-2xs"
        >
          <RefreshCw className={cn("h-4 w-4 sm:mr-1.5", loading && "animate-spin")} />
          <span className="hidden sm:inline">{t("refresh")}</span>
        </Button>
      </div>

      {/* Table Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <DataTable columns={columns} data={filteredData} loading={loading} />
      </div>

      <AddScanGatewayDialog
        open={addScanOpen}
        onOpenChange={setAddScanOpen}
        onGatewayAdded={handleGatewayAdded}
      />
    </div>
  )
}
