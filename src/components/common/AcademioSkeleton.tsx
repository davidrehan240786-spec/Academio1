import React from 'react';
import { AutoSkeleton, type SkeletonConfig } from 'auto-skeleton-react';

export const ACADEMIO_SKELETON_CONFIG: Partial<SkeletonConfig> = {
  animation: 'shimmer',
  baseColor: '#e2e8f0',
  highlightColor: '#f8fafc',
  borderRadius: 8,
  minTextHeight: 12,
  maxDepth: 10,
};

interface AcademioSkeletonProps {
  loading: boolean;
  children: React.ReactNode;
  config?: Partial<SkeletonConfig>;
}

/**
 * Reusable AutoSkeleton wrapper configured with Academio's subtle neutral shimmer.
 * Preserves actual component layout while initial data is loading.
 */
export const AcademioSkeleton: React.FC<AcademioSkeletonProps> = ({
  loading,
  children,
  config,
}) => {
  if (!loading) {
    return <>{children}</>;
  }

  return (
    <AutoSkeleton
      loading={loading}
      config={config ? { ...ACADEMIO_SKELETON_CONFIG, ...config } : ACADEMIO_SKELETON_CONFIG}
    >
      {children}
    </AutoSkeleton>
  );
};

/**
 * Full-shell skeleton rendered while initial authentication/session state is resolving,
 * replacing the legacy centered spinner without flashing a separate loader.
 */
export const AppShellSkeleton: React.FC = () => (
  <div className="min-h-screen w-full bg-slate-50 flex text-slate-900 font-sans">
    {/* Desktop Sidebar Placeholder */}
    <aside className="hidden md:flex w-60 h-screen bg-white border-r border-slate-200/90 flex-col shrink-0">
      <AcademioSkeleton loading={true}>
        <div className="p-3 border-b border-slate-200/80 h-13 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-200 shrink-0" />
          <div className="space-y-1 flex-1">
            <div className="h-3.5 w-20 bg-slate-200 rounded" />
            <div className="h-2.5 w-24 bg-slate-200 rounded" />
          </div>
        </div>
        <div className="p-3 space-y-2">
          <div className="p-2.5 rounded-xl border border-slate-200 space-y-1.5">
            <div className="h-3.5 w-28 bg-slate-200 rounded" />
            <div className="h-2.5 w-20 bg-slate-200 rounded" />
          </div>
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-9 rounded-lg bg-slate-100 px-3 flex items-center gap-2.5">
              <div className="w-4 h-4 rounded bg-slate-200" />
              <div className="h-3 w-24 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </AcademioSkeleton>
    </aside>

    {/* Main Content Placeholder */}
    <div className="flex-1 flex flex-col min-w-0">
      <header className="h-13 bg-white border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between">
        <AcademioSkeleton loading={true}>
          <div className="space-y-1">
            <div className="h-2.5 w-32 bg-slate-200 rounded hidden sm:block" />
            <div className="h-4 w-28 bg-slate-200 rounded" />
          </div>
        </AcademioSkeleton>
        <AcademioSkeleton loading={true}>
          <div className="flex items-center gap-2">
            <div className="h-7 w-24 bg-slate-200 rounded-lg hidden md:block" />
            <div className="h-8 w-8 bg-slate-200 rounded-lg" />
          </div>
        </AcademioSkeleton>
      </header>

      <main className="p-3.5 sm:p-6 max-w-[1440px] w-full mx-auto">
        <AcademioSkeleton loading={true}>
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="h-3 w-40 bg-slate-200 rounded" />
                <div className="h-6 w-56 bg-slate-200 rounded" />
                <div className="h-3 w-48 bg-slate-200 rounded" />
              </div>
              <div className="h-9 w-32 bg-slate-200 rounded-lg" />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
                  <div className="h-3 w-24 bg-slate-200 rounded" />
                  <div className="h-7 w-16 bg-slate-200 rounded" />
                  <div className="h-2.5 w-28 bg-slate-200 rounded" />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="h-4 w-44 bg-slate-200 rounded" />
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-14 bg-slate-100 rounded-xl" />
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-16 bg-slate-100 rounded-xl" />
                ))}
              </div>
            </div>
          </div>
        </AcademioSkeleton>
      </main>
    </div>
  </div>
);
