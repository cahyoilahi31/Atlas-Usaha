// MapEvents - Component to handle map events (moveend, click)
// Uses useMap hook directly to avoid hook rules violations

'use client';

import { useMap } from 'react-leaflet';
import { useEffect, useCallback } from 'react';
import { LatLon } from '@/lib/types';

interface MapEventsProps {
  onMoveEnd: (bounds: { minLat: number; minLon: number; maxLat: number; maxLon: number }, center: LatLon, zoom: number) => void;
  onClick: (latLon: LatLon) => void;
}

export function MapEvents({ onMoveEnd, onClick }: MapEventsProps) {
  const map = useMap();

  const handleMoveEnd = useCallback(() => {
    const bounds = map.getBounds();
    onMoveEnd(
      {
        minLat: bounds.getSouth(),
        minLon: bounds.getWest(),
        maxLat: bounds.getNorth(),
        maxLon: bounds.getEast(),
      },
      { lat: map.getCenter().lat, lon: map.getCenter().lng },
      map.getZoom()
    );
  }, [map, onMoveEnd]);

  const handleClick = useCallback((e: any) => {
    onClick({ lat: e.latlng.lat, lon: e.latlng.lng });
  }, [map, onClick]);

  useEffect(() => {
    map.on('moveend', handleMoveEnd);
    map.on('click', handleClick);

    return () => {
      map.off('moveend', handleMoveEnd);
      map.off('click', handleClick);
    };
  }, [map, handleMoveEnd, handleClick]);

  return null;
}