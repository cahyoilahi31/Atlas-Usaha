// Application constants and configuration

// Type definitions (copied from types.ts for reliable exports)
export interface CityConfig {
  id: string;
  name: string;
  center: { lat: number; lon: number };
  zoom: number;
  bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number };
  h3_resolution: number;
}

export interface POICategory {
  id: string;
  name: string;
  query: string;
  color: string;
  icon: string;
  group: 'competitors' | 'foot_traffic' | 'residential' | 'roads' | 'anchors';
}

export interface ScoreLevelConfig {
  min: number;
  max: number;
  label: string;
  color: string;
}

// City configurations
export const INDONESIAN_CITIES: Array<{
  id: string;
  name: string;
  center: { lat: number; lon: number };
  zoom: number;
  bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number };
  h3_resolution: number;
}> = [
  {
    id: 'bandung',
    name: 'Bandung',
    center: { lat: -6.9175, lon: 107.6191 },
    zoom: 12,
    bbox: { minLat: -7.1, minLon: 107.4, maxLat: -6.7, maxLon: 107.85 },
    h3_resolution: 8,
  },
  {
    id: 'jakarta',
    name: 'Jakarta',
    center: { lat: -6.2088, lon: 106.8456 },
    zoom: 11,
    bbox: { minLat: -6.5, minLon: 106.6, maxLat: -5.9, maxLon: 107.1 },
    h3_resolution: 8,
  },
  {
    id: 'surabaya',
    name: 'Surabaya',
    center: { lat: -7.2575, lon: 112.7521 },
    zoom: 12,
    bbox: { minLat: -7.45, minLon: 112.55, maxLat: -7.05, maxLon: 112.95 },
    h3_resolution: 8,
  },
  {
    id: 'medan',
    name: 'Medan',
    center: { lat: 3.5952, lon: 98.6722 },
    zoom: 12,
    bbox: { minLat: 3.4, minLon: 98.45, maxLat: 3.8, maxLon: 98.9 },
    h3_resolution: 8,
  },
  {
    id: 'yogyakarta',
    name: 'Yogyakarta',
    center: { lat: -7.7956, lon: 110.3695 },
    zoom: 12,
    bbox: { minLat: -7.95, minLon: 110.2, maxLat: -7.6, maxLon: 110.55 },
    h3_resolution: 8,
  },
];

