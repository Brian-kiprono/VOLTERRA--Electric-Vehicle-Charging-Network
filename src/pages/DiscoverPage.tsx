import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpDown, Filter, List, Map as MapIcon, Navigation, Search, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChargingMap } from '../components/map/ChargingMap';
import {
  Button,
  DataSourceText,
  EmptyState,
  ErrorBanner,
  Select,
  SkeletonRows,
  StationStatusText,
} from '../components/ui/DesignSystem';
import { APP_CONFIG } from '../config/env';
import { useAuth } from '../context/AuthContext';
import {
  formatCurrency,
  formatDistance,
  haversineKm,
  isVehicleCompatibleWithStation,
  recommendStations,
} from '../lib/evCalculations';
import {
  fetchApprovedStations,
  fetchChargingNetworks,
  fetchUserVehicles,
} from '../services/firestoreService';
import { useAppStore } from '../store/useAppStore';
import type { ChargingStation, ConnectorStandard, DataSourceMode } from '../types/volterra';

const CONNECTOR_OPTIONS: Array<ConnectorStandard | 'ALL'> = [
  'ALL',
  'CCS2',
  'Type 2',
  'GB/T',
  'CHAdeMO',
  'NACS',
  'CCS1',
  'Type 1',
];

export const DiscoverPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const {
    filters,
    updateFilters,
    resetFilters,
    showDemoStations,
    userLocation,
    setUserLocation,
    selectedVehicleId,
    guestVehicle,
    distanceUnit,
  } = useAppStore();

  const [viewMode, setViewMode] = useState<'split' | 'map' | 'list'>('split');
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState({
    lat: userLocation?.lat ?? APP_CONFIG.defaultCenter.lat,
    lng: userLocation?.lng ?? APP_CONFIG.defaultCenter.lng,
    zoom: 11,
  });

  const {
    data: stations = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['stations', showDemoStations],
    queryFn: () => fetchApprovedStations(showDemoStations),
  });

  const { data: networks = [] } = useQuery({
    queryKey: ['charging-networks'],
    queryFn: fetchChargingNetworks,
  });

  const { data: userVehicles = [] } = useQuery({
    queryKey: ['vehicles', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserVehicles(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const activeVehicle = useMemo(() => {
    if (userVehicles.length > 0) {
      return userVehicles.find((v) => v.id === selectedVehicleId) || userVehicles[0];
    }
    return guestVehicle;
  }, [userVehicles, selectedVehicleId, guestVehicle]);

  const refLat = userLocation?.lat ?? mapCenter.lat;
  const refLng = userLocation?.lng ?? mapCenter.lng;

  const filteredStations = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();

    const list = stations.filter((st) => {
      if (q) {
        const hay = `${st.name} ${st.address} ${st.city} ${st.country} ${st.operatorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.dataSourceFilter !== 'ALL' && st.dataSource !== filters.dataSourceFilter) {
        return false;
      }
      if (filters.networkId !== 'ALL' && st.networkId !== filters.networkId) {
        return false;
      }
      if (filters.connectorType !== 'ALL' && !st.connectorTypes.includes(filters.connectorType)) {
        return false;
      }
      if (filters.minPowerKw > 0 && st.maxPowerKw < filters.minPowerKw) {
        return false;
      }
      if (filters.speedTier === 'AC' && st.maxPowerKw > 22) return false;
      if (filters.speedTier === 'FAST' && (st.maxPowerKw < 23 || st.maxPowerKw >= 150)) return false;
      if (filters.speedTier === 'ULTRA' && st.maxPowerKw < 150) return false;

      if (filters.availability === 'available' && st.status !== 'available') return false;
      if (filters.availability === 'occupied' && st.status !== 'occupied') return false;

      if (filters.maxPricePerKwh !== null && st.pricePerKwh > filters.maxPricePerKwh) return false;
      if (filters.open24HoursOnly && !st.is24Hours) return false;
      if (filters.amenity !== 'ALL' && !(st.amenities ?? []).includes(filters.amenity)) return false;
      if (filters.accessibleOnly && (st.accessibilityFeatures ?? []).length === 0) return false;
      if (
        filters.paymentMethod !== 'ALL' &&
        !st.paymentMethods.some((p) => p.toLowerCase().includes(filters.paymentMethod.toLowerCase()))
      ) {
        return false;
      }
      if (filters.maxDistanceKm !== null) {
        const dist = haversineKm(refLat, refLng, st.latitude, st.longitude);
        if (dist > filters.maxDistanceKm) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (filters.sortBy === 'price') return a.pricePerKwh - b.pricePerKwh;
      if (filters.sortBy === 'power') return b.maxPowerKw - a.maxPowerKw;
      if (filters.sortBy === 'availability') return b.availableConnectors - a.availableConnectors;
      const distA = haversineKm(refLat, refLng, a.latitude, a.longitude);
      const distB = haversineKm(refLat, refLng, b.latitude, b.longitude);
      return distA - distB;
    });
  }, [stations, filters, refLat, refLng]);

  const recommendations = useMemo(
    () => recommendStations(stations, refLat, refLng, activeVehicle, 3),
    [stations, refLat, refLng, activeVehicle]
  );

  const compareStations = useMemo(
    () => stations.filter((s) => compareIds.includes(s.id)),
    [stations, compareIds]
  );

  const toggleCompare = (stationId: string) => {
    setCompareIds((prev) =>
      prev.includes(stationId)
        ? prev.filter((id) => id !== stationId)
        : prev.length < 3
        ? [...prev, stationId]
        : prev
    );
  };

  const handleLocationSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (filters.searchQuery.trim().length < 2) return;
    setGeoLoading(true);
    setGeoMessage(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(filters.searchQuery.trim())}`);
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ label: string; lat: number; lng: number }>;
          isFallback?: boolean;
        };
        const first = data.results?.[0];
        if (first) {
          setMapCenter({ lat: first.lat, lng: first.lng, zoom: 11 });
          setUserLocation({
            lat: first.lat,
            lng: first.lng,
            label: first.label,
            isApproximate: Boolean(data.isFallback),
          });
          setGeoMessage(`Centered discovery near ${first.label}`);
        }
      }
    } catch {
      setGeoMessage('Location geocoder unavailable; filtering matching stations directly.');
    } finally {
      setGeoLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header & Search Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4] sm:text-3xl">
            Charging Station Discovery
          </h1>
          <p className="mt-1 text-sm text-[#9BA6A4]">
            {filteredStations.length} stations matched · Active EV:{' '}
            <span className="text-[#F5F7F4] font-medium">
              {activeVehicle ? `${activeVehicle.manufacturer} ${activeVehicle.model}` : 'All connectors'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#293238] bg-[#101418] p-1">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === 'split' ? 'bg-[#171E23] text-[#B6F36B]' : 'text-[#9BA6A4]'
              }`}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === 'map' ? 'bg-[#171E23] text-[#B6F36B]' : 'text-[#9BA6A4]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list' ? 'bg-[#171E23] text-[#B6F36B]' : 'text-[#9BA6A4]'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowFiltersPanel((v) => !v)}
          >
            <Filter className="h-3.5 w-3.5" />
            {showFiltersPanel ? 'Hide Filters' : 'Filters'}
          </Button>
        </div>
      </div>

      {/* Search Bar & Quick Connector Strip */}
      <form
        onSubmit={handleLocationSearch}
        className="flex flex-col gap-3 rounded-xl border border-[#293238] bg-[#101418] p-4 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9BA6A4]" />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => updateFilters({ searchQuery: e.target.value })}
            placeholder="Search by city (Nairobi, Mombasa, Nakuru, Berlin), station name, or street..."
            aria-label="Search stations or locations"
            className="w-full rounded-lg border border-[#293238] bg-[#0B0F12] py-2.5 pl-10 pr-4 text-sm text-[#F5F7F4] placeholder-[#5e6a69] focus:border-[#B6F36B] outline-none"
          />
        </div>
        <Button type="submit" size="md" disabled={geoLoading}>
          {geoLoading ? 'Locating...' : 'Jump to Location'}
        </Button>
        <Select
          aria-label="Sort stations by"
          value={filters.sortBy}
          onChange={(e) =>
            updateFilters({ sortBy: e.target.value as 'distance' | 'price' | 'power' | 'availability' })
          }
          className="sm:w-44"
        >
          <option value="distance">Sort: Distance</option>
          <option value="power">Sort: Max Power</option>
          <option value="price">Sort: Lowest Price</option>
          <option value="availability">Sort: Availability</option>
        </Select>
      </form>

      {geoMessage && <p className="text-xs text-[#83CB52]">{geoMessage}</p>}

      {/* Expandable Multi-Facet Filter Bar */}
      {showFiltersPanel && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#293238] bg-[#101418] p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label="Connector Standard"
            value={filters.connectorType}
            onChange={(e) =>
              updateFilters({ connectorType: e.target.value as ConnectorStandard | 'ALL' })
            }
          >
            {CONNECTOR_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All connectors' : c}
              </option>
            ))}
          </Select>

          <Select
            label="Charging Speed Tier"
            value={filters.speedTier}
            onChange={(e) =>
              updateFilters({ speedTier: e.target.value as 'ALL' | 'AC' | 'FAST' | 'ULTRA' })
            }
          >
            <option value="ALL">All speeds</option>
            <option value="AC">AC Level 2 (≤ 22 kW)</option>
            <option value="FAST">Fast DC (23 – 149 kW)</option>
            <option value="ULTRA">Ultra-Fast DC (≥ 150 kW)</option>
          </Select>

          <Select
            label="Availability Status"
            value={filters.availability}
            onChange={(e) =>
              updateFilters({ availability: e.target.value as 'ALL' | 'available' | 'occupied' })
            }
          >
            <option value="ALL">Any status</option>
            <option value="available">Available now</option>
            <option value="occupied">Occupied</option>
          </Select>

          <Select
            label="Charging Network"
            value={filters.networkId}
            onChange={(e) => updateFilters({ networkId: e.target.value })}
          >
            <option value="ALL">All networks</option>
            {networks.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </Select>

          <Select
            label="Max Distance"
            value={filters.maxDistanceKm === null ? 'ALL' : String(filters.maxDistanceKm)}
            onChange={(e) =>
              updateFilters({ maxDistanceKm: e.target.value === 'ALL' ? null : Number(e.target.value) })
            }
          >
            <option value="ALL">Any distance</option>
            <option value="15">Within 15 km</option>
            <option value="50">Within 50 km</option>
            <option value="200">Within 200 km</option>
            <option value="500">Within 500 km</option>
          </Select>

          <Select
            label="Amenity"
            value={filters.amenity}
            onChange={(e) => updateFilters({ amenity: e.target.value })}
          >
            <option value="ALL">Any amenity</option>
            <option value="Coffee Bar">Coffee Bar / Cafe</option>
            <option value="Restrooms">Restrooms</option>
            <option value="Wi-Fi">Wi-Fi</option>
            <option value="24/7 Security">24/7 Security</option>
            <option value="Solar Canopy">Solar Canopy</option>
          </Select>

          <Select
            label="Payment Method"
            value={filters.paymentMethod}
            onChange={(e) => updateFilters({ paymentMethod: e.target.value })}
          >
            <option value="ALL">Any payment method</option>
            <option value="M-Pesa">M-Pesa</option>
            <option value="Card">Card</option>
            <option value="OCPI">OCPI Roaming</option>
          </Select>

          <Select
            label="Data Source Mode"
            value={filters.dataSourceFilter}
            onChange={(e) =>
              updateFilters({ dataSourceFilter: e.target.value as DataSourceMode | 'ALL' })
            }
          >
            <option value="ALL">All data modes</option>
            <option value="live">Live verified only</option>
            <option value="verified_imported">Verified imported only</option>
            <option value="demonstration">Demonstration dataset</option>
          </Select>

          <div className="flex items-center gap-5 sm:col-span-2 lg:col-span-3 pt-2">
            <label className="flex items-center gap-2 text-xs text-[#F5F7F4] cursor-pointer">
              <input
                type="checkbox"
                checked={filters.open24HoursOnly}
                onChange={(e) => updateFilters({ open24HoursOnly: e.target.checked })}
                className="accent-[#B6F36B]"
              />
              Open 24 hours only
            </label>
            <label className="flex items-center gap-2 text-xs text-[#F5F7F4] cursor-pointer">
              <input
                type="checkbox"
                checked={filters.accessibleOnly}
                onChange={(e) => updateFilters({ accessibleOnly: e.target.checked })}
                className="accent-[#B6F36B]"
              />
              Step-free / Accessible bays
            </label>
          </div>

          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Reset Filters
            </Button>
          </div>
        </div>
      )}

      {error && (
        <ErrorBanner
          message="Unable to load stations from Firestore. Check your connection or retry."
          onRetry={() => refetch()}
        />
      )}

      {/* Smart Station Recommendations */}
      {recommendations.length > 0 && (
        <section className="rounded-xl border border-[#293238] bg-[#101418] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B6F36B]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Recommended for {activeVehicle ? activeVehicle.nickname : 'Your Journey'}</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            {recommendations.map((rec) => (
              <Link
                key={rec.station.id}
                to={`/stations/${rec.station.id}`}
                className="rounded-lg border border-[#293238] bg-[#171E23] p-3.5 hover:border-[#B6F36B] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-[#F5F7F4] truncate">{rec.station.name}</p>
                  <span className="font-mono-num text-xs text-[#B6F36B] shrink-0">
                    {rec.station.maxPowerKw} kW
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#9BA6A4] truncate">
                  {rec.reasons.join(' · ')}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Main Split / Map / List Viewport */}
      {isLoading ? (
        <SkeletonRows rows={6} />
      ) : filteredStations.length === 0 ? (
        <EmptyState
          title="No stations match your current filters"
          description="Try widening your distance filter, switching connector standards, or clearing the search term."
          actionLabel="Reset All Filters"
          onAction={resetFilters}
        />
      ) : (
        <div className={viewMode === 'split' ? 'grid grid-cols-1 gap-6 lg:grid-cols-12' : 'space-y-6'}>
          {viewMode !== 'list' && (
            <div className={viewMode === 'split' ? 'lg:col-span-7' : ''}>
              <ChargingMap
                stations={filteredStations}
                centerLat={mapCenter.lat}
                centerLng={mapCenter.lng}
                zoom={mapCenter.zoom}
                selectedStationId={selectedStationId}
                onSelectStation={(st) => setSelectedStationId(st.id)}
                heightClass={viewMode === 'map' ? 'h-[620px]' : 'h-[560px]'}
              />
            </div>
          )}

          {viewMode !== 'map' && (
            <div
              className={`${
                viewMode === 'split' ? 'lg:col-span-5 max-h-[560px] overflow-y-auto pr-1' : ''
              } space-y-3`}
            >
              {filteredStations.map((st: ChargingStation) => {
                const distKm = haversineKm(refLat, refLng, st.latitude, st.longitude);
                const compatible = isVehicleCompatibleWithStation(activeVehicle, st);
                const isComparing = compareIds.includes(st.id);

                return (
                  <article
                    key={st.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      selectedStationId === st.id
                        ? 'border-[#B6F36B] bg-[#171E23]'
                        : 'border-[#293238] bg-[#101418] hover:border-[#39464E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedStationId(st.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <h2 className="text-sm font-semibold text-[#F5F7F4] truncate">{st.name}</h2>
                        <p className="mt-0.5 text-xs text-[#9BA6A4] truncate">
                          {st.address}, {st.city}, {st.country}
                        </p>
                      </button>
                      <StationStatusText status={st.status} />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA6A4]">
                      <span className="font-mono-num text-[#F5F7F4]">
                        {formatDistance(distKm, distanceUnit)}
                      </span>
                      <span>·</span>
                      <span className="font-mono-num text-[#F5F7F4]">
                        {st.availableConnectors}/{st.totalConnectors} bays
                      </span>
                      <span>·</span>
                      <span className="font-mono-num text-[#F5F7F4]">{st.maxPowerKw} kW</span>
                      <span>·</span>
                      <span className="font-mono-num text-[#B6F36B]">
                        {formatCurrency(st.pricePerKwh, st.currency)}/kWh
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#9BA6A4]">
                        {st.connectorTypes.join(' / ')}
                        {!compatible && activeVehicle && (
                          <span className="ml-2 text-amber-400">Incompatible connector</span>
                        )}
                      </span>
                      <DataSourceText
                        dataSource={st.dataSource}
                        freshness={st.availabilityFreshness}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#293238] pt-3">
                      <button
                        type="button"
                        onClick={() => toggleCompare(st.id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          isComparing ? 'text-[#B6F36B]' : 'text-[#9BA6A4] hover:text-[#F5F7F4]'
                        }`}
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                        {isComparing ? 'Selected to compare' : 'Compare'}
                      </button>

                      <div className="flex items-center gap-2">
                        <Link to={`/planner?destStation=${st.id}`}>
                          <Button variant="ghost" size="sm">
                            <Navigation className="h-3.5 w-3.5" /> Route
                          </Button>
                        </Link>
                        <Link to={`/stations/${st.id}`}>
                          <Button variant="secondary" size="sm">
                            Details
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Side-by-Side Station Cost & Spec Comparison Drawer */}
      {compareStations.length > 0 && (
        <section className="rounded-xl border border-[#293238] bg-[#171E23] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#F5F7F4]">
              Station Comparison ({compareStations.length}/3)
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setCompareIds([])}>
              Clear Comparison
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#293238] text-[#9BA6A4]">
                <tr>
                  <th className="py-2 pr-4">Station</th>
                  <th className="py-2 pr-4">Power</th>
                  <th className="py-2 pr-4">Tariff / kWh</th>
                  <th className="py-2 pr-4">30 kWh Est.</th>
                  <th className="py-2 pr-4">Connectors</th>
                  <th className="py-2 pr-4">Bays Open</th>
                  <th className="py-2">Reservations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293238]">
                {compareStations.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 pr-4 font-medium text-[#F5F7F4]">{st.name}</td>
                    <td className="py-3 pr-4 font-mono-num">{st.maxPowerKw} kW</td>
                    <td className="py-3 pr-4 font-mono-num">
                      {formatCurrency(st.pricePerKwh, st.currency)}
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-[#B6F36B]">
                      {formatCurrency(st.pricePerKwh * 30, st.currency)}
                    </td>
                    <td className="py-3 pr-4">{st.connectorTypes.join(', ')}</td>
                    <td className="py-3 pr-4 font-mono-num">
                      {st.availableConnectors}/{st.totalConnectors}
                    </td>
                    <td className="py-3">{st.supportsReservations ? 'Supported' : 'Walk-in only'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
