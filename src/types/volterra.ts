export type UserRole = 'driver' | 'owner' | 'operator' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type CurrencyCode = 'KES' | 'USD' | 'EUR' | 'GBP';
export type DistanceUnit = 'km' | 'mi';

export type ConnectorStandard =
  | 'CCS1'
  | 'CCS2'
  | 'CHAdeMO'
  | 'Type 1'
  | 'Type 2'
  | 'NACS'
  | 'GB/T';

export type PowerType = 'AC' | 'DC';

export type StationStatus =
  | 'available'
  | 'occupied'
  | 'out_of_service'
  | 'temporarily_unavailable'
  | 'unknown';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type DataSourceMode = 'live' | 'verified_imported' | 'demonstration';

export type AvailabilityFreshness =
  | 'live_verified'
  | 'recently_reported'
  | 'unknown'
  | 'demonstration';

export type ReservationStatus =
  | 'confirmed'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'expired';

export type SessionStatus =
  | 'pending'
  | 'starting'
  | 'active'
  | 'paused'
  | 'finishing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type PaymentProvider = 'mpesa' | 'stripe' | 'demo';

export type PaymentStatus =
  | 'pending'
  | 'succeeded'
  | 'failed'
  | 'refunded'
  | 'demo_completed';

export type ReportCategory =
  | 'broken_connector'
  | 'incorrect_pricing'
  | 'incorrect_info'
  | 'access_issue'
  | 'missing_amenity';

export type ReportStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const FIELD_LIMITS = {
  idMax: 128,
  displayNameMax: 100,
  vehicleNicknameMax: 80,
  stationNameMax: 120,
  addressMax: 200,
  descriptionMax: 600,
  summaryMax: 300,
} as const;

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  photoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  preferredCurrency: CurrencyCode;
  distanceUnit: DistanceUnit;
  phoneNumber?: string;
  notifyReservations: boolean;
  notifySessions: boolean;
  notifyPayments: boolean;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  nickname: string;
  manufacturer: string;
  model: string;
  modelYear: number;
  batteryCapacityKwh: number;
  batteryChemistry?: string;
  connectors: ConnectorStandard[];
  maxAcKw: number;
  maxDcKw: number;
  consumptionKwhPer100km: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChargingNetwork {
  id: string;
  name: string;
  ocpiPartyId?: string;
  countryCode: string;
  website?: string;
  supportPhone?: string;
  dataSource: DataSourceMode;
  createdAt: string;
}

