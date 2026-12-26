import { useMemo, useState } from 'react';
import { ArrowRight, Clock, MapPin } from 'lucide-react';
import {
  MODE_META,
  type TransitRoute,
  type TransitVehicle,
  type VehicleType,
} from '../types/transit';
import { TransitIcon } from './TransitIcon';

interface SchedulesViewProps {
  routes: TransitRoute[];
  vehicles: TransitVehicle[];
  onTrackVehicle: (vehicleId: string) => void;
}

const METRO_IMAGE_URL = '/src/assets/images/metro_train_station_1798219494391.jpg';

export function SchedulesView({ routes, vehicles, onTrackVehicle }: SchedulesViewProps) {
  const [selectedMode, setSelectedMode] = useState<VehicleType | 'all'>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string>(routes[0]?.id ?? '');
  const [fromStopIdx, setFromStopIdx] = useState(0);
  const [toStopIdx, setToStopIdx] = useState(2);

  const visibleRoutes = useMemo(
    () => routes.filter((r) => selectedMode === 'all' || r.type === selectedMode),
    [routes, selectedMode],
  );

  const activeRoute =
    visibleRoutes.find((r) => r.id === selectedRouteId) ?? visibleRoutes[0] ?? null;

  const safeFromIdx = activeRoute
    ? Math.min(fromStopIdx, Math.max(0, activeRoute.stops.length - 1))
    : 0;
  const safeToIdx = activeRoute
    ? Math.min(toStopIdx, Math.max(0, activeRoute.stops.length - 1))
    : 0;

  const liveOnRoute = activeRoute
    ? vehicles.filter((v) => v.routeId === activeRoute.id)
    : [];

  const tripMinutes = activeRoute
    ? Math.abs(
        activeRoute.stops[safeToIdx].scheduledMinutesFromStart -
          activeRoute.stops[safeFromIdx].scheduledMinutesFromStart,
      )
    : 0;

  const nextDepartureCountdown = liveOnRoute.length
    ? Math.min(...liveOnRoute.map((v) => v.etaNextStopMin))
    : activeRoute?.frequencyMin ?? 10;

  const handleSelectRoute = (routeId: string) => {
    setSelectedRouteId(routeId);
    const found = routes.find((r) => r.id === routeId);
    setFromStopIdx(0);
    setToStopIdx(found ? Math.min(2, found.stops.length - 1) : 0);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-8">
      {/* Header + Photo split */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Schedules and Arrival Analysis
            </h1>
            <p className="text-base text-slate-600 max-w-2xl">
              Compare public buses, electric coaches, metro rail, and freight corridors in one clear timetable. Plan trips while waiting at any stop.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter route mode"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit"
          >
            {(['all', 'ebus', 'bus', 'train', 'truck'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSelectedMode(mode)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
                  selectedMode === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'all' ? 'All Routes' : MODE_META[mode].label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 min-h-[180px] bg-slate-900">
          <img
            src={METRO_IMAGE_URL}
            alt="Modern commuter metro train pulling into an urban transit platform"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex flex-col justify-end p-5 text-white">
            <p className="font-display text-base font-bold">
              Synchronized Timetable Feed
            </p>
            <p className="text-xs text-slate-200 mt-0.5 tabular-nums">
              {routes.length} corridors · {vehicles.length} live units tracked
            </p>
          </div>
        </div>
      </div>

      {/* Main two-column schedule explorer */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Route selector column */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Active Corridors
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {visibleRoutes.map((route) => {
              const isSelected = activeRoute?.id === route.id;
              const routeUnits = vehicles.filter((v) => v.routeId === route.id);
              const delayedCount = routeUnits.filter((v) => v.status === 'delayed').length;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => handleSelectRoute(route.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: route.color }}
                      >
                        <TransitIcon type={route.type} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">
                          {route.code} · {route.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          Every {route.frequencyMin} min · {route.avgTravelMin} min end-to-end
                        </div>
                        <div className="text-xs mt-1 text-slate-600 tabular-nums">
                          {routeUnits.length} live
                          {delayedCount > 0 ? (
                            <span className="text-amber-700 font-medium">
                              {' '}· {delayedCount} delayed
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-medium"> · On schedule</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Route Timetable & Time Analyzer */}
        {activeRoute && (
          <div className="lg:col-span-8 space-y-6">
            {/* Trip Time Estimator */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Route {activeRoute.code} — {activeRoute.name}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    {activeRoute.ownership === 'government' ? 'Government operated' : 'Private fleet corridor'} · {activeRoute.distanceKm} km · {activeRoute.firstDeparture}–{activeRoute.lastDeparture} · {activeRoute.fareLabel}
                  </p>
                </div>
                {liveOnRoute[0] && (
                  <button
                    type="button"
                    onClick={() => onTrackVehicle(liveOnRoute[0].id)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap min-h-[40px]"
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Track Live on Map</span>
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-5">
                  <label htmlFor="from-stop" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Boarding stop
                  </label>
                  <select
                    id="from-stop"
                    value={safeFromIdx}
                    onChange={(e) => setFromStopIdx(Number(e.target.value))}
                    className="w-full h-11 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {activeRoute.stops.map((stop, idx) => (
                      <option key={stop.id} value={idx}>
                        {stop.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="hidden sm:flex sm:col-span-1 items-center justify-center h-11 text-slate-400">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="sm:col-span-6">
                  <label htmlFor="to-stop" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Destination stop
                  </label>
                  <select
                    id="to-stop"
                    value={safeToIdx}
                    onChange={(e) => setToStopIdx(Number(e.target.value))}
                    className="w-full h-11 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {activeRoute.stops.map((stop, idx) => (
                      <option key={stop.id} value={idx}>
                        {stop.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <span className="block text-xs text-slate-500">Next arrival</span>
                  <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {nextDepartureCountdown} min
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Estimated journey</span>
                  <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {tripMinutes} min
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Stops between</span>
                  <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {Math.abs(safeToIdx - safeFromIdx)}
                  </span>
                </div>
              </div>
            </div>

            {/* Stop-by-stop timetable table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <span>Stop Schedule</span>
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {activeRoute.stops.length} stops
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500 border-b border-slate-200 bg-slate-50/70">
                      <th className="px-5 py-3">Stop</th>
                      <th className="px-4 py-3">Platform / Bay</th>
                      <th className="px-4 py-3 text-right">Offset</th>
                      <th className="px-5 py-3 text-right">Live Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeRoute.stops.map((stop, idx) => {
                      const unitAtStop = liveOnRoute.filter((v) => v.stopIndex === idx);
                      const isEndpoint = idx === safeFromIdx || idx === safeToIdx;
                      return (
                        <tr
                          key={stop.id}
                          className={isEndpoint ? 'bg-blue-50/40' : 'hover:bg-slate-50/80'}
                        >
                          <td className="px-5 py-3.5 font-medium text-slate-900">
                            {stop.name}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">
                            {stop.platform ?? '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                            +{stop.scheduledMinutesFromStart} min
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {unitAtStop.length > 0 ? (
                              <div className="inline-flex items-center gap-1.5">
                                {unitAtStop.map((unit) => (
                                  <button
                                    key={unit.id}
                                    type="button"
                                    onClick={() => onTrackVehicle(unit.id)}
                                    className="font-mono text-xs font-semibold text-white px-2.5 py-1 rounded cursor-pointer"
                                    style={{ backgroundColor: activeRoute.color }}
                                  >
                                    {unit.fleetNumber}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Clear</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
