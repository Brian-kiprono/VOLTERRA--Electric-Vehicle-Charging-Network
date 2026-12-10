import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_INTEGRATION_CATALOG,
  DEMO_CONNECTORS,
  DEMO_EVSES,
  DEMO_NETWORKS,
  DEMO_STATIONS,
  DEMO_TARIFFS,
} from '../data/demoDataset';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  AuditLog,
  ChargingNetwork,
  ChargingSession,
  ChargingStation,
  ChargingTransaction,
  Connector,
  CurrencyCode,
  Evse,
  IntegrationConfiguration,
  NotificationItem,
  OperatorOrganization,
  PaymentRecord,
  PlatformSetting,
  ReportCategory,
  ReportStatus,
  Reservation,
  SavedJourney,
  SavedStation,
  StationReport,
  Tariff,
  UserAccount,
  UserProfile,
  UserRole,
  Vehicle,
} from '../types/volterra';
import { FIELD_LIMITS, ID_PATTERN } from '../types/volterra';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function assertValidId(id: string): void {
  if (!id || id.length > FIELD_LIMITS.idMax || !ID_PATTERN.test(id)) {
    throw new Error('Invalid identifier format.');
  }
}

// -----------------------------------------------------------------------------
// Public Stations & Infrastructure Discovery
// -----------------------------------------------------------------------------
export async function fetchApprovedStations(includeDemoFallback = true): Promise<ChargingStation[]> {
  if (!db) {
    return includeDemoFallback ? DEMO_STATIONS : [];
  }
  const path = 'stations';
  try {
    const q = query(
      collection(db, path),
      where('approvalStatus', '==', 'approved'),
      orderBy('maxPowerKw', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    const firestoreStations = snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as ChargingStation),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });

    if (!includeDemoFallback) {
      return firestoreStations;
    }

    // Merge Firestore stations with demonstration records without duplicating IDs
    const existingIds = new Set(firestoreStations.map((s) => s.id));
    const mergedDemo = DEMO_STATIONS.filter((s) => !existingIds.has(s.id));
    return [...firestoreStations, ...mergedDemo];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStationById(stationId: string): Promise<ChargingStation | null> {
  assertValidId(stationId);
  if (db) {
    const path = `stations/${stationId}`;
    try {
      const snap = await getDoc(doc(db, 'stations', stationId));
      if (snap.exists()) {
        const data = snap.data();
        return {
          ...(data as ChargingStation),
          id: snap.id,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      }
    } catch (error) {
      // Fallback to demo record only if stationId is a known demo station
      const demo = DEMO_STATIONS.find((s) => s.id === stationId);
      if (demo) return demo;
      handleFirestoreError(error, OperationType.GET, path);
    }
  }
  return DEMO_STATIONS.find((s) => s.id === stationId) ?? null;
}

export async function fetchStationHardware(stationId: string): Promise<{
  evses: Evse[];
  connectors: Connector[];
  tariffs: Tariff[];
}> {
  if (!db) {
    return {
      evses: DEMO_EVSES.filter((e) => e.stationId === stationId),
      connectors: DEMO_CONNECTORS.filter((c) => c.stationId === stationId),
      tariffs: DEMO_TARIFFS.filter((t) => t.stationId === stationId),
    };
  }
  try {
    const [evseSnap, connSnap, tariffSnap] = await Promise.all([
      getDocs(query(collection(db, 'evses'), where('stationId', '==', stationId), limit(30))),
      getDocs(query(collection(db, 'connectors'), where('stationId', '==', stationId), limit(60))),
      getDocs(query(collection(db, 'tariffs'), where('stationId', '==', stationId), limit(10))),
    ]);

    const evses = evseSnap.docs.map((d) => ({
      ...(d.data() as Evse),
      id: d.id,
      updatedAt: toIsoString(d.data().updatedAt),
    }));
    const connectors = connSnap.docs.map((d) => ({
      ...(d.data() as Connector),
      id: d.id,
      updatedAt: toIsoString(d.data().updatedAt),
    }));
    const tariffs = tariffSnap.docs.map((d) => ({
      ...(d.data() as Tariff),
      id: d.id,
      updatedAt: toIsoString(d.data().updatedAt),
    }));

    return {
      evses: evses.length > 0 ? evses : DEMO_EVSES.filter((e) => e.stationId === stationId),
      connectors:
        connectors.length > 0 ? connectors : DEMO_CONNECTORS.filter((c) => c.stationId === stationId),
      tariffs: tariffs.length > 0 ? tariffs : DEMO_TARIFFS.filter((t) => t.stationId === stationId),
    };
  } catch {
    return {
      evses: DEMO_EVSES.filter((e) => e.stationId === stationId),
      connectors: DEMO_CONNECTORS.filter((c) => c.stationId === stationId),
      tariffs: DEMO_TARIFFS.filter((t) => t.stationId === stationId),
    };
  }
}

export async function fetchChargingNetworks(): Promise<ChargingNetwork[]> {
  if (!db) return DEMO_NETWORKS;
  try {
    const snap = await getDocs(query(collection(db, 'chargingNetworks'), limit(30)));
    const nets = snap.docs.map((d) => ({
      ...(d.data() as ChargingNetwork),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
    const ids = new Set(nets.map((n) => n.id));
    return [...nets, ...DEMO_NETWORKS.filter((d) => !ids.has(d.id))];
  } catch {
    return DEMO_NETWORKS;
  }
}

// -----------------------------------------------------------------------------
// User Account & Preferences
// -----------------------------------------------------------------------------
export async function ensureUserDocuments(params: {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  requestedRole?: 'driver' | 'owner';
}): Promise<{ account: UserAccount; profile: UserProfile; isAdmin: boolean }> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  assertValidId(params.uid);
  const userRef = doc(db, 'users', params.uid);
  const profileRef = doc(db, 'userProfiles', params.uid);
  const adminRef = doc(db, 'admins', params.uid);

  try {
    const [userSnap, profileSnap, adminSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(profileRef),
      getDoc(adminRef),
    ]);

    let account: UserAccount;
    if (!userSnap.exists()) {
      const safeName = (params.displayName || params.email.split('@')[0] || 'Driver').slice(
        0,
        FIELD_LIMITS.displayNameMax
      );
      const role: UserRole = params.requestedRole === 'owner' ? 'owner' : 'driver';
      const payload = {
        uid: params.uid,
        email: params.email.slice(0, 254),
        displayName: safeName,
        role,
        status: 'active' as const,
        ...(params.photoUrl ? { photoUrl: params.photoUrl.slice(0, 512) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      account = {
        uid: params.uid,
        email: payload.email,
        displayName: safeName,
        role,
        status: 'active',
        photoUrl: params.photoUrl,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } else {
      const data = userSnap.data();
      account = {
        ...(data as UserAccount),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    }

    let profile: UserProfile;
    if (!profileSnap.exists()) {
      const profilePayload = {
        uid: params.uid,
        preferredCurrency: 'KES' as CurrencyCode,
        distanceUnit: 'km' as const,
        notifyReservations: true,
        notifySessions: true,
        notifyPayments: true,
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, profilePayload);
      profile = {
        ...profilePayload,
        updatedAt: new Date().toISOString(),
      };
    } else {
      const data = profileSnap.data();
      profile = {
        ...(data as UserProfile),
        updatedAt: toIsoString(data.updatedAt),
      };
    }

    const isAdminFlag = adminSnap.exists() || account.role === 'admin';
    return { account, profile, isAdmin: isAdminFlag };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${params.uid}`);
  }
}

export async function updateUserAccountName(uid: string, displayName: string): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  assertValidId(uid);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.trim().slice(0, FIELD_LIMITS.displayNameMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Pick<
    UserProfile,
    'preferredCurrency' | 'distanceUnit' | 'phoneNumber' | 'notifyReservations' | 'notifySessions' | 'notifyPayments'
  >
): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  assertValidId(uid);
  const path = `userProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'userProfiles', uid), {
      preferredCurrency: updates.preferredCurrency,
      distanceUnit: updates.distanceUnit,
      ...(updates.phoneNumber !== undefined ? { phoneNumber: updates.phoneNumber.slice(0, 32) } : {}),
      notifyReservations: updates.notifyReservations,
      notifySessions: updates.notifySessions,
      notifyPayments: updates.notifyPayments,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Driver Vehicles
// -----------------------------------------------------------------------------
export async function fetchUserVehicles(uid: string): Promise<Vehicle[]> {
  if (!db) return [];
  const path = 'vehicles';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Vehicle),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveVehicle(
  uid: string,
  vehicle: Omit<Vehicle, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<Vehicle> {
  if (!db) throw new Error('Firestore not configured');
  const id = existingId || generateId('veh');
  assertValidId(id);
  const path = `vehicles/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'vehicles', id), {
        nickname: vehicle.nickname.slice(0, FIELD_LIMITS.vehicleNicknameMax),
        manufacturer: vehicle.manufacturer.slice(0, 60),
        model: vehicle.model.slice(0, 80),
        modelYear: Number(vehicle.modelYear),
        batteryCapacityKwh: Number(vehicle.batteryCapacityKwh),
        ...(vehicle.batteryChemistry ? { batteryChemistry: vehicle.batteryChemistry.slice(0, 40) } : {}),
        connectors: vehicle.connectors.slice(0, 7),
        maxAcKw: Number(vehicle.maxAcKw),
        maxDcKw: Number(vehicle.maxDcKw),
        consumptionKwhPer100km: Number(vehicle.consumptionKwhPer100km),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'vehicles', id), {
        id,
        ownerId: uid,
        nickname: vehicle.nickname.slice(0, FIELD_LIMITS.vehicleNicknameMax),
        manufacturer: vehicle.manufacturer.slice(0, 60),
        model: vehicle.model.slice(0, 80),
        modelYear: Number(vehicle.modelYear),
        batteryCapacityKwh: Number(vehicle.batteryCapacityKwh),
        ...(vehicle.batteryChemistry ? { batteryChemistry: vehicle.batteryChemistry.slice(0, 40) } : {}),
        connectors: vehicle.connectors.slice(0, 7),
        maxAcKw: Number(vehicle.maxAcKw),
        maxDcKw: Number(vehicle.maxDcKw),
        consumptionKwhPer100km: Number(vehicle.consumptionKwhPer100km),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...vehicle,
      id,
      ownerId: uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeVehicle(vehicleId: string): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  assertValidId(vehicleId);
  const path = `vehicles/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Saved Stations & Journeys
// -----------------------------------------------------------------------------
export async function fetchSavedStations(uid: string): Promise<SavedStation[]> {
  if (!db) return [];
  const path = 'savedStations';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as SavedStation),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleSavedStation(
  uid: string,
  station: ChargingStation,
  currentlySavedId?: string
): Promise<SavedStation | null> {
  if (!db) throw new Error('Firestore not configured');
  if (currentlySavedId) {
    assertValidId(currentlySavedId);
    try {
      await deleteDoc(doc(db, 'savedStations', currentlySavedId));
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `savedStations/${currentlySavedId}`);
    }
  }
  const id = `sav_${uid.slice(0, 12)}_${station.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
  assertValidId(id);
  try {
    await setDoc(doc(db, 'savedStations', id), {
      id,
      userId: uid,
      stationId: station.id,
      stationName: station.name.slice(0, 120),
      city: station.city.slice(0, 80),
      createdAt: serverTimestamp(),
    });
    return {
      id,
      userId: uid,
      stationId: station.id,
      stationName: station.name,
      city: station.city,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `savedStations/${id}`);
  }
}

export async function fetchSavedJourneys(uid: string): Promise<SavedJourney[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'savedJourneys'), where('userId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as SavedJourney),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'savedJourneys');
  }
}

export async function saveJourney(
  uid: string,
  journey: Omit<SavedJourney, 'id' | 'userId' | 'createdAt'>
): Promise<SavedJourney> {
  if (!db) throw new Error('Firestore not configured');
  const id = generateId('jrn');
  assertValidId(id);
  try {
    await setDoc(doc(db, 'savedJourneys', id), {
      id,
      userId: uid,
      name: journey.name.slice(0, 120),
      originLabel: journey.originLabel.slice(0, 120),
      destinationLabel: journey.destinationLabel.slice(0, 120),
      originLat: journey.originLat,
      originLng: journey.originLng,
      destLat: journey.destLat,
      destLng: journey.destLng,
      createdAt: serverTimestamp(),
    });
    return { ...journey, id, userId: uid, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `savedJourneys/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Reservations (Atomic Transaction preventing double-booking)
// -----------------------------------------------------------------------------
export async function fetchUserReservations(uid: string): Promise<Reservation[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'reservations'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Reservation),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reservations');
  }
}

export async function createReservation(params: {
  uid: string;
  station: ChargingStation;
  connectorId: string;
  connectorStandard: string;
  startTime: string;
  endTime: string;
}): Promise<Reservation> {
  if (!db) throw new Error('Firestore not configured');
  const firestoreDb = db;
  if (!params.station.supportsReservations) {
    throw new Error('This station does not support advance connector reservations.');
  }

  const id = generateId('res');
  assertValidId(id);
  const fee = params.station.currency === 'KES' ? 100 : 1;

  try {
    await runTransaction(firestoreDb, async (tx) => {
      const stationSnap = await tx.get(doc(firestoreDb, 'stations', params.station.id));
      if (!stationSnap.exists()) {
        throw new Error(
          'Station must exist in Firestore to reserve. Seed demonstration stations into Firestore first.'
        );
      }
      tx.set(doc(firestoreDb, 'reservations', id), {
        id,
        userId: params.uid,
        stationId: params.station.id,
        stationName: params.station.name.slice(0, 120),
        connectorId: params.connectorId,
        connectorStandard: params.connectorStandard.slice(0, 32),
        startTime: params.startTime,
        endTime: params.endTime,
        reservationFee: fee,
        currency: params.station.currency,
        status: 'confirmed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await createNotification(params.uid, {
      type: 'reservation',
      title: 'Reservation Confirmed',
      body: `Connector ${params.connectorStandard} reserved at ${params.station.name}.`,
    });

    return {
      id,
      userId: params.uid,
      stationId: params.station.id,
      stationName: params.station.name,
      connectorId: params.connectorId,
      connectorStandard: params.connectorStandard as Reservation['connectorStandard'],
      startTime: params.startTime,
      endTime: params.endTime,
      reservationFee: fee,
      currency: params.station.currency,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reservations/${id}`);
  }
}

export async function cancelReservation(reservation: Reservation): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  assertValidId(reservation.id);
  try {
    await updateDoc(doc(db, 'reservations', reservation.id), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}

// -----------------------------------------------------------------------------
// Simulated Charging Sessions & Transactions (Explicitly labeled isSimulation: true)
// -----------------------------------------------------------------------------
export async function fetchUserSessions(uid: string): Promise<ChargingSession[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'chargingSessions'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as ChargingSession),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'chargingSessions');
  }
}

export async function recordSimulatedSessionCompletion(params: {
  uid: string;
  station: ChargingStation;
  connectorId: string;
  connectorStandard: string;
  energyDeliveredKwh: number;
  currentPowerKw: number;
  estimatedCost: number;
  startSoc: number;
  targetSoc: number;
  currentSoc: number;
}): Promise<{ session: ChargingSession; transaction: ChargingTransaction }> {
  if (!db) throw new Error('Firestore not configured');
  const sessionId = generateId('sess');
  const txId = generateId('cdr');
  const payId = generateId('pay');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'chargingSessions', sessionId), {
      id: sessionId,
      userId: params.uid,
      stationId: params.station.id,
      stationName: params.station.name.slice(0, 120),
      connectorId: params.connectorId,
      connectorStandard: params.connectorStandard,
      status: 'completed',
      isSimulation: true,
      energyDeliveredKwh: Number(params.energyDeliveredKwh.toFixed(2)),
      currentPowerKw: Number(params.currentPowerKw.toFixed(1)),
      estimatedCost: Number(params.estimatedCost.toFixed(2)),
      currency: params.station.currency,
      startSoc: params.startSoc,
      targetSoc: params.targetSoc,
      currentSoc: params.currentSoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'chargingTransactions', txId), {
      id: txId,
      sessionId,
      userId: params.uid,
      stationId: params.station.id,
      energyKwh: Number(params.energyDeliveredKwh.toFixed(2)),
      totalAmount: Number(params.estimatedCost.toFixed(2)),
      currency: params.station.currency,
      paymentStatus: 'demo',
      isSimulation: true,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'payments', payId), {
      id: payId,
      userId: params.uid,
      sessionId,
      provider: 'demo',
      amount: Number(params.estimatedCost.toFixed(2)),
      currency: params.station.currency,
      status: 'demo_completed',
      idempotencyKey: `demo_${sessionId}`,
      isSimulation: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    await createNotification(params.uid, {
      type: 'session',
      title: 'Simulated Charging Session Completed',
      body: `Delivered ${params.energyDeliveredKwh.toFixed(1)} kWh (Simulation Mode) at ${params.station.name}.`,
    });

    const nowIso = new Date().toISOString();
    return {
      session: {
        id: sessionId,
        userId: params.uid,
        stationId: params.station.id,
        stationName: params.station.name,
        connectorId: params.connectorId,
        connectorStandard: params.connectorStandard as ChargingSession['connectorStandard'],
        status: 'completed',
        isSimulation: true,
        energyDeliveredKwh: params.energyDeliveredKwh,
        currentPowerKw: params.currentPowerKw,
        estimatedCost: params.estimatedCost,
        currency: params.station.currency,
        startSoc: params.startSoc,
        targetSoc: params.targetSoc,
        currentSoc: params.currentSoc,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      transaction: {
        id: txId,
        sessionId,
        userId: params.uid,
        stationId: params.station.id,
        energyKwh: params.energyDeliveredKwh,
        totalAmount: params.estimatedCost,
        currency: params.station.currency,
        paymentStatus: 'demo',
        isSimulation: true,
        createdAt: nowIso,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chargingSessions/${sessionId}`);
  }
}

export async function fetchUserTransactions(uid: string): Promise<ChargingTransaction[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'chargingTransactions'), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as ChargingTransaction),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'chargingTransactions');
  }
}

export async function fetchUserPayments(uid: string): Promise<PaymentRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'payments'), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as PaymentRecord),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

// -----------------------------------------------------------------------------
// Notifications & Station Reports
// -----------------------------------------------------------------------------
export async function fetchNotifications(uid: string): Promise<NotificationItem[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as NotificationItem),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function createNotification(
  uid: string,
  item: Omit<NotificationItem, 'id' | 'userId' | 'read' | 'createdAt'>
): Promise<void> {
  if (!db) return;
  const id = generateId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      userId: uid,
      type: item.type,
      title: item.title.slice(0, 120),
      body: item.body.slice(0, 400),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationRead(item: NotificationItem): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'notifications', item.id), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${item.id}`);
  }
}

export async function submitStationReport(params: {
  uid: string;
  station: ChargingStation;
  category: ReportCategory;
  description: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  const id = generateId('rep');
  try {
    await setDoc(doc(db, 'stationReports', id), {
      id,
      reporterUid: params.uid,
      stationId: params.station.id,
      stationName: params.station.name.slice(0, 120),
      category: params.category,
      description: params.description.trim().slice(0, FIELD_LIMITS.descriptionMax),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stationReports/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Operator & Owner Management
// -----------------------------------------------------------------------------
export async function fetchOperatorStations(uid: string): Promise<ChargingStation[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'stations'),
      where('ownerUid', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as ChargingStation),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stations');
  }
}

export async function createOrUpdateStation(
  uid: string,
  isAdminUser: boolean,
  stationInput: Omit<ChargingStation, 'id' | 'ownerUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'>,
  existing?: ChargingStation
): Promise<ChargingStation> {
  if (!db) throw new Error('Firestore not configured');
  const id = existing?.id || generateId('st');
  assertValidId(id);

  try {
    if (existing) {
      await updateDoc(doc(db, 'stations', id), {
        name: stationInput.name.slice(0, FIELD_LIMITS.stationNameMax),
        operatorName: stationInput.operatorName.slice(0, 100),
        address: stationInput.address.slice(0, FIELD_LIMITS.addressMax),
        city: stationInput.city.slice(0, 80),
        country: stationInput.country.slice(0, 80),
        latitude: Number(stationInput.latitude),
        longitude: Number(stationInput.longitude),
        status: stationInput.status,
        availabilityFreshness: stationInput.availabilityFreshness,
        operatingHours: (stationInput.operatingHours || 'Open 24 hours').slice(0, 80),
        is24Hours: stationInput.is24Hours,
        supportsReservations: stationInput.supportsReservations,
        maxPowerKw: Number(stationInput.maxPowerKw),
        totalConnectors: Number(stationInput.totalConnectors),
        availableConnectors: Number(stationInput.availableConnectors),
        pricePerKwh: Number(stationInput.pricePerKwh),
        currency: stationInput.currency,
        idleFeePerMin: Number(stationInput.idleFeePerMin ?? 0),
        amenities: (stationInput.amenities ?? []).slice(0, 16),
        connectorTypes: stationInput.connectorTypes.slice(0, 10),
        paymentMethods: stationInput.paymentMethods.slice(0, 10),
        accessibilityFeatures: (stationInput.accessibilityFeatures ?? []).slice(0, 10),
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        ...stationInput,
        id,
        updatedAt: new Date().toISOString(),
      };
    }

    const approvalStatus = isAdminUser ? 'approved' : 'pending';
    await setDoc(doc(db, 'stations', id), {
      id,
      ownerUid: uid,
      networkId: stationInput.networkId || 'net-volterra-ke',
      name: stationInput.name.slice(0, FIELD_LIMITS.stationNameMax),
      operatorName: stationInput.operatorName.slice(0, 100),
      address: stationInput.address.slice(0, FIELD_LIMITS.addressMax),
      city: stationInput.city.slice(0, 80),
      country: stationInput.country.slice(0, 80),
      latitude: Number(stationInput.latitude),
      longitude: Number(stationInput.longitude),
      status: stationInput.status,
      approvalStatus,
      dataSource: stationInput.dataSource,
      availabilityFreshness: stationInput.availabilityFreshness,
      operatingHours: (stationInput.operatingHours || 'Open 24 hours').slice(0, 80),
      is24Hours: stationInput.is24Hours,
      supportsReservations: stationInput.supportsReservations,
      maxPowerKw: Number(stationInput.maxPowerKw),
      totalConnectors: Number(stationInput.totalConnectors),
      availableConnectors: Number(stationInput.availableConnectors),
      pricePerKwh: Number(stationInput.pricePerKwh),
      currency: stationInput.currency,
      idleFeePerMin: Number(stationInput.idleFeePerMin ?? 0),
      amenities: (stationInput.amenities ?? []).slice(0, 16),
      connectorTypes: stationInput.connectorTypes.slice(0, 10),
      paymentMethods: stationInput.paymentMethods.slice(0, 10),
      accessibilityFeatures: (stationInput.accessibilityFeatures ?? []).slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...stationInput,
      id,
      ownerUid: uid,
      approvalStatus,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, `stations/${id}`);
  }
}

export async function createOperatorOrganization(
  uid: string,
  input: Pick<OperatorOrganization, 'name' | 'contactEmail' | 'country'>
): Promise<OperatorOrganization> {
  if (!db) throw new Error('Firestore not configured');
  const id = generateId('org');
  try {
    await setDoc(doc(db, 'operatorOrganizations', id), {
      id,
      name: input.name.slice(0, 120),
      ownerUid: uid,
      contactEmail: input.contactEmail.slice(0, 254),
      country: input.country.slice(0, 64),
      verificationStatus: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      name: input.name,
      ownerUid: uid,
      contactEmail: input.contactEmail,
      country: input.country,
      verificationStatus: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `operatorOrganizations/${id}`);
  }
}

export async function fetchMyOrganizations(uid: string): Promise<OperatorOrganization[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'operatorOrganizations'), where('ownerUid', '==', uid), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as OperatorOrganization),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'operatorOrganizations');
  }
}

export async function saveOperatorEvse(
  uid: string,
  input: Omit<Evse, 'id' | 'ownerUid' | 'updatedAt' | 'lastHeartbeatAt'>,
  existingId?: string
): Promise<Evse> {
  if (!db) throw new Error('Firestore not configured');
  const id = existingId || generateId('evse');
  assertValidId(id);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'evses', id), {
        evseIdStandard: input.evseIdStandard.slice(0, 64),
        ...(input.hardwareVendor ? { hardwareVendor: input.hardwareVendor.slice(0, 64) } : {}),
        ...(input.ocppChargePointId ? { ocppChargePointId: input.ocppChargePointId.slice(0, 64) } : {}),
        status: input.status,
        dataSource: input.dataSource,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'evses', id), {
        id,
        stationId: input.stationId,
        ownerUid: uid,
        evseIdStandard: input.evseIdStandard.slice(0, 64),
        ...(input.hardwareVendor ? { hardwareVendor: input.hardwareVendor.slice(0, 64) } : {}),
        ...(input.ocppChargePointId ? { ocppChargePointId: input.ocppChargePointId.slice(0, 64) } : {}),
        status: input.status,
        dataSource: input.dataSource,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...input, id, ownerUid: uid, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `evses/${id}`);
  }
}

export async function saveOperatorConnector(
  uid: string,
  input: Omit<Connector, 'id' | 'ownerUid' | 'updatedAt'>,
  existingId?: string
): Promise<Connector> {
  if (!db) throw new Error('Firestore not configured');
  const id = existingId || generateId('conn');
  assertValidId(id);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'connectors', id), {
        standard: input.standard,
        powerType: input.powerType,
        maxPowerKw: Number(input.maxPowerKw),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'connectors', id), {
        id,
        stationId: input.stationId,
        evseId: input.evseId,
        ownerUid: uid,
        standard: input.standard,
        powerType: input.powerType,
        maxPowerKw: Number(input.maxPowerKw),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...input, id, ownerUid: uid, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `connectors/${id}`);
  }
}

export async function saveOperatorTariff(
  uid: string,
  input: Omit<Tariff, 'id' | 'ownerUid' | 'updatedAt'>,
  existingId?: string
): Promise<Tariff> {
  if (!db) throw new Error('Firestore not configured');
  const id = existingId || generateId('tar');
  assertValidId(id);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'tariffs', id), {
        name: input.name.slice(0, 80),
        currency: input.currency,
        pricePerKwh: Number(input.pricePerKwh),
        connectionFee: Number(input.connectionFee),
        idleFeePerMin: Number(input.idleFeePerMin),
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tariffs', id), {
        id,
        stationId: input.stationId,
        ownerUid: uid,
        name: input.name.slice(0, 80),
        currency: input.currency,
        pricePerKwh: Number(input.pricePerKwh),
        connectionFee: Number(input.connectionFee),
        idleFeePerMin: Number(input.idleFeePerMin),
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...input, id, ownerUid: uid, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, `tariffs/${id}`);
  }
}

export async function fetchOperatorReports(): Promise<StationReport[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'stationReports'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as StationReport),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
      updatedAt: toIsoString(d.data().updatedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stationReports');
  }
}

// -----------------------------------------------------------------------------
// Platform Administration Operations
// -----------------------------------------------------------------------------
export async function fetchAdminOverviewData(): Promise<{
  users: UserAccount[];
  stations: ChargingStation[];
  reports: StationReport[];
  organizations: OperatorOrganization[];
  auditLogs: AuditLog[];
  integrations: IntegrationConfiguration[];
  settings: PlatformSetting | null;
}> {
  if (!db) {
    return {
      users: [],
      stations: DEMO_STATIONS,
      reports: [],
      organizations: [],
      auditLogs: [],
      integrations: DEFAULT_INTEGRATION_CATALOG,
      settings: null,
    };
  }

  try {
    const [usersSnap, stationsSnap, reportsSnap, orgsSnap, logsSnap, intSnap, settingsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'users'), limit(50))),
        getDocs(query(collection(db, 'stations'), limit(100))),
        getDocs(query(collection(db, 'stationReports'), limit(50))),
        getDocs(query(collection(db, 'operatorOrganizations'), limit(50))),
        getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(40))),
        getDocs(query(collection(db, 'integrationConfigurations'), limit(20))),
        getDoc(doc(db, 'platformSettings', 'global')),
      ]);

    return {
      users: usersSnap.docs.map((d) => ({
        ...(d.data() as UserAccount),
        createdAt: toIsoString(d.data().createdAt),
        updatedAt: toIsoString(d.data().updatedAt),
      })),
      stations: stationsSnap.docs.map((d) => ({
        ...(d.data() as ChargingStation),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
        updatedAt: toIsoString(d.data().updatedAt),
      })),
      reports: reportsSnap.docs.map((d) => ({
        ...(d.data() as StationReport),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
        updatedAt: toIsoString(d.data().updatedAt),
      })),
      organizations: orgsSnap.docs.map((d) => ({
        ...(d.data() as OperatorOrganization),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
        updatedAt: toIsoString(d.data().updatedAt),
      })),
      auditLogs: logsSnap.docs.map((d) => ({
        ...(d.data() as AuditLog),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      })),
      integrations:
        intSnap.docs.length > 0
          ? intSnap.docs.map((d) => ({
              ...(d.data() as IntegrationConfiguration),
              id: d.id,
              updatedAt: toIsoString(d.data().updatedAt),
            }))
          : DEFAULT_INTEGRATION_CATALOG,
      settings: settingsSnap.exists()
        ? {
            ...(settingsSnap.data() as PlatformSetting),
            updatedAt: toIsoString(settingsSnap.data().updatedAt),
          }
        : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin-overview');
  }
}

export async function recordAuditLog(
  actorUid: string,
  action: string,
  targetCollection: string,
  targetId: string,
  summary: string
): Promise<void> {
  if (!db) return;
  const id = generateId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid,
      action: action.slice(0, 80),
      targetCollection: targetCollection.slice(0, 64),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, FIELD_LIMITS.summaryMax),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function adminUpdateStationApproval(
  actorUid: string,
  station: ChargingStation,
  approvalStatus: 'approved' | 'rejected'
): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  try {
    await updateDoc(doc(db, 'stations', station.id), {
      approvalStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actorUid,
      `STATION_${approvalStatus.toUpperCase()}`,
      'stations',
      station.id,
      `${approvalStatus} station ${station.name}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stations/${station.id}`);
  }
}

export async function adminUpdateOrganizationVerification(
  actorUid: string,
  org: OperatorOrganization,
  verificationStatus: 'pending' | 'verified' | 'suspended'
): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  try {
    await updateDoc(doc(db, 'operatorOrganizations', org.id), {
      verificationStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actorUid,
      `ORG_${verificationStatus.toUpperCase()}`,
      'operatorOrganizations',
      org.id,
      `Set organization ${org.name} status to ${verificationStatus}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `operatorOrganizations/${org.id}`);
  }
}

export async function adminUpdateUserRole(
  actorUid: string,
  targetUser: UserAccount,
  newRole: UserRole
): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });
    if (newRole === 'admin') {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        grantedAt: serverTimestamp(),
      });
    }
    await recordAuditLog(
      actorUid,
      `USER_ROLE_SET_${newRole.toUpperCase()}`,
      'users',
      targetUser.uid,
      `Changed ${targetUser.email} role to ${newRole}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function adminUpdateReportStatus(
  actorUid: string,
  report: StationReport,
  status: ReportStatus
): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  try {
    await updateDoc(doc(db, 'stationReports', report.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actorUid,
      `REPORT_${status.toUpperCase()}`,
      'stationReports',
      report.id,
      `Marked report on ${report.stationName} as ${status}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stationReports/${report.id}`);
  }
}

export async function adminSavePlatformSettings(
  actorUid: string,
  settings: Omit<PlatformSetting, 'id' | 'updatedAt'>
): Promise<void> {
  if (!db) throw new Error('Firestore not configured');
  try {
    await setDoc(doc(db, 'platformSettings', 'global'), {
      id: 'global',
      defaultCurrency: settings.defaultCurrency,
      defaultRegion: settings.defaultRegion.slice(0, 32),
      allowDemoSimulation: settings.allowDemoSimulation,
      maintenanceMode: settings.maintenanceMode,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actorUid,
      'PLATFORM_SETTINGS_UPDATED',
      'platformSettings',
      'global',
      `Updated default currency to ${settings.defaultCurrency} (${settings.defaultRegion})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/global');
  }
}

/**
 * Explicit admin-only demonstration dataset seeding into Firestore (<= 10 stations per batch, never runs automatically).
 */
export async function adminSeedDemoStationsBatch(actorUid: string): Promise<number> {
  if (!db) throw new Error('Firestore not configured');
  const subset = DEMO_STATIONS.slice(0, 8);
  const batch = writeBatch(db);
  for (const st of subset) {
    batch.set(doc(db, 'stations', st.id), {
      ...st,
      ownerUid: actorUid,
      approvalStatus: 'approved',
      dataSource: 'demonstration',
      availabilityFreshness: 'demonstration',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    await recordAuditLog(
      actorUid,
      'DEMO_STATIONS_SEEDED',
      'stations',
      'batch_demo',
      `Seeded ${subset.length} demonstration stations into Firestore`
    );
    return subset.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'stations/seed');
  }
}

export async function getFreshAuthToken(): Promise<string | null> {
  if (!auth?.currentUser) return null;
  return auth.currentUser.getIdToken();
}
