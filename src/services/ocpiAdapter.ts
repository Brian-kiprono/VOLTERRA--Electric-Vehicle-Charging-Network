import type {
  ChargingStation,
  ConnectorStandard,
  CurrencyCode,
  StationStatus,
} from '../types/volterra';

/**
 * OCPI 2.2.1 Canonical Location / EVSE / Connector Adapter Interfaces
 * Ensures VOLTERRA's internal Firestore schema remains independent of any single roaming partner.
 */
export interface OcpiConnector {
  id: string;
  standard:
    | 'IEC_62196_T2'
    | 'IEC_62196_T2_COMBO'
    | 'IEC_62196_T1'
    | 'IEC_62196_T1_COMBO'
    | 'CHADEMO'
    | 'TESLA_S'
    | 'GBT_DC';
  format: 'SOCKET' | 'CABLE';
  power_type: 'AC_1_PHASE' | 'AC_3_PHASE' | 'DC';
  max_voltage: number;
  max_amperage: number;
  max_electric_power?: number;
  tariff_ids?: string[];
  last_updated: string;
}

export interface OcpiEvse {
  uid: string;
  evse_id?: string;
  status: 'AVAILABLE' | 'CHARGING' | 'INOPERATIVE' | 'OUTOFORDER' | 'RESERVED' | 'UNKNOWN';
  connectors: OcpiConnector[];
  last_updated: string;
}

export interface OcpiLocation {
  country_code: string;
  party_id: string;
  id: string;
  name?: string;
  address: string;
  city: string;
  country: string;
  coordinates: {
    latitude: string;
    longitude: string;
  };
  evses?: OcpiEvse[];
  operator?: { name: string };
  opening_times?: { twentyfourseven: boolean };
  last_updated: string;
}

export function mapOcpiConnectorStandard(standard: OcpiConnector['standard']): ConnectorStandard {
  switch (standard) {
    case 'IEC_62196_T2_COMBO':
      return 'CCS2';
    case 'IEC_62196_T1_COMBO':
      return 'CCS1';
    case 'IEC_62196_T2':
      return 'Type 2';
    case 'IEC_62196_T1':
      return 'Type 1';
    case 'CHADEMO':
      return 'CHAdeMO';
    case 'TESLA_S':
      return 'NACS';
    case 'GBT_DC':
      return 'GB/T';
  }
}

export function mapOcpiStatus(evses: OcpiEvse[] | undefined): StationStatus {
  if (!evses || evses.length === 0) return 'unknown';
  if (evses.some((e) => e.status === 'AVAILABLE')) return 'available';
  if (evses.some((e) => e.status === 'CHARGING' || e.status === 'RESERVED')) return 'occupied';
  if (evses.every((e) => e.status === 'OUTOFORDER' || e.status === 'INOPERATIVE')) {
    return 'out_of_service';
  }
  return 'unknown';
}

export function normalizeOcpiLocationToStation(
  loc: OcpiLocation,
  defaultCurrency: CurrencyCode = 'KES',
  defaultPricePerKwh = 50
): ChargingStation {
  const evses = loc.evses ?? [];
  const allConnectors = evses.flatMap((e) => e.connectors);
  const connectorTypes = Array.from(
    new Set(allConnectors.map((c) => mapOcpiConnectorStandard(c.standard)))
  );
  const maxPowerKw = allConnectors.reduce((max, c) => {
    const kw = c.max_electric_power
      ? c.max_electric_power / 1000
      : (c.max_voltage * c.max_amperage) / 1000;
    return Math.max(max, Math.round(kw));
  }, 22);

  const availableConnectors = evses.filter((e) => e.status === 'AVAILABLE').length;
  const occupiedConnectors = evses.filter((e) => e.status === 'CHARGING').length;

  return {
    id: `ocpi-${loc.party_id.toLowerCase()}-${loc.id}`,
    name: loc.name || `${loc.city} Partner Station`,
    ownerUid: `ocpi-${loc.party_id.toLowerCase()}`,
    operatorName: loc.operator?.name || loc.party_id,
    networkId: `net-ocpi-${loc.party_id.toLowerCase()}`,
    address: loc.address,
    city: loc.city,
    country: loc.country,
    latitude: Number(loc.coordinates.latitude),
    longitude: Number(loc.coordinates.longitude),
    status: mapOcpiStatus(evses),
    approvalStatus: 'approved',
    dataSource: 'live',
    availabilityFreshness: 'live_verified',
    lastVerifiedAt: loc.last_updated,
    operatingHours: loc.opening_times?.twentyfourseven ? 'Open 24 hours' : 'Standard hours',
    is24Hours: Boolean(loc.opening_times?.twentyfourseven),
    supportsReservations: false,
    maxPowerKw,
    totalConnectors: Math.max(1, evses.length),
    availableConnectors,
    occupiedConnectors,
    pricePerKwh: defaultPricePerKwh,
    currency: defaultCurrency,
    connectorTypes: connectorTypes.length > 0 ? connectorTypes : ['CCS2'],
    paymentMethods: ['OCPI Roaming'],
    createdAt: loc.last_updated,
    updatedAt: loc.last_updated,
  };
}
