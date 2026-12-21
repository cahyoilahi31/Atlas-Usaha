// Map Page - Uses vanilla Leaflet (no react-leaflet) to avoid all initialization issues

'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { INDONESIAN_CITIES } from '@/lib/types';
import dynamic from 'next/dynamic';

// Dynamic import with SSR false - map only renders on client
const BizMap = dynamic(
  () => import('@/components/BizMapVanilla').then(mod => mod.BizMap),
  { 
    ssr: false,
    loading: () => (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600 dark:text-gray-400">Memuat peta interaktif...</p>
        </div>
      </div>
    )
  }
);

function CityMap() {
  const cityId = useSearchParams().get('city');
  const city = INDONESIAN_CITIES.find(item => item.id === cityId) ?? INDONESIAN_CITIES[0];
  return (
    <div className="min-h-screen bg-background">
      {/* Full-screen map without header/footer for maximum space */}
      <BizMap key={city.id} initialCity={city.id} height="100dvh" className="w-full" />
    </div>
  );
}
export default function MapPage() {
  return <Suspense fallback={<p>Memuat peta...</p>}><CityMap /></Suspense>;
}
