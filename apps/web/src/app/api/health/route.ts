// API Route: Health Check

import { NextResponse } from 'next/server';

import { backend } from '../backend';

export async function GET() {
  try {
    const response = await fetch(`${backend()}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { status: 'degraded', upstream: false },
        { status: 503 }
      );
    }

    const data = await response.json();
    return NextResponse.json({
      ...data,
      frontend: 'healthy',
      upstream: true,
    });
  } catch {
    return NextResponse.json(
      {
        status: 'degraded',
        frontend: 'healthy',
        upstream: false,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
