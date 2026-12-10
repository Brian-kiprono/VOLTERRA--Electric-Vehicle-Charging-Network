import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { VEHICLE_REFERENCE_PRESETS } from '../data/demoDataset';
import { calculateChargingEstimate, formatCurrency } from '../lib/evCalculations';
import { fetchApprovedStations, fetchUserVehicles } from '../services/firestoreService';
import { useAuth } from '../context/AuthContext';
import { useAppStore } from '../store/useAppStore';
import { Input, Select } from '../components/ui/DesignSystem';
import type { CurrencyCode } from '../types/volterra';

export const CalculatorPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { showDemoStations } = useAppStore();

  const { data: stations = [] } = useQuery({
    queryKey: ['stations', showDemoStations],
    queryFn: () => fetchApprovedStations(showDemoStations),
  });

  const { data: userVehicles = [] } = useQuery({
    queryKey: ['vehicles', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserVehicles(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const vehicleChoices = useMemo(() => {
    if (userVehicles.length > 0) return userVehicles;
    return VEHICLE_REFERENCE_PRESETS.map((v, i) => ({
      ...v,
      id: `ref-${i}`,
      ownerId: 'ref',
      createdAt: '',
      updatedAt: '',
    }));
  }, [userVehicles]);

  const [selectedVehicleIdx, setSelectedVehicleIdx] = useState(0);
  const [selectedStationId, setSelectedStationId] = useState('custom');
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState(60.48);
  const [vehicleMaxPowerKw, setVehicleMaxPowerKw] = useState(88);
  const [chargerPowerKw, setChargerPowerKw] = useState(120);
  const [currentSoc, setCurrentSoc] = useState(20);
  const [targetSoc, setTargetSoc] = useState(80);
  const [pricePerKwh, setPricePerKwh] = useState(52);
  const [connectionFee, setConnectionFee] = useState(50);
  const [idleFeePerMin, setIdleFeePerMin] = useState(15);
  const [idleMinutes, setIdleMinutes] = useState(0);
  const [currency, setCurrency] = useState<CurrencyCode>('KES');

  const handleVehicleChange = (idx: number) => {
    setSelectedVehicleIdx(idx);
    const v = vehicleChoices[idx];
    if (v) {
      setBatteryCapacityKwh(v.batteryCapacityKwh);
      setVehicleMaxPowerKw(v.maxDcKw || v.maxAcKw);
    }
  };

  const handleStationChange = (id: string) => {
    setSelectedStationId(id);
    const st = stations.find((s) => s.id === id);
    if (st) {
      setChargerPowerKw(st.maxPowerKw);
      setPricePerKwh(st.pricePerKwh);
      setIdleFeePerMin(st.idleFeePerMin ?? 0);
      setCurrency(st.currency);
    }
  };

  const result = useMemo(
    () =>
      calculateChargingEstimate({
        batteryCapacityKwh,
        currentSocPercent: currentSoc,
        targetSocPercent: targetSoc,
        chargerPowerKw,
        vehicleMaxPowerKw,
        pricePerKwh,
        connectionFee,
        idleFeePerMin,
        estimatedIdleMinutes: idleMinutes,
        currency,
      }),
    [
      batteryCapacityKwh,
      currentSoc,
      targetSoc,
      chargerPowerKw,
      vehicleMaxPowerKw,
      pricePerKwh,
      connectionFee,
      idleFeePerMin,
      idleMinutes,
      currency,
    ]
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F5F7F4] sm:text-3xl">
          Charging Cost &amp; Duration Calculator
        </h1>
        <p className="mt-1 text-sm text-[#9BA6A4]">
          Calculates required energy, taper-adjusted charging duration, and station tariff totals in each station&apos;s native currency.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Vehicle Profile"
              value={selectedVehicleIdx}
              onChange={(e) => handleVehicleChange(Number(e.target.value))}
            >
              {vehicleChoices.map((v, i) => (
                <option key={v.id} value={i}>
                  {v.manufacturer} {v.model} ({v.batteryCapacityKwh} kWh)
                </option>
              ))}
            </Select>

            <Select
              label="Station Preset (Optional)"
              value={selectedStationId}
              onChange={(e) => handleStationChange(e.target.value)}
            >
              <option value="custom">Custom station parameters</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.currency} {s.pricePerKwh}/kWh)
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Input
              label="Battery Capacity (kWh)"
              type="number"
              step="0.1"
              min={5}
              max={250}
              value={batteryCapacityKwh}
              onChange={(e) => setBatteryCapacityKwh(Number(e.target.value))}
            />
            <Input
              label="Current SoC (%)"
              type="number"
              min={0}
              max={99}
              value={currentSoc}
              onChange={(e) => setCurrentSoc(Number(e.target.value))}
            />
            <Input
              label="Target SoC (%)"
              type="number"
              min={currentSoc}
              max={100}
              value={targetSoc}
              onChange={(e) => setTargetSoc(Number(e.target.value))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Input
              label="Charger Power (kW)"
              type="number"
              min={1}
              max={500}
              value={chargerPowerKw}
              onChange={(e) => setChargerPowerKw(Number(e.target.value))}
            />
            <Input
              label="Vehicle Max Input (kW)"
              type="number"
              min={1}
              max={500}
              value={vehicleMaxPowerKw}
              onChange={(e) => setVehicleMaxPowerKw(Number(e.target.value))}
            />
            <Select
              label="Tariff Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              <option value="KES">KES (Kenyan Shilling)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="GBP">GBP (British Pound)</option>
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Input
              label={`Price / kWh (${currency})`}
              type="number"
              step="0.01"
              min={0}
              value={pricePerKwh}
              onChange={(e) => setPricePerKwh(Number(e.target.value))}
            />
            <Input
              label={`Fixed Fee (${currency})`}
              type="number"
              step="0.01"
              min={0}
              value={connectionFee}
              onChange={(e) => setConnectionFee(Number(e.target.value))}
            />
            <Input
              label="Idle Minutes"
              type="number"
              min={0}
              max={180}
              value={idleMinutes}
              onChange={(e) => setIdleMinutes(Number(e.target.value))}
            />
          </div>
        </div>

        {/* Calculation Output Panel */}
        <div className="lg:col-span-5 rounded-xl border border-[#293238] bg-[#171E23] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B6F36B]">
              <Calculator className="h-4 w-4" />
              <span>Estimated Session Breakdown</span>
            </div>

            <div>
              <p className="text-xs text-[#9BA6A4]">Estimated Total Cost</p>
              <p className="mt-1 font-mono-num text-3xl font-bold text-[#F5F7F4]">
                {formatCurrency(result.totalEstimatedCost, result.currency)}
              </p>
            </div>

            <dl className="divide-y divide-[#293238] border-t border-[#293238] text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9BA6A4]">Required Battery Energy</dt>
                <dd className="font-mono-num text-[#F5F7F4]">{result.requiredEnergyKwh} kWh</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9BA6A4]">Est. Grid Energy (92% eff.)</dt>
                <dd className="font-mono-num text-[#F5F7F4]">{result.grossEnergyFromGridKwh} kWh</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9BA6A4]">Effective Peak Power</dt>
                <dd className="font-mono-num text-[#F5F7F4]">{result.effectivePeakPowerKw} kW</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9BA6A4]">Estimated Duration</dt>
                <dd className="font-mono-num text-[#B6F36B] font-semibold">
                  {result.estimatedMinutes} minutes
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9BA6A4]">Energy Cost</dt>
                <dd className="font-mono-num text-[#F5F7F4]">
                  {formatCurrency(result.energyCost, result.currency)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#9BA6A4]">Fixed + Idle Fees</dt>
                <dd className="font-mono-num text-[#F5F7F4]">
                  {formatCurrency(result.fixedFees + result.idleFees, result.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-[#293238] bg-[#101418] p-3.5 text-xs text-[#9BA6A4] leading-relaxed">
            {result.approximationNote} No exchange rate conversion service is active, so amounts
            remain in the selected station currency ({currency}).
          </div>
        </div>
      </div>
    </div>
  );
};
