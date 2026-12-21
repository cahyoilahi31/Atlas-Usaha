// Hook for handling map click interactions

import { useState, useCallback, useRef, useEffect } from 'react';
import { LatLon } from '@/lib/types';
import { debounce } from '@/lib/utils';
import type { LeafletMouseEvent } from 'leaflet';

interface UseMapClickOptions {
  onAnalyze?: (latLon: LatLon) => void;
  debounceMs?: number;
  enabled?: boolean;
}

interface UseMapClickReturn {
  lastClicked: LatLon | null;
  isAnalyzing: boolean;
  handleMapClick: (e: LeafletMouseEvent) => void;
  clear: () => void;
  setAnalyzing: (value: boolean) => void;
}

export function useMapClick({
  onAnalyze,
  debounceMs = 300,
  enabled = true,
}: UseMapClickOptions = {}): UseMapClickReturn {
  const [lastClicked, setLastClicked] = useState<LatLon | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const debouncedAnalyzeRef = useRef<((latLon: LatLon) => void) | null>(null);

  // Initialize debounced function
  useEffect(() => {
    debouncedAnalyzeRef.current = debounce((latLon: LatLon) => {
      if (onAnalyze) {
        setIsAnalyzing(true);
        onAnalyze(latLon);
      }
    }, debounceMs);

    return () => {
      // Cleanup not needed for debounce
    };
  }, [onAnalyze, debounceMs]);

  const handleMapClick = useCallback(
    (e: LeafletMouseEvent) => {
      if (!enabled) return;

      const lat = e.latlng?.lat ?? 0;
      const lng = e.latlng?.lng ?? 0;
      const latLon = { lat, lon: lng };

      setLastClicked(latLon);
      debouncedAnalyzeRef.current?.(latLon);
    },
    [enabled, debouncedAnalyzeRef]
  );

  const clear = useCallback(() => {
    setLastClicked(null);
    setIsAnalyzing(false);
  }, []);

  // Expose setter for external control of analyzing state
  const setAnalyzing = useCallback((value: boolean) => {
    setIsAnalyzing(value);
  }, []);

  return {
    lastClicked,
    isAnalyzing,
    handleMapClick,
    clear,
    setAnalyzing,
  };
}

/**
 * Hook for managing map viewport and bounds
 */
export function useMapViewport() {
  const [bounds, setBounds] = useState<{ minLat: number; minLon: number; maxLat: number; maxLon: number } | null>(null);
  const [center, setCenter] = useState<LatLon | null>(null);
  const [zoom, setZoom] = useState(13);

  const updateBounds = useCallback((newBounds: { minLat: number; minLon: number; maxLat: number; maxLon: number }) => {
    setBounds(newBounds);
  }, []);

  const updateCenter = useCallback((newCenter: LatLon) => {
    setCenter(newCenter);
  }, []);

  const updateZoom = useCallback((newZoom: number) => {
    setZoom(newZoom);
  }, []);

  return {
    bounds,
    center,
    zoom,
    updateBounds,
    updateCenter,
    updateZoom,
  };
}