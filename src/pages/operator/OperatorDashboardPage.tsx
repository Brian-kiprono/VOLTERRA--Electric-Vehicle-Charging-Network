import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  Button,
  DataSourceText,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  SkeletonRows,
  StationStatusText,
  ToastBanner,
  type ToastMessage,
} from '../../components/ui/DesignSystem';
import {
  adminUpdateReportStatus,
  createOperatorOrganization,
  createOrUpdateStation,
  fetchChargingNetworks,
  fetchMyOrganizations,
  fetchOperatorReports,
  fetchOperatorStations,
  fetchStationHardware,
  getFreshAuthToken,
  saveOperatorConnector,
  saveOperatorEvse,
  saveOperatorTariff,
} from '../../services/firestoreService';
import { DEMO_NETWORKS, DEMO_STATIONS } from '../../data/demoDataset';
import { formatCurrency } from '../../lib/evCalculations';
import type {
  ChargingNetwork,
  ChargingStation,
  Connector,
  ConnectorStandard,
  CurrencyCode,
  Evse,
  OperatorOrganization,
  PowerType,
  StationReport,
  StationStatus,
  Tariff,
} from '../../types/volterra';

const ALL_CONNECTORS: ConnectorStandard[] = ['CCS2', 'Type 2', 'CHAdeMO', 'CCS1', 'Type 1', 'NACS', 'GB/T'];
const ALL_PAYMENT_METHODS = ['M-Pesa', 'Card', 'VOLTERRA Pass', 'Fleet RFID'];
const ALL_AMENITIES = ['Cafe', 'Restrooms', 'Wi-Fi', '24/7 Security', 'Covered Canopy', 'Shopping'];

