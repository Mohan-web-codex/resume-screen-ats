"use client";

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="grid gap-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-surface rounded-2xl p-4 lg:col-span-4">
          <div className="skeleton-shimmer h-36 rounded-xl" />
          <div className="skeleton-shimmer mt-4 h-4 w-2/3 rounded" />
          <div className="skeleton-shimmer mt-2 h-3 w-1/2 rounded" />
          <div className="mt-4 flex gap-2 border-t border-[#E2E8F0] pt-3">
            <div className="skeleton-shimmer h-9 flex-1 rounded-lg" />
            <div className="skeleton-shimmer h-9 flex-1 rounded-lg" />
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5 lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-4 w-44 rounded" />
              <div className="skeleton-shimmer h-3 w-32 rounded" />
            </div>
            <div className="skeleton-shimmer h-7 w-28 rounded-full" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="skeleton-shimmer h-20 rounded-xl" />
            <div className="skeleton-shimmer h-20 rounded-xl" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] pt-3.5">
            <div className="skeleton-shimmer h-9 rounded-lg" />
            <div className="skeleton-shimmer h-9 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-surface rounded-2xl p-6 lg:col-span-8">
          <div className="skeleton-shimmer h-5 w-44 rounded" />
          <div className="mt-5 grid gap-6 sm:grid-cols-[0.8fr_1.2fr]">
            <div className="skeleton-shimmer h-28 rounded-xl" />
            <div className="space-y-2.5">
              <div className="skeleton-shimmer h-4 w-full rounded" />
              <div className="skeleton-shimmer h-4 w-5/6 rounded" />
              <div className="skeleton-shimmer h-4 w-4/5 rounded" />
            </div>
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-6 lg:col-span-4">
          <div className="skeleton-shimmer h-5 w-36 rounded" />
          <div className="mt-4 space-y-2.5">
            <div className="skeleton-shimmer h-10 rounded-xl" />
            <div className="skeleton-shimmer h-10 rounded-xl" />
            <div className="skeleton-shimmer h-10 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyzerSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading analyzer" className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="glass-surface rounded-2xl p-5">
          <div className="skeleton-shimmer h-3.5 w-32 rounded" />
          <div className="skeleton-shimmer mt-3 h-12 w-28 rounded" />
          <div className="skeleton-shimmer mt-4 h-2 w-full rounded-full" />
          <div className="skeleton-shimmer mt-3 h-3 w-48 rounded" />
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="skeleton-shimmer h-4 w-44 rounded" />
          <div className="mt-4 space-y-2.5">
            <div className="skeleton-shimmer h-14 rounded-xl" />
            <div className="skeleton-shimmer h-14 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function BuilderSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading resume builder" className="grid gap-4">
      <div className="skeleton-shimmer h-14 rounded-2xl" />
      <div className="skeleton-shimmer h-14 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)_280px]">
        <div className="skeleton-shimmer h-[520px] rounded-2xl" />
        <div className="skeleton-shimmer h-[620px] rounded-2xl" />
        <div className="skeleton-shimmer h-[420px] rounded-2xl" />
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading profile" className="mx-auto w-[min(920px,calc(100%-32px))] py-8">
      <div className="glass-surface rounded-2xl p-6">
        <div className="flex items-center gap-4">
          <div className="skeleton-shimmer h-16 w-16 rounded-full" />
          <div className="space-y-2">
            <div className="skeleton-shimmer h-5 w-48 rounded" />
            <div className="skeleton-shimmer h-3 w-64 rounded" />
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="skeleton-shimmer h-11 rounded-xl" />
          <div className="skeleton-shimmer h-11 rounded-xl" />
          <div className="skeleton-shimmer h-11 rounded-xl" />
          <div className="skeleton-shimmer h-11 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
