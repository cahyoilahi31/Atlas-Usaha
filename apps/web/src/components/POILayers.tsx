// POI Layers Component for rendering map overlays (Client-only - no Leaflet in SSR)

'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';

// We'll import leaflet client-side only
let L: any;
if (typeof window !== 'undefined') {
  const leaflet = require('leaflet');
  L = leaflet;
}
import { Marker, Popup, CircleMarker, LayerGroup, GeoJSON } from 'react-leaflet';
import { POI, POICategory } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LoadingSkeleton } from './LoadingSkeleton';

// Custom marker icons for different categories
const createCategoryIcon = (category: POICategory) => {
  if (!L) return null;
  return L.divIcon({
    className: 'custom-poi-marker',
    html: `
      <div style="
        background: ${category.color};
        border: 2px solid white;
        border-radius: 50%;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      ">
        ${category.icon}
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
};

const createClusterIcon = (count: number, color: string) => {
  const size = count > 100 ? 40 : count > 50 ? 35 : count > 20 ? 30 : 25;
  return L.divIcon({
    className: 'cluster-marker',
    html: `
      <div style="
        background: ${color};
        border: 2px solid white;
        border-radius: 50%;
        width: ${size}px;
        height: ${size}px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: ${size * 0.4}px;
        font-weight: bold;
        color: white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      ">
        ${count}
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

interface POILayersProps {
  groupedPois: Record<string, (POI & { categoryInfo: POICategory })[]>;
  activeLayers: string[];
  onToggleLayer: (layerId: string) => void;
  isLoading?: boolean;
}

export function POILayers({ groupedPois, activeLayers, onToggleLayer, isLoading }: POILayersProps) {
  // Group POIs by category for clustering
  const clusters = useMemo(() => {
    const result: Record<string, Record<string, (POI & { categoryInfo: POICategory })[]>> = {};
    for (const [group, pois] of Object.entries(groupedPois)) {
      result[group] = {};
      for (const poi of pois) {
        const catId = poi.category;
        if (!result[group][catId]) result[group][catId] = [];
        result[group][catId].push(poi);
      }
    }
    return result;
  }, [groupedPois]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-4">
        <div className="text-center text-gray-500 dark:text-gray-400">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
          <p className="text-sm">Memuat data POI...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {Object.entries(clusters).map(([group, categories]) => (
        <div key={group}>
          {Object.entries(categories).map(([catId, pois]) => {
            const firstPoi = pois[0];
            const category = firstPoi.categoryInfo;
            const isActive = activeLayers.includes(group);

            if (!isActive || pois.length === 0) return null;

            // If few POIs, show individual markers; if many, show clusters
            if (pois.length <= 50) {
              return (
                <div key={catId}>
                  {pois.map((poi) => (
                    <div
                      key={poi.id}
                      style={{
                        position: 'absolute',
                        left: `${(poi.lon + 180) / 360 * 100}%`,
                        top: `${(90 - poi.lat) / 180 * 100}%`,
                        transform: 'translate(-50%, -50%)',
                        zIndex: 1000,
                      }}
                    >
                      <div
                        style={{
                          background: category.color,
                          border: '2px solid white',
                          borderRadius: '50%',
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          // Handle click
                        }}
                      >
                        {category.icon}
                      </div>
                    </div>
                  ))}
                </div>
              );
            } else {
              // Show cluster marker at centroid
              const centroid = {
                lat: pois.reduce((sum, p) => sum + p.lat, 0) / pois.length,
                lon: pois.reduce((sum, p) => sum + p.lon, 0) / pois.length,
              };

              return (
                <div
                  key={catId}
                  style={{
                    position: 'absolute',
                    left: `${(centroid.lon + 180) / 360 * 100}%`,
                    top: `${(90 - centroid.lat) / 180 * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: 1000,
                  }}
                >
                  <div
                    style={{
                      background: category.color,
                      border: '2px solid white',
                      borderRadius: '50%',
                      width: `${Math.min(40, Math.max(25, pois.length / 2))}px`,
                      height: `${Math.min(40, Math.max(25, pois.length / 2))}px`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      fontWeight: 'bold',
                      color: 'white',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                      cursor: 'pointer',
                    }}
                  >
                    {pois.length}
                  </div>
                </div>
              );
            }
          })}
        </div>
      ))}
    </>
  );
}

// Heatmap layer for density visualization
interface HeatmapLayerProps {
  pois: (POI & { categoryInfo: POICategory })[];
  radius?: number;
  blur?: number;
  maxZoom?: number;
}

export function HeatmapLayer({ pois, radius = 25, blur = 15, maxZoom = 17 }: HeatmapLayerProps) {
  // Note: For production, use leaflet.heat or similar
  // This is a placeholder for the heatmap implementation
  return (
    <div>
      {pois.map((poi) => (
        <div
          key={poi.id}
          style={{
            position: 'absolute',
            left: `${(poi.lon + 180) / 360 * 100}%`,
            top: `${(90 - poi.lat) / 180 * 100}%`,
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: poi.categoryInfo.color,
            opacity: 0.6,
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}
    </div>
  );
}

// Administrative boundaries layer (optional)
interface BoundaryLayerProps {
  geojson: GeoJSON.FeatureCollection;
  style?: any;
  onEachFeature?: (feature: any, layer: any) => void;
}

export function BoundaryLayer({ geojson, style, onEachFeature }: BoundaryLayerProps) {
  return (
    <div>
      {/* Placeholder for boundary layer */}
    </div>
  );
}