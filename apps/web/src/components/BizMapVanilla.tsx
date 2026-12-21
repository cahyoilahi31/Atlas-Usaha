// Vanilla Leaflet Map Component - No react-leaflet
// This gives full control over map lifecycle and avoids all React-Leaflet issues

'use client';

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { ScoreResponse, POIResponse, POI, POICategory, LatLon, BoundingBox } from '@/lib/types';
import { POI_CATEGORIES, INDONESIAN_CITIES, BUSINESS_TYPES, BusinessType } from '@/lib/types';
import { cn, haversineDistance } from '@/lib/utils';
import { LoadingSkeleton } from './LoadingSkeleton';
import { ScorePanel } from './ScorePanel';
import { Legend } from './Legend';
import { AddressSearch } from './AddressSearch';
import { ClientOnly } from './ClientOnly';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';

// Leaflet CSS
if (typeof window !== 'undefined') {
  require('leaflet/dist/leaflet.css');
}

interface BizMapProps {
  initialCity?: string;
  className?: string;
  height?: string;
}

const DEFAULT_CENTER: [number, number] = [-6.9175, 107.6191];
const DEFAULT_ZOOM = 13;
const MARKER_DETAIL_ZOOM = 16;
const MARKER_CELL_PX = 64;

export function BizMap({ initialCity = 'bandung', className, height = '100%' }: BizMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const router = useRouter();
  const selectedCity = initialCity;
  const [businessType, setBusinessType] = useState<BusinessType>('cafe');
  const [scoreError, setScoreError] = useState(false);
  const [insufficientData, setInsufficientData] = useState<{ data_source: string; data_as_of?: string | null; mapped_groups: number } | null>(null);
  const [poiError, setPoiError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [clickedLocation, setClickedLocation] = useState<LatLon | null>(null);
  const [score, setScore] = useState<ScoreResponse | null>(null);
  const [pois, setPois] = useState<POIResponse | null>(null);
  const [activeLayers, setActiveLayers] = useState<string[]>(['competitors', 'foot_traffic', 'residential', 'roads', 'anchors']);
  const [isLoadingPois, setIsLoadingPois] = useState(false);
  const [mapBounds, setMapBounds] = useState<BoundingBox | null>(null);
  const tileLayerRef = useRef<any>(null);
  const markerLayersRef = useRef<Record<string, any>>({});
  const circleLayersRef = useRef<any[]>([]);
  const clickMarkerRef = useRef<any>(null);

  const cityConfig = INDONESIAN_CITIES.find(c => c.id === selectedCity) || INDONESIAN_CITIES[0];

  // Initialize Leaflet map - runs once on mount
  useEffect(() => {
    if (!mapContainerRef.current || typeof window === 'undefined') {
      console.log('[MapInit] Waiting for ref...', mapContainerRef.current);
      return;
    }
    console.log('[MapInit] Initializing map, ref:', mapContainerRef.current);

    let L: any;
    try {
      L = require('leaflet');
      console.log('[MapInit] Leaflet loaded:', !!L);
    } catch (e) {
      console.error('[MapInit] Leaflet not loaded', e);
      return;
    }

    // Fix default icon
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    });

    // Create map instance
    console.log('[MapInit] Creating map with center:', center, 'zoom:', zoom);
    const map = L.map(mapContainerRef.current, {
      center: center,
      zoom: zoom,
      zoomControl: false,
      scrollWheelZoom: true,
      maxZoom: 19,
      minZoom: 10,
    });

    console.log('[MapInit] Map created:', !!map);
    mapRef.current = map;

    // Add tile layer - Use OpenStreetMap standard tiles (no API key required)
    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
      subdomains: ['a', 'b', 'c'],
    }).addTo(map);

    console.log('[MapInit] Tile layer added');
    tileLayerRef.current = tileLayer;

    // Add custom zoom control (top-right)
    const zoomControl = L.Control.extend({
      options: { position: 'topright' },
      onAdd: () => {
        const div = L.DomUtil.create('div', 'leaflet-bar leaflet-control leaflet-control-custom map-zoom-control');
        div.innerHTML = `
          <button class="map-btn map-btn-zoom-in" title="Perbesar" aria-label="Perbesar">
            <span aria-hidden="true">+</span>
          </button>
          <button class="map-btn map-btn-zoom-out" title="Perkecil" aria-label="Perkecil">
            <span aria-hidden="true">&minus;</span>
          </button>
        `;
        const btnIn = div.querySelector('.map-btn-zoom-in');
        const btnOut = div.querySelector('.map-btn-zoom-out');
        if (btnIn) btnIn.onclick = () => map.zoomIn();
        if (btnOut) btnOut.onclick = () => map.zoomOut();
        // Disable click propagation to map
        L.DomEvent.disableClickPropagation(div);
        return div;
      }
    });
    new zoomControl().addTo(map);

    // Force Leaflet to recalculate map size after container is rendered
    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(mapContainerRef.current);
    const resizeTimer = setTimeout(() => {
      console.log('[MapInit] invalidateSize called');
      map.invalidateSize();
    }, 0);

    // Map event handlers
    map.on('moveend', () => {
      const bounds = map.getBounds();
      setMapBounds({
        minLat: bounds.getSouth(),
        minLon: bounds.getWest(),
        maxLat: bounds.getNorth(),
        maxLon: bounds.getEast(),
      });
      const c = map.getCenter();
      setCenter([c.lat, c.lng]);
      setZoom(map.getZoom());
    });

    map.on('click', (e: any) => {
      handleMapClick({ lat: e.latlng.lat, lon: e.latlng.lng });
    });

    // Cleanup function
    return () => {
      console.log('[MapInit] Cleanup - removing map');
      // Remove all layers
      Object.values(markerLayersRef.current).forEach(layer => {
        if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      });
      circleLayersRef.current.forEach(layer => {
        if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      });
      if (clickMarkerRef.current && map.hasLayer(clickMarkerRef.current)) {
        map.removeLayer(clickMarkerRef.current);
      }
      if (tileLayerRef.current && map.hasLayer(tileLayerRef.current)) {
        map.removeLayer(tileLayerRef.current);
      }
      clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      // Destroy map
      map.remove();
      mapRef.current = null;
    };
  }, []); // Empty deps = run once on mount

  // Update map view when city changes
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView([cityConfig.center.lat, cityConfig.center.lon], cityConfig.zoom);
    setCenter([cityConfig.center.lat, cityConfig.center.lon]);
    setZoom(cityConfig.zoom);
    mapRef.current.fire('moveend');
    // Clear markers and circles on city change
    Object.values(markerLayersRef.current).forEach(layer => {
      if (layer && mapRef.current.hasLayer(layer)) mapRef.current.removeLayer(layer);
    });
    markerLayersRef.current = {};
    circleLayersRef.current.forEach(layer => {
      if (layer && mapRef.current.hasLayer(layer)) mapRef.current.removeLayer(layer);
    });
    circleLayersRef.current = [];
  }, [selectedCity]);

  // Handle map click
  const handleMapClick = useCallback((latLon: LatLon) => {
    setClickedLocation(latLon);
    setScore(null);
    setScoreError(false);
    setInsufficientData(null);
    setAttempt(value => value + 1);
  }, []);

  useEffect(() => {
    if (!clickedLocation) return;
    const controller = new AbortController();
    setScore(null);
    setScoreError(false);
    setInsufficientData(null);
    async function loadScore() {
      try {
        const response = await fetch('/api/score', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...clickedLocation, city: selectedCity, business_type: businessType }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (response.status === 422 && result.code === 'INSUFFICIENT_LOCATION_DATA') {
          setInsufficientData(result);
          return;
        }
        if (!response.ok) throw new Error('Score unavailable');
        setScore(result);
      } catch {
        if (!controller.signal.aborted) setScoreError(true);
      }
    }
    void loadScore();
    return () => controller.abort();
  }, [clickedLocation, selectedCity, businessType, attempt]);

  // Fetch POIs when map bounds change
  useEffect(() => {
    if (!mapBounds) return;
    const controller = new AbortController();
    setPoiError(false);
    setIsLoadingPois(true);
    setPois(null);
    fetch(`/api/pois?minLat=${mapBounds.minLat}&minLon=${mapBounds.minLon}&maxLat=${mapBounds.maxLat}&maxLon=${mapBounds.maxLon}&business_type=${businessType}`, { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error('POI unavailable');
        return res.json();
      })
      .then(data => {
        if (!controller.signal.aborted) setPois(data);
      })
      .catch(() => { if (!controller.signal.aborted) { setPois(null); setPoiError(true); } })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingPois(false);
      });
    return () => controller.abort();
  }, [mapBounds, businessType]);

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
    // Remove click marker
    if (clickMarkerRef.current && mapRef.current?.hasLayer(clickMarkerRef.current)) {
      mapRef.current.removeLayer(clickMarkerRef.current);
      clickMarkerRef.current = null;
    }
    // Remove circles
    circleLayersRef.current.forEach(layer => {
      if (layer && mapRef.current?.hasLayer(layer)) mapRef.current.removeLayer(layer);
    });
    circleLayersRef.current = [];
  }, []);

  // Group POIs by category
  const groupedPois = useMemo(() => {
    if (!pois) return {};
    // Handle both API response formats: { pois: [...] } or [...]
    const poiArray = Array.isArray(pois) ? pois : (pois.pois || []);
    const groups: Record<string, Array<POI & { categoryInfo: POICategory }>> = {};
    for (const poi of poiArray) {
      const cat = POI_CATEGORIES.find(c => c.id === poi.category);
      if (cat && activeLayers.includes(cat.group) && (cat.group !== 'competitors' || cat.id === businessType)) {
        if (!groups[cat.group]) groups[cat.group] = [];
        groups[cat.group].push({ ...poi, categoryInfo: cat });
      }
    }
    return groups;
  }, [pois, activeLayers, businessType]);

  // Render POI markers on map (effect)
  useEffect(() => {
    if (!mapRef.current) return;
    let L: any;
    try {
      L = require('leaflet');
    } catch (e) {
      return;
    }
    if (!L) return;

    // Clear existing markers
    Object.values(markerLayersRef.current).forEach(layer => {
      if (layer && mapRef.current?.hasLayer(layer)) mapRef.current.removeLayer(layer);
    });
    markerLayersRef.current = {};

    if (!pois) return;

    if (zoom < MARKER_DETAIL_ZOOM) {
      const map = mapRef.current;
      const cells = new Map<string, { latSum: number; lonSum: number; count: number }>();
      for (const poi of Object.values(groupedPois).flat()) {
        const point = map.project([poi.lat, poi.lon], zoom);
        const key = `${Math.floor(point.x / MARKER_CELL_PX)}:${Math.floor(point.y / MARKER_CELL_PX)}`;
        const cell = cells.get(key) ?? { latSum: 0, lonSum: 0, count: 0 };
        cell.latSum += poi.lat;
        cell.lonSum += poi.lon;
        cell.count += 1;
        cells.set(key, cell);
      }

      const overview = L.layerGroup();
      markerLayersRef.current.overview = overview;
      for (const { latSum, lonSum, count } of cells.values()) {
        const position: [number, number] = [latSum / count, lonSum / count];
        const label = `${count} penanda ditampilkan. Perbesar untuk melihat detail.`;
        L.marker(position, {
          title: label,
          alt: label,
          icon: L.divIcon({
            className: 'custom-poi-marker',
            html: `<span class="map-cluster"><span class="map-cluster-symbol" aria-hidden="true"><i></i><i></i><i></i></span><span class="map-cluster-count">${count}</span></span>`,
            iconSize: [48, 36],
            iconAnchor: [24, 36],
          }),
        }).on('click', () => map.setView(position, MARKER_DETAIL_ZOOM)).addTo(overview);
      }
      overview.addTo(map);
      return;
    }

    // Create markers for each category
    for (const [group, categoryPois] of Object.entries(groupedPois)) {
      if (!activeLayers.includes(group)) continue;

      const layerGroup = L.layerGroup();
      markerLayersRef.current[group] = layerGroup;

      for (const poi of categoryPois) {
        const cat = poi.categoryInfo;
        if (!cat) continue;

        const icon = L.divIcon({
          className: 'custom-poi-marker flex',
          html: `<span class="m-auto block size-3 rounded-full border-2 border-white shadow-sm" style="background-color: ${cat.color}"></span>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          popupAnchor: [0, -12],
        });

        const label = poi.name && poi.name !== 'Unnamed' ? poi.name : cat.name;
        const popup = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = label;
        popup.append(title, document.createElement('br'), cat.name);
        const marker = L.marker([poi.lat, poi.lon], { icon, title: label, alt: label })
          .bindPopup(popup);
        layerGroup.addLayer(marker);
      }

      layerGroup.addTo(mapRef.current);
    }
  }, [groupedPois, activeLayers, pois, zoom]);

  // Render click marker and circles
  useEffect(() => {
    if (!mapRef.current) return;
    let L: any;
    try {
      L = require('leaflet');
    } catch (e) {
      return;
    }
    if (!L) return;

    // Remove existing click marker
    if (clickMarkerRef.current && mapRef.current.hasLayer(clickMarkerRef.current)) {
      mapRef.current.removeLayer(clickMarkerRef.current);
      clickMarkerRef.current = null;
    }

    // Remove existing circles
    circleLayersRef.current.forEach(layer => {
      if (layer && mapRef.current.hasLayer(layer)) mapRef.current.removeLayer(layer);
    });
    circleLayersRef.current = [];

    if (!clickedLocation) return;

    // Add click marker
    const clickIcon = L.divIcon({
      className: 'click-marker',
      html: '<span class="block size-5 rounded-full border-4 border-white bg-blue-700 ring-2 ring-blue-700"></span>',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });

    clickMarkerRef.current = L.marker([clickedLocation.lat, clickedLocation.lon], { icon: clickIcon, alt: 'Lokasi analisis', title: 'Lokasi analisis' })
      .bindPopup(`
        <div class="p-2 min-w-[200px]">
          <p class="font-medium text-sm">Lokasi Dianalisis</p>
          <p class="text-xs text-gray-500">
            ${clickedLocation.lat.toFixed(4)}, ${clickedLocation.lon.toFixed(4)}
          </p>
          ${score ? `
            <div class="mt-2 pt-2 border-t">
              <p class="text-sm font-semibold">
                Skor: ${score.score}/100 (${score.level})
              </p>
            </div>
          ` : ''}
        </div>
      `)
      .addTo(mapRef.current);

    // Add circles if score exists
    if (score) {
      const circles = [
        { radius: 300, color: '#ef4444', fillOpacity: 0.1 },
        { radius: 500, color: '#3b82f6', fillOpacity: 0.05 },
        { radius: 1000, color: '#8b5cf6', fillOpacity: 0.03 },
      ];

      circles.forEach(c => {
        const circle = L.circle([clickedLocation.lat, clickedLocation.lon], {
          radius: c.radius,
          color: c.color,
          fillColor: c.color,
          fillOpacity: c.fillOpacity,
          weight: 1,
          dashArray: '5, 5',
        }).addTo(mapRef.current);
        circleLayersRef.current.push(circle);
      });
    }

    // Pan to clicked location
    mapRef.current.setView([clickedLocation.lat, clickedLocation.lon], mapRef.current.getZoom());

    // Cleanup
    return () => {
      if (clickMarkerRef.current && mapRef.current?.hasLayer(clickMarkerRef.current)) {
        mapRef.current.removeLayer(clickMarkerRef.current);
      }
      circleLayersRef.current.forEach(layer => {
        if (layer && mapRef.current?.hasLayer(layer)) mapRef.current.removeLayer(layer);
      });
    };
  }, [clickedLocation, score]);

  return (
    <div className={cn('atlas-map relative grid grid-rows-[45%_1fr] lg:grid-rows-1 lg:grid-cols-[minmax(0,1fr)_minmax(23rem,30vw)]', className)} style={{ height }}>
      {/* Map Container - takes remaining space */}
      <div className="flex-1 relative min-h-0 overflow-hidden">
        <div
          ref={mapContainerRef}
          className="leaflet-container"
          style={{ 
            height: '100%',
            width: '100%', 
            minHeight: 0,
            position: 'relative',
            zIndex: 10,
          }}
        />

        {/* Loading Overlay */}
        {isLoadingPois && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-10 pointer-events-none">
            <LoadingSkeleton text="Memuat data POI..." />
          </div>
        )}
      </div>

      <aside className="atlas-panel min-h-0 overflow-y-auto border-l p-4 sm:p-6">
        <div className="space-y-4">
          <Link href="/" className="text-sm text-primary">Kembali ke beranda</Link>
          <h1 className="atlas-panel-title">Analisis lokasi usaha</h1>
          <label className="block text-sm font-medium">Kota
            <select value={selectedCity} onChange={e => router.replace(`/map?city=${e.target.value}`)}
              className="mt-1 block w-full rounded-lg border bg-background p-2">
              {INDONESIAN_CITIES.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Jenis usaha
            <select value={businessType} onChange={event => setBusinessType(event.target.value as BusinessType)}
              className="mt-1 block w-full rounded-lg border bg-background p-2">
              {BUSINESS_TYPES.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
            </select>
          </label>
            <AddressSearch
              onSelect={(latLon) => {
                handleMapClick(latLon);
                mapRef.current?.setView([latLon.lat, latLon.lon], 16);
              }}
              city={selectedCity}
            />

          {poiError && <p role="status" className="text-sm">Data tempat di sekitar belum dapat dimuat. Perbesar atau geser peta untuk mencoba lagi.</p>}
          {clickedLocation ? insufficientData ? (
            <div role="status" className="space-y-2 rounded-lg border bg-background p-4">
              <p className="font-medium">Data belum cukup untuk menilai lokasi ini</p>
              <p className="text-sm text-muted-foreground">
                Terdeteksi {insufficientData.mapped_groups} dari 5 kelompok data di sekitar titik.
                Analisis memerlukan estimasi penduduk dan setidaknya satu kelompok data lain.
              </p>
              <p className="text-sm text-muted-foreground">
                Sumber data: {insufficientData.data_source}
                {insufficientData.data_as_of && ` (${new Date(insufficientData.data_as_of).toLocaleDateString('id-ID')})`}
              </p>
              <button className="text-sm text-primary" onClick={clearAnalysis}>Hapus pilihan</button>
            </div>
          ) : scoreError ? (
            <div role="alert" className="rounded-lg border bg-background p-4">
              <p>Analisis lokasi belum tersedia.</p>
              <button className="mt-2 text-primary" onClick={() => handleMapClick(clickedLocation)}>Coba lagi</button>
              <button className="ml-4" onClick={clearAnalysis}>Hapus</button>
            </div>
          ) : (
              <ScorePanel
                score={score}
                location={clickedLocation}
                onClear={clearAnalysis}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 p-8">
                <MapPin className="mb-3 size-6" strokeWidth={1.75} aria-hidden="true" />
                <p className="text-center">Klik pada peta untuk menganalisis kelayakan lokasi</p>
              </div>
            )}
          <Legend activeLayers={activeLayers} onToggleLayer={toggleLayer} categories={POI_CATEGORIES.filter(cat => cat.group !== 'competitors' || cat.id === businessType)} />
        </div>
      </aside>
    </div>
  );
}
