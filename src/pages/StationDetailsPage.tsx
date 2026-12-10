import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Clock,
  Navigation,
  Play,
  Pause,
  Square,
  Zap,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { StationVisual } from '../components/stations/StationVisual';
import {
  Button,
  DataSourceText,
  ErrorBanner,
  Input,
  Select,
  SkeletonRows,
  StationStatusText,
  ToastBanner,
  type ToastMessage,
} from '../components/ui/DesignSystem';
import { useAuth } from '../context/AuthContext';
import {
  calculateChargingEstimate,
  formatCurrency,
  isVehicleCompatibleWithStation,
} from '../lib/evCalculations';
import {
  createReservation,
  fetchSavedStations,
  fetchStationById,
  fetchStationHardware,
  fetchUserVehicles,
  getFreshAuthToken,
  recordSimulatedSessionCompletion,
  submitStationReport,
  toggleSavedStation,
} from '../services/firestoreService';
import { useAppStore } from '../store/useAppStore';
import type { ConnectorStandard, ReportCategory } from '../types/volterra';

export const StationDetailsPage: React.FC = () => {
  const { stationId = '' } = useParams();
  const { firebaseUser } = useAuth();
  const queryClient = useQueryClient();
  const { guestVehicle, selectedVehicleId, activeSimSession, setActiveSimSession } = useAppStore();

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [startSoc, setStartSoc] = useState(20);
  const [targetSoc, setTargetSoc] = useState(80);
  const [selectedConnectorId, setSelectedConnectorId] = useState('');
  const [reserveStart, setReserveStart] = useState(() => {
    const d = new Date(Date.now() + 30 * 60_000);
    return d.toISOString().slice(0, 16);
  });
  const [reserveDurationMin, setReserveDurationMin] = useState(45);
  const [reserving, setReserving] = useState(false);

  const [reportCategory, setReportCategory] = useState<ReportCategory>('broken_connector');
  const [reportDescription, setReportDescription] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [paymentDemoReceipt, setPaymentDemoReceipt] = useState<string | null>(null);

  const { data: station, isLoading, error } = useQuery({
    queryKey: ['station', stationId],
    queryFn: () => fetchStationById(stationId),
    enabled: Boolean(stationId),
  });

  const { data: hardware } = useQuery({
    queryKey: ['station-hardware', stationId],
    queryFn: () => fetchStationHardware(stationId),
    enabled: Boolean(stationId),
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

  const activeVehicle = useMemo(() => {
    if (vehicles.length > 0) {
      return vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    }
    return guestVehicle;
  }, [vehicles, selectedVehicleId, guestVehicle]);

  const savedEntry = useMemo(
    () => savedStations.find((s) => s.stationId === stationId),
    [savedStations, stationId]
  );

  useEffect(() => {
    if (hardware?.connectors?.length && !selectedConnectorId) {
      setSelectedConnectorId(hardware.connectors[0].id);
    }
  }, [hardware, selectedConnectorId]);

  const selectedConnector = useMemo(
    () => hardware?.connectors.find((c) => c.id === selectedConnectorId) || hardware?.connectors[0],
    [hardware, selectedConnectorId]
  );

  const estimate = useMemo(() => {
    if (!station) return null;
    const batteryCapacity = activeVehicle?.batteryCapacityKwh ?? 60;
    const vehicleMax =
      selectedConnector?.powerType === 'AC'
        ? activeVehicle?.maxAcKw ?? 11
        : activeVehicle?.maxDcKw ?? 150;
    const chargerPower = selectedConnector?.maxPowerKw ?? station.maxPowerKw;

    return calculateChargingEstimate({
      batteryCapacityKwh: batteryCapacity,
      currentSocPercent: startSoc,
      targetSocPercent: targetSoc,
      chargerPowerKw: chargerPower,
      vehicleMaxPowerKw: vehicleMax,
      pricePerKwh: station.pricePerKwh,
      connectionFee: hardware?.tariffs?.[0]?.connectionFee ?? 0,
      currency: station.currency,
    });
  }, [station, activeVehicle, selectedConnector, startSoc, targetSoc, hardware]);

  // Simulated Charging Session Timer (Explicitly Simulation Mode)
  useEffect(() => {
    if (!activeSimSession || activeSimSession.status !== 'active') return;
    const timer = window.setInterval(() => {
      const current = useAppStore.getState().activeSimSession;
      if (!current || current.status !== 'active') return;
      const stepEnergy = (current.currentPowerKw / 3600) * 60; // Accelerated 1s = 1 simulated minute for testing
      const nextEnergy = current.energyDeliveredKwh + stepEnergy;
      const nextSoc = Math.min(
        current.targetSoc,
        current.startSoc + (nextEnergy / current.batteryCapacityKwh) * 100
      );
      const taperedPower =
        nextSoc >= 80 ? Math.max(11, current.station.maxPowerKw * 0.42) : current.currentPowerKw;
      const nextCost = nextEnergy * current.station.pricePerKwh;

      setActiveSimSession({
        ...current,
        energyDeliveredKwh: Number(nextEnergy.toFixed(2)),
        currentSoc: Number(nextSoc.toFixed(1)),
        currentPowerKw: Number(taperedPower.toFixed(1)),
        estimatedCost: Number(nextCost.toFixed(2)),
        status: nextSoc >= current.targetSoc ? 'finishing' : 'active',
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeSimSession?.status, setActiveSimSession]);

  const handleToggleSave = async () => {
    if (!firebaseUser || !station) {
      setToast({ id: String(Date.now()), tone: 'info', text: 'Sign in to save favorite stations.' });
      return;
    }
    try {
      await toggleSavedStation(firebaseUser.uid, station, savedEntry?.id);
      await queryClient.invalidateQueries({ queryKey: ['saved-stations', firebaseUser.uid] });
      setToast({
        id: String(Date.now()),
        tone: 'success',
        text: savedEntry ? 'Removed from saved stations.' : 'Station saved to favorites.',
      });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Verify your email to save stations.' });
    }
  };

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !station || !selectedConnector) {
      setToast({ id: String(Date.now()), tone: 'info', text: 'Sign in with a verified email to reserve a connector.' });
      return;
    }
    setReserving(true);
    try {
      const start = new Date(reserveStart);
      const end = new Date(start.getTime() + reserveDurationMin * 60_000);
      await createReservation({
        uid: firebaseUser.uid,
        station,
        connectorId: selectedConnector.id,
        connectorStandard: selectedConnector.standard,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      });
      setToast({
        id: String(Date.now()),
        tone: 'success',
        text: `Reservation confirmed for ${selectedConnector.standard} at ${station.name}.`,
      });
    } catch (err) {
      setToast({
        id: String(Date.now()),
        tone: 'error',
        text:
          err instanceof Error && err.message.includes('Seed demonstration')
            ? 'This demonstration station is not yet persisted in Firestore. An admin can seed stations from /admin first.'
            : 'Reservation requires a verified email and Firestore-persisted station.',
      });
    } finally {
      setReserving(false);
    }
  };

  const handleStartSimulation = () => {
    if (!station) return;
    const connStd: ConnectorStandard = selectedConnector?.standard ?? station.connectorTypes[0] ?? 'CCS2';
    const powerKw = Math.min(
      selectedConnector?.maxPowerKw ?? station.maxPowerKw,
      activeVehicle?.maxDcKw ?? station.maxPowerKw
    );
    setActiveSimSession({
      id: `sim_${Date.now()}`,
      station,
      connectorId: selectedConnector?.id ?? `conn-${station.id}-1`,
      connectorStandard: connStd,
      status: 'active',
      startedAtIso: new Date().toISOString(),
      startSoc,
      currentSoc: startSoc,
      targetSoc,
      batteryCapacityKwh: activeVehicle?.batteryCapacityKwh ?? 60,
      energyDeliveredKwh: 0,
      currentPowerKw: powerKw,
      estimatedCost: 0,
      currency: station.currency,
      isSimulation: true,
    });
  };

  const handleCompleteSimulation = async (provider: 'mpesa' | 'stripe' | 'demo') => {
    if (!activeSimSession) return;
    if (!firebaseUser) {
      setActiveSimSession(null);
      setToast({
        id: String(Date.now()),
        tone: 'info',
        text: 'Simulation stopped (sign in to save simulated session history and test payment adapters).',
      });
      return;
    }

    try {
      const token = await getFreshAuthToken();
      if (token) {
        const res = await fetch('/api/payments/intent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            provider,
            energyKwh: Math.max(0.5, activeSimSession.energyDeliveredKwh),
            pricePerKwh: activeSimSession.station.pricePerKwh,
            connectionFee: 0,
            currency: activeSimSession.currency,
            idempotencyKey: activeSimSession.id,
          }),
        });
        const intent = (await res.json()) as { message?: string; paymentId?: string };
        if (intent.message) setPaymentDemoReceipt(`${intent.paymentId}: ${intent.message}`);
      }

      await recordSimulatedSessionCompletion({
        uid: firebaseUser.uid,
        station: activeSimSession.station,
        connectorId: activeSimSession.connectorId,
        connectorStandard: activeSimSession.connectorStandard,
        energyDeliveredKwh: activeSimSession.energyDeliveredKwh,
        currentPowerKw: activeSimSession.currentPowerKw,
        estimatedCost: activeSimSession.estimatedCost,
        startSoc: activeSimSession.startSoc,
        targetSoc: activeSimSession.targetSoc,
        currentSoc: activeSimSession.currentSoc,
      });

      setActiveSimSession(null);
      setToast({
        id: String(Date.now()),
        tone: 'success',
        text: 'Simulated session saved to your Charging History.',
      });
    } catch {
      setActiveSimSession(null);
      setToast({
        id: String(Date.now()),
        tone: 'error',
        text: 'Verify your email address to store simulated session logs in Firestore.',
      });
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !station) {
      setToast({ id: String(Date.now()), tone: 'info', text: 'Sign in to submit a station report.' });
      return;
    }
    if (reportDescription.trim().length < 5) {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Please describe the issue (at least 5 characters).' });
      return;
    }
    setSubmittingReport(true);
    try {
      await submitStationReport({
        uid: firebaseUser.uid,
        station,
        category: reportCategory,
        description: reportDescription,
      });
      setReportDescription('');
      setToast({ id: String(Date.now()), tone: 'success', text: 'Station report submitted for operator review.' });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Email verification required to submit reports.' });
    } finally {
      setSubmittingReport(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (error || !station) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
        <ErrorBanner message="Charging station could not be found or loaded." />
        <Link to="/discover">
          <Button variant="secondary">Back to Station Discovery</Button>
        </Link>
      </div>
    );
  }

  const isCompatible = isVehicleCompatibleWithStation(activeVehicle, station);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/discover" className="inline-flex items-center gap-1.5 text-sm text-[#9BA6A4] hover:text-[#F5F7F4]">
          <ArrowLeft className="h-4 w-4" /> Back to Discovery
        </Link>

        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={handleToggleSave}>
            <Bookmark className={`h-4 w-4 ${savedEntry ? 'fill-[#B6F36B] text-[#B6F36B]' : ''}`} />
            {savedEntry ? 'Saved' : 'Save Station'}
          </Button>
          <Link to={`/planner?destStation=${station.id}`}>
            <Button size="sm">
              <Navigation className="h-4 w-4" /> Plan Route Here
            </Button>
          </Link>
        </div>
      </div>

      {/* Station Header */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <StationStatusText status={station.status} />
            <span className="text-[#293238]">·</span>
            <DataSourceText dataSource={station.dataSource} freshness={station.availabilityFreshness} />
            <span className="text-[#293238]">·</span>
            <span className="text-[#9BA6A4]">{station.operatorName}</span>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#F5F7F4] sm:text-3xl">
            {station.name}
          </h1>
          <p className="text-sm text-[#9BA6A4]">
            {station.address}, {station.city}, {station.country} ·{' '}
            <span className="font-mono-num">
              {station.latitude.toFixed(4)}, {station.longitude.toFixed(4)}
            </span>
          </p>

          <StationVisual station={station} />

          {/* Live / Demo Provenance Notice */}
          <div className="rounded-xl border border-[#293238] bg-[#101418] p-4 text-xs text-[#9BA6A4] leading-relaxed">
            <strong className="text-[#F5F7F4]">Availability Provenance:</strong>{' '}
            {station.dataSource === 'live'
              ? `Live verified telemetry from ${station.operatorName}.`
              : station.dataSource === 'verified_imported'
              ? `Verified static station record last confirmed ${station.lastVerifiedAt || 'recently'}. Live occupancy is not guaranteed.`
              : 'This station belongs to the VOLTERRA development demonstration dataset. Connector occupancy and simulated sessions do not reflect physical hardware.'}
          </div>

          {/* Connectors & EVSEs */}
          <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F5F7F4]">Connectors &amp; Hardware</h2>
              {activeVehicle && (
                <span className={`text-xs font-medium ${isCompatible ? 'text-[#B6F36B]' : 'text-amber-400'}`}>
                  {isCompatible
                    ? `Compatible with ${activeVehicle.manufacturer} ${activeVehicle.model}`
                    : `No matching connector for ${activeVehicle.connectors.join(', ')}`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(hardware?.connectors ?? []).map((conn) => (
                <button
                  key={conn.id}
                  type="button"
                  onClick={() => setSelectedConnectorId(conn.id)}
                  className={`text-left rounded-lg border p-3.5 transition-colors ${
                    selectedConnector?.id === conn.id
                      ? 'border-[#B6F36B] bg-[#171E23]'
                      : 'border-[#293238] bg-[#0B0F12] hover:border-[#39464E]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#F5F7F4]">
                      {conn.standard} ({conn.powerType})
                    </span>
                    <span className="font-mono-num text-xs text-[#B6F36B]">{conn.maxPowerKw} kW</span>
                  </div>
                  <p className="mt-1 text-xs text-[#9BA6A4] capitalize">
                    Status: {conn.status.replace('_', ' ')}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Amenities, Hours, Accessibility, Payments */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-xl border border-[#293238] bg-[#101418] p-5 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-[#9BA6A4]">Operating Hours</h3>
              <p className="mt-1 text-[#F5F7F4] flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#B6F36B]" />
                {station.operatingHours || (station.is24Hours ? 'Open 24 hours' : 'Standard hours')}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#9BA6A4]">Payment Methods</h3>
              <p className="mt-1 text-[#F5F7F4]">{station.paymentMethods.join(' · ')}</p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#9BA6A4]">Amenities</h3>
              <p className="mt-1 text-[#F5F7F4]">
                {(station.amenities ?? []).length > 0 ? station.amenities!.join(' · ') : 'Not listed'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#9BA6A4]">Accessibility</h3>
              <p className="mt-1 text-[#F5F7F4]">
                {(station.accessibilityFeatures ?? []).length > 0
                  ? station.accessibilityFeatures!.join(' · ')
                  : 'Standard bay access'}
              </p>
            </div>
          </div>
        </div>

        {/* Right Action Column: Cost Calculator, Reservation & Simulation Session */}
        <div className="lg:col-span-5 space-y-6">
          {/* Station Pricing & Instant Cost Calculator */}
          <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#293238] pb-4">
              <div>
                <p className="text-xs text-[#9BA6A4]">Energy Tariff</p>
                <p className="mt-0.5 font-mono-num text-2xl font-bold text-[#F5F7F4]">
                  {formatCurrency(station.pricePerKwh, station.currency)}
                  <span className="text-xs font-normal text-[#9BA6A4]"> / kWh</span>
                </p>
              </div>
              <div className="text-right text-xs text-[#9BA6A4]">
                <p>Idle fee: {formatCurrency(station.idleFeePerMin ?? 0, station.currency)}/min</p>
                <p>Max output: {station.maxPowerKw} kW</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Current SoC (%)"
                type="number"
                min={0}
                max={99}
                value={startSoc}
                onChange={(e) => setStartSoc(Number(e.target.value))}
              />
              <Input
                label="Target SoC (%)"
                type="number"
                min={startSoc + 1}
                max={100}
                value={targetSoc}
                onChange={(e) => setTargetSoc(Number(e.target.value))}
              />
            </div>

            {estimate && (
              <div className="rounded-lg border border-[#293238] bg-[#171E23] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9BA6A4]">Required Energy</span>
                  <span className="font-mono-num text-[#F5F7F4]">{estimate.requiredEnergyKwh} kWh</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9BA6A4]">Estimated Duration</span>
                  <span className="font-mono-num text-[#F5F7F4]">{estimate.estimatedMinutes} min</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9BA6A4]">Estimated Cost</span>
                  <span className="font-mono-num text-sm font-semibold text-[#B6F36B]">
                    {formatCurrency(estimate.totalEstimatedCost, estimate.currency)}
                  </span>
                </div>
                <p className="pt-2 border-t border-[#293238] text-[11px] text-[#9BA6A4]">
                  {estimate.approximationNote}
                </p>
              </div>
            )}
          </div>

          {/* Connector Reservation Card */}
          <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#B6F36B]" />
              <h2 className="text-base font-semibold text-[#F5F7F4]">Advance Reservation</h2>
            </div>

            {station.supportsReservations ? (
              <form onSubmit={handleReserve} className="space-y-3">
                <Input
                  label="Arrival Date & Time"
                  type="datetime-local"
                  value={reserveStart}
                  onChange={(e) => setReserveStart(e.target.value)}
                />
                <Select
                  label="Hold Duration"
                  value={reserveDurationMin}
                  onChange={(e) => setReserveDurationMin(Number(e.target.value))}
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </Select>
                <Button type="submit" className="w-full" disabled={reserving}>
                  {reserving
                    ? 'Confirming Reservation...'
                    : `Reserve ${selectedConnector?.standard || 'Connector'}`}
                </Button>
              </form>
            ) : (
              <p className="text-xs text-[#9BA6A4] leading-relaxed">
                This station operates on first-come, first-served availability and does not support
                advance reservations.
              </p>
            )}
          </div>

          {/* Development Simulation Charging Session */}
          <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-400" />
                <h2 className="text-base font-semibold text-[#F5F7F4]">
                  Charging Session Simulator
                </h2>
              </div>
              <span className="text-[11px] font-medium text-amber-300">Simulation Mode</span>
            </div>

            {activeSimSession && activeSimSession.station.id === station.id ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#293238] bg-[#171E23] p-3.5 text-xs">
                  <div>
                    <span className="text-[#9BA6A4]">State</span>
                    <p className="font-semibold text-[#B6F36B] capitalize">{activeSimSession.status}</p>
                  </div>
                  <div>
                    <span className="text-[#9BA6A4]">Battery SoC</span>
                    <p className="font-mono-num font-semibold text-[#F5F7F4]">
                      {activeSimSession.currentSoc}% / {activeSimSession.targetSoc}%
                    </p>
                  </div>
                  <div>
                    <span className="text-[#9BA6A4]">Delivered</span>
                    <p className="font-mono-num text-[#F5F7F4]">
                      {activeSimSession.energyDeliveredKwh} kWh
                    </p>
                  </div>
                  <div>
                    <span className="text-[#9BA6A4]">Simulated Cost</span>
                    <p className="font-mono-num text-[#B6F36B]">
                      {formatCurrency(activeSimSession.estimatedCost, activeSimSession.currency)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {activeSimSession.status === 'active' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setActiveSimSession({ ...activeSimSession, status: 'paused' })
                      }
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setActiveSimSession({ ...activeSimSession, status: 'active' })
                      }
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Button>
                  )}
                  <Button size="sm" onClick={() => handleCompleteSimulation('mpesa')}>
                    <Square className="h-3.5 w-3.5" /> Stop &amp; Test M-Pesa Demo
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCompleteSimulation('stripe')}
                  >
                    Test Card Demo
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#9BA6A4] leading-relaxed">
                  Test the full charging lifecycle, battery taper, and payment adapter flow using a
                  clearly labeled development simulation. Does not energize physical hardware or
                  charge real money.
                </p>
                <Button variant="secondary" className="w-full" onClick={handleStartSimulation}>
                  <Play className="h-4 w-4" /> Start Simulated Session
                </Button>
              </div>
            )}

            {paymentDemoReceipt && (
              <div className="rounded-lg border border-[#83CB52]/40 bg-[#171E23] p-3 text-xs text-[#F5F7F4] flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#B6F36B] shrink-0 mt-0.5" />
                <span>{paymentDemoReceipt}</span>
              </div>
            )}
          </div>

          {/* Station Issue Report Form */}
          <form
            onSubmit={handleReportSubmit}
            className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#9BA6A4]" />
              <h2 className="text-sm font-semibold text-[#F5F7F4]">Report Station Issue</h2>
            </div>
            <Select
              label="Issue Category"
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
            >
              <option value="broken_connector">Broken / damaged connector</option>
              <option value="incorrect_pricing">Incorrect tariff / pricing</option>
              <option value="incorrect_info">Incorrect location or hours</option>
              <option value="access_issue">Gate / security access issue</option>
              <option value="missing_amenity">Missing amenity</option>
            </Select>
            <textarea
              value={reportDescription}
              onChange={(e) => setReportDescription(e.target.value)}
              rows={3}
              placeholder="Describe what you observed at this location..."
              className="w-full rounded-lg border border-[#293238] bg-[#0B0F12] p-3 text-sm text-[#F5F7F4] placeholder-[#5e6a69] focus:border-[#B6F36B] outline-none"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={submittingReport}>
              {submittingReport ? 'Submitting...' : 'Submit Report'}
            </Button>
          </form>
        </div>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
