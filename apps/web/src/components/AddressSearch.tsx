// Address Search Component with Nominatim geocoding

'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { LoaderCircle, MapPin, X } from 'lucide-react';
import { LatLon } from '@/lib/types';
import { cn, debounce } from '@/lib/utils';

interface AddressSearchProps {
  onSelect: (latLon: LatLon) => void;
  city?: string;
  placeholder?: string;
  className?: string;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export function AddressSearch({ onSelect, city = 'bandung', placeholder = 'Cari alamat atau tempat...', className }: AddressSearchProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Array<{ display_name: string; lat: number; lon: number; type: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Debounced search
  const search = useCallback(debounce(async (q: string) => {
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }

    setIsLoading(true);
    try {
      const cityConfig = {
        bandung: 'Bandung, Jawa Barat, Indonesia',
        jakarta: 'Jakarta, Indonesia',
        surabaya: 'Surabaya, Jawa Timur, Indonesia',
        medan: 'Medan, Sumatera Utara, Indonesia',
        yogyakarta: 'Yogyakarta, Indonesia',
      }[city] || 'Indonesia';

      const params = new URLSearchParams({
        q: `${q}, ${cityConfig}`,
        format: 'jsonv2',
        limit: '5',
        addressdetails: '1',
        'accept-language': 'id',
      });

      const response = await fetch(`${NOMINATIM_URL}?${params}`, {
        headers: {
          'User-Agent': 'SpatialRecommender/1.0 (cahyo@email.com)',
        },
      });

      if (!response.ok) throw new Error('Geocoding failed');

      const data = await response.json();
      setSuggestions(data.map((item: any) => ({
        display_name: item.display_name,
        lat: parseFloat(item.lat),
        lon: parseFloat(item.lon),
        type: item.type || 'place',
      })));
    } catch (error) {
      console.error('Geocoding error:', error);
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  }, 300), [city]);

  // Trigger search on query change
  useEffect(() => {
    search(query);
  }, [query, search]);

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!showDropdown || suggestions.length === 0) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => Math.min(prev + 1, suggestions.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => Math.max(prev - 1, -1));
          break;
        case 'Enter':
          e.preventDefault();
          if (selectedIndex >= 0) {
            handleSelect(suggestions[selectedIndex]);
          }
          break;
        case 'Escape':
          setShowDropdown(false);
          setSelectedIndex(-1);
          inputRef.current?.blur();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showDropdown, suggestions, selectedIndex]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node) &&
          dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (suggestion: { lat: number; lon: number; display_name: string }) => {
    setQuery(suggestion.display_name.split(',')[0]);
    setShowDropdown(false);
    setSelectedIndex(-1);
    onSelect({ lat: suggestion.lat, lon: suggestion.lon });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    setShowDropdown(true);
    setSelectedIndex(-1);
  };

  const handleFocus = () => {
    if (suggestions.length > 0) setShowDropdown(true);
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    setShowDropdown(false);
  };

  return (
    <div className={cn('relative', className)}>
      <div className="relative">
        <label htmlFor="address-search" className="sr-only">Cari lokasi</label>
        <input
          ref={inputRef}
          id="address-search"
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
          placeholder={placeholder}
          className={cn(
            'w-full px-3 py-2 pr-10 text-sm border rounded-lg bg-white dark:bg-gray-800',
            'focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent',
            'placeholder:text-gray-400 dark:placeholder:text-gray-500'
          )}
          autoComplete="off"
        />
        {query && (
          <button
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            aria-label="Hapus pencarian"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
        {isLoading && (
          <div className="absolute right-10 top-1/2 -translate-y-1/2">
            <LoaderCircle size={16} className="animate-spin text-primary" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Dropdown */}
      {showDropdown && suggestions.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border rounded-lg shadow-lg z-50 max-h-60 overflow-auto animate-slide-down"
        >
          {suggestions.map((suggestion, index) => (
            <button
              key={`${suggestion.lat}-${suggestion.lon}`}
              onClick={() => handleSelect(suggestion)}
              onMouseEnter={() => setSelectedIndex(index)}
              className={cn(
                'w-full px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors',
                index === selectedIndex && 'bg-primary/10'
              )}
            >
              <div className="flex items-center gap-2">
                <MapPin size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate text-gray-900 dark:text-gray-100">{suggestion.display_name}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {showDropdown && suggestions.length === 0 && query.length >= 3 && !isLoading && (
        <div
          ref={dropdownRef}
          className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border rounded-lg shadow-lg z-50 p-4 text-center animate-slide-down"
        >
          <p className="text-gray-500 dark:text-gray-400 text-sm">Tidak ditemukan lokasi</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Coba kata kunci lain atau periksa ejaan</p>
        </div>
      )}
    </div>
  );
}