// Main Map Component with Leaflet (Client-only)
// Fixed for React 18 strict mode "Map container already initialized" error
// Uses useLayoutEffect pattern + Suspense + leaflet_id cleanup

'use client';

import dynamic from 'next/dynamic';
import { useEffect, useLayoutEffect, useRef, useCallback, useMemo, useState, Suspense } from 'react';
import { ScoreResponse, POIResponse, POICategory, LatLon, BoundingBox } from '@/lib/types';
import { POI_CATEGORIES, INDONESIAN_CITIES } from '@/lib/types';
import { cn, haversineDistance, bboxFromRadius } from '@/lib/utils';
import { LoadingSkeleton } from './LoadingSkeleton';
import { ScorePanel } from './ScorePanel';
import { Legend } from './Legend';
import { AddressSearch } from './AddressSearch';
import { ClientOnly } from './ClientOnly';
import { MapEvents } from './MapEvents';

// Dynamically import Leaflet components (client-side only, SSR false)
const MapContainer = dynamic(() => import('react-leaflet').then(mod => mod.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(mod => mod.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(mod => mod.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then(mod => mod.Popup), { ssr: false });
const Circle = dynamic(() => import('react-leaflet').then(mod => mod.Circle), { ssr: false });
// useMapEvents is a hook, import directly (file is 'use client' so it's client-side only)
import { useMapEvents } from 'react-leaflet';

// POILayers must be dynamically imported to avoid SSR issues with Leaflet
const POILayers = dynamic(() => import('./POILayers').then(mod => mod.POILayers), { ssr: false });

// MapInstanceCapture - captures map instance via useMap hook (avoids ref issues)
const MapInstanceCapture = dynamic(() => import('./MapInstanceCapture').then(mod => mod.MapInstanceCapture), { ssr: false });

// Leaflet will be loaded client-side only
let L: any;
if (typeof window !== 'undefined') {
  const leaflet = require('leaflet');
  L = leaflet;
  require('leaflet/dist/leaflet.css');
  
  // Fix Leaflet default icon issue
  delete (leaflet.Icon.Default.prototype as any)._getIconUrl;
  leaflet.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  });
}

interface BizMapProps {
  initialCity?: string;
  className?: string;
  height?: string;
}

const DEFAULT_CENTER: [number, number] = [-6.9175, 107.6191];
const DEFAULT_ZOOM = 13;

// Inner component that renders the actual map (separated for useLayoutEffect pattern)
function MapInner({
  center,
  zoom,
  selectedCity,
  mapRef,
  onMapReady,
  score,
  clickedLocation,
  groupedPois,
  activeLayers,
  toggleLayer,
  isLoadingPois,
  scoreCircles,
  handleMapClick,
}: any) {
  const containerRef = useRef<HTMLDivElement>(null);

  // FIX: Clear leaflet_id BEFORE map creation (StackOverflow solution)
  // This runs synchronously before paint, ensuring clean container
  useLayoutEffect(() => {
    if (containerRef.current && typeof window !== 'undefined') {
      const el = containerRef.current as HTMLElement & { _leaflet_id?: number };
      if (el._leaflet_id) {
        el._leaflet_id = undefined;
      }
    }
  }, []);

  // Also clear on unmount
  useEffect(() => {
    return () => {
      if (containerRef.current && typeof window !== 'undefined') {
        const el = containerRef.current as HTMLElement & { _leaflet_id?: number };
        if (el._leaflet_id) {
          el._leaflet_id = undefined;
        }
      }
    };
  }, []);

  return (
    <div ref={containerRef} className="w-full h-full">
      <MapContainer
      key={`map-${selectedCity}`}
      center={center}
      zoom={zoom}
      zoomControl={false}
      scrollWheelZoom={true}
      className="w-full h-full leaflet-container"
      maxZoom={19}
      minZoom={10}
      whenReady={onMapReady}
    >
      <Suspense fallback={<div className="w-full h-full flex items-center justify-center"><LoadingSkeleton text="Memuat lapisan peta..." /></div>}>
        {/* Base Tile Layer */}
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='© OpenStreetMap contributors, © CARTO'
          maxZoom={19}
        />

        {/* Map Instance Capture */}
        <MapInstanceCapture onMapReady={onMapReady} />

        {/* Map Event Handlers */}
        <MapEvents
          onMoveEnd={(bounds, center, zoom) => {
            // These will be handled by parent via props
          }}
          onClick={handleMapClick}
        />

        {/* POI Layers */}
        <POILayers
          groupedPois={groupedPois}
          activeLayers={activeLayers}
          onToggleLayer={toggleLayer}
          isLoading={isLoadingPois}
        />

        {/* Score Radius Circles */}
        {scoreCircles}

        {/* Clicked Location Marker */}
        {clickedLocation && (
          <Marker position={[clickedLocation.lat, clickedLocation.lon]}>
            <Popup>
              <div className="p-2 min-w-[200px]">
                <p className="font-medium text-sm">Lokasi Dianalisis</p>
                <p className="text-xs text-gray-500">
                  {clickedLocation.lat.toFixed(6)}, {clickedLocation.lon.toFixed(6)}
                </p>
                {score && (
                  <div className="mt-2 pt-2 border-t">
                    <p className="text-sm font-semibold">
                      Skor: {score.score}/100 ({score.level})
                    </p>
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        )}
      </Suspense>
    </MapContainer>
    </div>
  );
}

export function BizMap({ initialCity = 'bandung', className, height = '100%' }: BizMapProps) {
  const mapRef = useRef<any>(null);
  const [selectedCity, setSelectedCity] = useState(initialCity);
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [clickedLocation, setClickedLocation] = useState<LatLon | null>(null);
  const [score, setScore] = useState<ScoreResponse | null>(null);
  const [pois, setPois] = useState<POIResponse | null>(null);
  const [activeLayers, setActiveLayers] = useState<string[]>(['competitors', 'foot_traffic', 'residential', 'roads', 'anchors']);
  const [isLoadingPois, setIsLoadingPois] = useState(false);
  const [mapBounds, setMapBounds] = useState<BoundingBox | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const cityConfig = INDONESIAN_CITIES.find(c => c.id === selectedCity) || INDONESIAN_CITIES[0];

  // FIX 1: useLayoutEffect to track mount state (runs before paint)
  // This prevents React 18 strict mode double-mount issue
  useLayoutEffect(() => {
    setIsMounted(true);
    return () => {
      setIsMounted(false);
    };
  }, []);

  // Update center when city changes
  useEffect(() => {
    setCenter([cityConfig.center.lat, cityConfig.center.lon]);
    setZoom(cityConfig.zoom);
  }, [selectedCity]);

  // Handle map click
  const handleMapClick = useCallback((latLon: LatLon) => {
    setClickedLocation(latLon);
    fetch(`/api/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: latLon.lat, lon: latLon.lon, city: selectedCity }),
    })
      .then(res => res.json())
      .then(data => setScore(data))
      .catch(console.error);
  }, [selectedCity]);

  // Fetch POIs when map bounds change
  useEffect(() => {
    if (!mapBounds) return;
    let cancelled = false;
    setIsLoadingPois(true);
    fetch(`/api/pois?minLat=${mapBounds.minLat}&minLon=${mapBounds.minLon}&maxLat=${mapBounds.maxLat}&maxLon=${mapBounds.maxLon}`)
      .then(res => res.json())
      .then(data => {
        if (!cancelled) setPois(data);
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setIsLoadingPois(false);
      });
    return () => { cancelled = true; };
  }, [mapBounds, activeLayers]);

  // Toggle layer
  const toggleLayer = useCallback((layerId: string) => {
    setActiveLayers(prev => prev.includes(layerId)
      ? prev.filter(l => l !== layerId)
      : [...prev, layerId]
    );
  }, []);

  // Clear analysis
  const clearAnalysis = useCallback(() => {
    setClickedLocation(null);
    setScore(null);
  }, []);

  // Group POIs by category
  const groupedPois = useMemo(() => {
    if (!pois) return {};
    const groups: Record<string, any[]> = {};
    for (const poi of pois.pois) {
      const cat = POI_CATEGORIES.find(c => c.id === poi.category);
      if (cat && activeLayers.includes(cat.group)) {
        if (!groups[cat.group]) groups[cat.group] = [];
        groups[cat.group].push({ ...poi, categoryInfo: cat });
      }
    }
    return groups;
  }, [pois, activeLayers]);

  // Render score radius circles
  const scoreCircles = clickedLocation && score ? (
    <>
      <Circle
        center={[clickedLocation.lat, clickedLocation.lon]}
        radius={300}
        color="#ef4444"
        fillColor="#ef4444"
        fillOpacity={0.1}
        weight={1}
        dashArray="5, 5"
      />
      <Circle
        center={[clickedLocation.lat, clickedLocation.lon]}
        radius={500}
        color="#3b82f6"
        fillColor="#3b82f6"
        fillOpacity={0.05}
        weight={1}
        dashArray="5, 5"
      />
      <Circle
        center={[clickedLocation.lat, clickedLocation.lon]}
        radius={1000}
        color="#8b5cf6"
        fillColor="#8b5cf6"
        fillOpacity={0.03}
        weight={1}
        dashArray="5, 5"
      />
    </>
  ) : null;

  // FIX 2: Only render map when mounted (useLayoutEffect pattern)
  // This prevents double-initialization in React 18 strict mode
  const mapContent = isMounted ? (
    <MapInner
      center={center}
      zoom={zoom}
      selectedCity={selectedCity}
      mapRef={mapRef}
      onMapReady={(map: any) => { mapRef.current = map; }}
      score={score}
      clickedLocation={clickedLocation}
      groupedPois={groupedPois}
      activeLayers={activeLayers}
      toggleLayer={toggleLayer}
      isLoadingPois={isLoadingPois}
      scoreCircles={scoreCircles}
      handleMapClick={handleMapClick}
    />
  ) : (
    <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
      <p className="text-gray-600 dark:text-gray-400">Memuat peta...</p>
    </div>
  );

  return (
    <div className={cn('relative flex flex-col', className)} style={{ height }}>
      {/* Map Container */}
      <div className="flex-1 relative">
        <ClientOnly
          key={selectedCity}
          fallback={
            <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
              <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-gray-600 dark:text-gray-400">Memuat peta...</p>
            </div>
          }
        >
          {mapContent}
        </ClientOnly>

        {/* Loading Overlay */}
        {isLoadingPois && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-10 pointer-events-none">
            <LoadingSkeleton text="Memuat data POI..." />
          </div>
        )}
      </div>

      {/* Bottom Panel - Score & Controls */}
      <div className="border-t bg-white dark:bg-gray-900">
        <div className="flex flex-col lg:flex-row gap-4 p-4">
          {/* Left: Controls */}
          <div className="flex-1 lg:w-80 space-y-4">
            <AddressSearch
              onSelect={(latLon) => {
                setClickedLocation(latLon);
                handleMapClick(latLon);
                mapRef.current?.setView([latLon.lat, latLon.lon], 16);
              }}
              city={selectedCity}
            />

            {/* Layer Toggle */}
            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3">
              <h4 className="font-medium text-sm mb-2">Lapisan Peta</h4>
              <div className="space-y-1.5">
                {[
                  { id: 'competitors', label: 'Kompetitor', color: '#ef4444' },
                  { id: 'foot_traffic', label: 'Akses Pelanggan', color: '#3b82f6' },
                  { id: 'residential', label: 'Tangkap Area', color: '#22c55e' },
                  { id: 'roads', label: 'Akses Jalan', color: '#f97316' },
                  { id: 'anchors', label: 'Fasilitas Pendukung', color: '#8b5cf6' },
                ].map(layer => (
                  <label key={layer.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeLayers.includes(layer.id)}
                      onChange={() => toggleLayer(layer.id)}
                      className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="text-sm flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded" style={{ backgroundColor: layer.color }}></span>
                      {layer.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Clear Button */}
            {clickedLocation && (
              <button
                onClick={clearAnalysis}
                className="w-full px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
              >
                Hapus Analisis
              </button>
            )}

            {/* City Selector */}
            <div className="pt-2 border-t">
              <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Kota</label>
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="w-full px-2 py-1.5 text-sm border rounded bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {INDONESIAN_CITIES.map(city => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Score Panel */}
          <div className="flex-1 min-w-0">
            {clickedLocation ? (
              <ScorePanel
                score={score}
                location={clickedLocation!}
                onClear={clearAnalysis}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 p-8">
                <svg className="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-center">Klik pada peta untuk menganalisis kelayakan lokasi</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Legend */}
      <Legend
        activeLayers={activeLayers}
        onToggleLayer={toggleLayer}
        categories={POI_CATEGORIES}
      />
    </div>
  );
}