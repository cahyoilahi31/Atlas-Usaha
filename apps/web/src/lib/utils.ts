// Utility functions for the Spatial Recommender frontend

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { LatLon, BoundingBox, ScoreResponse, POI, POICategory } from './types';

/**
 * Merge Tailwind classes with clsx and twMerge
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format number with Indonesian locale
 */
export function formatNumber(num: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
    ...options,
  }).format(num);
}

/**
 * Format score as percentage
 */
export function formatScore(score: number): string {
  return `${Math.round(score)}%`;
}

/**
 * Get color for score level
 */
export function getScoreColor(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 60) return '#84cc16';
  if (score >= 40) return '#f97316';
  return '#ef4444';
}

/**
 * Get score level label in Indonesian
 */
export function getScoreLevel(score: number): { label: string; color: string } {
  if (score >= 80) return { label: 'Sangat Layak', color: '#22c55e' };
  if (score >= 60) return { label: 'Layak', color: '#84cc16' };
  if (score >= 40) return { label: 'Perlu Pertimbangan', color: '#f97316' };
  return { label: 'Kurang Layak', color: '#ef4444' };
}

/**
 * Calculate distance between two lat/lon points in meters (Haversine)
 */
export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Check if a point is within a bounding box
 */
export function isInBounds(lat: number, lon: number, bbox: BoundingBox): boolean {
  return lat >= bbox.minLat && lat <= bbox.maxLat && lon >= bbox.minLon && lon <= bbox.maxLon;
}

/**
 * Calculate bounding box from center point and radius in meters
 */
export function bboxFromRadius(lat: number, lon: number, radiusM: number): BoundingBox {
  const latDelta = radiusM / 111320; // ~1 degree lat = 111.32 km
  const lonDelta = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLon: lon - lonDelta,
    maxLon: lon + lonDelta,
  };
}

/**
 * Debounce function
 */
export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  ms: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), ms);
  };
}

/**
 * Throttle function
 */
export function throttle<T extends (...args: unknown[]) => unknown>(
  fn: T,
  ms: number
): (...args: Parameters<T>) => void {
  let lastCall = 0;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastCall >= ms) {
      lastCall = now;
      fn(...args);
    }
  };
}

/**
 * Generate a unique ID
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Format date in Indonesian locale
 */
export function formatDate(date: Date | string, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  }).format(d);
}

/**
 * Format relative time (e.g., "5 menit yang lalu")
 */
export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Baru saja';
  if (diffMins < 60) return `${diffMins} menit yang lalu`;
  if (diffHours < 24) return `${diffHours} jam yang lalu`;
  if (diffDays < 7) return `${diffDays} hari yang lalu`;
  return formatDate(d);
}

/**
 * Deep clone an object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Group POIs by category
 */
export function groupPOIsByCategory(pois: POI[], categories: POICategory[]): Record<string, POI[]> {
  const categoryMap = new Map(categories.map(c => [c.id, c]));
  const grouped: Record<string, POI[]> = {};
  for (const poi of pois) {
    const cat = categoryMap.get(poi.category);
    if (cat) {
      if (!grouped[cat.group]) grouped[cat.group] = [];
      grouped[cat.group].push(poi);
    }
  }
  return grouped;
}

/**
 * Filter POIs within radius
 */
export function filterPOIsByRadius(pois: POI[], center: LatLon, radiusM: number): POI[] {
  return pois
    .map(poi => ({
      ...poi,
      distance: haversineDistance(center.lat, center.lon, poi.lat, poi.lon),
    }))
    .filter(poi => (poi.distance ?? Infinity) <= radiusM);
}

/**
 * Calculate density per km²
 */
export function calculateDensity(count: number, radiusM: number): number {
  const areaKm2 = (Math.PI * radiusM * radiusM) / 1_000_000;
  return areaKm2 > 0 ? count / areaKm2 : 0;
}

/**
 * Normalize value to 0-1 range
 */
export function normalize(
  value: number,
  min: number,
  max: number,
  inverse = false
): number {
  const normalized = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return inverse ? 1 - normalized : normalized;
}

/**
 * Get breakpoint for responsive design
 */
export function getBreakpoint(width: number): 'mobile' | 'tablet' | 'desktop' {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Format score breakdown for radar chart
 */
export function formatBreakdownForRadar(breakdown: ScoreResponse['breakdown']): Array<{ subject: string; value: number }> {
  return [
    { subject: 'Kompetitor', value: Math.round(breakdown.competitor_density * 100) },
    { subject: 'Akses Pelanggan', value: Math.round(breakdown.foot_traffic_density * 100) },
    { subject: 'Tangkap Area', value: Math.round(breakdown.residential_population * 100) },
    { subject: 'Akses Jalan', value: Math.round(breakdown.road_accessibility * 100) },
    { subject: 'Fasilitas Pendukung', value: Math.round(breakdown.anchor_facilities * 100) },
  ];
}

/**
 * Validate lat/lon coordinates
 */
export function isValidLatLon(lat: number, lon: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !isNaN(lat) &&
    !isNaN(lon)
  );
}

/**
 * Clamp value between min and max
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Sleep utility for async operations
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry async function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  delay = 1000
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (attempts <= 1) throw error;
    await sleep(delay);
    return retry(fn, attempts - 1, delay * 2);
  }
}