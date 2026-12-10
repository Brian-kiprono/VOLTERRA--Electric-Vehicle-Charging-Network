import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { APP_CONFIG } from '../config/env';
import type {
  ChargingStation,
  CurrencyCode,
  DistanceUnit,
  SessionStatus,
  StationFilterState,
  Vehicle,
} from '../types/volterra';

export interface ActiveSimSession {
  id: string;
  station: ChargingStation;
  connectorId: string;
  connectorStandard: string;
  status: SessionStatus;
  startedAtIso: string;
  startSoc: number;
  currentSoc: number;
  targetSoc: number;
  batteryCapacityKwh: number;
  energyDeliveredKwh: number;
  currentPowerKw: number;
  estimatedCost: number;
  currency: CurrencyCode;
  isSimulation: true;
}

interface AppStoreState {
  preferredCurrency: CurrencyCode;
  distanceUnit: DistanceUnit;
  showDemoStations: boolean;
  selectedVehicleId: string | null;
  guestVehicle: Vehicle | null;
  userLocation: { lat: number; lng: number; label: string; isApproximate: boolean } | null;
  filters: StationFilterState;
  activeSimSession: ActiveSimSession | null;
  setPreferredCurrency: (c: CurrencyCode) => void;
  setDistanceUnit: (u: DistanceUnit) => void;
  setShowDemoStations: (v: boolean) => void;
  setSelectedVehicleId: (id: string | null) => void;
  setGuestVehicle: (v: Vehicle | null) => void;
  setUserLocation: (loc: { lat: number; lng: number; label: string; isApproximate: boolean } | null) => void;
  updateFilters: (partial: Partial<StationFilterState>) => void;
  resetFilters: () => void;
  setActiveSimSession: (session: ActiveSimSession | null) => void;
}

const DEFAULT_FILTERS: StationFilterState = {
  searchQuery: '',
  maxDistanceKm: null,
  networkId: 'ALL',
  connectorType: 'ALL',
  minPowerKw: 0,
  speedTier: 'ALL',
  availability: 'ALL',
  maxPricePerKwh: null,
  open24HoursOnly: false,
  amenity: 'ALL',
  accessibleOnly: false,
  paymentMethod: 'ALL',
  sortBy: 'distance',
  dataSourceFilter: 'ALL',
};

export const useAppStore = create<AppStoreState>()(
  persist(
    (set) => ({
      preferredCurrency: APP_CONFIG.defaultCurrency,
      distanceUnit: APP_CONFIG.defaultDistanceUnit,
      showDemoStations: APP_CONFIG.enableDemoMode,
      selectedVehicleId: null,
      guestVehicle: {
        id: 'guest-ref-byd-atto3',
        ownerId: 'guest',
        nickname: 'Reference EV (BYD Atto 3)',
        manufacturer: 'BYD',
        model: 'Atto 3 Extended Range',
        modelYear: 2024,
        batteryCapacityKwh: 60.48,
        batteryChemistry: 'LFP Blade',
        connectors: ['CCS2', 'Type 2'],
        maxAcKw: 7,
        maxDcKw: 88,
        consumptionKwhPer100km: 16.0,
        isDemo: true,
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
      userLocation: null,
      filters: DEFAULT_FILTERS,
      activeSimSession: null,
      setPreferredCurrency: (preferredCurrency) => set({ preferredCurrency }),
      setDistanceUnit: (distanceUnit) => set({ distanceUnit }),
      setShowDemoStations: (showDemoStations) => set({ showDemoStations }),
      setSelectedVehicleId: (selectedVehicleId) => set({ selectedVehicleId }),
      setGuestVehicle: (guestVehicle) => set({ guestVehicle }),
      setUserLocation: (userLocation) => set({ userLocation }),
      updateFilters: (partial) =>
        set((state) => ({ filters: { ...state.filters, ...partial } })),
      resetFilters: () => set({ filters: DEFAULT_FILTERS }),
      setActiveSimSession: (activeSimSession) => set({ activeSimSession }),
    }),
    {
      name: 'volterra-preferences-v1',
      partialize: (state) => ({
        preferredCurrency: state.preferredCurrency,
        distanceUnit: state.distanceUnit,
        showDemoStations: state.showDemoStations,
        selectedVehicleId: state.selectedVehicleId,
        filters: state.filters,
      }),
    }
  )
);
