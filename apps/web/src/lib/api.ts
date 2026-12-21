// API client for Spatial Recommender

import { LatLon, BusinessType, ScoreResponse, POIResponse, GridResponse, CityConfig } from './types';

const API_BASE = '/api';

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(
      errorData.detail || `HTTP error ${response.status}`,
      response.status,
      errorData.code
    );
  }
  return response.json();
}

export const api = {
  /**
   * Get feasibility score for a location
   */
  async getScore(lat: number, lon: number, city?: string, businessType?: BusinessType): Promise<ScoreResponse> {
    const response = await fetch(`${API_BASE}/score`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ lat, lon, city, business_type: businessType }),
    });
    return handleResponse<ScoreResponse>(response);
  },

  /**
   * Get POIs for map layers
   */
  async getPOIs(bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number }, categories?: string[]): Promise<POIResponse> {
    const params = new URLSearchParams({
      minLat: bbox.minLat.toString(),
      minLon: bbox.minLon.toString(),
      maxLat: bbox.maxLat.toString(),
      maxLon: bbox.maxLon.toString(),
    });
    if (categories?.length) {
      params.append('categories', categories.join(','));
    }
    const response = await fetch(`${API_BASE}/pois?${params}`);
    return handleResponse<POIResponse>(response);
  },

  /**
   * Get pre-computed H3 grid for a city
   */
  async getGrid(city: string, resolution?: number): Promise<GridResponse> {
    const params = new URLSearchParams();
    if (resolution) params.append('resolution', resolution.toString());
    const response = await fetch(`${API_BASE}/grid/${city}?${params}`);
    return handleResponse<GridResponse>(response);
  },

  /**
   * Health check
   */
  async health(): Promise<{ status: string; version: string; timestamp: string }> {
    const response = await fetch(`${API_BASE}/health`);
    return handleResponse(response);
  },

  /**
   * Get list of supported cities
   */
  async getCities(): Promise<CityConfig[]> {
    const response = await fetch(`${API_BASE}/cities`);
    return handleResponse<CityConfig[]>(response);
  },
};

/**
 * SWR fetcher for score
 */
export const scoreFetcher = async ([_, lat, lon, city, businessType]: [string, number, number, string?, BusinessType?]): Promise<ScoreResponse> => {
  return api.getScore(lat, lon, city, businessType);
};

/**
 * SWR fetcher for POIs
 */
export const poisFetcher = async ([_, bbox]: [string, { minLat: number; minLon: number; maxLat: number; maxLon: number }]): Promise<POIResponse> => {
  return api.getPOIs(bbox);
};

/**
 * SWR fetcher for grid
 */
export const gridFetcher = async ([_, city]: [string, string]): Promise<GridResponse> => {
  return api.getGrid(city);
};

export { ApiError };