export const POI_CATEGORIES = [
  // Competitors (negative weight)
  { id: 'cafe', name: 'Kafe', query: '["amenity"="cafe"]', color: '#ef4444', icon: '☕', group: 'competitors' },
  { id: 'restaurant', name: 'Restoran', query: '["amenity"="restaurant"]', color: '#ef4444', icon: '🍽️', group: 'competitors' },
  { id: 'convenience', name: 'Minimarket', query: '["shop"="convenience"]', color: '#ef4444', icon: '🏪', group: 'competitors' },
  { id: 'laundry', name: 'Laundry', query: '["shop"="laundry"]', color: '#ef4444', icon: '🧺', group: 'competitors' },
  { id: 'bakery', name: 'Toko Roti', query: '["shop"="bakery"]', color: '#ef4444', icon: '🍞', group: 'competitors' },
  { id: 'beauty', name: 'Salon/Kosmetik', query: '["shop"="beauty"]', color: '#ef4444', icon: '💄', group: 'competitors' },

  // Foot Traffic Proxies (positive weight)
  { id: 'bus_stop', name: 'Halte Bus', query: '["highway"="bus_stop"]', color: '#3b82f6', icon: '🚌', group: 'foot_traffic' },
  { id: 'train_station', name: 'Stasiun', query: '["railway"="station"]', color: '#3b82f6', icon: '🚂', group: 'foot_traffic' },
  { id: 'mall', name: 'Mal', query: '["shop"="mall"]', color: '#3b82f6', icon: '🏬', group: 'foot_traffic' },
  { id: 'office', name: 'Kantor', query: '["office"="company"]', color: '#3b82f6', icon: '🏢', group: 'foot_traffic' },
  { id: 'university', name: 'Universitas', query: '["amenity"="university"]', color: '#3b82f6', icon: '🎓', group: 'foot_traffic' },
  { id: 'school', name: 'Sekolah', query: '["amenity"="school"]', color: '#3b82f6', icon: '🏫', group: 'foot_traffic' },
  { id: 'hospital', name: 'Rumah Sakit', query: '["amenity"="hospital"]', color: '#3b82f6', icon: '🏥', group: 'foot_traffic' },
  { id: 'market', name: 'Pasar', query: '["amenity"="marketplace"]', color: '#3b82f6', icon: '🛒', group: 'foot_traffic' },
  { id: 'clinic', name: 'Klinik', query: '["amenity"="clinic"]', color: '#3b82f6', icon: '🏥', group: 'foot_traffic' },
  { id: 'pharmacy', name: 'Apotek', query: '["amenity"="pharmacy"]', color: '#3b82f6', icon: '💊', group: 'foot_traffic' },

  // Residential (positive weight)
  { id: 'residential', name: 'Perumahan', query: '["landuse"="residential"]', color: '#22c55e', icon: '🏘️', group: 'residential' },
  { id: 'house', name: 'Rumah', query: '["building"~"^(house|detached|semidetached_house)$"]', color: '#22c55e', icon: '🏠', group: 'residential' },
  { id: 'apartments', name: 'Apartemen', query: '["building"="apartments"]', color: '#22c55e', icon: '🏢', group: 'residential' },

  // Roads (positive weight)
  { id: 'primary', name: 'Jalan Utama', query: '["highway"="primary"]', color: '#f97316', icon: '🛣️', group: 'roads' },
  { id: 'secondary', name: 'Jalan Sekunder', query: '["highway"="secondary"]', color: '#f97316', icon: '🛣️', group: 'roads' },
  { id: 'tertiary', name: 'Jalan Kolektor', query: '["highway"="tertiary"]', color: '#f97316', icon: '🛣️', group: 'roads' },
  { id: 'parking', name: 'Parkir', query: '["amenity"="parking"]', color: '#f97316', icon: '🅿️', group: 'roads' },

  // Anchor Facilities (positive weight)
  { id: 'university_large', name: 'Univ. Besar', query: '["amenity"="university"]["name"~".*"]', color: '#8b5cf6', icon: '🏛️', group: 'anchors' },
  { id: 'hospital_large', name: 'RS Besar', query: '["amenity"="hospital"]["emergency"="yes"]', color: '#8b5cf6', icon: '🏥', group: 'anchors' },
  { id: 'market_large', name: 'Pasar Besar', query: '["amenity"="marketplace"]["building"="yes"]', color: '#8b5cf6', icon: '🏪', group: 'anchors' },
  { id: 'mall_large', name: 'Mal Besar', query: '["shop"="mall"]["building"="yes"]', color: '#8b5cf6', icon: '🏬', group: 'anchors' },
] as const;

export const SCORING_WEIGHTS = {
  competitor_density: -0.25,
  foot_traffic_density: 0.30,
  residential_population: 0.20,
  road_accessibility: 0.15,
  anchor_facilities: 0.10,
} as const;

export const SCORE_LEVELS = [
  { min: 80, max: 100, label: 'Sangat Layak', color: '#22c55e' },
  { min: 60, max: 79, label: 'Layak', color: '#84cc16' },
  { min: 40, max: 59, label: 'Perlu Pertimbangan', color: '#f97316' },
  { min: 0, max: 39, label: 'Kurang Layak', color: '#ef4444' },
] as const;

export const RADII_M = {
  competitors: 300,
  foot_traffic: 500,
  residential: 500,
  roads: 500,
  anchors: 1000,
} as const;

export const NORMALIZATION_BOUNDS = {
  competitor_density: { min: 0, max: 50, inverse: true },
  foot_traffic_density: { min: 0, max: 200, inverse: false },
  residential_population: { min: 0, max: 10000, inverse: false },
  road_distance: { min: 0, max: 2000, inverse: true },
  anchor_count: { min: 0, max: 10, inverse: false },
} as const;

