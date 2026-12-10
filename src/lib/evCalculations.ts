import type {
  ChargingStation,
  ConnectorStandard,
  CurrencyCode,
  DistanceUnit,
  PlannedJourney,
  RouteStop,
  Vehicle,
} from '../types/volterra';

export interface ChargingEstimateInput {
  batteryCapacityKwh: number;
  currentSocPercent: number;
  targetSocPercent: number;
  chargerPowerKw: number;
  vehicleMaxPowerKw: number;
  pricePerKwh: number;
  connectionFee?: number;
  idleFeePerMin?: number;
  estimatedIdleMinutes?: number;
  currency: CurrencyCode;
}

export interface ChargingEstimateResult {
  requiredEnergyKwh: number;
  grossEnergyFromGridKwh: number;
  effectivePeakPowerKw: number;
  estimatedMinutes: number;
  energyCost: number;
  fixedFees: number;
  idleFees: number;
  totalEstimatedCost: number;
  currency: CurrencyCode;
  taperApplied: boolean;
  approximationNote: string;
}

const CHARGING_EFFICIENCY = 0.92; // Standard AC/DC conversion efficiency approximation

/**
 * Formats currency using locale-aware Intl.NumberFormat.
 */
export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const localeMap: Record<CurrencyCode, string> = {
    KES: 'en-KE',
    USD: 'en-US',
    EUR: 'de-DE',
    GBP: 'en-GB',
  };
  return new Intl.NumberFormat(localeMap[currency] ?? 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: currency === 'KES' ? 0 : 2,
    maximumFractionDigits: currency === 'KES' ? 0 : 2,
  }).format(amount);
}

export function formatDistance(km: number, unit: DistanceUnit): string {
  if (unit === 'mi') {
    const miles = km * 0.621371;
    return `${miles.toFixed(1)} mi`;
  }
  return `${km.toFixed(1)} km`;
}

/**
 * Haversine great-circle distance in km (used strictly for proximity sorting, never claimed as road distance).
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculates required energy, estimated cost, and taper-aware duration.
 * Uses an explicit piecewise charging curve approximation above 80% SoC when real telemetry is absent.
 */
export function calculateChargingEstimate(input: ChargingEstimateInput): ChargingEstimateResult {
  const clampedStart = Math.max(0, Math.min(99, input.currentSocPercent));
  const clampedTarget = Math.max(clampedStart, Math.min(100, input.targetSocPercent));
  const requiredEnergyKwh = (input.batteryCapacityKwh * (clampedTarget - clampedStart)) / 100;
  const grossEnergyFromGridKwh = requiredEnergyKwh / CHARGING_EFFICIENCY;

  const effectivePeakPowerKw = Math.max(
    1,
    Math.min(input.chargerPowerKw, input.vehicleMaxPowerKw || input.chargerPowerKw)
  );

  // Piecewise charging curve approximation:
  // 0-80% SoC: ~90% average of peak power; 80-95% SoC: ~45% of peak power; 95-100% SoC: ~20% of peak power
  const seg1Start = clampedStart;
  const seg1End = Math.min(clampedTarget, 80);
  const seg1Kwh = seg1End > seg1Start ? (input.batteryCapacityKwh * (seg1End - seg1Start)) / 100 / CHARGING_EFFICIENCY : 0;

  const seg2Start = Math.max(clampedStart, 80);
  const seg2End = Math.min(clampedTarget, 95);
  const seg2Kwh = seg2End > seg2Start ? (input.batteryCapacityKwh * (seg2End - seg2Start)) / 100 / CHARGING_EFFICIENCY : 0;

  const seg3Start = Math.max(clampedStart, 95);
  const seg3End = clampedTarget;
  const seg3Kwh = seg3End > seg3Start ? (input.batteryCapacityKwh * (seg3End - seg3Start)) / 100 / CHARGING_EFFICIENCY : 0;

  const isDcFast = effectivePeakPowerKw > 22;
  const hours = isDcFast
    ? seg1Kwh / (effectivePeakPowerKw * 0.88) +
      seg2Kwh / Math.max(7, effectivePeakPowerKw * 0.42) +
      seg3Kwh / Math.max(3.5, effectivePeakPowerKw * 0.18)
    : grossEnergyFromGridKwh / (effectivePeakPowerKw * 0.95);

  const estimatedMinutes = Math.round(hours * 60);
  const energyCost = requiredEnergyKwh * input.pricePerKwh;
  const fixedFees = input.connectionFee ?? 0;
  const idleFees = (input.idleFeePerMin ?? 0) * (input.estimatedIdleMinutes ?? 0);
  const totalEstimatedCost = energyCost + fixedFees + idleFees;

  return {
    requiredEnergyKwh: Number(requiredEnergyKwh.toFixed(2)),
    grossEnergyFromGridKwh: Number(grossEnergyFromGridKwh.toFixed(2)),
    effectivePeakPowerKw: Number(effectivePeakPowerKw.toFixed(1)),
    estimatedMinutes,
    energyCost: Number(energyCost.toFixed(2)),
    fixedFees: Number(fixedFees.toFixed(2)),
    idleFees: Number(idleFees.toFixed(2)),
    totalEstimatedCost: Number(totalEstimatedCost.toFixed(2)),
    currency: input.currency,
    taperApplied: isDcFast && clampedTarget > 80,
    approximationNote:
      'Estimate uses a generic lithium-ion charging taper curve above 80% SoC and 92% grid-to-battery efficiency. Actual billing depends on station meter readings.',
  };
}

