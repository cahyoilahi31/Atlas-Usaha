// Score Panel Component with Radar Chart

'use client';

import { useState, useMemo } from 'react';
import { ChevronDown, X } from 'lucide-react';
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ScoreResponse, LatLon, BUSINESS_TYPES } from '@/lib/types';
import { cn, getScoreLevel, formatBreakdownForRadar } from '@/lib/utils';
import { INDONESIAN_LABELS } from '@/lib/constants';
import { LoadingSkeleton } from './LoadingSkeleton';

interface ScorePanelProps {
  score: ScoreResponse | null;
  location: LatLon;
  onClear: () => void;
}

const RADAR_COLORS = {
  grid: '#e5e7eb',
  fill: 'rgba(37, 99, 235, 0.15)',
  stroke: '#2563eb',
  text: '#374151',
};

export function ScorePanel({ score, location, onClear }: ScorePanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  // Radar chart data
  const radarData = useMemo(() => {
    if (!score) return [];
    return formatBreakdownForRadar(score.breakdown);
  }, [score]);

  // Max value for radar chart (100)
  const maxValue = 100;

  if (!score) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg border p-6">
        <LoadingSkeleton text="Menganalisis lokasi..." lines={5} />
      </div>
    );
  }

  const levelInfo = getScoreLevel(score.score);
  const { details } = score;
  const businessLabel = BUSINESS_TYPES.find(type => type.id === score.business_type)?.label;
  const integer = new Intl.NumberFormat('id-ID');
  const points = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
  const road = details.nearest_road_m <= details.radii_m.roads
    ? `${details.nearest_road_method === 'line' ? 'Garis jalan terdekat' : 'Perkiraan jarak jalan'} ${integer.format(Math.round(details.nearest_road_m))} m`
    : `Jalan belum terdata dalam ${details.radii_m.roads} m`;
  const factors = [
    ['competitor_density', businessLabel ? `Pesaing ${businessLabel.toLowerCase()}` : 'Tekanan pesaing', `${integer.format(details.competitor_count)} pesaing dalam ${details.radii_m.competitors} m`],
    ['foot_traffic_density', 'Akses pelanggan', `${integer.format(details.foot_traffic_count)} tempat pemicu kunjungan dalam ${details.radii_m.foot_traffic} m`],
    ['residential_population', 'Hunian sekitar', `Estimasi ${integer.format(details.residential_estimate)} penduduk dalam ${details.radii_m.residential} m`],
    ['road_accessibility', 'Akses jalan', road],
    ['anchor_facilities', 'Fasilitas pendukung', `${integer.format(details.anchor_count)} fasilitas dalam ${integer.format(details.radii_m.anchors)} m`],
  ] as const;

  return (
    <div className={cn('atlas-score bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl rounded-2xl border border-gray-200/50 dark:border-gray-700/50 shadow-xl shadow-black/5 dark:shadow-black/20 overflow-hidden transition-all duration-300', !isExpanded && 'h-auto')}>
      <div className="flex items-start gap-2 border-b px-4 py-3">
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left"
        >
          <span className="shrink-0 tabular-nums">
            <span className="text-3xl font-semibold tracking-tight">{score.score}</span>
            <span className="text-xs text-muted-foreground"> / 100</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{INDONESIAN_LABELS.score.title}</span>
            <span className="block text-xs text-muted-foreground">{businessLabel && `${businessLabel} / `}{score.level}</span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 text-muted-foreground', isExpanded && 'rotate-180')} />
        </button>
        <button
          type="button"
          onClick={onClear}
          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"
          aria-label="Hapus analisis"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="p-4 space-y-4 animate-slide-down">
          <section aria-labelledby="score-factors" className="space-y-2">
            <h4 id="score-factors" className="font-medium">Kontribusi pada skor</h4>
            <ul className="divide-y rounded-xl border">
              {factors.map(([key, label, observation]) => (
                <li key={key} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <div>
                    <p className="font-medium">{label}</p>
                    <p className="text-xs text-muted-foreground">{observation}</p>
                  </div>
                  <span className="shrink-0 tabular-nums">
                    <strong className="font-medium">{points.format(score.points[key])}</strong>
                    <span className="text-xs text-muted-foreground"> / {points.format(score.max_points[key])}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Poin terkumpul / poin maksimum per faktor.
            </p>
          </section>

          {/* Radar Chart */}
          <div className="h-52 bg-white/50 dark:bg-gray-800/50 backdrop-blur-sm rounded-xl border border-gray-200/50 dark:border-gray-700/50 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                <PolarGrid gridType="polygon" stroke={RADAR_COLORS.grid} />
                <PolarAngleAxis
                  tick={{ fill: RADAR_COLORS.text, fontSize: 11, fontWeight: 500 }}
                  tickLine={false}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, maxValue]}
                  tick={false}
                  tickCount={5}
                  axisLine={false}
                  tickLine={false}
                />
                <Radar
                  name="Skor"
                  dataKey="value"
                  stroke={RADAR_COLORS.stroke}
                  fill={RADAR_COLORS.fill}
                  strokeWidth={2}
                  dot={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                  }}
                  formatter={(value: number, name: string) => [value, name]}
                  labelFormatter={(label: string) => label}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Recommendation Text */}
          <div className="p-3 rounded-xl border-l-4 bg-white/50 dark:bg-gray-800/50 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50"
            style={{ backgroundColor: `${levelInfo.color}15`, borderColor: levelInfo.color }}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className="font-medium text-gray-900 dark:text-white">Rekomendasi</span>
            </div>
            <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">
              {score.recommendation}
            </p>
          </div>

          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              Sumber data: {score.data_source}
              {score.data_as_of && ` (${new Date(score.data_as_of).toLocaleDateString('id-ID')})`}
            </p>
            {details.nearest_road_method === 'line' && (
              <p>Jarak diukur lurus ke garis jalan utama, sekunder, atau kolektor terdekat.
                {details.roads_as_of && ` Data jalan ${new Date(details.roads_as_of).toLocaleDateString('id-ID')}.`}
              </p>
            )}
            <p>Terdeteksi {score.mapped_groups} dari 5 kelompok data di sekitar titik.</p>
            <p>Estimasi penduduk bersumber dari {details.population_source}
              {details.population_period && ` (${details.population_period})`}.
            </p>
            <p>{details.population_period
              ? 'Jumlah penduduk diperkirakan dari porsi luas kecamatan yang masuk radius analisis, dengan asumsi sebaran merata.'
              : 'Estimasi memakai rumah dan jumlah unit apartemen yang tercatat.'}
            </p>
          </div>

          {/* Meta Info */}
          <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 pt-3 border-t border-gray-200/50 dark:border-gray-700/50">
            <span title={new Date(score.computed_at).toLocaleString('id-ID')}>
              {new Date(score.computed_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
            <span className="tabular-nums" title={`${location.lat}, ${location.lon}`}>
              {location.lat.toFixed(4)}, {location.lon.toFixed(4)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}