import type { CurrencyCode, DistanceUnit } from '../types/volterra';

export interface AppPublicConfig {
  appName: string;
  defaultCurrency: CurrencyCode;
  defaultDistanceUnit: DistanceUnit;
  enableDemoMode: boolean;
  mapStyleUrl: string;
  mapTileAttribution: string;
  defaultCenter: {
    lat: number;
    lng: number;
    label: string;
  };
}

function parseCurrency(raw: string | undefined): CurrencyCode {
  if (raw === 'KES' || raw === 'USD' || raw === 'EUR' || raw === 'GBP') {
    return raw;
  }
  return 'KES';
}

function parseDistanceUnit(raw: string | undefined): DistanceUnit {
  return raw === 'mi' ? 'mi' : 'km';
}

export const APP_CONFIG: AppPublicConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'VOLTERRA',
  defaultCurrency: parseCurrency(import.meta.env.VITE_DEFAULT_CURRENCY),
  defaultDistanceUnit: parseDistanceUnit(import.meta.env.VITE_DEFAULT_DISTANCE_UNIT),
  enableDemoMode: import.meta.env.VITE_ENABLE_DEMO_MODE !== 'false',
  mapStyleUrl: import.meta.env.VITE_MAPLIBRE_STYLE_URL || '',
  mapTileAttribution: import.meta.env.VITE_MAP_TILE_ATTRIBUTION || '© OpenStreetMap contributors',
  // Nairobi central reference point for initial discovery view when user location is not shared
  defaultCenter: {
    lat: -1.286389,
    lng: 36.817223,
    label: 'Nairobi, Kenya',
  },
};
