import React, { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  type MapLayerMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import { Compass, Layers, LocateFixed, Navigation, ZoomIn, ZoomOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_CONFIG } from '../../config/env';
import { formatCurrency, formatDistance, haversineKm } from '../../lib/evCalculations';
import { useAppStore } from '../../store/useAppStore';
import type { ChargingStation, StationStatus } from '../../types/volterra';
import { Button, DataSourceText, StationStatusText } from '../ui/DesignSystem';

interface ChargingMapProps {
  stations: ChargingStation[];
  centerLat?: number;
  centerLng?: number;
  zoom?: number;
  routeGeometry?: Array<[number, number]>;
  selectedStationId?: string | null;
  onSelectStation?: (station: ChargingStation) => void;
  heightClass?: string;
}

function buildFallbackStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: APP_CONFIG.mapTileAttribution,
      },
    },
    layers: [
      {
        id: 'osm-tiles',
        type: 'raster',
        source: 'osm',
        paint: {
          'raster-brightness-max': 0.72,
          'raster-saturation': -0.55,
          'raster-contrast': 0.15,
        },
      },
    ],
  };
}

function getStatusColor(status: StationStatus): string {
  switch (status) {
    case 'available':
      return '#B6F36B';
    case 'occupied':
      return '#F59E0B';
    case 'out_of_service':
      return '#EF4444';
    case 'temporarily_unavailable':
      return '#FBBF24';
    default:
      return '#9BA6A4';
  }
}

