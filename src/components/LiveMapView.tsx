import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  BatteryCharging,
  Clock,
  HeartHandshake,
  Leaf,
  Navigation,
  Search,
  Star,
  X,
} from 'lucide-react';
import {
  MODE_META,
  type DriverProfile,
  type TransitRoute,
  type TransitVehicle,
  type VehicleType,
} from '../types/transit';
import { TransitIcon } from './TransitIcon';

interface LiveMapViewProps {
  routes: TransitRoute[];
  vehicles: TransitVehicle[];
  routesById: Record<string, TransitRoute>;
  driversById: Record<string, DriverProfile>;
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string | null) => void;
  onOpenTipRate: (vehicle: TransitVehicle, driver: DriverProfile) => void;
  mapQuotaExceeded: boolean;
}

const DEFAULT_CENTER = { lat: 28.6285, lng: 77.2115 };
const MODE_FILTERS: Array<{ id: VehicleType | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ebus', label: 'E-Bus' },
  { id: 'bus', label: 'Bus' },
  { id: 'train', label: 'Train' },
  { id: 'truck', label: 'Truck' },
];

function RoutePolylinesLayer({
  routes,
  activeRouteId,
  modeFilter,
}: {
  routes: TransitRoute[];
  activeRouteId: string | null;
  modeFilter: VehicleType | 'all';
}) {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map) return;

    // Clear previous polylines
    polylinesRef.current.forEach((line) => line.setMap(null));
    polylinesRef.current = [];

    const visibleRoutes = routes.filter(
      (route) => modeFilter === 'all' || route.type === modeFilter,
    );

    const created = visibleRoutes.map((route) => {
      const isSelected = route.id === activeRouteId;
      const polyline = new google.maps.Polyline({
        path: route.stops.map((s) => ({ lat: s.lat, lng: s.lng })),
        geodesic: true,
        strokeColor: route.color,
        strokeOpacity: isSelected ? 0.92 : activeRouteId ? 0.25 : 0.55,
        strokeWeight: isSelected ? 5 : 3,
        zIndex: isSelected ? 20 : 5,
      });
      polyline.setMap(map);
      return polyline;
    });

    polylinesRef.current = created;

    return () => {
      polylinesRef.current.forEach((line) => line.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routes, activeRouteId, modeFilter]);

  return null;
}

function MapCameraFocus({
  targetVehicle,
  focusNonce,
}: {
  targetVehicle: TransitVehicle | null;
  focusNonce: number;
}) {
  const map = useMap();
  const lastNonceRef = useRef(0);

  useEffect(() => {
    if (!map || !targetVehicle || focusNonce === lastNonceRef.current) return;
    lastNonceRef.current = focusNonce;
    map.panTo({ lat: targetVehicle.lat, lng: targetVehicle.lng });
  }, [map, targetVehicle, focusNonce]);

  return null;
}

function statusLabel(vehicle: TransitVehicle): { text: string; className: string } {
  if (vehicle.status === 'stopped') {
    return { text: 'Stopped', className: 'text-red-700' };
  }
  if (vehicle.status === 'delayed' || vehicle.delayMinutes > 0) {
    return {
      text: `Delayed +${Math.max(1, vehicle.delayMinutes)}m`,
      className: 'text-amber-700',
    };
  }
  return { text: 'On time', className: 'text-emerald-700' };
}

