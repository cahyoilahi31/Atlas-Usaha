// API Route: POIs Endpoint (Proxy to FastAPI/Overpass)

import { NextRequest, NextResponse } from 'next/server';

import { backend } from '../backend';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const minLat = searchParams.get('minLat');
    const minLon = searchParams.get('minLon');
    const maxLat = searchParams.get('maxLat');
    const maxLon = searchParams.get('maxLon');
    const categories = searchParams.get('categories');
    const businessType = searchParams.get('business_type');

    // Validate required params
    if (!minLat || !minLon || !maxLat || !maxLon) {
      return NextResponse.json(
        { detail: 'Missing required parameters: minLat, minLon, maxLat, maxLon' },
        { status: 400 }
      );
    }

    const bbox = {
      minLat: parseFloat(minLat),
      minLon: parseFloat(minLon),
      maxLat: parseFloat(maxLat),
      maxLon: parseFloat(maxLon),
    };

    // Validate bbox
    if (
      bbox.minLat < -90 || bbox.minLat > 90 ||
      bbox.maxLat < -90 || bbox.maxLat > 90 ||
      bbox.minLon < -180 || bbox.minLon > 180 ||
      bbox.maxLon < -180 || bbox.maxLon > 180 ||
      bbox.minLat >= bbox.maxLat ||
      bbox.minLon >= bbox.maxLon
    ) {
      return NextResponse.json(
        { detail: 'Invalid bounding box coordinates' },
        { status: 400 }
      );
    }

    // Limit bbox size to prevent excessive queries
    const latDiff = bbox.maxLat - bbox.minLat;
    const lonDiff = bbox.maxLon - bbox.minLon;
    if (latDiff > 1.0 || lonDiff > 1.0) {
      return NextResponse.json(
        { detail: 'Bounding box too large. Maximum 1 degree x 1 degree.' },
        { status: 400 }
      );
    }

    // Build query params for FastAPI
    const params = new URLSearchParams({
      minLat: bbox.minLat.toString(),
      minLon: bbox.minLon.toString(),
      maxLat: bbox.maxLat.toString(),
      maxLon: bbox.maxLon.toString(),
    });
    if (categories) {
      params.append('categories', categories);
    }

    if (businessType) params.append('business_type', businessType);

    // Forward to FastAPI
    const response = await fetch(`${backend()}/pois?${params}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'POI service error' }));
      return NextResponse.json(error, { status: response.status });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('POIs API error:', error);
    if (error instanceof Error && error.name === 'TimeoutError') {
      return NextResponse.json(
        { detail: 'Request timeout: POI service took too long' },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { detail: 'Internal server error' },
      { status: 500 }
    );
  }
}
