// Hook for fetching and managing location scores

import useSWR, { mutate } from 'swr';
import { useCallback, useState } from 'react';
import { LatLon, BusinessType, ScoreResponse } from '@/lib/types';
import { api, scoreFetcher, gridFetcher, poisFetcher, ApiError } from '@/lib/api';

interface UseScoreOptions {
  city?: string;
  businessType?: BusinessType;
  revalidateOnFocus?: boolean;
  refreshInterval?: number;
}

interface UseScoreReturn {
  score: ScoreResponse | null;
  isLoading: boolean;
  isError: boolean;
  error: ApiError | null;
  analyze: (latLon: LatLon) => Promise<ScoreResponse | null>;
  clear: () => void;
  refresh: () => Promise<void>;
}

export function useScore(options: UseScoreOptions = {}): UseScoreReturn {
  const { city, businessType, revalidateOnFocus = false, refreshInterval = 0 } = options;
  const [lastAnalyzed, setLastAnalyzed] = useState<LatLon | null>(null);
  const [manualError, setManualError] = useState<ApiError | null>(null);

  // SWR key based on last analyzed location
  const key = lastAnalyzed ? ['score', lastAnalyzed.lat, lastAnalyzed.lon, city, businessType] : null;

  const { data, error, isLoading, mutate: mutateScore } = useSWR<ScoreResponse, ApiError>(
    key,
    scoreFetcher,
    {
      revalidateOnFocus,
      refreshInterval,
      dedupingInterval: 5000, // Dedupe requests within 5 seconds
      onError: (err) => {
        setManualError(err);
      },
      onSuccess: () => {
        setManualError(null);
      },
    }
  );

  const analyze = useCallback(
    async (latLon: LatLon): Promise<ScoreResponse | null> => {
      setLastAnalyzed(latLon);
      setManualError(null);
      try {
        // Optimistic update - show loading immediately
        const result = await api.getScore(latLon.lat, latLon.lon, city, businessType);
        return result;
      } catch (err) {
        const apiError = err instanceof ApiError ? err : new ApiError('Analisis gagal', 500);
        setManualError(apiError);
        return null;
      }
    },
    [city, businessType]
  );

  const clear = useCallback(() => {
    setLastAnalyzed(null);
    setManualError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (lastAnalyzed) {
      await mutateScore();
    }
  }, [lastAnalyzed, mutateScore]);

  return {
    score: data ?? null,
    isLoading,
    isError: !!error || !!manualError,
    error: error ?? manualError,
    analyze,
    clear,
    refresh,
  };
}

/**
 * Hook for pre-computed grid data
 */
export function useGrid(city: string, enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<import('@/lib/types').GridResponse>(
    enabled ? ['grid', city] : null,
    gridFetcher,
    {
      revalidateOnFocus: false,
      refreshInterval: 0,
      dedupingInterval: 60000, // 1 minute
    }
  );

  return {
    grid: data ?? null,
    isLoading,
    isError: !!error,
    error,
    refresh: () => mutate(),
  };
}

/**
 * Hook for POI data
 */
export function usePOIs(bounds: { minLat: number; minLon: number; maxLat: number; maxLon: number } | null, enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<import('@/lib/types').POIResponse>(
    enabled && bounds ? ['pois', bounds] : null,
    poisFetcher,
    {
      revalidateOnFocus: false,
      refreshInterval: 0,
      dedupingInterval: 30000, // 30 seconds
    }
  );

  return {
    pois: data ?? null,
    isLoading,
    isError: !!error,
    error,
    refresh: () => mutate(),
  };
}