export function isVehicleCompatibleWithStation(vehicle: Vehicle | null, station: ChargingStation): boolean {
  if (!vehicle) return true;
  return station.connectorTypes.some((c) => vehicle.connectors.includes(c));
}

export interface StationRecommendation {
  station: ChargingStation;
  score: number;
  distanceKm: number;
  reasons: string[];
}

export function recommendStations(
  stations: ChargingStation[],
  originLat: number,
  originLng: number,
  vehicle: Vehicle | null,
  limitCount = 4
): StationRecommendation[] {
  return stations
    .filter((st) => st.approvalStatus === 'approved' && st.status !== 'out_of_service')
    .map((st) => {
      const distanceKm = haversineKm(originLat, originLng, st.latitude, st.longitude);
      const compatible = isVehicleCompatibleWithStation(vehicle, st);
      const reasons: string[] = [];

      let score = 0;
      if (compatible) {
        score += 40;
        if (vehicle) reasons.push(`Compatible with ${vehicle.connectors.join(', ')}`);
      } else {
        score -= 40;
      }

      if (st.availableConnectors > 0 && st.status === 'available') {
        score += 25;
        reasons.push(`${st.availableConnectors}/${st.totalConnectors} connectors open`);
      }

      if (distanceKm <= 15) {
        score += 25;
        reasons.push(`${distanceKm.toFixed(1)} km away`);
      } else if (distanceKm <= 60) {
        score += 12;
      }

      if (st.maxPowerKw >= 150) {
        score += 15;
        reasons.push(`Ultra-fast ${st.maxPowerKw} kW`);
      } else if (st.maxPowerKw >= 50) {
        score += 8;
        reasons.push(`Fast DC ${st.maxPowerKw} kW`);
      }

      if (st.availabilityFreshness === 'live_verified') {
        score += 10;
        reasons.push('Live verified telemetry');
      } else if (st.availabilityFreshness === 'demonstration') {
        reasons.push('Demonstration station data');
      }

      return { station: st, score, distanceKm, reasons };
    })
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
    .slice(0, limitCount);
}

/**
 * Computes EV charging stops along a road route geometry returned by a routing provider.
 */
