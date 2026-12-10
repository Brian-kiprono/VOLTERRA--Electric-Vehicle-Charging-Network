import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Trash2 } from 'lucide-react';
import { VEHICLE_REFERENCE_PRESETS } from '../../data/demoDataset';
import { useAuth } from '../../context/AuthContext';
import { fetchUserVehicles, removeVehicle, saveVehicle } from '../../services/firestoreService';
import { useAppStore } from '../../store/useAppStore';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  SkeletonRows,
  ToastBanner,
  type ToastMessage,
} from '../../components/ui/DesignSystem';
import type { ConnectorStandard, Vehicle } from '../../types/volterra';

const ALL_CONNECTORS: ConnectorStandard[] = [
  'CCS2',
  'Type 2',
  'GB/T',
  'CHAdeMO',
  'NACS',
  'CCS1',
  'Type 1',
];

export const VehiclesPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const queryClient = useQueryClient();
  const { selectedVehicleId, setSelectedVehicleId } = useAppStore();

  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ['vehicles', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserVehicles(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [modelYear, setModelYear] = useState(2024);
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState(60);
  const [batteryChemistry, setBatteryChemistry] = useState('LFP');
  const [connectors, setConnectors] = useState<ConnectorStandard[]>(['CCS2', 'Type 2']);
  const [maxAcKw, setMaxAcKw] = useState(11);
  const [maxDcKw, setMaxDcKw] = useState(120);
  const [consumptionKwhPer100km, setConsumptionKwhPer100km] = useState(16.5);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const applyPreset = (idx: number) => {
    const p = VEHICLE_REFERENCE_PRESETS[idx];
    if (!p) return;
    setNickname(p.nickname.replace(' (Ref)', ''));
    setManufacturer(p.manufacturer);
    setModel(p.model);
    setModelYear(p.modelYear);
    setBatteryCapacityKwh(p.batteryCapacityKwh);
    setBatteryChemistry(p.batteryChemistry || '');
    setConnectors(p.connectors);
    setMaxAcKw(p.maxAcKw);
    setMaxDcKw(p.maxDcKw);
    setConsumptionKwhPer100km(p.consumptionKwhPer100km);
  };

  const toggleConnector = (std: ConnectorStandard) => {
    setConnectors((prev) =>
      prev.includes(std) ? (prev.length > 1 ? prev.filter((c) => c !== std) : prev) : [...prev, std]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setToast({ id: String(Date.now()), tone: 'info', text: 'Sign in to register and persist electric vehicles.' });
      return;
    }
    setSaving(true);
    try {
      const saved = await saveVehicle(
        firebaseUser.uid,
        {
          nickname: nickname.trim() || `${manufacturer} ${model}`,
          manufacturer: manufacturer.trim(),
          model: model.trim(),
          modelYear,
          batteryCapacityKwh,
          batteryChemistry: batteryChemistry.trim() || undefined,
          connectors,
          maxAcKw,
          maxDcKw,
          consumptionKwhPer100km,
        },
        editingId || undefined
      );
      await queryClient.invalidateQueries({ queryKey: ['vehicles', firebaseUser.uid] });
      setSelectedVehicleId(saved.id);
      setEditingId(null);
      setNickname('');
      setManufacturer('');
      setModel('');
      setToast({ id: String(Date.now()), tone: 'success', text: 'Vehicle saved to your garage.' });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Verified email required to save vehicles.' });
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (v: Vehicle) => {
    setEditingId(v.id);
    setNickname(v.nickname);
    setManufacturer(v.manufacturer);
    setModel(v.model);
    setModelYear(v.modelYear);
    setBatteryCapacityKwh(v.batteryCapacityKwh);
    setBatteryChemistry(v.batteryChemistry || '');
    setConnectors(v.connectors);
    setMaxAcKw(v.maxAcKw);
    setMaxDcKw(v.maxDcKw);
    setConsumptionKwhPer100km(v.consumptionKwhPer100km);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !firebaseUser) return;
    try {
      await removeVehicle(deleteTarget.id);
      await queryClient.invalidateQueries({ queryKey: ['vehicles', firebaseUser.uid] });
      setToast({ id: String(Date.now()), tone: 'success', text: 'Vehicle removed.' });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Failed to remove vehicle.' });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">My Electric Vehicles</h1>
        <p className="mt-1 text-sm text-[#9BA6A4]">
          Register your EV specifications so station discovery, compatibility checks, and route planning reflect your real charging limits.
        </p>
      </div>

      {/* Add / Edit Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#F5F7F4]">
            {editingId ? 'Edit Vehicle' : 'Add Vehicle'}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {VEHICLE_REFERENCE_PRESETS.slice(0, 4).map((p, idx) => (
              <button
                key={p.model}
                type="button"
                onClick={() => applyPreset(idx)}
                className="rounded-md border border-[#293238] bg-[#171E23] px-2.5 py-1 text-xs text-[#9BA6A4] hover:border-[#B6F36B] hover:text-[#F5F7F4]"
              >
                {p.manufacturer} {p.model.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Vehicle Nickname"
            placeholder="e.g. Nairobi Commuter"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            required
          />
          <Input
            label="Manufacturer"
            placeholder="e.g. BYD"
            value={manufacturer}
            onChange={(e) => setManufacturer(e.target.value)}
            required
          />
          <Input
            label="Model"
            placeholder="e.g. Atto 3"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Input
            label="Year"
            type="number"
            min={2010}
            max={2030}
            value={modelYear}
            onChange={(e) => setModelYear(Number(e.target.value))}
          />
          <Input
            label="Battery (kWh)"
            type="number"
            step="0.1"
            min={5}
            max={250}
            value={batteryCapacityKwh}
            onChange={(e) => setBatteryCapacityKwh(Number(e.target.value))}
          />
          <Input
            label="Max AC (kW)"
            type="number"
            step="0.1"
            min={1}
            max={50}
            value={maxAcKw}
            onChange={(e) => setMaxAcKw(Number(e.target.value))}
          />
          <Input
            label="Max DC (kW)"
            type="number"
            min={0}
            max={500}
            value={maxDcKw}
            onChange={(e) => setMaxDcKw(Number(e.target.value))}
          />
          <Input
            label="kWh / 100 km"
            type="number"
            step="0.1"
            min={8}
            max={50}
            value={consumptionKwhPer100km}
            onChange={(e) => setConsumptionKwhPer100km(Number(e.target.value))}
          />
        </div>

        <div>
          <span className="text-xs font-medium text-[#9BA6A4]">Supported Connectors</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {ALL_CONNECTORS.map((std) => {
              const selected = connectors.includes(std);
              return (
                <button
                  key={std}
                  type="button"
                  onClick={() => toggleConnector(std)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-[#B6F36B] bg-[#171E23] text-[#B6F36B]'
                      : 'border-[#293238] bg-[#0B0F12] text-[#9BA6A4]'
                  }`}
                >
                  {std}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={saving}>
            <Plus className="h-4 w-4" />
            {saving ? 'Saving...' : editingId ? 'Update Vehicle' : 'Register Vehicle'}
          </Button>
          {editingId && (
            <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
              Cancel Edit
            </Button>
          )}
        </div>
      </form>

      {/* Registered Vehicles List */}
      {isLoading ? (
        <SkeletonRows rows={3} />
      ) : vehicles.length === 0 ? (
        <EmptyState
          title="No vehicles registered yet"
          description={
            firebaseUser
              ? 'Use the form above or click a reference preset to register your first EV.'
              : 'Sign in to persist your vehicles across sessions. Guest mode uses a reference BYD Atto 3 profile.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {vehicles.map((v) => {
            const isPrimary = selectedVehicleId === v.id;
            return (
              <div
                key={v.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  isPrimary ? 'border-[#B6F36B] bg-[#171E23]' : 'border-[#293238] bg-[#101418]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#F5F7F4]">{v.nickname}</h3>
                    <p className="text-xs text-[#9BA6A4]">
                      {v.modelYear} {v.manufacturer} {v.model}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleId(v.id)}
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      isPrimary ? 'text-[#B6F36B]' : 'text-[#9BA6A4] hover:text-[#F5F7F4]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {isPrimary ? 'Active EV' : 'Set Active'}
                  </button>
                </div>

                <p className="text-xs text-[#9BA6A4] font-mono-num">
                  {v.batteryCapacityKwh} kWh · AC {v.maxAcKw} kW · DC {v.maxDcKw} kW ·{' '}
                  {v.consumptionKwhPer100km} kWh/100km
                </p>
                <p className="text-xs text-[#F5F7F4]">Connectors: {v.connectors.join(', ')}</p>

                <div className="flex items-center gap-3 border-t border-[#293238] pt-3">
                  <Button variant="secondary" size="sm" onClick={() => startEdit(v)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(v)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-400" /> Remove
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove vehicle"
        description={`Remove ${deleteTarget?.nickname} from your registered vehicles?`}
        confirmLabel="Remove"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
