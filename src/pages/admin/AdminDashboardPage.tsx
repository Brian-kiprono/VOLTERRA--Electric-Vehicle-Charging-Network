import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  Check,
  Database,
  FileWarning,
  RefreshCw,
  Server,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  SkeletonRows,
  ToastBanner,
  type ToastMessage,
} from '../../components/ui/DesignSystem';
import {
  adminSavePlatformSettings,
  adminSeedDemoStationsBatch,
  adminUpdateOrganizationVerification,
  adminUpdateReportStatus,
  adminUpdateStationApproval,
  adminUpdateUserRole,
  fetchAdminOverviewData,
} from '../../services/firestoreService';
import type {
  AuditLog,
  ChargingStation,
  CurrencyCode,
  IntegrationConfiguration,
  OperatorOrganization,
  PlatformSetting,
  ReportStatus,
  StationReport,
  UserAccount,
  UserRole,
} from '../../types/volterra';

type AdminTab = 'overview' | 'stations' | 'organizations' | 'users' | 'reports' | 'integrations' | 'settings';

interface ServerHealthPayload {
  status: string;
  timestamp: string;
  integrations: Record<
    string,
    {
      configured: boolean;
      mode: string;
      provider?: string;
    }
  >;
}

export const AdminDashboardPage: React.FC = () => {
  const { firebaseUser, isAdmin, authReady } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [organizations, setOrganizations] = useState<OperatorOrganization[]>([]);
  const [reports, setReports] = useState<StationReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationConfiguration[]>([]);
  const [serverHealth, setServerHealth] = useState<ServerHealthPayload | null>(null);

  // Platform settings state
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('KES');
  const [defaultRegion, setDefaultRegion] = useState('KE');
  const [allowDemoSimulation, setAllowDemoSimulation] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  // Confirmations
  const [confirmSeedOpen, setConfirmSeedOpen] = useState(false);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: UserAccount;
    newRole: UserRole;
  } | null>(null);

  const showToast = (tone: ToastMessage['tone'], text: string) => {
    setToast({ id: Date.now().toString(), tone, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [overview, healthRes] = await Promise.all([
        fetchAdminOverviewData(),
        fetch('/api/health')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setUsers(overview.users);
      setStations(overview.stations);
      setOrganizations(overview.organizations);
      setReports(overview.reports);
      setAuditLogs(overview.auditLogs);
      setIntegrations(overview.integrations);
      if (overview.settings) {
        setDefaultCurrency(overview.settings.defaultCurrency);
        setDefaultRegion(overview.settings.defaultRegion);
        setAllowDemoSimulation(overview.settings.allowDemoSimulation);
        setMaintenanceMode(overview.settings.maintenanceMode);
      }
      setServerHealth(healthRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      loadData();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, isAdmin]);

  if (!authReady) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <SkeletonRows rows={4} />
      </div>
    );
  }

  if (!firebaseUser || !isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-[#293238] bg-[#101418] p-8 space-y-4">
          <div className="flex items-center gap-3 text-amber-300">
            <ShieldAlert className="h-6 w-6 shrink-0" />
            <h1 className="font-display text-xl font-bold text-[#F5F7F4]">
              Platform Administrator Authorization Required
            </h1>
          </div>
          <p className="text-sm text-[#9BA6A4] leading-relaxed">
            This console is restricted by Firestore security rules to verified platform
            administrators listed in the <code className="text-[#F5F7F4]">admins</code> collection
            or configured in backend governance rules.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {!firebaseUser ? (
              <Link to="/login">
                <Button>Sign In as Administrator</Button>
              </Link>
            ) : (
              <Link to="/driver">
                <Button variant="secondary">Return to Driver Dashboard</Button>
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleStationDecision = async (st: ChargingStation, status: 'approved' | 'rejected') => {
    try {
      await adminUpdateStationApproval(firebaseUser.uid, st, status);
      setStations((prev) =>
        prev.map((s) => (s.id === st.id ? { ...s, approvalStatus: status } : s))
      );
      showToast('success', `Station "${st.name}" marked ${status}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Station decision failed.');
    }
  };

  const handleOrgDecision = async (
    org: OperatorOrganization,
    status: OperatorOrganization['verificationStatus']
  ) => {
    try {
      await adminUpdateOrganizationVerification(firebaseUser.uid, org, status);
      setOrganizations((prev) =>
        prev.map((o) => (o.id === org.id ? { ...o, verificationStatus: status } : o))
      );
      showToast('success', `Organization "${org.name}" marked ${status}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Organization update failed.');
    }
  };

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    const { user, newRole } = pendingRoleChange;
    setPendingRoleChange(null);
    try {
      await adminUpdateUserRole(firebaseUser.uid, user, newRole);
      setUsers((prev) => prev.map((u) => (u.uid === user.uid ? { ...u, role: newRole } : u)));
      showToast('success', `Updated ${user.email} to ${newRole}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update user role.');
    }
  };

  const handleReportStatus = async (rep: StationReport, status: ReportStatus) => {
    try {
      await adminUpdateReportStatus(firebaseUser.uid, rep, status);
      setReports((prev) => prev.map((r) => (r.id === rep.id ? { ...r, status } : r)));
      showToast('success', `Report updated to ${status}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update report.');
    }
  };

  const handleSeedDemoStations = async () => {
    setConfirmSeedOpen(false);
    try {
      const count = await adminSeedDemoStationsBatch(firebaseUser.uid);
      showToast('success', `Seeded ${count} demonstration stations into Firestore.`);
      await loadData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Seeding failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminSavePlatformSettings(firebaseUser.uid, {
        defaultCurrency,
        defaultRegion,
        allowDemoSimulation,
        maintenanceMode,
      });
      showToast('success', 'Global platform settings saved and logged.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save platform settings.');
    }
  };

  const pendingStationsCount = stations.filter((s) => s.approvalStatus === 'pending').length;
  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Audit', icon: Activity },
    { id: 'stations', label: `Approvals (${pendingStationsCount})`, icon: Database },
    { id: 'organizations', label: 'Organizations', icon: Building2 },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'reports', label: `Reports (${openReportsCount})`, icon: FileWarning },
    { id: 'integrations', label: 'Integrations', icon: Server },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">
            Platform Administration Console
          </h1>
          <p className="mt-1 text-xs text-[#9BA6A4]">
            Network governance, station approvals, role management, integration health, and immutable audit logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setConfirmSeedOpen(true)}>
            Seed 8 Demo Stations
          </Button>
        </div>
      </div>

      {/* Tab Bar */}
      <nav aria-label="Admin sections" className="flex gap-2 overflow-x-auto border-b border-[#293238] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#171E23] text-[#B6F36B] border border-[#293238]'
                  : 'text-[#9BA6A4] hover:text-[#F5F7F4] hover:bg-[#101418]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Registered Users</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-[#F5F7F4] tabular-nums">
                    {users.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Firestore Stations</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-[#F5F7F4] tabular-nums">
                    {stations.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Pending Approvals</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
                    {pendingStationsCount}
                  </div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Organizations</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-[#F5F7F4] tabular-nums">
                    {organizations.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
                  <div className="text-xs text-[#9BA6A4]">Open Reports</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
                    {openReportsCount}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
                <h2 className="text-base font-semibold text-[#F5F7F4]">Recent Audit Logs</h2>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-[#9BA6A4]">No audit records logged yet.</p>
                ) : (
                  <div className="divide-y divide-[#293238]">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-mono font-semibold text-[#B6F36B]">{log.action}</span>
                          <span className="ml-2 text-[#F5F7F4]">{log.summary}</span>
                        </div>
                        <span className="font-mono text-[#9BA6A4]">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'stations' && (
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#F5F7F4]">
                Station Verification & Approval Queue
              </h2>
              {stations.length === 0 ? (
                <EmptyState
                  title="No stations stored in Firestore yet"
                  description="Use the Seed 8 Demo Stations button above to populate Firestore stations for reservations, approvals, and hardware binding."
                />
              ) : (
                <div className="divide-y divide-[#293238]">
                  {stations.map((st) => (
                    <div
                      key={st.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#F5F7F4]">
                          {st.name}{' '}
                          <span className="text-xs font-normal text-[#9BA6A4]">
                            · {st.city}, {st.country}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[#9BA6A4]">
                          Operator: {st.operatorName} · Source: {st.dataSource} · Status:{' '}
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
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleStationDecision(st, 'approved')}
                          disabled={st.approvalStatus === 'approved'}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleStationDecision(st, 'rejected')}
                          disabled={st.approvalStatus === 'rejected'}
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'organizations' && (
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#F5F7F4]">
                Operator Organizations ({organizations.length})
              </h2>
              {organizations.length === 0 ? (
                <EmptyState
                  title="No operator organizations registered"
                  description="Station owners can submit their organization from the Operator Console."
                />
              ) : (
                <div className="divide-y divide-[#293238]">
                  {organizations.map((org) => (
                    <div
                      key={org.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#F5F7F4]">{org.name}</div>
                        <div className="text-xs text-[#9BA6A4]">
                          {org.contactEmail} · {org.country} · Status: {org.verificationStatus}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleOrgDecision(org, 'verified')}
                          disabled={org.verificationStatus === 'verified'}
                        >
                          Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleOrgDecision(org, 'suspended')}
                          disabled={org.verificationStatus === 'suspended'}
                        >
                          Suspend
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#F5F7F4]">
                Users & Role Governance ({users.length})
              </h2>
              <div className="divide-y divide-[#293238]">
                {users.map((u) => (
                  <div
                    key={u.uid}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#F5F7F4]">{u.displayName}</div>
                      <div className="text-xs text-[#9BA6A4] font-mono">
                        {u.email} · role: <span className="text-[#B6F36B]">{u.role}</span> ·{' '}
                        {u.status}
                      </div>
                    </div>
                    <div className="w-44">
                      <Select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        onChange={(e) =>
                          setPendingRoleChange({ user: u, newRole: e.target.value as UserRole })
                        }
                      >
                        <option value="driver">driver</option>
                        <option value="owner">owner</option>
                        <option value="operator">operator</option>
                        <option value="admin">admin</option>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#F5F7F4]">
                Reported Station Issues ({reports.length})
              </h2>
              {reports.length === 0 ? (
                <EmptyState
                  title="No station reports"
                  description="Driver-submitted connector or pricing reports appear here for governance review."
                />
              ) : (
                <div className="space-y-3">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-lg border border-[#293238] bg-[#171E23] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#F5F7F4]">
                          {rep.stationName} · {rep.category.replace('_', ' ')}
                        </span>
                        <span className="font-mono text-[#9BA6A4]">Status: {rep.status}</span>
                      </div>
                      <p className="text-xs text-[#9BA6A4]">{rep.description}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleReportStatus(rep, 'in_review')}
                        >
                          In Review
                        </Button>
                        <Button size="sm" onClick={() => handleReportStatus(rep, 'resolved')}>
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleReportStatus(rep, 'dismissed')}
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

          {tab === 'integrations' && (
            <div className="space-y-6">
              {serverHealth && (
                <div className="rounded-xl border border-[#293238] bg-[#171E23] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#F5F7F4]">
                    Live Backend Adapter Status (/api/health)
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {Object.entries(serverHealth.integrations).map(([key, info]) => (
                      <div
                        key={key}
                        className="rounded-lg border border-[#293238] bg-[#101418] p-3 text-xs"
                      >
                        <div className="font-semibold text-[#F5F7F4] uppercase">{key}</div>
                        <div className="mt-1 text-[#9BA6A4]">
                          Mode: <span className="font-mono text-[#B6F36B]">{info.mode}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {integrations.map((cfg) => (
                  <div
                    key={cfg.id}
                    className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#F5F7F4]">
                        {cfg.providerName}
                      </span>
                      <span className="text-xs font-mono text-amber-300">{cfg.healthStatus}</span>
                    </div>
                    <p className="text-xs text-[#9BA6A4] leading-relaxed">{cfg.description}</p>
                    <div className="pt-2 text-[11px] font-mono text-[#9BA6A4]">
                      Server env vars: {cfg.requiredEnvVars.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-5 max-w-2xl"
            >
              <h2 className="text-base font-semibold text-[#F5F7F4]">Global Platform Settings</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Default Currency"
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                >
                  <option value="KES">KES (Kenyan Shilling)</option>
                  <option value="USD">USD (US Dollar)</option>
                  <option value="EUR">EUR (Euro)</option>
                  <option value="GBP">GBP (British Pound)</option>
                </Select>
                <Input
                  label="Default Region Code"
                  value={defaultRegion}
                  onChange={(e) => setDefaultRegion(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-3 text-xs text-[#F5F7F4]">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowDemoSimulation}
                    onChange={(e) => setAllowDemoSimulation(e.target.checked)}
                    className="accent-[#B6F36B]"
                  />
                  Enable clearly labeled Demonstration Stations & Session Simulation Mode
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintenanceMode}
                    onChange={(e) => setMaintenanceMode(e.target.checked)}
                    className="accent-[#B6F36B]"
                  />
                  Platform Maintenance Mode Notice
                </label>
              </div>

              <Button type="submit">Save Global Settings</Button>
            </form>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmSeedOpen}
        title="Seed 8 Demonstration Stations into Firestore?"
        description="This explicitly writes 8 demonstration charging stations into the Firestore stations collection marked dataSource: 'demonstration' so advance reservations and station management can be tested end-to-end."
        confirmLabel="Seed Stations"
        onConfirm={handleSeedDemoStations}
        onCancel={() => setConfirmSeedOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        title="Confirm User Role Change"
        description={
          pendingRoleChange
            ? `Change ${pendingRoleChange.user.email} from ${pendingRoleChange.user.role} to ${pendingRoleChange.newRole}? This action is recorded in the immutable audit log.`
            : ''
        }
        confirmLabel="Update Role"
        destructive={pendingRoleChange?.newRole === 'admin'}
        onConfirm={handleConfirmRoleChange}
        onCancel={() => setPendingRoleChange(null)}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
