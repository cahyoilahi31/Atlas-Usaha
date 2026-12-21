// Loading Skeleton Components

'use client';

import { cn } from '@/lib/utils';

interface LoadingSkeletonProps {
  className?: string;
  text?: string;
  lines?: number;
  height?: string;
  width?: string;
}

export function LoadingSkeleton({ className, text, lines = 3, height, width }: LoadingSkeletonProps) {
  return (
    <div className={cn('space-y-2', className)}>
      {text && (
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 animate-pulse" />
      )}
      <div className={cn('space-y-1.5', height && `h-${height}`)}>
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className={cn(
              'h-4 bg-gray-200 dark:bg-gray-700 rounded animate-pulse',
              width && `w-${width}`,
              i === lines - 1 && 'w-5/6'
            )}
            style={{ width: width || (i === lines - 1 ? '80%' : '100%') }}
          />
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('bg-white dark:bg-gray-800 rounded-lg border p-4 space-y-3', className)}>
      <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/3 animate-pulse" />
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full animate-pulse" />
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-5/6 animate-pulse" />
      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-4/6 animate-pulse" />
      <div className="h-32 bg-gray-200 dark:bg-gray-700 rounded animate-pulse mt-2" />
    </div>
  );
}

export function MapOverlaySkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('absolute inset-0 bg-white/50 flex items-center justify-center z-10 pointer-events-none', className)}>
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 shadow-lg max-w-sm w-full mx-4 animate-pulse">
        <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/2 mb-4" />
        <div className="space-y-3">
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-5/6" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-4/6" />
          <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded mt-4" />
        </div>
      </div>
    </div>
  );
}

export function ScoreSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('bg-white dark:bg-gray-800 rounded-lg border p-4 space-y-4', className)}>
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-gray-200 dark:bg-gray-700 animate-pulse" />
        <div className="space-y-2">
          <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-1/3 animate-pulse" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/4 animate-pulse" />
        </div>
      </div>
      <div className="h-64 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
      <div className="h-16 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
      <div className="space-y-2">
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full animate-pulse" />
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-5/6 animate-pulse" />
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-4/6 animate-pulse" />
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/6 animate-pulse" />
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/6 animate-pulse" />
      </div>
    </div>
  );
}

export function ListItemSkeleton({ className, showAvatar = true }: { className?: string; showAvatar?: boolean }) {
  return (
    <div className={cn('flex items-center gap-3 p-3 bg-white dark:bg-gray-800 rounded-lg border animate-pulse', className)}>
      {showAvatar && <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700" />}
      <div className="flex-1 space-y-1.5 min-w-0">
        <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
        <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/3" />
      </div>
    </div>
  );
}