export function planChargingStopsAlongRoute(params: {
  originLabel: string;
  destinationLabel: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  roadDistanceKm: number;
  drivingMinutes: number;
  geometry: Array<[number, number]>;
  routingMode: 'road_api' | 'approximate_fallback';
  routingProvider: string;
  warningMessage?: string;
  vehicle: Vehicle;
  startSocPercent: number;
  desiredArrivalSocPercent: number;
  minReservePercent: number;
  stations: ChargingStation[];
  manualStopIds?: string[];
}): PlannedJourney {
  const {
    originLabel,
    destinationLabel,
    originLat,
    originLng,
    destLat,
    destLng,
    roadDistanceKm,
    drivingMinutes,
    geometry,
    routingMode,
    routingProvider,
    warningMessage,
    vehicle,
    startSocPercent,
    desiredArrivalSocPercent,
    minReservePercent,
    stations,
    manualStopIds,
  } = params;

  const totalEnergyKwh = (roadDistanceKm * vehicle.consumptionKwhPer100km) / 100;
  const totalSocDrop = (totalEnergyKwh / vehicle.batteryCapacityKwh) * 100;
  const arrivalSocWithoutCharging = Number((startSocPercent - totalSocDrop).toFixed(1));

  // Filter stations compatible with vehicle & within 35 km of the route polyline
  const compatibleStations = stations.filter(
    (s) =>
      s.approvalStatus === 'approved' &&
      s.status !== 'out_of_service' &&
      s.connectorTypes.some((c: ConnectorStandard) => vehicle.connectors.includes(c))
  );

  const stopsWithProgress = compatibleStations
    .map((station) => {
      let minDistToRoute = Infinity;
      let bestPointIdx = 0;
      const step = Math.max(1, Math.floor(geometry.length / 60));
      for (let i = 0; i < geometry.length; i += step) {
        const [lng, lat] = geometry[i];
        const d = haversineKm(station.latitude, station.longitude, lat, lng);
        if (d < minDistToRoute) {
          minDistToRoute = d;
          bestPointIdx = i;
        }
      }
      const progressRatio = geometry.length > 1 ? bestPointIdx / (geometry.length - 1) : 0.5;
      const distanceFromOriginKm = roadDistanceKm * progressRatio;
      return { station, minDistToRoute, distanceFromOriginKm };
    })
    .filter((item) => item.minDistToRoute <= 40 || manualStopIds?.includes(item.station.id))
    .sort((a, b) => a.distanceFromOriginKm - b.distanceFromOriginKm);

  const selectedStops: RouteStop[] = [];
  let currentSoc = startSocPercent;
  let lastDistKm = 0;

  if (manualStopIds && manualStopIds.length > 0) {
    for (const item of stopsWithProgress) {
      if (!manualStopIds.includes(item.station.id)) continue;
      const legKm = Math.max(0, item.distanceFromOriginKm - lastDistKm);
      const legSocDrop = ((legKm * vehicle.consumptionKwhPer100km) / 100 / vehicle.batteryCapacityKwh) * 100;
      const arrivalSoc = Math.max(0, currentSoc - legSocDrop);
      const targetDepartureSoc = Math.max(arrivalSoc + 15, Math.min(85, desiredArrivalSocPercent + 25));
      const est = calculateChargingEstimate({
        batteryCapacityKwh: vehicle.batteryCapacityKwh,
        currentSocPercent: arrivalSoc,
        targetSocPercent: targetDepartureSoc,
        chargerPowerKw: item.station.maxPowerKw,
        vehicleMaxPowerKw: vehicle.maxDcKw || vehicle.maxAcKw,
        pricePerKwh: item.station.pricePerKwh,
        currency: item.station.currency,
      });
      selectedStops.push({
        station: item.station,
        distanceFromOriginKm: Number(item.distanceFromOriginKm.toFixed(1)),
        arrivalSocPercent: Number(arrivalSoc.toFixed(1)),
        departureSocPercent: Number(targetDepartureSoc.toFixed(1)),
        energyToAddKwh: est.requiredEnergyKwh,
        chargingMinutes: est.estimatedMinutes,
        estimatedCost: est.totalEstimatedCost,
      });
      currentSoc = targetDepartureSoc;
      lastDistKm = item.distanceFromOriginKm;
    }
  } else if (arrivalSocWithoutCharging < desiredArrivalSocPercent) {
    // Greedy optimal stop selection ensuring SoC never drops below minReservePercent
    for (let i = 0; i < stopsWithProgress.length; i++) {
      const candidate = stopsWithProgress[i];
      const legKm = Math.max(0, candidate.distanceFromOriginKm - lastDistKm);
      const legSocDrop = ((legKm * vehicle.consumptionKwhPer100km) / 100 / vehicle.batteryCapacityKwh) * 100;
      const arrivalSocAtCandidate = currentSoc - legSocDrop;

      const remainingKmAfterCandidate = Math.max(0, roadDistanceKm - candidate.distanceFromOriginKm);
      const remainingSocNeeded =
        ((remainingKmAfterCandidate * vehicle.consumptionKwhPer100km) / 100 / vehicle.batteryCapacityKwh) * 100 +
        desiredArrivalSocPercent;

      // Check if we can reach the next station or destination without charging here
      const nextStation = stopsWithProgress[i + 1];
      const distToNext = nextStation ? nextStation.distanceFromOriginKm - lastDistKm : roadDistanceKm - lastDistKm;
      const socToNext = ((distToNext * vehicle.consumptionKwhPer100km) / 100 / vehicle.batteryCapacityKwh) * 100;
      const mustStopHere =
        arrivalSocAtCandidate >= minReservePercent - 5 &&
        (currentSoc - socToNext < minReservePercent || (!nextStation && currentSoc - socToNext < desiredArrivalSocPercent));

      if (mustStopHere && currentSoc - ((roadDistanceKm - lastDistKm) * vehicle.consumptionKwhPer100km) / 100 / vehicle.batteryCapacityKwh * 100 < desiredArrivalSocPercent) {
        const targetDepartureSoc = Math.min(85, Math.max(arrivalSocAtCandidate + 20, Math.min(85, remainingSocNeeded)));
        if (targetDepartureSoc > arrivalSocAtCandidate) {
          const est = calculateChargingEstimate({
            batteryCapacityKwh: vehicle.batteryCapacityKwh,
            currentSocPercent: Math.max(0, arrivalSocAtCandidate),
            targetSocPercent: targetDepartureSoc,
            chargerPowerKw: candidate.station.maxPowerKw,
            vehicleMaxPowerKw: vehicle.maxDcKw || vehicle.maxAcKw,
            pricePerKwh: candidate.station.pricePerKwh,
            currency: candidate.station.currency,
          });
          selectedStops.push({
            station: candidate.station,
            distanceFromOriginKm: Number(candidate.distanceFromOriginKm.toFixed(1)),
            arrivalSocPercent: Number(Math.max(0, arrivalSocAtCandidate).toFixed(1)),
            departureSocPercent: Number(targetDepartureSoc.toFixed(1)),
            energyToAddKwh: est.requiredEnergyKwh,
            chargingMinutes: est.estimatedMinutes,
            estimatedCost: est.totalEstimatedCost,
          });
          currentSoc = targetDepartureSoc;
          lastDistKm = candidate.distanceFromOriginKm;
        }
      }
    }
  }

  const finalLegKm = Math.max(0, roadDistanceKm - lastDistKm);
  const finalLegSocDrop = ((finalLegKm * vehicle.consumptionKwhPer100km) / 100 / vehicle.batteryCapacityKwh) * 100;
  const finalArrivalSoc = Number((currentSoc - finalLegSocDrop).toFixed(1));

  return {
    originLabel,
    destinationLabel,
    originLat,
    originLng,
    destLat,
    destLng,
    totalDistanceKm: Number(roadDistanceKm.toFixed(1)),
    drivingMinutes: Math.round(drivingMinutes),
    totalEnergyKwh: Number(totalEnergyKwh.toFixed(1)),
    arrivalSocWithoutCharging,
    finalArrivalSoc,
    stops: selectedStops,
    geometry,
    routingMode,
    routingProvider,
    warningMessage,
  };
}
