export const BUSINESS_TYPES = [
  { id: 'cafe', label: 'Kafe' },
  { id: 'restaurant', label: 'Restoran' },
  { id: 'convenience', label: 'Minimarket' },
  { id: 'laundry', label: 'Laundry' },
  { id: 'bakery', label: 'Toko roti' },
  { id: 'beauty', label: 'Salon' },
] as const;

export type BusinessType = typeof BUSINESS_TYPES[number]['id'];

// Shared Types for Spatial Recommender
// This package is used by both frontend (Next.js) and backend (FastAPI via Python generation)

export interface LatLon {
  lat: number;
  lon: number;
}

export interface BoundingBox {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

export interface POICategory {
  id: string;
  name: string;
  query: string;
  color: string;
  icon: string;
  group: 'competitors' | 'foot_traffic' | 'residential' | 'roads' | 'anchors';
}

export interface POI {
  id: string;
  lat: number;
  lon: number;
  name: string;
  category: string;
  tags: Record<string, string>;
  distance?: number;
}

export interface POIResponse {
  pois: POI[];
  categories: POICategory[];
  bbox: BoundingBox;
  timestamp: string;
}

export interface ScoreBreakdown {
  competitor_density: number;
  foot_traffic_density: number;
  residential_population: number;
  road_accessibility: number;
  anchor_facilities: number;
}

export interface ScoreDetails {
  competitor_count: number;
  foot_traffic_count: number;
  residential_estimate: number;
  population_source: string;
  population_period?: string | null;
  nearest_road_m: number;
  nearest_road_method?: 'line' | 'point' | 'unavailable';
  roads_as_of?: string | null;
  anchor_count: number;
  radii_m: {
    competitors: number;
    foot_traffic: number;
    residential: number;
    roads: number;
    anchors: number;
  };
}

export type ScoreLevel = 'Sangat Layak' | 'Layak' | 'Perlu Pertimbangan' | 'Kurang Layak';

export interface ScoreResponse {
  business_type?: BusinessType | null;
  score: number;
  breakdown: ScoreBreakdown;
  points: ScoreBreakdown;
  max_points: ScoreBreakdown;
  recommendation: string;
  level: ScoreLevel;
  details: ScoreDetails;
  location: LatLon;
  computed_at: string;
  cached: boolean;
  data_source: string;
  data_as_of?: string | null;
  mapped_groups: number;
}

export interface H3CellScore {
  h3_index: string;
  lat: number;
  lon: number;
  score: number;
  breakdown: ScoreBreakdown;
  resolution: number;
}

export interface GridResponse {
  city: string;
  resolution: number;
  cells: H3CellScore[];
  bbox: BoundingBox;
  computed_at: string;
}

export interface CityConfig {
  id: string;
  name: string;
  center: LatLon;
  zoom: number;
  bbox: BoundingBox;
  h3_resolution: number;
}

export interface HealthResponse {
  status: 'healthy' | 'degraded';
  version: string;
  timestamp: string;
  services: Record<string, boolean>;
}

export interface ErrorResponse {
  detail: string;
  code?: string;
  status: number;
}

// Constants
export const INDONESIAN_CITIES: CityConfig[] = [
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

export const POI_CATEGORIES: POICategory[] = [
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
];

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

// Utility functions
export function getScoreLevel(score: number): { label: ScoreLevel; color: string } {
  if (score >= 80) return { label: 'Sangat Layak', color: '#22c55e' };
  if (score >= 60) return { label: 'Layak', color: '#84cc16' };
  if (score >= 40) return { label: 'Perlu Pertimbangan', color: '#f97316' };
  return { label: 'Kurang Layak', color: '#ef4444' };
}

export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function calculateDensity(count: number, radiusM: number): number {
  const areaKm2 = (Math.PI * radiusM * radiusM) / 1_000_000;
  return areaKm2 > 0 ? count / areaKm2 : 0;
}

export function normalize(value: number, min: number, max: number, inverse = false): number {
  const normalized = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return inverse ? 1 - normalized : normalized;
}