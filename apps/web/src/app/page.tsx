// Main Landing Page - Redirects to dedicated map page to avoid React 18 strict mode issues

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChartNoAxesColumnIncreasing, Layers, MapPin, Moon, Sun } from 'lucide-react';
import { INDONESIAN_CITIES, INDONESIAN_LABELS, APP_CONFIG, POI_CATEGORIES } from '@/lib/constants';
import { cn } from '@/lib/utils';

export default function HomePage() {
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Check for saved theme preference or system preference
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialDark = savedTheme ? savedTheme === 'dark' : prefersDark;
    setIsDark(initialDark);
    document.documentElement.classList.toggle('dark', initialDark);
  }, []);

  const toggleTheme = () => {
    const newDark = !isDark;
    setIsDark(newDark);
    localStorage.setItem('theme', newDark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', newDark);
  };

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600 dark:text-gray-400">Memuat Atlas Usaha...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="atlas-home min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            {/* Logo & Title */}
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="size-9 rounded-lg flex items-center justify-center bg-primary/10 text-primary shrink-0">
                <MapPin className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="font-bold text-lg text-gray-900 dark:text-white truncate">
                  Atlas Usaha
                </h1>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                  {APP_CONFIG.tagline}
                </p>
              </div>
            </div>

            {/* Theme Toggle & Map Button */}
            <div className="flex items-center gap-3">
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                aria-label={isDark ? 'Mode terang' : 'Mode gelap'}
              >
                {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
              </button>
              <Link
                href="/map"
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium text-sm hidden sm:inline-flex items-center gap-2"
              >
                <MapPin className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                Buka Peta
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl mx-auto px-4 py-12">
        <section className="atlas-hero mb-16" aria-labelledby="atlas-title">
          <div className="atlas-intro">
            <p className="atlas-kicker">Atlas usaha Bandung</p>
            <h2 id="atlas-title">Temukan tempat<br />untuk <em>usaha Anda.</em></h2>
            <p className="atlas-lead">Pilih titik di peta dan lihat skor kelayakan berdasarkan pesaing, akses pelanggan, penduduk, jalan, dan fasilitas sekitar.</p>
            <Link href="/map?city=bandung" className="atlas-action">
              <MapPin size={18} aria-hidden="true" />
              Mulai Analisis Lokasi
            </Link>
          </div>
          <div className="atlas-cover" aria-hidden="true">
            <div className="atlas-cover-grid" />
            <div className="atlas-rings"><span /><span /><span /><i /></div>
            <span className="atlas-north">U <span>&uarr;</span></span>
            <div className="atlas-cover-caption"><strong>Bandung</strong><span>06.9175 S / 107.6191 E</span></div>
          </div>
        </section>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          {[
            {
              icon: ChartNoAxesColumnIncreasing,
              title: 'Skor Kelayakan',
              desc: 'Algoritma berbobot menganalisis 5 dimensi: kompetitor, akses pelanggan, tangkap area, akses jalan, fasilitas pendukung'
            },
            {
              icon: Layers,
              title: 'Data OpenStreetMap',
              desc: 'Contoh tempat yang dipetakan: kafe, restoran, minimarket, halte, sekolah, rumah sakit, dll'
            },
            {
              icon: MapPin,
              title: 'Multi-Kota Indonesia',
              desc: 'Dukungan 5 kota besar: Bandung, Jakarta, Surabaya, Medan, Yogyakarta dengan batas administrasi & resolusi H3 optimal'
            },
          ].map((feature, idx) => (
            <div key={idx} className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-shadow">
              <feature.icon className="mb-4 size-5 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{feature.title}</h3>
              <p className="text-gray-600 dark:text-gray-300">{feature.desc}</p>
            </div>
          ))}
        </div>

        <section className="mb-16" aria-labelledby="atlas-place-types">
          <h3 id="atlas-place-types" className="mb-5 text-3xl">Tempat yang Dianalisis</h3>
          <div className="atlas-category-list divide-y overflow-hidden rounded-xl border bg-white">
            {Object.keys(GROUP_COLORS).map(group => (
              <div key={group} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)] sm:items-baseline sm:gap-3 sm:px-5">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <span className="size-2 shrink-0 rounded-full" aria-hidden="true" style={{ backgroundColor: GROUP_COLORS[group] }} />
                  {group === 'residential' ? 'Hunian sekitar' : INDONESIAN_LABELS.categories[group as keyof typeof INDONESIAN_LABELS.categories]}
                </h4>
                <ul className="flex flex-wrap gap-x-1.5 gap-y-1.5 pl-4 text-sm text-muted-foreground sm:pl-0">
                  {POI_CATEGORIES.filter(category => category.group === group).map(category => (
                    <li key={category.id} className="max-w-full rounded-md border bg-background px-2 py-0.5">{category.name}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Cities Supported */}
        <div className="mb-16">
          <h3 className="text-2xl font-bold text-gray-900 dark:text-white text-center mb-8">
            Kota yang Didukung
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {INDONESIAN_CITIES.map(city => (
              <Link
                key={city.id}
                href={`/map?city=${city.id}`}
                className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 hover:border-primary hover:shadow-lg transition-all text-center group"
              >
                <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 bg-primary/10 group-hover:bg-primary/20 transition-colors">
                  <MapPin className="w-6 h-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h4 className="font-semibold text-gray-900 dark:text-white">{city.name}</h4>

              </Link>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="atlas-callout text-center p-8 rounded-2xl">
          <h3 className="text-2xl font-bold text-white mb-3">Siap Menganalisis Lokasi Usaha Anda?</h3>
          <p className="text-blue-100 mb-6 max-w-xl mx-auto">
            Buka peta interaktif, klik lokasi mana pun, dan dapatkan rekomendasi berbasis data secara instan.
          </p>
          <Link
            href="/map"
            className="inline-flex items-center gap-2 px-8 py-3 bg-white text-blue-600 rounded-xl hover:bg-gray-100 transition-colors font-semibold text-lg shadow-lg"
          >
            <MapPin className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            Buka Peta Sekarang
          </Link>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t bg-white/50 dark:bg-gray-900/50 backdrop-blur-sm py-8 no-print">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Atlas Usaha</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Aplikasi peta interaktif untuk menganalisis kelayakan lokasi usaha retail/F&B di Indonesia menggunakan data OpenStreetMap.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Teknologi</h4>
              <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                <li>Next.js 15 + React 18 + TypeScript</li>
                <li>Leaflet + React-Leaflet v4</li>
                <li>OpenStreetMap + Overpass API</li>
                <li>Supabase (PostgreSQL + PostGIS)</li>
                <li>FastAPI + Python Scoring Engine</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Kontak</h4>
              <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                <li>
                  <a href="https://github.com/cahyoilahi31" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
                    GitHub
                  </a>
                </li>
                <li>
                  <a href="https://linkedin.com/in/cahyo-ilahi" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
                    LinkedIn
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="pt-6 border-t flex flex-col md:flex-row items-center justify-between gap-3 text-sm text-gray-500 dark:text-gray-400">
            <p>
              Dibangun dengan menggunakan Next.js, Leaflet, OpenStreetMap, & AI Loop Engineering
            </p>

          </div>
        </div>
      </footer>
    </div>
  );
}

// Group colors for category display
const GROUP_COLORS: Record<string, string> = {
  competitors: '#ef4444',
  foot_traffic: '#3b82f6',
  residential: '#22c55e',
  roads: '#f97316',
  anchors: '#8b5cf6',
};