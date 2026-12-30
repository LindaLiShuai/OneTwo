import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function CardBox({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card p-4 shadow-xs", className)}>
      {children}
    </div>
  );
}

function StatCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <CardBox key={i} className="space-y-2">
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-32" />
        </CardBox>
      ))}
    </div>
  );
}

function TwoColumnCardsSkeleton() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {Array.from({ length: 2 }).map((_, i) => (
        <CardBox key={i} className="space-y-3">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-3 w-44" />
          <Skeleton className="h-28 w-full" />
        </CardBox>
      ))}
    </div>
  );
}

/** 路由段通用加载骨架（(app)/loading.tsx） */
export function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="space-y-2">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-4 w-56" />
      </div>
      <CardBox className="space-y-3">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </CardBox>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <CardBox key={i} className="space-y-3">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-24 w-full" />
          </CardBox>
        ))}
      </div>
    </div>
  );
}

export function FamilyTreeSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col gap-6 p-4 pt-16 sm:p-6 sm:pt-16"
      role="status"
      aria-label="加载中"
    >
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-8 py-6">
        {[3, 4, 3].map((count, row) => (
          <div key={row} className="flex gap-4">
            {Array.from({ length: count }).map((_, i) => (
              <div
                key={i}
                className="flex w-28 flex-col items-center gap-2 rounded-xl border border-border bg-card px-2 py-2.5"
              >
                <Skeleton className="size-12 rounded-full" />
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-3 w-10" />
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <Skeleton className="h-4 w-56" />
      <CardBox className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-4 w-52" />
          </div>
          <div className="flex w-28 flex-col items-end gap-2">
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
        <div className="mt-5 space-y-1.5">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="h-1.5 w-full rounded-full" />
        </div>
      </CardBox>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <CardBox key={i} className="space-y-2">
            <Skeleton className="size-5" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-24" />
          </CardBox>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <CardBox key={i} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-40" />
              </div>
              <Skeleton className="h-4 w-12" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, j) => (
                <Skeleton key={j} className="h-12 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-4 w-3/4" />
          </CardBox>
        ))}
      </div>
      <CardBox className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-4 w-12" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, j) => (
            <Skeleton key={j} className="h-12 rounded-lg" />
          ))}
        </div>
      </CardBox>
    </div>
  );
}

export function TrendsSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" role="status" aria-label="加载中">
      {Array.from({ length: 6 }).map((_, i) => (
        <CardBox key={i} className="space-y-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-44" />
          <Skeleton className="h-60 w-full" />
        </CardBox>
      ))}
    </div>
  );
}

export function CheckupsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="space-y-2">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <CardBox key={i} className="space-y-3">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-20" />
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        </CardBox>
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      {Array.from({ length: 3 }).map((_, i) => (
        <CardBox key={i} className="space-y-3">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-56" />
          <Skeleton className="h-28 w-full" />
        </CardBox>
      ))}
    </div>
  );
}

export function DaySkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-8 w-16 rounded-lg" />
        <div className="flex flex-col items-center gap-2">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-5 w-36" />
        </div>
        <Skeleton className="h-8 w-16 rounded-lg" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, col) => (
          <div key={col} className="space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <CardBox key={i} className="space-y-3">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-32 w-full" />
              </CardBox>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeekSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-8 w-16 rounded-lg" />
        <div className="flex flex-col items-center gap-2">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-5 w-24" />
        </div>
        <Skeleton className="h-8 w-16 rounded-lg" />
      </div>
      <StatCardsSkeleton />
      <TwoColumnCardsSkeleton />
      <CardBox className="space-y-2.5">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-3 w-40" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-lg" />
        ))}
      </CardBox>
    </div>
  );
}

export function MonthSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="加载中">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-8 w-16 rounded-lg" />
        <div className="flex flex-col items-center gap-2">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-5 w-40" />
        </div>
        <Skeleton className="h-8 w-16 rounded-lg" />
      </div>
      <CardBox className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full" />
      </CardBox>
      <StatCardsSkeleton />
      <TwoColumnCardsSkeleton />
      <CardBox className="space-y-3">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-3 w-48" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      </CardBox>
    </div>
  );
}
