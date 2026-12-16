import { Skeleton } from "@/components/ui/skeleton"

export default function MainLoading() {
  return (
    <div className="flex flex-1 flex-col gap-3 p-3 md:p-4 w-full">
      {/* Toolbar Skeleton */}
      <div className="rounded-lg border border-border bg-card p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-40 rounded-md" />
          <Skeleton className="h-9 w-36 rounded-md" />
          <Skeleton className="h-9 w-44 rounded-md hidden sm:block" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
      </div>

      {/* Summary Cards Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`kpi-${index}`}
            className="rounded-lg border border-border bg-card p-4 space-y-2.5"
          >
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>

      {/* Main Content / Table Skeleton */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3 flex-1">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={`row-${index}`} className="flex items-center gap-3 py-1">
              <Skeleton className="h-5 w-24 shrink-0" />
              <Skeleton className="h-5 flex-1" />
              <Skeleton className="h-5 w-28 hidden sm:block shrink-0" />
              <Skeleton className="h-5 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