export const AVG_HOUSEHOLD_SIZE = 3.8;
export const BUILDING_DENSITY_PER_HA = 25;

// Application constants and configuration
export const APP_CONFIG = {
  name: 'Atlas Usaha',
  tagline: 'Analisis Kelayakan Lokasi Usaha Retail/F&B',
  version: '1.0.0',
  defaultCity: 'bandung',
  mapDefaults: {
    center: [-6.9175, 107.6191] as [number, number],
    zoom: 13,
    minZoom: 10,
    maxZoom: 19,
  },
  tileLayers: {
    osm: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    },
    cartoLight: {
      url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
      attribution: '© OpenStreetMap contributors, © CARTO',
      maxZoom: 19,
    },
    cartoDark: {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      attribution: '© OpenStreetMap contributors, © CARTO',
      maxZoom: 19,
    },
  },
  api: {
    timeout: 30000,
    retryAttempts: 3,
    retryDelay: 1000,
  },
  cache: {
    scoreTTL: 7 * 24 * 60 * 60 * 1000, // 7 days
    poiTTL: 24 * 60 * 60 * 1000, // 24 hours
    gridTTL: 30 * 24 * 60 * 60 * 1000, // 30 days
  },
  ui: {
    debounceMs: 300,
    animationDuration: 200,
    maxPoisPerLayer: 500,
  },
} as const;

export const INDONESIAN_LABELS = {
  score: {
    title: 'Skor Kelayakan',
    breakdown: 'Rincian Skor',
    recommendation: 'Rekomendasi',
    level: 'Tingkat',
  },
  categories: {
    competitors: 'Kompetitor',
    foot_traffic: 'Akses Pelanggan',
    residential: 'Tangkap Area',
    roads: 'Akses Jalan',
    anchors: 'Fasilitas Pendukung',
  },
  levels: {
    'Sangat Layak': { label: 'Sangat Layak', description: 'Lokasi sangat potensial untuk dibuka usaha' },
    'Layak': { label: 'Layak', description: 'Lokasi layak dengan pertimbangan minor' },
    'Perlu Pertimbangan': { label: 'Perlu Pertimbangan', description: 'Lokasi memerlukan analisis lebih mendalam' },
    'Kurang Layak': { label: 'Kurang Layak', description: 'Lokasi tidak direkomendasikan untuk usaha jenis ini' },
  },
  actions: {
    analyze: 'Analisis Lokasi',
    clear: 'Hapus',
    share: 'Bagikan',
    export: 'Ekspor PDF',
    layers: 'Lapisan Peta',
    legend: 'Legenda',
  },
  map: {
    clickInstruction: 'Klik pada peta untuk menganalisis kelayakan lokasi',
    loading: 'Memuat data...',
    error: 'Gagal memuat data',
    noData: 'Tidak ada data untuk area ini',
  },
  errors: {
    network: 'Koneksi bermasalah. Silakan coba lagi.',
    timeout: 'Permintaan timeout. Server sibuk.',
    server: 'Server mengalami gangguan. Coba lagi nanti.',
    invalidLocation: 'Lokasi tidak valid.',
  },
} as const;

export const BUSINESS_TYPES = {
  'cafe': { name: 'Kafe/Kopi', icon: '☕', categories: ['cafe', 'bakery'] },
  'restaurant': { name: 'Restoran', icon: '🍽️', categories: ['restaurant'] },
  'convenience': { name: 'Minimarket', icon: '🏪', categories: ['convenience'] },
  'laundry': { name: 'Laundry', icon: '🧺', categories: ['laundry'] },
  'beauty': { name: 'Salon/Kosmetik', icon: '💄', categories: ['beauty'] },
} as const;

export const EXPORT_CONFIG = {
  pdf: {
    filename: 'analisis-lokasi-{city}-{date}.pdf',
    title: 'Laporan Analisis Kelayakan Lokasi Usaha',
    logo: '/logo.png',
  },
  image: {
    filename: 'peta-lokasi-{city}-{date}.png',
    scale: 2,
  },
} as const;