export const OperatorDashboardPage: React.FC = () => {
  const { firebaseUser, account, isAdmin, isOperatorOrOwner } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const section = useMemo(() => {
    if (location.pathname.endsWith('/stations')) return 'stations';
    if (location.pathname.endsWith('/new')) return 'new';
    if (location.pathname.endsWith('/tariffs')) return 'tariffs';
    if (location.pathname.endsWith('/reports')) return 'reports';
    if (location.pathname.endsWith('/organization')) return 'organization';
    return 'overview';
  }, [location.pathname]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [networks, setNetworks] = useState<ChargingNetwork[]>(DEMO_NETWORKS);
  const [orgs, setOrgs] = useState<OperatorOrganization[]>([]);
  const [reports, setReports] = useState<StationReport[]>([]);

  // Hardware & tariffs for selected station
  const [selectedStationId, setSelectedStationId] = useState<string>('');
  const [evses, setEvses] = useState<Evse[]>([]);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [hardwareLoading, setHardwareLoading] = useState(false);

  // Station Create/Edit Form
  const [editingStation, setEditingStation] = useState<ChargingStation | null>(null);
  const [stName, setStName] = useState('');
  const [stOperatorName, setStOperatorName] = useState('');
  const [stNetworkId, setStNetworkId] = useState('net-volterra-ke');
  const [stAddress, setStAddress] = useState('');
  const [stCity, setStCity] = useState('Nairobi');
  const [stCountry, setStCountry] = useState('Kenya');
  const [stLat, setStLat] = useState('-1.2647');
  const [stLng, setStLng] = useState('36.8019');
  const [stMaxPower, setStMaxPower] = useState('150');
  const [stTotalConn, setStTotalConn] = useState('4');
  const [stAvailConn, setStAvailConn] = useState('4');
  const [stPrice, setStPrice] = useState('42');
  const [stCurrency, setStCurrency] = useState<CurrencyCode>('KES');
  const [stIdleFee, setStIdleFee] = useState('15');
  const [stStatus, setStStatus] = useState<StationStatus>('available');
  const [stHours, setStHours] = useState('Open 24 hours');
  const [stIs24h, setStIs24h] = useState(true);
  const [stSupportsRes, setStSupportsRes] = useState(true);
  const [stConnectors, setStConnectors] = useState<ConnectorStandard[]>(['CCS2', 'Type 2']);
  const [stPaymentMethods, setStPaymentMethods] = useState<string[]>(['M-Pesa', 'Card']);
  const [stAmenities, setStAmenities] = useState<string[]>(['Restrooms', '24/7 Security']);
  const [savingStation, setSavingStation] = useState(false);

  // Hardware / EVSE / Connector / Tariff forms
  const [evseStandardId, setEvseStandardId] = useState('KE*VLT*E001');
  const [evseVendor, setEvseVendor] = useState('ABB Terra');
  const [evseOcppId, setEvseOcppId] = useState('VLT-NBO-001');
  const [connStandard, setConnStandard] = useState<ConnectorStandard>('CCS2');
  const [connPowerType, setConnPowerType] = useState<PowerType>('DC');
  const [connPowerKw, setConnPowerKw] = useState('150');
  const [tariffName, setTariffName] = useState('Standard DC Fast');
  const [tariffPrice, setTariffPrice] = useState('42');
  const [tariffConnFee, setTariffConnFee] = useState('0');
  const [tariffIdleFee, setTariffIdleFee] = useState('15');
  const [ocppResponse, setOcppResponse] = useState<string | null>(null);

  // Organization form
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState(account?.email || '');
  const [orgCountry, setOrgCountry] = useState('Kenya');
  const [savingOrg, setSavingOrg] = useState(false);

  const showToast = (tone: ToastMessage['tone'], text: string) => {
    setToast({ id: Date.now().toString(), tone, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadOperatorData = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError(null);
    try {
      const [myStations, nets, myOrgs, opReports] = await Promise.all([
        fetchOperatorStations(firebaseUser.uid),
        fetchChargingNetworks(),
        fetchMyOrganizations(firebaseUser.uid),
        isOperatorOrOwner ? fetchOperatorReports().catch(() => []) : Promise.resolve([]),
      ]);
      setStations(myStations);
      setNetworks(nets);
      setOrgs(myOrgs);
      setReports(opReports);
      if (!selectedStationId && myStations.length > 0) {
        setSelectedStationId(myStations[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load operator workspace data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOperatorData();
  }, [firebaseUser?.uid, isOperatorOrOwner]);

  useEffect(() => {
    if (account?.displayName && !stOperatorName) {
      setStOperatorName(account.displayName);
    }
    if (account?.email && !orgEmail) {
      setOrgEmail(account.email);
    }
  }, [account]);

  useEffect(() => {
    if (!selectedStationId) return;
    setHardwareLoading(true);
    fetchStationHardware(selectedStationId)
      .then((hw) => {
        setEvses(hw.evses);
        setConnectors(hw.connectors);
        setTariffs(hw.tariffs);
      })
      .catch(() => {})
      .finally(() => setHardwareLoading(false));
  }, [selectedStationId]);

  const startEditStation = (st: ChargingStation) => {
    setEditingStation(st);
    setStName(st.name);
    setStOperatorName(st.operatorName);
    setStNetworkId(st.networkId);
    setStAddress(st.address);
    setStCity(st.city);
    setStCountry(st.country);
    setStLat(String(st.latitude));
    setStLng(String(st.longitude));
    setStMaxPower(String(st.maxPowerKw));
    setStTotalConn(String(st.totalConnectors));
    setStAvailConn(String(st.availableConnectors));
    setStPrice(String(st.pricePerKwh));
    setStCurrency(st.currency);
    setStIdleFee(String(st.idleFeePerMin ?? 0));
    setStStatus(st.status);
    setStHours(st.operatingHours || 'Open 24 hours');
    setStIs24h(st.is24Hours);
    setStSupportsRes(st.supportsReservations);
    setStConnectors(st.connectorTypes || ['CCS2']);
    setStPaymentMethods(st.paymentMethods || ['M-Pesa']);
    setStAmenities(st.amenities || []);
    navigate('/operator/new');
  };

  const resetStationForm = () => {
    setEditingStation(null);
    setStName('');
    setStAddress('');
    setStCity('Nairobi');
    setStCountry('Kenya');
    setStLat('-1.2647');
    setStLng('36.8019');
    setStMaxPower('150');
    setStTotalConn('4');
    setStAvailConn('4');
    setStPrice('42');
    setStCurrency('KES');
    setStIdleFee('15');
    setStStatus('available');
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      showToast('error', 'Please verify your email address before submitting a station.');
      return;
    }
    if (stConnectors.length === 0) {
      showToast('error', 'Select at least one connector standard.');
      return;
    }
    setSavingStation(true);
    try {
      const saved = await createOrUpdateStation(
        firebaseUser.uid,
        isAdmin,
        {
          name: stName.trim(),
          operatorName: (stOperatorName || account?.displayName || 'Station Owner').trim(),
          networkId: stNetworkId,
          address: stAddress.trim(),
          city: stCity.trim(),
          country: stCountry.trim(),
          latitude: Number(stLat),
          longitude: Number(stLng),
          status: stStatus,
          dataSource: 'verified_imported',
          availabilityFreshness: 'recently_reported',
          operatingHours: stHours.trim(),
          is24Hours: stIs24h,
          supportsReservations: stSupportsRes,
          maxPowerKw: Number(stMaxPower),
          totalConnectors: Number(stTotalConn),
          availableConnectors: Number(stAvailConn),
          pricePerKwh: Number(stPrice),
          currency: stCurrency,
          idleFeePerMin: Number(stIdleFee),
          amenities: stAmenities,
          connectorTypes: stConnectors,
          paymentMethods: stPaymentMethods,
          accessibilityFeatures: ['Step-free access'],
        },
        editingStation || undefined
      );
      showToast(
        'success',
        editingStation
          ? `Updated "${saved.name}".`
          : isAdmin
          ? `Published "${saved.name}" directly as approved.`
          : `Submitted "${saved.name}" for platform administrator approval.`
      );
      resetStationForm();
      await loadOperatorData();
      setSelectedStationId(saved.id);
      navigate('/operator/stations');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save station.');
    } finally {
      setSavingStation(false);
    }
  };

  const handleAddEvse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedStationId) return;
    try {
      const ev = await saveOperatorEvse(firebaseUser.uid, {
        stationId: selectedStationId,
        evseIdStandard: evseStandardId.trim(),
        hardwareVendor: evseVendor.trim(),
        ocppChargePointId: evseOcppId.trim(),
        status: 'available',
        dataSource: 'verified_imported',
      });
      setEvses((prev) => [...prev, ev]);
      showToast('success', `EVSE ${ev.evseIdStandard} saved.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not save EVSE.');
    }
  };

  const handleAddConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedStationId) return;
    const evseId = evses[0]?.id;
    if (!evseId) {
      showToast('error', 'Create at least one EVSE unit on this station before adding a connector.');
      return;
    }
    try {
      const conn = await saveOperatorConnector(firebaseUser.uid, {
        stationId: selectedStationId,
        evseId,
        standard: connStandard,
        powerType: connPowerType,
        maxPowerKw: Number(connPowerKw),
        status: 'available',
      });
      setConnectors((prev) => [...prev, conn]);
      showToast('success', `${conn.standard} (${conn.maxPowerKw} kW) connector added.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not save connector.');
    }
  };

  const handleAddTariff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedStationId) return;
    try {
      const st = stations.find((s) => s.id === selectedStationId);
      const t = await saveOperatorTariff(firebaseUser.uid, {
        stationId: selectedStationId,
        name: tariffName.trim(),
        currency: st?.currency || 'KES',
        pricePerKwh: Number(tariffPrice),
        connectionFee: Number(tariffConnFee),
        idleFeePerMin: Number(tariffIdleFee),
        active: true,
      });
      setTariffs((prev) => [...prev, t]);
      showToast('success', `Tariff "${t.name}" saved.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not save tariff.');
    }
  };

  const handleTestOcppCommand = async (chargePointId: string, command: 'RemoteStartTransaction' | 'RemoteStopTransaction' | 'Reset') => {
    setOcppResponse(null);
    try {
      const token = await getFreshAuthToken();
      if (!token) {
        setOcppResponse('Sign in required for authenticated OCPP commands.');
        return;
      }
      const res = await fetch('/api/ocpp/commands', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ chargePointId, command, connectorId: 1 }),
      });
      const body = await res.json();
      setOcppResponse(`HTTP ${res.status}: ${body.error || JSON.stringify(body)}`);
    } catch (err) {
      setOcppResponse(err instanceof Error ? err.message : 'OCPP command call failed.');
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingOrg(true);
    try {
      const created = await createOperatorOrganization(firebaseUser.uid, {
        name: orgName.trim(),
        contactEmail: orgEmail.trim(),
        country: orgCountry.trim(),
      });
      setOrgs((prev) => [created, ...prev]);
      setOrgName('');
      showToast('success', `Organization "${created.name}" submitted for admin verification.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to register organization.');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleTriageReport = async (rep: StationReport, status: StationReport['status']) => {
    if (!firebaseUser) return;
    try {
      await adminUpdateReportStatus(firebaseUser.uid, rep, status);
      setReports((prev) => prev.map((r) => (r.id === rep.id ? { ...r, status } : r)));
      showToast('success', `Report marked ${status.replace('_', ' ')}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update report status.');
    }
  };

  const selectedStation = stations.find((s) => s.id === selectedStationId);
  const toggleMulti = <T,>(arr: T[], val: T, setter: (next: T[]) => void) => {
    setter(arr.includes(val) ? arr.filter((i) => i !== val) : [...arr, val]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">
            {section === 'overview' && 'Operator & Station Owner Overview'}
            {section === 'stations' && 'Stations & EVSE Hardware'}
            {section === 'new' && (editingStation ? `Edit ${editingStation.name}` : 'Register Charging Station')}
            {section === 'tariffs' && 'Tariffs & Revenue Transparency'}
            {section === 'reports' && 'Driver Reports & Issue Triage'}
            {section === 'organization' && 'Operator Organization Profile'}
          </h1>
          <p className="mt-1 text-xs text-[#9BA6A4]">
            Manage sites, EVSE units, connector standards, tariffs, and OCPP 1.6J/2.0.1 gateway boundaries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={loadOperatorData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          {section !== 'new' && (
            <Button
              size="sm"
              onClick={() => {
                resetStationForm();
                navigate('/operator/new');
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Station
            </Button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadOperatorData} />}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : (
        <>
          {/* OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Your Firestore Stations</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-[#F5F7F4] tabular-nums">
                    {stations.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Approved Public Sites</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-[#B6F36B] tabular-nums">
                    {stations.filter((s) => s.approvalStatus === 'approved').length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Verified Settled Revenue</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#F5F7F4] tabular-nums">
                    KES 0.00
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9BA6A4]">Awaiting live M-Pesa / Stripe</div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Reference Demo Fleet</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
                    {DEMO_STATIONS.length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9BA6A4]">Read-only demonstration sites</div>
                </div>
              </div>

              {/* Station List Snapshot */}
              <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#F5F7F4]">Your Charging Stations</h2>
                  <Link to="/operator/stations" className="text-xs text-[#B6F36B] hover:underline">
                    Manage EVSEs & Connectors
                  </Link>
                </div>

                {stations.length === 0 ? (
                  <EmptyState
                    title="No operator-owned stations yet"
                    description="Create your first charging site to configure EVSEs, connector standards, tariffs, and submit for platform verification."
                    actionLabel="Register Charging Station"
                    onAction={() => {
                      resetStationForm();
                      navigate('/operator/new');
                    }}
                  />
                ) : (
                  <div className="divide-y divide-[#293238]">
                    {stations.map((st) => (
                      <div
                        key={st.id}
                        className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#F5F7F4]">
                            <span>{st.name}</span>
                            <span className="text-xs font-normal text-[#9BA6A4]">
                              · {st.city}, {st.country}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#9BA6A4]">
                            <StationStatusText status={st.status} />
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {st.availableConnectors}/{st.totalConnectors} free · {st.maxPowerKw} kW
                            </span>
                            <span>·</span>
                            <span>
                              Approval:{' '}
                              <strong
                                className={
                                  st.approvalStatus === 'approved'
                                    ? 'text-[#B6F36B]'
                                    : st.approvalStatus === 'rejected'
                                    ? 'text-red-400'
                                    : 'text-amber-300'
                                }
                              >
                                {st.approvalStatus}
                              </strong>
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="secondary" onClick={() => startEditStation(st)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedStationId(st.id);
                              navigate('/operator/stations');
                            }}
                          >
                            Hardware
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* OCPP & OCPI Architecture Readiness Card */}
              <div className="rounded-xl border border-[#293238] bg-[#171E23] p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7F4]">
                  <Radio className="h-4 w-4 text-[#B6F36B]" />
                  <span>OCPP 1.6J / 2.0.1 & OCPI 2.2.1 Operational Boundary</span>
                </div>
                <p className="text-xs text-[#9BA6A4] leading-relaxed">
                  Real hardware telemetry requires deploying the standalone WebSocket service in{' '}
                  <code className="text-[#F5F7F4]">ocpp-gateway/src/server.ts</code> to Cloud Run and
                  setting <code className="text-[#F5F7F4]">OCPP_GATEWAY_URL</code> and{' '}
                  <code className="text-[#F5F7F4]">OCPP_GATEWAY_SHARED_SECRET</code> on the backend.
                  Until connected, remote hardware commands return a transparent unconfigured status
                  instead of faking charger responses.
                </p>
              </div>
            </div>
          )}

          {/* STATIONS & HARDWARE */}
          {section === 'stations' && (
            <div className="space-y-6">
              {stations.length === 0 ? (
                <EmptyState
                  title="No stations found in your workspace"
                  description="Add a station first before attaching EVSEs, connectors, and tariffs."
                  actionLabel="Add Station"
                  onAction={() => navigate('/operator/new')}
                />
              ) : (
                <>
                  <div className="rounded-xl border border-[#293238] bg-[#101418] p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="w-full sm:w-80">
                      <Select
                        label="Active Station"
                        value={selectedStationId}
                        onChange={(e) => setSelectedStationId(e.target.value)}
                      >
                        {stations.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.city}) — {s.approvalStatus}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {selectedStation && (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#9BA6A4]">
                        <DataSourceText
                          dataSource={selectedStation.dataSource}
                          freshness={selectedStation.availabilityFreshness}
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => startEditStation(selectedStation)}
                        >
                          Edit Station Details
                        </Button>
                      </div>
                    )}
                  </div>

                  {hardwareLoading ? (
                    <SkeletonRows rows={3} />
                  ) : (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      {/* EVSE Units */}
                      <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-semibold text-[#F5F7F4] flex items-center gap-2">
                            <Cpu className="h-4 w-4 text-[#B6F36B]" />
                            EVSE Hardware Units ({evses.length})
                          </h2>
                        </div>

                        {evses.length === 0 ? (
                          <p className="text-xs text-[#9BA6A4]">
                            No EVSE records attached yet. Add an EVSE unit with its OCPI EVSE ID and
                            OCPP ChargePoint ID.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {evses.map((ev) => (
                              <div
                                key={ev.id}
                                className="rounded-lg border border-[#293238] bg-[#171E23] p-3 text-xs space-y-2"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-mono font-semibold text-[#F5F7F4]">
                                    {ev.evseIdStandard}
                                  </span>
                                  <span className="text-[#83CB52]">{ev.status}</span>
                                </div>
                                <div className="text-[#9BA6A4]">
                                  Vendor: {ev.hardwareVendor || 'Unspecified'} · OCPP ID:{' '}
                                  <span className="font-mono">{ev.ocppChargePointId || 'Unbound'}</span>
                                </div>
                                {ev.ocppChargePointId && (
                                  <div className="flex flex-wrap gap-2 pt-1">
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() =>
                                        handleTestOcppCommand(ev.ocppChargePointId!, 'RemoteStartTransaction')
                                      }
                                    >
                                      <Terminal className="h-3 w-3" />
                                      Test OCPP Remote Start
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleTestOcppCommand(ev.ocppChargePointId!, 'Reset')}
                                    >
                                      Soft Reset
                                    </Button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {ocppResponse && (
                          <div className="rounded-lg border border-[#293238] bg-[#0B0F12] p-3 font-mono text-[11px] text-amber-300">
                            {ocppResponse}
                          </div>
                        )}

                        <form onSubmit={handleAddEvse} className="pt-3 border-t border-[#293238] space-y-3">
                          <div className="text-xs font-medium text-[#F5F7F4]">Add EVSE Unit</div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Input
                              label="OCPI EVSE ID"
                              value={evseStandardId}
                              onChange={(e) => setEvseStandardId(e.target.value)}
                              required
                            />
                            <Input
                              label="Vendor"
                              value={evseVendor}
                              onChange={(e) => setEvseVendor(e.target.value)}
                            />
                            <Input
                              label="OCPP ChargePoint ID"
                              value={evseOcppId}
                              onChange={(e) => setEvseOcppId(e.target.value)}
                            />
                          </div>
                          <Button type="submit" size="sm" variant="secondary">
                            Save EVSE Unit
                          </Button>
                        </form>
                      </div>

                      {/* Connectors */}
                      <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
                        <h2 className="text-base font-semibold text-[#F5F7F4] flex items-center gap-2">
                          <Activity className="h-4 w-4 text-[#B6F36B]" />
                          Connectors ({connectors.length})
                        </h2>

                        {connectors.length === 0 ? (
                          <p className="text-xs text-[#9BA6A4]">
                            No individual connectors created yet. Create an EVSE first, then attach
                            connectors.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {connectors.map((c) => (
                              <div
                                key={c.id}
                                className="flex items-center justify-between rounded-lg border border-[#293238] bg-[#171E23] px-3 py-2.5 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-[#F5F7F4]">{c.standard}</span>
                                  <span className="ml-2 text-[#9BA6A4]">
                                    {c.powerType} ·{' '}
                                    <span className="font-mono tabular-nums">{c.maxPowerKw} kW</span>
                                  </span>
                                </div>
                                <span className="text-[#B6F36B]">{c.status}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <form onSubmit={handleAddConnector} className="pt-3 border-t border-[#293238] space-y-3">
                          <div className="text-xs font-medium text-[#F5F7F4]">Attach Connector</div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Select
                              label="Standard"
                              value={connStandard}
                              onChange={(e) => setConnStandard(e.target.value as ConnectorStandard)}
                            >
                              {ALL_CONNECTORS.map((std) => (
                                <option key={std} value={std}>
                                  {std}
                                </option>
                              ))}
                            </Select>
                            <Select
                              label="Power Type"
                              value={connPowerType}
                              onChange={(e) => setConnPowerType(e.target.value as PowerType)}
                            >
                              <option value="DC">DC Fast</option>
                              <option value="AC">AC Level 2</option>
                            </Select>
                            <Input
                              label="Max kW"
                              type="number"
                              min={1}
                              max={1000}
                              value={connPowerKw}
                              onChange={(e) => setConnPowerKw(e.target.value)}
                              required
                            />
                          </div>
                          <Button type="submit" size="sm" variant="secondary">
                            Add Connector
                          </Button>
                        </form>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ADD / EDIT STATION */}
          {section === 'new' && (
            <form
              onSubmit={handleSaveStation}
              className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Station Name"
                  value={stName}
                  onChange={(e) => setStName(e.target.value)}
                  placeholder="e.g., Westlands Hub Ultra-Fast"
                  required
                />
                <Input
                  label="Operator Display Name"
                  value={stOperatorName}
                  onChange={(e) => setStOperatorName(e.target.value)}
                  required
                />
                <Select
                  label="Charging Network"
                  value={stNetworkId}
                  onChange={(e) => setStNetworkId(e.target.value)}
                >
                  {networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.countryCode})
                    </option>
                  ))}
                </Select>
                <Select
                  label="Operational Status"
                  value={stStatus}
                  onChange={(e) => setStStatus(e.target.value as StationStatus)}
                >
                  <option value="available">Available</option>
                  <option value="occupied">Occupied</option>
                  <option value="temporarily_unavailable">Temporarily Unavailable</option>
                  <option value="out_of_service">Out of Service</option>
                  <option value="unknown">Availability Unknown</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Street Address / Landmark"
                  value={stAddress}
                  onChange={(e) => setStAddress(e.target.value)}
                  placeholder="Ring Road Westlands"
                  required
                />
                <Input
                  label="City"
                  value={stCity}
                  onChange={(e) => setStCity(e.target.value)}
                  required
                />
                <Input
                  label="Country"
                  value={stCountry}
                  onChange={(e) => setStCountry(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Input
                  label="Latitude"
                  type="number"
                  step="any"
                  value={stLat}
                  onChange={(e) => setStLat(e.target.value)}
                  required
                />
                <Input
                  label="Longitude"
                  type="number"
                  step="any"
                  value={stLng}
                  onChange={(e) => setStLng(e.target.value)}
                  required
                />
                <Input
                  label="Max Power (kW)"
                  type="number"
                  min={1}
                  max={1000}
                  value={stMaxPower}
                  onChange={(e) => setStMaxPower(e.target.value)}
                  required
                />
                <Input
                  label="Operating Hours"
                  value={stHours}
                  onChange={(e) => setStHours(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <Input
                  label="Total Connectors"
                  type="number"
                  min={1}
                  max={200}
                  value={stTotalConn}
                  onChange={(e) => setStTotalConn(e.target.value)}
                  required
                />
                <Input
                  label="Available Now"
                  type="number"
                  min={0}
                  max={200}
                  value={stAvailConn}
                  onChange={(e) => setStAvailConn(e.target.value)}
                  required
                />
                <Select
                  label="Currency"
                  value={stCurrency}
                  onChange={(e) => setStCurrency(e.target.value as CurrencyCode)}
                >
                  <option value="KES">KES</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </Select>
                <Input
                  label="Price / kWh"
                  type="number"
                  step="0.01"
                  min={0}
                  value={stPrice}
                  onChange={(e) => setStPrice(e.target.value)}
                  required
                />
                <Input
                  label="Idle Fee / Min"
                  type="number"
                  step="0.01"
                  min={0}
                  value={stIdleFee}
                  onChange={(e) => setStIdleFee(e.target.value)}
                />
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-[#9BA6A4]">Supported Connectors</div>
                <div className="flex flex-wrap gap-2">
                  {ALL_CONNECTORS.map((std) => {
                    const active = stConnectors.includes(std);
                    return (
                      <button
                        key={std}
                        type="button"
                        onClick={() => toggleMulti(stConnectors, std, setStConnectors)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#9BA6A4]">Payment Methods</div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_PAYMENT_METHODS.map((pm) => {
                      const active = stPaymentMethods.includes(pm);
                      return (
                        <button
                          key={pm}
                          type="button"
                          onClick={() => toggleMulti(stPaymentMethods, pm, setStPaymentMethods)}
                          className={`rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#B6F36B] bg-[#171E23] text-[#F5F7F4]'
                              : 'border-[#293238] bg-[#0B0F12] text-[#9BA6A4]'
                          }`}
                        >
                          {pm}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#9BA6A4]">Site Amenities</div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_AMENITIES.map((am) => {
                      const active = stAmenities.includes(am);
                      return (
                        <button
                          key={am}
                          type="button"
                          onClick={() => toggleMulti(stAmenities, am, setStAmenities)}
                          className={`rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#B6F36B] bg-[#171E23] text-[#F5F7F4]'
                              : 'border-[#293238] bg-[#0B0F12] text-[#9BA6A4]'
                          }`}
                        >
                          {am}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-xs text-[#F5F7F4]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stIs24h}
                    onChange={(e) => setStIs24h(e.target.checked)}
                    className="accent-[#B6F36B]"
                  />
                  Open 24 Hours
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stSupportsRes}
                    onChange={(e) => setStSupportsRes(e.target.checked)}
                    className="accent-[#B6F36B]"
                  />
                  Supports Advance Connector Reservations
                </label>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button type="submit" disabled={savingStation}>
                  {savingStation
                    ? 'Saving...'
                    : editingStation
                    ? 'Save Changes'
                    : 'Submit Station for Approval'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    resetStationForm();
                    navigate('/operator');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {/* TARIFFS */}
          {section === 'tariffs' && (
            <div className="space-y-6">
              {stations.length === 0 ? (
                <EmptyState
                  title="No stations available for tariff management"
                  description="Register a station first to configure energy tariffs, connection fees, and idle fees."
                  actionLabel="Add Station"
                  onAction={() => navigate('/operator/new')}
                />
              ) : (
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-5">
                  <Select
                    label="Select Station"
                    value={selectedStationId}
                    onChange={(e) => setSelectedStationId(e.target.value)}
                  >
                    {stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.currency})
                      </option>
                    ))}
                  </Select>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-[#F5F7F4]">Configured Tariffs</h3>
                    {tariffs.length === 0 ? (
                      <p className="text-xs text-[#9BA6A4]">
                        Using station base tariff ({selectedStation?.pricePerKwh}{' '}
                        {selectedStation?.currency}/kWh). Add structured tariffs below.
                      </p>
                    ) : (
                      tariffs.map((t) => (
                        <div
                          key={t.id}
                          className="flex flex-wrap items-center justify-between rounded-lg border border-[#293238] bg-[#171E23] px-4 py-3 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#F5F7F4]">{t.name}</span>
                            <span className="ml-2 text-[#9BA6A4]">
                              {formatCurrency(t.pricePerKwh, t.currency)}/kWh · Start fee{' '}
                              {formatCurrency(t.connectionFee, t.currency)} · Idle{' '}
                              {formatCurrency(t.idleFeePerMin, t.currency)}/min
                            </span>
                          </div>
                          <span className={t.active ? 'text-[#B6F36B]' : 'text-[#9BA6A4]'}>
                            {t.active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleAddTariff} className="pt-4 border-t border-[#293238] space-y-4">
                    <h4 className="text-xs font-semibold text-[#F5F7F4]">Create Tariff Schedule</h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <Input
                        label="Tariff Name"
                        value={tariffName}
                        onChange={(e) => setTariffName(e.target.value)}
                        required
                      />
                      <Input
                        label={`Energy (${selectedStation?.currency || 'KES'}/kWh)`}
                        type="number"
                        step="0.01"
                        value={tariffPrice}
                        onChange={(e) => setTariffPrice(e.target.value)}
                        required
                      />
                      <Input
                        label="Connection Fee"
                        type="number"
                        step="0.01"
                        value={tariffConnFee}
                        onChange={(e) => setTariffConnFee(e.target.value)}
                        required
                      />
                      <Input
                        label="Idle Fee / Min"
                        type="number"
                        step="0.01"
                        value={tariffIdleFee}
                        onChange={(e) => setTariffIdleFee(e.target.value)}
                        required
                      />
                    </div>
                    <Button type="submit" size="sm">
                      Save Tariff
                    </Button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* REPORTS */}
          {section === 'reports' && (
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#F5F7F4]">Driver Station Reports</h2>
              {!isOperatorOrOwner ? (
                <p className="text-xs text-[#9BA6A4]">
                  Operator or Administrator privileges are required to view and triage driver reports.
                </p>
              ) : reports.length === 0 ? (
                <EmptyState
                  title="No station reports"
                  description="All charging corridors are currently clear with zero open driver reports."
                />
              ) : (
                <div className="space-y-3">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-lg border border-[#293238] bg-[#171E23] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-[#F5F7F4]">
                          {rep.stationName} ·{' '}
                          <span className="text-xs font-normal text-amber-300">
                            {rep.category.replace('_', ' ')}
                          </span>
                        </div>
                        <span className="text-xs font-mono text-[#9BA6A4]">
                          Status: {rep.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#9BA6A4]">{rep.description}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleTriageReport(rep, 'in_review')}
                        >
                          Mark In Review
                        </Button>
                        <Button size="sm" onClick={() => handleTriageReport(rep, 'resolved')}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleTriageReport(rep, 'dismissed')}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ORGANIZATION */}
          {section === 'organization' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
                <h2 className="text-base font-semibold text-[#F5F7F4] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#B6F36B]" />
                  Registered Operator Organizations
                </h2>

                {orgs.length === 0 ? (
                  <p className="text-xs text-[#9BA6A4]">
                    No organization submitted yet. Register your charging company or site host
                    organization below.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {orgs.map((o) => (
                      <div
                        key={o.id}
                        className="rounded-lg border border-[#293238] bg-[#171E23] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#F5F7F4]">{o.name}</div>
                          <div className="text-[#9BA6A4]">
                            {o.contactEmail} · {o.country}
                          </div>
                        </div>
                        <span
                          className={
                            o.verificationStatus === 'verified'
                              ? 'text-[#B6F36B] font-medium'
                              : 'text-amber-300 font-medium'
                          }
                        >
                          Verification: {o.verificationStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSaveOrg} className="pt-4 border-t border-[#293238] space-y-4">
                  <h3 className="text-sm font-semibold text-[#F5F7F4]">
                    Register New Organization
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Input
                      label="Organization / Company Name"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="e.g., Rift Valley Charge Ltd"
                      required
                    />
                    <Input
                      label="Operations Contact Email"
                      type="email"
                      value={orgEmail}
                      onChange={(e) => setOrgEmail(e.target.value)}
                      required
                    />
                    <Input
                      label="Primary Country"
                      value={orgCountry}
                      onChange={(e) => setOrgCountry(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={savingOrg}>
                    {savingOrg ? 'Submitting...' : 'Submit Organization for Verification'}
                  </Button>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
