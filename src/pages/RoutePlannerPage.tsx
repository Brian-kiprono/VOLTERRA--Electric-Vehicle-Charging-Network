import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookmarkPlus, Compass, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChargingMap } from '../components/map/ChargingMap';
import {
  Button,
  Input,
  Select,
  ToastBanner,
  type ToastMessage,
} from '../components/ui/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { VEHICLE_REFERENCE_PRESETS } from '../data/demoDataset';
import {
  formatCurrency,
  formatDistance,
  planChargingStopsAlongRoute,
} from '../lib/evCalculations';
import {
  fetchApprovedStations,
  fetchUserVehicles,
  saveJourney,
} from '../services/firestoreService';
import { useAppStore } from '../store/useAppStore';
import type { PlannedJourney, Vehicle } from '../types/volterra';

const CORRIDOR_PRESETS = [
  {
    id: 'nbo-mba',
    label: 'Nairobi CBD -> Nyali, Mombasa',
    originLabel: 'Nairobi CBD, Kenya',
    originLat: -1.286389,
    originLng: 36.817223,
    destLabel: 'Nyali, Mombasa, Kenya',
    destLat: -4.0273,
    destLng: 39.7133,
  },
  {
    id: 'nbo-ksm',
    label: 'Nairobi CBD -> Kisumu Lakefront',
    originLabel: 'Nairobi CBD, Kenya',
    originLat: -1.286389,
    originLng: 36.817223,
    destLabel: 'Kisumu City, Kenya',
    destLat: -0.1022,
    destLng: 34.7617,
  },
  {
    id: 'nbo-nkr',
    label: 'Nairobi CBD -> Nakuru Midtown',
    originLabel: 'Nairobi CBD, Kenya',
    originLat: -1.286389,
    originLng: 36.817223,
    destLabel: 'Nakuru City, Kenya',
    destLat: -0.2833,
    destLng: 36.0667,
  },
];

