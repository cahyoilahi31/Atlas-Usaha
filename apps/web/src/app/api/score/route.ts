// API Route: Score Endpoint (Proxy to FastAPI)

import { NextRequest, NextResponse } from 'next/server';

import { backend } from '../backend';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { lat, lon, city, business_type } = body;

    // Validate input
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      return NextResponse.json(
        { detail: 'Invalid coordinates: lat and lon must be numbers' },
        { status: 400 }
      );
    }

    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return NextResponse.json(
        { detail: 'Invalid coordinates: lat must be -90 to 90, lon must be -180 to 180' },
        { status: 400 }
      );
    }

    // Forward to FastAPI
    const response = await fetch(`${backend()}/score`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ lat, lon, city, business_type }),
      // Timeout after 30 seconds
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Scoring service error' }));
      return NextResponse.json(error, { status: response.status });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Score API error:', error);
    if (error instanceof Error && error.name === 'TimeoutError') {
      return NextResponse.json(
        { detail: 'Request timeout: scoring service took too long' },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { detail: 'Internal server error' },
      { status: 500 }
    );
  }
}