function calculateEtaToStop(
  vehicle: TransitVehicle,
  route: TransitRoute,
  targetStopId: string,
): { minutes: number; stopsAway: number; directionNote: string } {
  const targetIdx = route.stops.findIndex((s) => s.id === targetStopId);
  if (targetIdx === -1) {
    return { minutes: vehicle.etaNextStopMin, stopsAway: 1, directionNote: 'Next stop' };
  }
  const currentStop = route.stops[vehicle.stopIndex] ?? route.stops[0];
  const targetStop = route.stops[targetIdx];
  const baseDiff = Math.abs(
    targetStop.scheduledMinutesFromStart - currentStop.scheduledMinutesFromStart,
  );
  const stopsAway = Math.abs(targetIdx - vehicle.stopIndex);
  const movingToward =
    (vehicle.direction === 1 && targetIdx >= vehicle.stopIndex) ||
    (vehicle.direction === -1 && targetIdx <= vehicle.stopIndex);

  const minutes = Math.max(
    1,
    Math.round(
      (movingToward ? baseDiff : baseDiff + 12) +
        (vehicle.status === 'delayed' ? vehicle.delayMinutes : 0),
    ),
  );
  return {
    minutes,
    stopsAway: Math.max(stopsAway, targetIdx === vehicle.stopIndex ? 0 : 1),
    directionNote: movingToward ? 'Direct inbound' : 'After turnaround',
  };
}