export const RoutePlannerPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { firebaseUser } = useAuth();
  const { showDemoStations, distanceUnit, guestVehicle, selectedVehicleId } = useAppStore();

  const { data: stations = [] } = useQuery({
    queryKey: ['stations', showDemoStations],
    queryFn: () => fetchApprovedStations(showDemoStations),
  });

  const { data: userVehicles = [] } = useQuery({
    queryKey: ['vehicles', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserVehicles(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const allVehicles: Vehicle[] = useMemo(() => {
    if (userVehicles.length > 0) return userVehicles;
    return VEHICLE_REFERENCE_PRESETS.map((v, idx) => ({
      ...v,
      id: `ref-${idx}`,
      ownerId: 'reference',
      isDemo: true,
      createdAt: '',
      updatedAt: '',
    }));
  }, [userVehicles]);

  const [vehicleId, setVehicleId] = useState<string>(selectedVehicleId || allVehicles[0]?.id || '');
  const [originQuery, setOriginQuery] = useState('Nairobi CBD, Kenya');
  const [originCoords, setOriginCoords] = useState({ lat: -1.286389, lng: 36.817223 });
  const [destQuery, setDestQuery] = useState('Nyali, Mombasa, Kenya');
  const [destCoords, setDestCoords] = useState({ lat: -4.0273, lng: 39.7133 });
  const [startSoc, setStartSoc] = useState(85);
  const [arrivalSoc, setArrivalSoc] = useState(20);
  const [minReserve, setMinReserve] = useState(12);
  const [manualStopIds, setManualStopIds] = useState<string[]>([]);
  const [addStopId, setAddStopId] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [planned, setPlanned] = useState<PlannedJourney | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const selectedVehicle = useMemo(
    () => allVehicles.find((v) => v.id === vehicleId) || guestVehicle || allVehicles[0],
    [allVehicles, vehicleId, guestVehicle]
  );

  // Support deep link from station preview ?destStation=id
  useEffect(() => {
    const destStationId = searchParams.get('destStation');
    if (destStationId && stations.length > 0) {
      const target = stations.find((s) => s.id === destStationId);
      if (target) {
        setDestQuery(`${target.name}, ${target.city}`);
        setDestCoords({ lat: target.latitude, lng: target.longitude });
      }
    }
  }, [searchParams, stations]);

  const geocodePlace = async (q: string): Promise<{ label: string; lat: number; lng: number } | null> => {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: Array<{ label: string; lat: number; lng: number }> };
    return data.results?.[0] || null;
  };

  const calculateRoute = async (overrideManualStops?: string[]) => {
    if (!selectedVehicle) return;
    setCalculating(true);
    try {
      let oLat = originCoords.lat;
      let oLng = originCoords.lng;
      let dLat = destCoords.lat;
      let dLng = destCoords.lng;

      // Geocode text inputs if user typed a custom place
      const oGeo = await geocodePlace(originQuery);
      if (oGeo) {
        oLat = oGeo.lat;
        oLng = oGeo.lng;
        setOriginCoords({ lat: oLat, lng: oLng });
      }
      const dGeo = await geocodePlace(destQuery);
      if (dGeo) {
        dLat = dGeo.lat;
        dLng = dGeo.lng;
        setDestCoords({ lat: dLat, lng: dLng });
      }

      const routeRes = await fetch('/api/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originLat: oLat,
          originLng: oLng,
          destLat: dLat,
          destLng: dLng,
        }),
      });
      const routeData = (await routeRes.json()) as {
        routingMode: 'road_api' | 'approximate_fallback';
        routingProvider: string;
        distanceKm: number;
        durationMinutes: number;
        geometry: Array<[number, number]>;
        warningMessage?: string;
      };

      const journey = planChargingStopsAlongRoute({
        originLabel: originQuery,
        destinationLabel: destQuery,
        originLat: oLat,
        originLng: oLng,
        destLat: dLat,
        destLng: dLng,
        roadDistanceKm: routeData.distanceKm,
        drivingMinutes: routeData.durationMinutes,
        geometry: routeData.geometry,
        routingMode: routeData.routingMode,
        routingProvider: routeData.routingProvider,
        warningMessage: routeData.warningMessage,
        vehicle: selectedVehicle,
        startSocPercent: startSoc,
        desiredArrivalSocPercent: arrivalSoc,
        minReservePercent: minReserve,
        stations,
        manualStopIds: overrideManualStops !== undefined ? overrideManualStops : manualStopIds.length > 0 ? manualStopIds : undefined,
      });

      setPlanned(journey);
    } catch {
      setToast({
        id: String(Date.now()),
        tone: 'error',
        text: 'Unable to calculate route right now. Verify coordinates and try again.',
      });
    } finally {
      setCalculating(false);
    }
  };

  useEffect(() => {
    if (stations.length > 0 && selectedVehicle && !planned) {
      calculateRoute();
    }
  }, [stations.length]);

  const handleApplyPreset = (presetId: string) => {
    const preset = CORRIDOR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setOriginQuery(preset.originLabel);
    setOriginCoords({ lat: preset.originLat, lng: preset.originLng });
    setDestQuery(preset.destLabel);
    setDestCoords({ lat: preset.destLat, lng: preset.destLng });
    setManualStopIds([]);
  };

  const handleAddStop = () => {
    if (!addStopId || !planned) return;
    const baseIds = manualStopIds.length > 0 ? manualStopIds : planned.stops.map((s) => s.station.id);
    if (baseIds.includes(addStopId)) return;
    const updated = [...baseIds, addStopId];
    setManualStopIds(updated);
    calculateRoute(updated);
  };

  const handleRemoveStop = (stationId: string) => {
    if (!planned) return;
    const baseIds = manualStopIds.length > 0 ? manualStopIds : planned.stops.map((s) => s.station.id);
    const updated = baseIds.filter((id) => id !== stationId);
    setManualStopIds(updated);
    calculateRoute(updated);
  };

  const handleSaveJourney = async () => {
    if (!firebaseUser || !planned) {
      setToast({ id: String(Date.now()), tone: 'info', text: 'Sign in with a verified account to save routes.' });
      return;
    }
    try {
      await saveJourney(firebaseUser.uid, {
        name: `${planned.originLabel.split(',')[0]} to ${planned.destinationLabel.split(',')[0]}`,
        originLabel: planned.originLabel,
        destinationLabel: planned.destinationLabel,
        originLat: planned.originLat,
        originLng: planned.originLng,
        destLat: planned.destLat,
        destLng: planned.destLng,
      });
      setToast({ id: String(Date.now()), tone: 'success', text: 'Journey saved to your driver account.' });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Email verification required to save journeys.' });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4] sm:text-3xl">
            EV Journey &amp; Route Planner
          </h1>
          <p className="mt-1 text-sm text-[#9BA6A4]">
            Plans charging stops along real road routes using vehicle consumption, connector compatibility, and battery reserve limits.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {CORRIDOR_PRESETS.map((p) => (
            <Button key={p.id} variant="secondary" size="sm" onClick={() => handleApplyPreset(p.id)}>
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Route Configuration Sidebar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            calculateRoute();
          }}
          className="lg:col-span-4 rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4 h-fit"
        >
          <Input
            label="Starting Point"
            value={originQuery}
            onChange={(e) => setOriginQuery(e.target.value)}
            required
          />
          <Input
            label="Destination"
            value={destQuery}
            onChange={(e) => setDestQuery(e.target.value)}
            required
          />

          <Select
            label="Electric Vehicle"
            value={selectedVehicle?.id || ''}
            onChange={(e) => setVehicleId(e.target.value)}
          >
            {allVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.manufacturer} {v.model} ({v.batteryCapacityKwh} kWh · {v.connectors.join('/')})
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="Start %"
              type="number"
              min={10}
              max={100}
              value={startSoc}
              onChange={(e) => setStartSoc(Number(e.target.value))}
            />
            <Input
              label="Arrive %"
              type="number"
              min={5}
              max={90}
              value={arrivalSoc}
              onChange={(e) => setArrivalSoc(Number(e.target.value))}
            />
            <Input
              label="Reserve %"
              type="number"
              min={5}
              max={40}
              value={minReserve}
              onChange={(e) => setMinReserve(Number(e.target.value))}
            />
          </div>

          <Button type="submit" className="w-full" disabled={calculating}>
            <Compass className="h-4 w-4" />
            {calculating ? 'Calculating Road Route...' : 'Calculate Journey'}
          </Button>

          {planned && (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={handleSaveJourney}
            >
              <BookmarkPlus className="h-4 w-4" /> Save Route
            </Button>
          )}
        </form>

        {/* Map & Calculated Journey Summary */}
        <div className="lg:col-span-8 space-y-5">
          {planned?.warningMessage && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-700/60 bg-amber-950/30 p-4 text-xs text-amber-200">
              <TriangleAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <span>{planned.warningMessage}</span>
            </div>
          )}

          <ChargingMap
            stations={stations}
            centerLat={originCoords.lat}
            centerLng={originCoords.lng}
            zoom={7}
            routeGeometry={planned?.geometry}
            heightClass="h-[380px]"
          />

          {planned && (
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#293238] pb-3">
                <h2 className="text-base font-semibold text-[#F5F7F4]">Journey Breakdown</h2>
                <span className="text-xs text-[#9BA6A4]">
                  Provider: {planned.routingProvider} (
                  {planned.routingMode === 'road_api' ? 'Road Geometry' : 'Fallback Estimate'})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-[#9BA6A4]">Total Distance</p>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#F5F7F4]">
                    {formatDistance(planned.totalDistanceKm, distanceUnit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#9BA6A4]">Driving Time</p>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#F5F7F4]">
                    {Math.floor(planned.drivingMinutes / 60)}h {planned.drivingMinutes % 60}m
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#9BA6A4]">Energy Required</p>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[#F5F7F4]">
                    {planned.totalEnergyKwh} kWh
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#9BA6A4]">Est. Arrival SoC</p>
                  <p
                    className={`mt-1 font-mono-num text-lg font-semibold ${
                      planned.finalArrivalSoc >= arrivalSoc ? 'text-[#B6F36B]' : 'text-red-400'
                    }`}
                  >
                    {planned.finalArrivalSoc}%
                  </p>
                </div>
              </div>

              {/* Suggested & Modified Charging Stops */}
              <div className="space-y-3 border-t border-[#293238] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#F5F7F4]">
                    Charging Stops ({planned.stops.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Add charging stop"
                      value={addStopId}
                      onChange={(e) => setAddStopId(e.target.value)}
                      className="rounded-lg border border-[#293238] bg-[#0B0F12] px-3 py-1.5 text-xs text-[#F5F7F4]"
                    >
                      <option value="">Select station to add...</option>
                      {stations
                        .filter((s) => s.status !== 'out_of_service')
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.city})
                          </option>
                        ))}
                    </select>
                    <Button variant="secondary" size="sm" onClick={handleAddStop}>
                      <Plus className="h-3.5 w-3.5" /> Add Stop
                    </Button>
                  </div>
                </div>

                {planned.stops.length === 0 ? (
                  <p className="text-xs text-[#9BA6A4]">
                    No charging stop required for your target arrival SoC ({planned.arrivalSocWithoutCharging}% without charging).
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {planned.stops.map((stop, idx) => (
                      <div
                        key={stop.station.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#293238] bg-[#171E23] p-3.5 text-xs"
                      >
                        <div>
                          <Link
                            to={`/stations/${stop.station.id}`}
                            className="text-sm font-semibold text-[#F5F7F4] hover:text-[#B6F36B]"
                          >
                            Stop {idx + 1}: {stop.station.name}
                          </Link>
                          <p className="mt-1 text-[#9BA6A4]">
                            At {stop.distanceFromOriginKm} km · Arrive {stop.arrivalSocPercent}% -&gt; Depart{' '}
                            {stop.departureSocPercent}% · Add {stop.energyToAddKwh} kWh ({stop.chargingMinutes} min)
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num text-sm font-semibold text-[#B6F36B]">
                            {formatCurrency(stop.estimatedCost, stop.station.currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveStop(stop.station.id)}
                            aria-label={`Remove ${stop.station.name} stop`}
                            className="text-[#9BA6A4] hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
