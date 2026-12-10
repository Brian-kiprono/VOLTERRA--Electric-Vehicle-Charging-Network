import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Compass, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_CONFIG } from '../../config/env';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, formatDistance, haversineKm } from '../../lib/evCalculations';
import {
  fetchApprovedStations,
  fetchSavedStations,
  fetchUserSessions,
  fetchUserVehicles,
} from '../../services/firestoreService';
import { useAppStore } from '../../store/useAppStore';
import { Button, StationStatusText } from '../../components/ui/DesignSystem';

export const DriverOverviewPage: React.FC = () => {
  const { firebaseUser, account } = useAuth();
  const { showDemoStations, userLocation, distanceUnit, guestVehicle, selectedVehicleId } =
    useAppStore();

  const { data: stations = [] } = useQuery({
    queryKey: ['stations', showDemoStations],
    queryFn: () => fetchApprovedStations(showDemoStations),
  });

  const { data: vehicles = [] } = useQuery({
    queryKey: ['vehicles', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserVehicles(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const { data: savedStations = [] } = useQuery({
    queryKey: ['saved-stations', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchSavedStations(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserSessions(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const activeVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || guestVehicle;

  const refLat = userLocation?.lat ?? APP_CONFIG.defaultCenter.lat;
  const refLng = userLocation?.lng ?? APP_CONFIG.defaultCenter.lng;

  const nearbyStations = [...stations]
    .sort(
      (a, b) =>
        haversineKm(refLat, refLng, a.latitude, a.longitude) -
        haversineKm(refLat, refLng, b.latitude, b.longitude)
    )
    .slice(0, 4);

  const availableNearbyCount = nearbyStations.filter((s) => s.status === 'available').length;
  const totalKwh = sessions.reduce((acc, s) => acc + s.energyDeliveredKwh, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#293238] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">
            Welcome{account?.displayName ? `, ${account.displayName}` : ''}
          </h1>
          <p className="mt-1 text-xs text-[#9BA6A4] flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#B6F36B]" />
            <span>
              Reference area: {userLocation?.label || APP_CONFIG.defaultCenter.label}
            </span>
          </p>
        </div>

        <Link to="/planner">
          <Button size="sm">
            <Compass className="h-4 w-4" /> Quick Route Planner
          </Button>
        </Link>
      </div>

      {/* Focused Key Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
          <p className="text-xs text-[#9BA6A4]">Active Vehicle</p>
          <p className="mt-1 text-base font-semibold text-[#F5F7F4] truncate">
            {activeVehicle ? `${activeVehicle.manufacturer} ${activeVehicle.model}` : 'None registered'}
          </p>
          <p className="mt-1 text-xs text-[#83CB52]">
            {activeVehicle ? `${activeVehicle.connectors.join(' / ')} · ${activeVehicle.batteryCapacityKwh} kWh` : 'Add an EV'}
          </p>
        </div>

        <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
          <p className="text-xs text-[#9BA6A4]">Nearby Stations Open</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#F5F7F4]">
            {availableNearbyCount} / {nearbyStations.length}
          </p>
          <p className="mt-1 text-xs text-[#9BA6A4]">{savedStations.length} saved favorites</p>
        </div>

        <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
          <p className="text-xs text-[#9BA6A4]">Recorded Energy ({sessions.length} sessions)</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#B6F36B]">
            {totalKwh.toFixed(1)} kWh
          </p>
          <p className="mt-1 text-xs text-[#9BA6A4]">
            {sessions.some((s) => s.isSimulation)
              ? 'Includes labeled simulation logs'
              : 'Verified session totals'}
          </p>
        </div>
      </div>

      {/* Nearby Charging Stations */}
      <section className="rounded-xl border border-[#293238] bg-[#101418] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-[#F5F7F4]">Nearby Charging Stations</h2>
          <Link to="/discover" className="inline-flex items-center gap-1 text-xs font-medium text-[#B6F36B] hover:underline">
            View all on map <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-[#293238]">
          {nearbyStations.map((st) => (
            <Link
              key={st.id}
              to={`/stations/${st.id}`}
              className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-[#171E23]/50 px-2 rounded transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-[#F5F7F4]">{st.name}</p>
                <p className="text-xs text-[#9BA6A4]">
                  {formatDistance(haversineKm(refLat, refLng, st.latitude, st.longitude), distanceUnit)} ·{' '}
                  {st.connectorTypes.join(', ')} · {st.maxPowerKw} kW
                </p>
              </div>
              <div className="text-right">
                <StationStatusText status={st.status} />
                <p className="font-mono-num text-xs text-[#9BA6A4]">
                  {formatCurrency(st.pricePerKwh, st.currency)}/kWh
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};
