import { describe, expect, it } from 'vitest';
import {
  calculateChargingEstimate,
  formatCurrency,
  formatDistance,
  haversineKm,
  isVehicleCompatibleWithStation,
  planChargingStopsAlongRoute,
  recommendStations,
} from '../lib/evCalculations';
import { DEMO_STATIONS, VEHICLE_REFERENCE_PRESETS } from '../data/demoDataset';

describe('VOLTERRA EV Calculations & Routing Logic', () => {
  it('computes taper-aware charging energy, time, and KES cost accurately', () => {
    const vehicle = VEHICLE_REFERENCE_PRESETS[0]; // BYD Atto 3 (60.48 kWh, 88 kW DC)
    const station = DEMO_STATIONS[0]; // 150 kW CCS2

    const estimate = calculateChargingEstimate({
      batteryCapacityKwh: vehicle.batteryCapacityKwh,
      currentSocPercent: 20,
      targetSocPercent: 90,
      chargerPowerKw: station.maxPowerKw,
      vehicleMaxPowerKw: vehicle.maxDcKw,
      pricePerKwh: station.pricePerKwh,
      currency: 'KES',
    });

    // Usable battery delta = 70% of 60.48 = 42.34 kWh; gross grid energy with 92% efficiency ~46.02 kWh
    expect(estimate.requiredEnergyKwh).toBeCloseTo(42.34, 1);
    expect(estimate.grossEnergyFromGridKwh).toBeGreaterThan(estimate.requiredEnergyKwh);
    expect(estimate.taperApplied).toBe(true);
    expect(estimate.estimatedMinutes).toBeGreaterThan(20);
    expect(estimate.effectivePeakPowerKw).toBeLessThanOrEqual(vehicle.maxDcKw);
    expect(estimate.totalEstimatedCost).toBeCloseTo(
      estimate.requiredEnergyKwh * station.pricePerKwh,
      0
    );
  });

  it('formats KES and international currencies cleanly', () => {
    expect(formatCurrency(1250, 'KES')).toMatch(/Ksh|KES/);
    expect(formatCurrency(24.5, 'USD')).toContain('$');
    expect(formatDistance(100, 'km')).toBe('100.0 km');
    expect(formatDistance(100, 'mi')).toBe('62.1 mi');
  });

  it('calculates Nairobi to Mombasa geodesic distance within expected corridor range', () => {
    const dist = haversineKm(-1.286389, 36.817223, -4.0435, 39.6682);
    expect(dist).toBeGreaterThan(430);
    expect(dist).toBeLessThan(460);
  });

  const testVehicle = {
    ...VEHICLE_REFERENCE_PRESETS[0],
    id: 'veh-test-1',
    ownerId: 'user-test-1',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  it('recommends compatible available stations prioritized over incompatible ones', () => {
    const recs = recommendStations(DEMO_STATIONS, -1.2647, 36.8019, testVehicle, 5);

    expect(recs.length).toBeGreaterThan(0);
    expect(isVehicleCompatibleWithStation(testVehicle, recs[0].station)).toBe(true);
    expect(recs[0].station.status).toBe('available');
  });

  it('plans charging stops along Nairobi to Mombasa route without dropping below safety reserve', () => {
    const plan = planChargingStopsAlongRoute({
      originLabel: 'Nairobi CBD',
      destinationLabel: 'Mombasa CBD',
      originLat: -1.286389,
      originLng: 36.817223,
      destLat: -4.0435,
      destLng: 39.6682,
      roadDistanceKm: 485,
      drivingMinutes: 410,
      geometry: [
        [36.817223, -1.286389],
        [38.1669, -2.6897], // Mtito Andei corridor
        [39.6682, -4.0435],
      ],
      routingMode: 'road_api',
      routingProvider: 'OSRM',
      startSocPercent: 80,
      desiredArrivalSocPercent: 20,
      minReservePercent: 15,
      vehicle: testVehicle,
      stations: DEMO_STATIONS,
    });

    expect(plan.stops.length).toBeGreaterThanOrEqual(1);
    expect(plan.finalArrivalSoc).toBeGreaterThanOrEqual(15);
  });
});
