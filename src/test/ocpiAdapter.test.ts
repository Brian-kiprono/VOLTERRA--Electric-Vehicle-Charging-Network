import { describe, expect, it } from 'vitest';
import { normalizeOcpiLocationToStation } from '../services/ocpiAdapter';

describe('OCPI 2.2.1 Adapter Normalization', () => {
  it('maps an OCPI Location + EVSEs into a canonical VOLTERRA station record', () => {
    const now = '2026-12-10T10:00:00.000Z';
    const station = normalizeOcpiLocationToStation(
      {
        country_code: 'KE',
        party_id: 'VLT',
        id: 'NBO-HUB-01',
        name: 'Sarit Centre Fast Hub',
        address: 'Karuna Rd, Westlands',
        city: 'Nairobi',
        country: 'KEN',
        coordinates: { latitude: '-1.2614', longitude: '36.8019' },
        opening_times: { twentyfourseven: true },
        last_updated: now,
        evses: [
          {
            uid: 'EVSE-01',
            evse_id: 'KE*VLT*E0001',
            status: 'AVAILABLE',
            last_updated: now,
            connectors: [
              {
                id: '1',
                standard: 'IEC_62196_T2_COMBO',
                format: 'CABLE',
                power_type: 'DC',
                max_voltage: 800,
                max_amperage: 200,
                max_electric_power: 150000,
                last_updated: now,
              },
            ],
          },
          {
            uid: 'EVSE-02',
            evse_id: 'KE*VLT*E0002',
            status: 'CHARGING',
            last_updated: now,
            connectors: [
              {
                id: '1',
                standard: 'IEC_62196_T2',
                format: 'SOCKET',
                power_type: 'AC_3_PHASE',
                max_voltage: 400,
                max_amperage: 32,
                max_electric_power: 22000,
                last_updated: now,
              },
            ],
          },
        ],
      },
      'KES',
      42
    );

    expect(station.id).toBe('ocpi-vlt-NBO-HUB-01');
    expect(station.maxPowerKw).toBe(150);
    expect(station.totalConnectors).toBe(2);
    expect(station.availableConnectors).toBe(1);
    expect(station.occupiedConnectors).toBe(1);
    expect(station.connectorTypes).toContain('CCS2');
    expect(station.connectorTypes).toContain('Type 2');
    expect(station.dataSource).toBe('live');
  });
});
