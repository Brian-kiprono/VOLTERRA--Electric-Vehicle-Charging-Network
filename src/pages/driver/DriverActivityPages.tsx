import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Bookmark, Check, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../lib/evCalculations';
import {
  cancelReservation,
  fetchNotifications,
  fetchSavedJourneys,
  fetchSavedStations,
  fetchUserPayments,
  fetchUserReservations,
  fetchUserSessions,
  fetchUserTransactions,
  markNotificationRead,
  updateUserAccountName,
  updateUserProfile,
} from '../../services/firestoreService';
import { useAppStore } from '../../store/useAppStore';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  SkeletonRows,
  ToastBanner,
  type ToastMessage,
} from '../../components/ui/DesignSystem';
import type { CurrencyCode, DistanceUnit, Reservation } from '../../types/volterra';

// -----------------------------------------------------------------------------
// Saved Stations & Saved Journeys Page
// -----------------------------------------------------------------------------
export const SavedStationsPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { data: saved = [], isLoading } = useQuery({
    queryKey: ['saved-stations', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchSavedStations(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });
  const { data: journeys = [] } = useQuery({
    queryKey: ['saved-journeys', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchSavedJourneys(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  if (isLoading) return <SkeletonRows rows={4} />;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">Saved Stations &amp; Journeys</h1>
        {saved.length === 0 ? (
          <EmptyState
            title="No saved stations yet"
            description="Bookmark charging stations from Discovery or Station Details for quick access."
            actionLabel="Discover Stations"
            onAction={() => window.location.assign('/discover')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {saved.map((item) => (
              <Link
                key={item.id}
                to={`/stations/${item.stationId}`}
                className="flex items-center justify-between rounded-xl border border-[#293238] bg-[#101418] p-4 hover:border-[#B6F36B]"
              >
                <div>
                  <p className="text-sm font-semibold text-[#F5F7F4]">{item.stationName}</p>
                  <p className="text-xs text-[#9BA6A4]">{item.city || 'Saved station'}</p>
                </div>
                <Bookmark className="h-4 w-4 fill-[#B6F36B] text-[#B6F36B]" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#F5F7F4]">Saved Journeys</h2>
        {journeys.length === 0 ? (
          <p className="text-sm text-[#9BA6A4]">No saved routes yet. Save routes directly from the Route Planner.</p>
        ) : (
          <div className="space-y-2.5">
            {journeys.map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between rounded-xl border border-[#293238] bg-[#101418] p-4 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#F5F7F4]">{j.name}</p>
                  <p className="text-xs text-[#9BA6A4]">
                    {j.originLabel} -&gt; {j.destinationLabel}
                  </p>
                </div>
                <Link to="/planner">
                  <Button variant="secondary" size="sm">Open Planner</Button>
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

// -----------------------------------------------------------------------------
// Reservations Page
// -----------------------------------------------------------------------------
export const ReservationsPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const queryClient = useQueryClient();
  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const { data: reservations = [], isLoading } = useQuery({
    queryKey: ['reservations', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserReservations(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const handleCancel = async () => {
    if (!cancelTarget || !firebaseUser) return;
    try {
      await cancelReservation(cancelTarget);
      await queryClient.invalidateQueries({ queryKey: ['reservations', firebaseUser.uid] });
      setToast({ id: String(Date.now()), tone: 'success', text: 'Reservation cancelled.' });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Unable to cancel reservation.' });
    } finally {
      setCancelTarget(null);
    }
  };

  if (isLoading) return <SkeletonRows rows={4} />;

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">Connector Reservations</h1>

      {reservations.length === 0 ? (
        <EmptyState
          title="No reservations found"
          description="Stations that support advance booking allow reserving compatible connectors from Station Details."
        />
      ) : (
        <div className="space-y-3">
          {reservations.map((res) => (
            <div
              key={res.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#293238] bg-[#101418] p-4 text-sm"
            >
              <div>
                <p className="font-semibold text-[#F5F7F4]">{res.stationName}</p>
                <p className="mt-1 text-xs text-[#9BA6A4]">
                  Connector: {res.connectorStandard} · Window:{' '}
                  {new Date(res.startTime).toLocaleString()} · Fee:{' '}
                  {formatCurrency(res.reservationFee, res.currency)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium capitalize text-[#B6F36B]">{res.status}</span>
                {res.status === 'confirmed' && (
                  <Button variant="danger" size="sm" onClick={() => setCancelTarget(res)}>
                    <Trash2 className="h-3.5 w-3.5" /> Cancel
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel reservation"
        description={`Cancel your ${cancelTarget?.connectorStandard} reservation at ${cancelTarget?.stationName}?`}
        confirmLabel="Confirm Cancellation"
        destructive
        onConfirm={handleCancel}
        onCancel={() => setCancelTarget(null)}
      />
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};

// -----------------------------------------------------------------------------
// Active Sessions & Charging History Page
// -----------------------------------------------------------------------------
export const DriverSessionsPage: React.FC<{ mode: 'active' | 'history' }> = ({ mode }) => {
  const { firebaseUser } = useAuth();
  const { activeSimSession } = useAppStore();

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['sessions', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserSessions(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserTransactions(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchUserPayments(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  const totalKwh = sessions.reduce((sum, s) => sum + s.energyDeliveredKwh, 0);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">
        {mode === 'active' ? 'Charging Session Monitor' : 'Charging History & Billing Receipts'}
      </h1>

      {activeSimSession && (
        <div className="rounded-xl border border-[#B6F36B]/60 bg-[#171E23] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F5F7F4]">
              Active Session: {activeSimSession.station.name}
            </h2>
            <span className="text-xs font-medium text-amber-300">Simulation Mode</span>
          </div>
          <p className="font-mono-num text-sm text-[#9BA6A4]">
            {activeSimSession.energyDeliveredKwh} kWh delivered · {activeSimSession.currentPowerKw} kW ·{' '}
            SoC {activeSimSession.currentSoc}% / {activeSimSession.targetSoc}% ·{' '}
            {formatCurrency(activeSimSession.estimatedCost, activeSimSession.currency)}
          </p>
          <Link to={`/stations/${activeSimSession.station.id}`}>
            <Button size="sm">Manage Session on Station Page</Button>
          </Link>
        </div>
      )}

      {isLoading ? (
        <SkeletonRows rows={4} />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="No completed charging sessions yet"
          description="Open any charging station and launch the Charging Session Simulator to record a sample session and receipt."
          actionLabel="Find a Station"
          onAction={() => window.location.assign('/discover')}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
              <p className="text-xs text-[#9BA6A4]">Total Sessions</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#F5F7F4]">{sessions.length}</p>
            </div>
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
              <p className="text-xs text-[#9BA6A4]">Total Energy Delivered</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#B6F36B]">
                {totalKwh.toFixed(2)} kWh
              </p>
            </div>
            <div className="rounded-xl border border-[#293238] bg-[#101418] p-4">
              <p className="text-xs text-[#9BA6A4]">CDR / Payment Records</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#F5F7F4]">
                {transactions.length} / {payments.length}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#293238] bg-[#101418]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#293238] text-[#9BA6A4]">
                <tr>
                  <th className="p-3.5">Station</th>
                  <th className="p-3.5">Connector</th>
                  <th className="p-3.5">Energy</th>
                  <th className="p-3.5">Amount</th>
                  <th className="p-3.5">Mode</th>
                  <th className="p-3.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293238]">
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="p-3.5 font-medium text-[#F5F7F4]">{s.stationName}</td>
                    <td className="p-3.5">{s.connectorStandard}</td>
                    <td className="p-3.5 font-mono-num">{s.energyDeliveredKwh.toFixed(2)} kWh</td>
                    <td className="p-3.5 font-mono-num text-[#B6F36B]">
                      {formatCurrency(s.estimatedCost, s.currency)}
                    </td>
                    <td className="p-3.5 text-amber-300">
                      {s.isSimulation ? 'Simulation' : 'Verified Live'}
                    </td>
                    <td className="p-3.5 text-[#9BA6A4]">
                      {new Date(s.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// -----------------------------------------------------------------------------
// Notifications Page
// -----------------------------------------------------------------------------
export const NotificationsPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const queryClient = useQueryClient();

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['notifications', firebaseUser?.uid],
    queryFn: () => (firebaseUser ? fetchNotifications(firebaseUser.uid) : Promise.resolve([])),
    enabled: Boolean(firebaseUser),
  });

  if (isLoading) return <SkeletonRows rows={3} />;

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">Notifications</h1>
      {items.length === 0 ? (
        <EmptyState
          title="You are all caught up"
          description="Reservation confirmations, simulated session receipts, and account notices appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
                item.read ? 'border-[#293238] bg-[#101418]' : 'border-[#B6F36B]/50 bg-[#171E23]'
              }`}
            >
              <div className="flex gap-3">
                <Bell className="h-4 w-4 text-[#B6F36B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#F5F7F4]">{item.title}</p>
                  <p className="mt-1 text-xs text-[#9BA6A4]">{item.body}</p>
                  <p className="mt-1 text-[11px] text-[#5e6a69]">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
              {!item.read && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await markNotificationRead(item);
                    await queryClient.invalidateQueries({ queryKey: ['notifications', firebaseUser?.uid] });
                  }}
                >
                  <Check className="h-3.5 w-3.5" /> Mark Read
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// -----------------------------------------------------------------------------
// Account Settings Page
// -----------------------------------------------------------------------------
export const AccountSettingsPage: React.FC = () => {
  const { firebaseUser, account, profile, logout, refreshUserDocs } = useAuth();
  const { setPreferredCurrency, setDistanceUnit } = useAppStore();

  const [displayName, setDisplayName] = useState(account?.displayName || '');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.preferredCurrency || 'KES');
  const [unit, setUnit] = useState<DistanceUnit>(profile?.distanceUnit || 'km');
  const [phone, setPhone] = useState(profile?.phoneNumber || '');
  const [notifyReservations, setNotifyReservations] = useState(profile?.notifyReservations ?? true);
  const [notifySessions, setNotifySessions] = useState(profile?.notifySessions ?? true);
  const [notifyPayments, setNotifyPayments] = useState(profile?.notifyPayments ?? true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  if (!firebaseUser) {
    return (
      <EmptyState
        title="Sign in to manage account settings"
        description="Authenticate with Google or email/password to manage regional currency, units, and notification preferences."
        actionLabel="Go to Sign In"
        onAction={() => window.location.assign('/login')}
      />
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (displayName.trim()) {
        await updateUserAccountName(firebaseUser.uid, displayName);
      }
      await updateUserProfile(firebaseUser.uid, {
        preferredCurrency: currency,
        distanceUnit: unit,
        phoneNumber: phone,
        notifyReservations,
        notifySessions,
        notifyPayments,
      });
      setPreferredCurrency(currency);
      setDistanceUnit(unit);
      await refreshUserDocs();
      setToast({ id: String(Date.now()), tone: 'success', text: 'Account preferences saved.' });
    } catch {
      setToast({ id: String(Date.now()), tone: 'error', text: 'Unable to update preferences.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">Account Settings</h1>
          <p className="mt-1 text-xs text-[#9BA6A4]">
            {firebaseUser.email} · Role: <span className="capitalize text-[#F5F7F4]">{account?.role || 'driver'}</span> ·{' '}
            {firebaseUser.emailVerified ? 'Email verified' : 'Email unverified'}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => logout()}>
          Sign Out
        </Button>
      </div>

      <form onSubmit={handleSave} className="rounded-xl border border-[#293238] bg-[#101418] p-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Display Name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
          <Input
            label="M-Pesa / Contact Phone (International format)"
            placeholder="+254 7XX XXX XXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Select
            label="Preferred Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
          >
            <option value="KES">KES (Kenyan Shilling)</option>
            <option value="USD">USD (US Dollar)</option>
            <option value="EUR">EUR (Euro)</option>
            <option value="GBP">GBP (British Pound)</option>
          </Select>
          <Select
            label="Distance Unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value as DistanceUnit)}
          >
            <option value="km">Kilometres (km)</option>
            <option value="mi">Miles (mi)</option>
          </Select>
        </div>

        <div className="space-y-2 border-t border-[#293238] pt-4 text-xs">
          <p className="font-semibold text-[#F5F7F4]">Notification Preferences</p>
          <label className="flex items-center gap-2 text-[#9BA6A4]">
            <input
              type="checkbox"
              checked={notifyReservations}
              onChange={(e) => setNotifyReservations(e.target.checked)}
              className="accent-[#B6F36B]"
            />
            Reservation confirmations &amp; reminders
          </label>
          <label className="flex items-center gap-2 text-[#9BA6A4]">
            <input
              type="checkbox"
              checked={notifySessions}
              onChange={(e) => setNotifySessions(e.target.checked)}
              className="accent-[#B6F36B]"
            />
            Charging session started &amp; completed alerts
          </label>
          <label className="flex items-center gap-2 text-[#9BA6A4]">
            <input
              type="checkbox"
              checked={notifyPayments}
              onChange={(e) => setNotifyPayments(e.target.checked)}
              className="accent-[#B6F36B]"
            />
            Payment &amp; billing receipts
          </label>
        </div>

        <Button type="submit" disabled={saving}>
          {saving ? 'Saving Preferences...' : 'Save Settings'}
        </Button>
      </form>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