export interface OperatorOrganization {
  id: string;
  name: string;
  ownerUid: string;
  contactEmail: string;
  country: string;
  verificationStatus: 'pending' | 'verified' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface ChargingStation {
  id: string;
  name: string;
  ownerUid: string;
  operatorName: string;
  networkId: string;
  address: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  status: StationStatus;
  approvalStatus: ApprovalStatus;
  dataSource: DataSourceMode;
  availabilityFreshness: AvailabilityFreshness;
  lastVerifiedAt?: string;
  operatingHours?: string;
  is24Hours: boolean;
  supportsReservations: boolean;
  maxPowerKw: number;
  totalConnectors: number;
  availableConnectors: number;
  occupiedConnectors?: number;
  pricePerKwh: number;
  currency: CurrencyCode;
  idleFeePerMin?: number;
  amenities?: string[];
  connectorTypes: ConnectorStandard[];
  paymentMethods: string[];
  accessibilityFeatures?: string[];
  contactPhone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Evse {
  id: string;
  stationId: string;
  ownerUid: string;
  evseIdStandard: string;
  hardwareVendor?: string;
  ocppChargePointId?: string;
  status: 'available' | 'occupied' | 'out_of_service' | 'unknown';
  lastHeartbeatAt?: string;
  dataSource: DataSourceMode;
  updatedAt: string;
}

export interface Connector {
  id: string;
  stationId: string;
  evseId: string;
  ownerUid: string;
  standard: ConnectorStandard;
  powerType: PowerType;
  maxPowerKw: number;
  status: 'available' | 'occupied' | 'out_of_service' | 'unknown';
  updatedAt: string;
}

export interface Tariff {
  id: string;
  stationId: string;
  ownerUid: string;
  name: string;
  currency: CurrencyCode;
  pricePerKwh: number;
  connectionFee: number;
  idleFeePerMin: number;
  active: boolean;
  updatedAt: string;
}

export interface Reservation {
  id: string;
  userId: string;
  stationId: string;
  stationName: string;
  connectorId: string;
  connectorStandard: ConnectorStandard;
  startTime: string;
  endTime: string;
  reservationFee: number;
  currency: CurrencyCode;
  status: ReservationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ChargingSession {
  id: string;
  userId: string;
  stationId: string;
  stationName: string;
  connectorId: string;
  connectorStandard: ConnectorStandard;
  status: SessionStatus;
  isSimulation: boolean;
  energyDeliveredKwh: number;
  currentPowerKw: number;
  estimatedCost: number;
  currency: CurrencyCode;
  startSoc?: number;
  targetSoc?: number;
  currentSoc?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChargingTransaction {
  id: string;
  sessionId: string;
  userId: string;
  stationId: string;
  stationName?: string;
  energyKwh: number;
  totalAmount: number;
  currency: CurrencyCode;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded' | 'demo';
  isSimulation: boolean;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  sessionId?: string;
  provider: PaymentProvider;
  amount: number;
  currency: CurrencyCode;
  status: PaymentStatus;
  idempotencyKey: string;
  isSimulation: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavedStation {
  id: string;
  userId: string;
  stationId: string;
  stationName: string;
  city?: string;
  createdAt: string;
}

export interface SavedJourney {
  id: string;
  userId: string;
  name: string;
  originLabel: string;
  destinationLabel: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'reservation' | 'session' | 'payment' | 'station' | 'account';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface StationReport {
  id: string;
  reporterUid: string;
  stationId: string;
  stationName: string;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationConfiguration {
  id: string;
  providerName: string;
  category: 'maps' | 'routing' | 'payments' | 'ocpi' | 'ocpp' | 'notifications' | 'email';
  mode: 'unconfigured' | 'sandbox' | 'production';
  healthStatus: 'ready' | 'awaiting_credentials' | 'degraded';
  description: string;
  requiredEnvVars: string[];
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface PlatformSetting {
  id: string;
  defaultCurrency: CurrencyCode;
  defaultRegion: string;
  allowDemoSimulation: boolean;
  maintenanceMode: boolean;
  updatedAt: string;
}

export interface RouteStop {
  station: ChargingStation;
  distanceFromOriginKm: number;
  arrivalSocPercent: number;
  departureSocPercent: number;
  energyToAddKwh: number;
  chargingMinutes: number;
  estimatedCost: number;
}

export interface PlannedJourney {
  originLabel: string;
  destinationLabel: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  totalDistanceKm: number;
  drivingMinutes: number;
  totalEnergyKwh: number;
  arrivalSocWithoutCharging: number;
  finalArrivalSoc: number;
  stops: RouteStop[];
  geometry: Array<[number, number]>;
  routingMode: 'road_api' | 'approximate_fallback';
  routingProvider: string;
  warningMessage?: string;
}

export interface StationFilterState {
  searchQuery: string;
  maxDistanceKm: number | null;
  networkId: string;
  connectorType: ConnectorStandard | 'ALL';
  minPowerKw: number;
  speedTier: 'ALL' | 'AC' | 'FAST' | 'ULTRA';
  availability: 'ALL' | 'available' | 'occupied';
  maxPricePerKwh: number | null;
  open24HoursOnly: boolean;
  amenity: string;
  accessibleOnly: boolean;
  paymentMethod: string;
  sortBy: 'distance' | 'price' | 'power' | 'availability';
  dataSourceFilter: 'ALL' | DataSourceMode;
}