export const ChargingMap: React.FC<ChargingMapProps> = ({
  stations,
  centerLat = APP_CONFIG.defaultCenter.lat,
  centerLng = APP_CONFIG.defaultCenter.lng,
  zoom = 11,
  routeGeometry,
  selectedStationId,
  onSelectStation,
  heightClass = 'h-[520px]',
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [previewStation, setPreviewStation] = useState<ChargingStation | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const { userLocation, setUserLocation, distanceUnit } = useAppStore();

  // Initialize MapLibre instance once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    try {
      const style = APP_CONFIG.mapStyleUrl || buildFallbackStyle();
      const map = new MapLibreMap({
        container: mapContainerRef.current,
        style,
        center: [centerLng, centerLat],
        zoom,
        attributionControl: false,
      });

      map.addControl(new AttributionControl({ compact: true }), 'bottom-left');

      map.on('load', () => {
        map.addSource('stations', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          cluster: true,
          clusterMaxZoom: 12,
          clusterRadius: 48,
        });

        // Cluster circles
        map.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'stations',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#171E23',
            'circle-stroke-color': '#B6F36B',
            'circle-stroke-width': 2,
            'circle-radius': ['step', ['get', 'point_count'], 18, 10, 24, 30, 30],
          },
        });

        map.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'stations',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-size': 12,
          },
          paint: {
            'text-color': '#F5F7F4',
          },
        });

        // Individual station markers color-coded by state
        map.addLayer({
          id: 'unclustered-point',
          type: 'circle',
          source: 'stations',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': ['get', 'statusColor'],
            'circle-radius': 9,
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#0B0F12',
          },
        });

        // Route polyline source & layer
        map.addSource('planned-route', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        map.addLayer({
          id: 'planned-route-line',
          type: 'line',
          source: 'planned-route',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': '#B6F36B',
            'line-width': 4,
            'line-opacity': 0.9,
          },
        });

        map.on('click', 'clusters', (e: MapLayerMouseEvent) => {
          const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
          const clusterId = features[0]?.properties?.cluster_id;
          const source = map.getSource('stations') as GeoJSONSource | undefined;
          if (!source || clusterId === undefined) return;
          source.getClusterExpansionZoom(clusterId).then((expansionZoom: number) => {
            const geom = features[0].geometry as { type: 'Point'; coordinates: [number, number] };
            map.easeTo({
              center: geom.coordinates,
              zoom: expansionZoom,
            });
          });
        });

        map.on('click', 'unclustered-point', (e: MapLayerMouseEvent) => {
          const id = e.features?.[0]?.properties?.id as string | undefined;
          if (!id) return;
          const matched = stationsRef.current.find((s) => s.id === id);
          if (matched) {
            setPreviewStation(matched);
            onSelectStation?.(matched);
          }
        });

        map.on('mouseenter', 'clusters', () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'clusters', () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('mouseenter', 'unclustered-point', () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'unclustered-point', () => {
          map.getCanvas().style.cursor = '';
        });
      });

      map.on('error', () => {
        // Non-fatal tile errors should not crash the UI
      });

      mapRef.current = map;
    } catch {
      setMapFailed(true);
    }

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  const stationsRef = useRef<ChargingStation[]>(stations);
  stationsRef.current = stations;

  // Update GeoJSON features when stations change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateSource = () => {
      const source = map.getSource('stations') as GeoJSONSource | undefined;
      if (!source) return;
      source.setData({
        type: 'FeatureCollection',
        features: stations.map((st) => ({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [st.longitude, st.latitude],
          },
          properties: {
            id: st.id,
            name: st.name,
            status: st.status,
            statusColor: getStatusColor(st.status),
          },
        })),
      });
    };

    if (map.isStyleLoaded()) {
      updateSource();
    } else {
      map.once('load', updateSource);
    }
  }, [stations]);

  // Recenter when center props change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ center: [centerLng, centerLat], zoom, duration: 450 });
  }, [centerLat, centerLng, zoom]);

  // Sync selected station externally
  useEffect(() => {
    if (!selectedStationId) return;
    const found = stations.find((s) => s.id === selectedStationId);
    if (found) {
      setPreviewStation(found);
      mapRef.current?.easeTo({ center: [found.longitude, found.latitude], zoom: 13, duration: 400 });
    }
  }, [selectedStationId, stations]);

  // Update planned route geometry
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyRoute = () => {
      const source = map.getSource('planned-route') as GeoJSONSource | undefined;
      if (!source) return;
      if (!routeGeometry || routeGeometry.length < 2) {
        source.setData({ type: 'FeatureCollection', features: [] });
        return;
      }
      source.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: routeGeometry,
            },
          },
        ],
      });

      const bounds = new LngLatBounds();
      routeGeometry.forEach((coord) => bounds.extend(coord));
      map.fitBounds(bounds, { padding: 56, duration: 500 });
    };

    if (map.isStyleLoaded()) {
      applyRoute();
    } else {
      map.once('load', applyRoute);
    }
  }, [routeGeometry]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported by this browser. Enter a city or address in search.');
      return;
    }
    setLocationNotice('Requesting permission for your approximate location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your current location',
          isApproximate: false,
        };
        setUserLocation(coords);
        setLocationNotice(null);
        mapRef.current?.easeTo({ center: [coords.lng, coords.lat], zoom: 12 });
      },
      () => {
        setLocationNotice(
          'Location permission declined. Use the location search bar to choose a city manually.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const refLat = userLocation?.lat ?? centerLat;
  const refLng = userLocation?.lng ?? centerLng;

  if (mapFailed) {
    return (
      <div className={`rounded-xl border border-[#293238] bg-[#101418] p-6 ${heightClass} overflow-y-auto`}>
        <div className="flex items-center justify-between border-b border-[#293238] pb-3 mb-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[#F5F7F4]">
            <Layers className="h-4 w-4 text-[#B6F36B]" />
            <span>Interactive Coordinate View (Map Fallback)</span>
          </div>
          <span className="text-xs text-[#9BA6A4]">WebGL map unavailable in this context</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {stations.slice(0, 12).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setPreviewStation(st);
                onSelectStation?.(st);
              }}
              className="text-left rounded-lg border border-[#293238] bg-[#171E23] p-3.5 hover:border-[#B6F36B] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#F5F7F4] truncate">{st.name}</p>
                <StationStatusText status={st.status} />
              </div>
              <p className="mt-1 text-xs text-[#9BA6A4]">
                {st.city} · {st.maxPowerKw} kW · {formatCurrency(st.pricePerKwh, st.currency)}/kWh
              </p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-[#293238] bg-[#101418] ${heightClass}`}>
      <div ref={mapContainerRef} className="h-full w-full" aria-label="Interactive EV charging station map" />

      {/* Top-Right Map Controls */}
      <div className="absolute right-3 top-3 z-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          aria-label="Zoom in map"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#293238] bg-[#101418]/90 text-[#F5F7F4] hover:border-[#B6F36B]"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          aria-label="Zoom out map"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#293238] bg-[#101418]/90 text-[#F5F7F4] hover:border-[#B6F36B]"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleUseMyLocation}
          aria-label="Center map on your current location"
          title="Use current location"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#293238] bg-[#101418]/90 text-[#B6F36B] hover:border-[#B6F36B]"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            mapRef.current?.easeTo({
              center: [APP_CONFIG.defaultCenter.lng, APP_CONFIG.defaultCenter.lat],
              zoom: 11,
            })
          }
          aria-label="Reset map center to Nairobi"
          title="Center on Nairobi"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#293238] bg-[#101418]/90 text-[#F5F7F4] hover:border-[#B6F36B]"
        >
          <Compass className="h-4 w-4" />
        </button>
      </div>

      {/* Top-Left Legend */}
      <div className="absolute left-3 top-3 z-10 hidden sm:flex items-center gap-4 rounded-lg border border-[#293238] bg-[#101418]/90 px-3 py-2 text-xs text-[#F5F7F4]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#B6F36B]" /> Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Occupied
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Out of service
        </span>
      </div>

      {locationNotice && (
        <div className="absolute left-3 bottom-14 z-10 max-w-xs rounded-lg border border-[#293238] bg-[#171E23] px-3 py-2 text-xs text-[#9BA6A4]">
          {locationNotice}
        </div>
      )}

      {/* Selected Station Preview Card / Bottom Sheet */}
      {previewStation && (
        <div className="absolute bottom-3 left-3 right-3 z-20 sm:left-auto sm:right-3 sm:w-96 rounded-xl border border-[#293238] bg-[#171E23]/98 p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F7F4]">{previewStation.name}</h3>
              <p className="mt-0.5 text-xs text-[#9BA6A4]">
                {previewStation.address}, {previewStation.city}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewStation(null)}
              className="text-xs text-[#9BA6A4] hover:text-[#F5F7F4]"
            >
              Close
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <StationStatusText status={previewStation.status} />
            <span className="text-[#293238]">/</span>
            <span className="font-mono-num text-[#F5F7F4]">
              {previewStation.availableConnectors}/{previewStation.totalConnectors} open
            </span>
            <span className="text-[#293238]">/</span>
            <span className="font-mono-num text-[#F5F7F4]">{previewStation.maxPowerKw} kW</span>
            <span className="text-[#293238]">/</span>
            <span className="font-mono-num text-[#F5F7F4]">
              {formatCurrency(previewStation.pricePerKwh, previewStation.currency)}/kWh
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-[#9BA6A4]">
            <span>
              {formatDistance(
                haversineKm(refLat, refLng, previewStation.latitude, previewStation.longitude),
                distanceUnit
              )}{' '}
              away · {previewStation.connectorTypes.join(', ')}
            </span>
            <DataSourceText
              dataSource={previewStation.dataSource}
              freshness={previewStation.availabilityFreshness}
            />
          </div>

          <div className="mt-4 flex items-center gap-2">
            <Link to={`/stations/${previewStation.id}`} className="flex-1">
              <Button size="sm" className="w-full">
                View Station Details
              </Button>
            </Link>
            <Link to={`/planner?destStation=${previewStation.id}`}>
              <Button variant="secondary" size="sm">
                <Navigation className="h-3.5 w-3.5" />
                Route
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
