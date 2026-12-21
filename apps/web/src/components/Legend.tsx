// Legend Component for map layers

'use client';

import { useState } from 'react';
import { POICategory } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';

interface LegendProps {
  activeLayers: string[];
  onToggleLayer: (layerId: string) => void;
  categories: POICategory[];
}

const GROUP_LABELS: Record<string, { label: string; color: string }> = {
  competitors: { label: 'Kompetitor', color: '#ef4444' },
  foot_traffic: { label: 'Akses Pelanggan', color: '#3b82f6' },
  residential: { label: 'Tangkap Area', color: '#22c55e' },
  roads: { label: 'Akses Jalan', color: '#f97316' },
  anchors: { label: 'Fasilitas Pendukung', color: '#8b5cf6' },
};

export function Legend({ activeLayers, onToggleLayer, categories }: LegendProps) {
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);

  // Group categories by group
  const groupedCategories = categories.reduce((acc, cat) => {
    if (!acc[cat.group]) acc[cat.group] = [];
    acc[cat.group].push(cat);
    return acc;
  }, {} as Record<string, POICategory[]>);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev =>
      prev.includes(groupId)
        ? prev.filter(g => g !== groupId)
        : [...prev, groupId]
    );
  };

  const isGroupActive = (groupId: string) => activeLayers.includes(groupId);
  const groupCategories = (groupId: string) => groupedCategories[groupId] || [];

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border p-3 space-y-2 max-h-64 overflow-y-auto">
      <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2 flex items-center gap-2">
        Lapisan Peta
      </h4>

      {Object.entries(GROUP_LABELS).map(([groupId, { label, color }]) => {
        const cats = groupCategories(groupId);
        const isActive = isGroupActive(groupId);
        const isExpanded = expandedGroups.includes(groupId);

        return (
          <div key={groupId} className="border-t pt-2 first:border-0">
            <div className="flex items-center gap-2">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={isActive} onChange={() => onToggleLayer(groupId)} className="size-4 accent-primary" />
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span>{label}</span>
              </label>
              <button
                type="button"
                aria-label={`Kategori ${label}`}
                aria-expanded={isExpanded}
                onClick={() => toggleGroup(groupId)}
                className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"
              >
                <ChevronDown size={16} aria-hidden="true" className={cn(isExpanded && 'rotate-180')} />
              </button>
            </div>
            {isExpanded && (
              <ul className="ml-8 space-y-1 pb-1 text-xs text-muted-foreground">
                {cats.map(cat => <li key={cat.id}>{cat.name}</li>)}
              </ul>
            )}
          </div>
        );
      })}

      {/* Score Radius Legend */}
      <div className="border-t pt-2">
        <h5 className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
          Radius Analisis
        </h5>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full border-2 border-dashed flex-shrink-0" style={{ borderColor: '#ef4444' }} />
            <span className="text-gray-600 dark:text-gray-400">300 m — Kompetitor</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full border-2 border-dashed flex-shrink-0" style={{ borderColor: '#3b82f6' }} />
            <span className="text-gray-600 dark:text-gray-400">500 m — Pelanggan, Perumahan, Jalan</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded-full border-2 border-dashed flex-shrink-0" style={{ borderColor: '#8b5cf6' }} />
            <span className="text-gray-600 dark:text-gray-400">1 km — Fasilitas Pendukung</span>
          </div>
        </div>
      </div>

      {/* Score Level Legend */}
      <div className="border-t pt-2">
        <h5 className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
          Tingkat Kelayakan
        </h5>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { label: 'Sangat Layak', color: '#22c55e', range: '80?100' },
            { label: 'Layak', color: '#84cc16', range: '60?79' },
            { label: 'Perlu Pertimbangan', color: '#f97316', range: '40?59' },
            { label: 'Kurang Layak', color: '#ef4444', range: '0?39' },
          ].map(({ label, color, range }) => (
            <div key={label} className="flex items-center gap-1.5 p-1.5 rounded text-xs">
              <div className="w-3 h-3 rounded" style={{ backgroundColor: color }} />
              <span className="text-gray-700 dark:text-gray-300 truncate">{label}</span>
              <span className="ml-auto whitespace-nowrap tabular-nums text-muted-foreground">{range}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}