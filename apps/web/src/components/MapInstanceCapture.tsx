// MapInstanceCapture - captures Leaflet map instance using useMap hook
// This avoids the "Map container is already initialized" issue with refs

'use client';

import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

interface MapInstanceCaptureProps {
  onMapReady: (map: any) => void;
}

export function MapInstanceCapture({ onMapReady }: MapInstanceCaptureProps) {
  const map = useMap();
  
  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);
  
  return null;
}