export function LiveMapView({
  routes,
  vehicles,
  routesById,
  driversById,
  selectedVehicleId,
  onSelectVehicle,
  onOpenTipRate,
  mapQuotaExceeded,
}: LiveMapViewProps) {
  const [modeFilter, setModeFilter] = useState<VehicleType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [destinationStopId, setDestinationStopId] = useState<string>('');
  const [focusNonce, setFocusNonce] = useState(0);
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const showInteractiveMap = Boolean(apiKey) && !mapQuotaExceeded;

  const filteredVehicles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return vehicles.filter((vehicle) => {
      if (modeFilter !== 'all' && vehicle.type !== modeFilter) return false;
      if (!query) return true;
      const route = routesById[vehicle.routeId];
      const driver = driversById[vehicle.driverId];
      return (
        vehicle.fleetNumber.toLowerCase().includes(query) ||
        vehicle.nextStopName.toLowerCase().includes(query) ||
        (route &&
          (route.code.toLowerCase().includes(query) ||
            route.name.toLowerCase().includes(query) ||
            route.stops.some((s) => s.name.toLowerCase().includes(query)))) ||
        (driver && driver.name.toLowerCase().includes(query))
      );
    });
  }, [vehicles, modeFilter, searchQuery, routesById, driversById]);

  const selectedVehicle = selectedVehicleId
    ? vehicles.find((v) => v.id === selectedVehicleId) ?? null
    : null;
  const selectedRoute = selectedVehicle ? routesById[selectedVehicle.routeId] ?? null : null;
  const selectedDriver = selectedVehicle ? driversById[selectedVehicle.driverId] ?? null : null;

  useEffect(() => {
    if (selectedRoute) {
      const hasStop = selectedRoute.stops.some((s) => s.id === destinationStopId);
      if (!hasStop) {
        setDestinationStopId(
          selectedRoute.stops[selectedRoute.stops.length - 1]?.id ?? selectedRoute.stops[0]?.id ?? '',
        );
      }
    }
  }, [selectedRoute, destinationStopId]);

  const handlePickVehicle = (vehicle: TransitVehicle) => {
    onSelectVehicle(vehicle.id);
    setInfoOpenId(vehicle.id);
    setFocusNonce((n) => n + 1);
  };

  const infoVehicle = infoOpenId ? vehicles.find((v) => v.id === infoOpenId) ?? null : null;
  const etaAnalysis =
    selectedVehicle && selectedRoute && destinationStopId
      ? calculateEtaToStop(selectedVehicle, selectedRoute, destinationStopId)
      : null;

  return (
    <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-4rem)] min-h-[640px] bg-slate-50">
      {/* Left Transit Tracking Sidebar */}
      <aside className="w-full lg:w-[400px] xl:w-[420px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:h-full">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="font-display text-lg font-bold text-slate-900">
              Live Vehicles
            </h1>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {filteredVehicles.length} active
            </span>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search route, stop, or vehicle ID"
              className="w-full h-11 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          {/* Interactive segmented mode filter */}
          <div
            role="group"
            aria-label="Filter vehicle type"
            className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {MODE_FILTERS.map((filter) => {
              const active = modeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setModeFilter(filter.id)}
                  className={`py-2 px-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable vehicle arrival list */}
        <div className="flex-1 overflow-y-auto transit-scroll divide-y divide-slate-100 max-h-[340px] lg:max-h-none">
          {filteredVehicles.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-800">No vehicles match your search</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing the search query or selecting All modes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setModeFilter('all');
                }}
                className="mt-4 px-4 py-2 text-xs font-semibold text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-50 cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredVehicles.map((vehicle) => {
              const route = routesById[vehicle.routeId];
              const meta = MODE_META[vehicle.type];
              const st = statusLabel(vehicle);
              const isSelected = vehicle.id === selectedVehicleId;

              return (
                <button
                  key={vehicle.id}
                  type="button"
                  onClick={() => handlePickVehicle(vehicle)}
                  className={`w-full text-left px-4 sm:px-5 py-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 mt-0.5 ${meta.bgClass}`}
                      >
                        <TransitIcon type={vehicle.type} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 truncate">
                          <span>Route {route?.code ?? '—'}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono text-xs font-medium text-slate-600">
                            {vehicle.fleetNumber}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          Next: {vehicle.nextStopName}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                          <span>{meta.label}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-medium ${st.className}`}>{st.text}</span>
                          {typeof vehicle.batteryPct === 'number' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums text-emerald-700">
                                {Math.round(vehicle.batteryPct)}% charge
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-base font-semibold text-slate-900 tabular-nums leading-tight">
                        {vehicle.etaNextStopMin}m
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {vehicle.speedKmh} km/h
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Vehicle Details + Meanwhile Waiting & Destination Time Analysis */}
        {selectedVehicle && selectedRoute && selectedDriver && (
          <div className="border-t border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-3.5 max-h-[380px] overflow-y-auto transit-scroll">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  {selectedRoute.code} · {selectedRoute.name}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {selectedVehicle.fleetNumber} · Operator {selectedDriver.name} ({selectedDriver.ratingAvg.toFixed(1)} rating)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectVehicle(null)}
                aria-label="Close vehicle details"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Key stats row */}
            <div className="grid grid-cols-3 gap-3 text-xs border-y border-slate-200 py-2.5">
              <div>
                <span className="block text-slate-500">Next arrival</span>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {selectedVehicle.etaNextStopMin} min
                </span>
              </div>
              <div>
                <span className="block text-slate-500">Occupancy</span>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {selectedVehicle.occupancyPct}%
                </span>
              </div>
              <div>
                <span className="block text-slate-500">
                  {selectedVehicle.type === 'ebus' ? 'CO2 saved' : 'Speed'}
                </span>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {selectedVehicle.type === 'ebus'
                    ? `${Math.round(selectedVehicle.co2SavedKgToday ?? 90)} kg`
                    : `${selectedVehicle.speedKmh} km/h`}
                </span>
              </div>
            </div>

            {selectedVehicle.type === 'ebus' && typeof selectedVehicle.batteryPct === 'number' && (
              <div className="flex items-center justify-between text-xs text-emerald-800">
                <span className="flex items-center gap-1.5 font-medium">
                  <BatteryCharging className="w-4 h-4" aria-hidden="true" />
                  Electric Coach Battery
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {Math.round(selectedVehicle.batteryPct)}% · Zero tailpipe emissions
                </span>
              </div>
            )}

            {selectedVehicle.cargoNote && (
              <p className="text-xs text-amber-800">
                Cargo manifest: {selectedVehicle.cargoNote}
              </p>
            )}

            {/* Meanwhile Waiting & Destination Time Analysis */}
            <div className="space-y-2 pt-1">
              <label
                htmlFor="dest-stop-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                Estimate time to your destination stop
              </label>
              <select
                id="dest-stop-select"
                value={destinationStopId}
                onChange={(e) => setDestinationStopId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {selectedRoute.stops.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stop.name}
                    {stop.platform ? ` (${stop.platform})` : ''}
                  </option>
                ))}
              </select>
              {etaAnalysis && (
                <div className="flex items-center justify-between text-xs bg-white border border-slate-200 rounded-lg px-3 py-2.5">
                  <div>
                    <span className="block font-semibold text-slate-900">
                      Estimated arrival in {etaAnalysis.minutes} min
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {etaAnalysis.stopsAway} stops away · {etaAnalysis.directionNote} · {selectedRoute.fareLabel}
                    </span>
                  </div>
                  <Leaf className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                </div>
              )}
            </div>

            {/* Action buttons: Tip / Rate driver */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenTipRate(selectedVehicle, selectedDriver)}
                className="flex-1 min-h-[44px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <HeartHandshake className="w-4 h-4" aria-hidden="true" />
                <span>Tip or Rate Driver</span>
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Interactive Map Canvas (Explicit Height to prevent 0x0 collapse) */}
      <section className="relative flex-1 h-[460px] sm:h-[520px] lg:h-full bg-slate-100">
        {showInteractiveMap ? (
          <APIProvider
            apiKey={apiKey as string}
            libraries={['marker', 'routes']}
            language="en"
            region="IN"
          >
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={DEFAULT_CENTER}
              defaultZoom={12}
              gestureHandling="greedy"
              disableDefaultUI={false}
              streetViewControl={false}
              mapTypeControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              <RoutePolylinesLayer
                routes={routes}
                activeRouteId={selectedVehicle?.routeId ?? null}
                modeFilter={modeFilter}
              />
              <MapCameraFocus targetVehicle={selectedVehicle} focusNonce={focusNonce} />

              {/* Stop Markers for selected route */}
              {selectedRoute?.stops.map((stop, idx) => (
                <AdvancedMarker
                  key={stop.id}
                  position={{ lat: stop.lat, lng: stop.lng }}
                  title={`${stop.name} (${stop.platform ?? 'Stop'})`}
                  zIndex={15}
                >
                  <div className="flex flex-col items-center">
                    <div
                      className="w-3.5 h-3.5 rounded-full bg-white border-[3px] shadow-sm"
                      style={{ borderColor: selectedRoute.color }}
                    />
                    {(idx === 0 || idx === selectedRoute.stops.length - 1 || stop.id === destinationStopId) && (
                      <span className="mt-1 px-1.5 py-0.5 text-[11px] font-semibold bg-white/95 text-slate-800 rounded border border-slate-200 shadow-sm whitespace-nowrap">
                        {stop.name}
                      </span>
                    )}
                  </div>
                </AdvancedMarker>
              ))}

              {/* Real-time Moving Vehicle Markers */}
              {filteredVehicles.map((vehicle) => {
                const meta = MODE_META[vehicle.type];
                const isSelected = vehicle.id === selectedVehicleId;
                const isDelayed = vehicle.status === 'delayed' || vehicle.delayMinutes > 0;
                const isStopped = vehicle.status === 'stopped';

                return (
                  <AdvancedMarker
                    key={vehicle.id}
                    position={{ lat: vehicle.lat, lng: vehicle.lng }}
                    title={`${vehicle.fleetNumber} — Next: ${vehicle.nextStopName}`}
                    zIndex={isSelected ? 40 : 30}
                    onClick={() => handlePickVehicle(vehicle)}
                  >
                    <button
                      type="button"
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-white font-semibold text-xs shadow-md border-2 transition-transform cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'scale-110 border-slate-900'
                          : isStopped
                            ? 'border-red-600'
                            : isDelayed
                              ? 'border-amber-400'
                              : 'border-white'
                      }`}
                      style={{ backgroundColor: meta.color }}
                    >
                      <TransitIcon type={vehicle.type} className="w-3.5 h-3.5" />
                      <span className="font-mono">{vehicle.fleetNumber}</span>
                    </button>
                  </AdvancedMarker>
                );
              })}

              {/* InfoWindow for clicked vehicle */}
              {infoVehicle && (
                <InfoWindow
                  position={{ lat: infoVehicle.lat, lng: infoVehicle.lng }}
                  onCloseClick={() => setInfoOpenId(null)}
                  pixelOffset={[0, -34]}
                >
                  <div className="p-1 min-w-[200px] text-slate-900">
                    <div className="font-display font-bold text-sm">
                      Route {routesById[infoVehicle.routeId]?.code ?? '—'} · {infoVehicle.fleetNumber}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Next: {infoVehicle.nextStopName}
                    </p>
                    <div className="flex items-center justify-between gap-3 text-xs mt-2 pt-2 border-t border-slate-200 tabular-nums">
                      <span className="font-semibold text-slate-900">
                        ETA {infoVehicle.etaNextStopMin} min
                      </span>
                      <span className={statusLabel(infoVehicle).className + ' font-medium'}>
                        {statusLabel(infoVehicle).text}
                      </span>
                    </div>
                    {driversById[infoVehicle.driverId] && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-600 mt-1.5">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                        <span>
                          {driversById[infoVehicle.driverId].name} ·{' '}
                          {driversById[infoVehicle.driverId].ratingAvg.toFixed(1)}
                        </span>
                      </div>
                    )}
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>
        ) : (
          /* Clean, honest live corridor tracker fallback if Maps API key/quota is unavailable */
          <div className="w-full h-full overflow-y-auto transit-scroll p-6 bg-slate-50">
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Live Corridor Progress View
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Interactive map tiles are currently unavailable. Real-time vehicle positions, stop progress, and arrival countdowns continue updating live from the transit server below.
                  </p>
                </div>
              </div>

              {routes
                .filter((r) => modeFilter === 'all' || r.type === modeFilter)
                .map((route) => {
                  const routeVehicles = filteredVehicles.filter((v) => v.routeId === route.id);
                  return (
                    <div
                      key={route.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                            style={{ backgroundColor: route.color }}
                          >
                            <TransitIcon type={route.type} className="w-4 h-4" />
                          </span>
                          <div>
                            <h3 className="font-display text-sm font-bold text-slate-900">
                              Route {route.code} · {route.name}
                            </h3>
                            <p className="text-xs text-slate-500">
                              Every {route.frequencyMin} min · {route.distanceKm} km · {route.fareLabel}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-medium text-slate-600 tabular-nums">
                          {routeVehicles.length} active
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {route.stops.map((stop, idx) => {
                          const here = routeVehicles.filter((v) => v.stopIndex === idx);
                          return (
                            <div
                              key={stop.id}
                              className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-b-0 text-sm"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="font-mono text-xs text-slate-400 w-10 tabular-nums shrink-0">
                                  +{stop.scheduledMinutesFromStart}m
                                </span>
                                <span className="text-slate-800 truncate">{stop.name}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {here.map((v) => (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => handlePickVehicle(v)}
                                    className="px-2.5 py-1 text-xs font-mono font-semibold text-white rounded cursor-pointer"
                                    style={{ backgroundColor: route.color }}
                                  >
                                    {v.fleetNumber} · {v.etaNextStopMin}m
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Compact floating legend on map bottom-left */}
        {showInteractiveMap && (
          <div className="hidden sm:flex items-center gap-4 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3.5 py-2 shadow-sm absolute bottom-4 left-4 text-xs text-slate-700 pointer-events-auto">
            {(['ebus', 'bus', 'train', 'truck'] as VehicleType[]).map((mode) => (
              <span key={mode} className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: MODE_META[mode].color }}
                />
                <span>{MODE_META[mode].label}</span>
              </span>
            ))}
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span className="flex items-center gap-1 text-slate-600">
              <Navigation className="w-3 h-3" aria-hidden="true" />
              Select vehicle for ETA
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
