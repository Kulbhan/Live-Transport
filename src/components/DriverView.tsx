import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  LocateFixed,
  Navigation,
  Power,
  Star,
} from 'lucide-react';
import {
  MODE_META,
  type AlertSeverity,
  type AlertType,
  type DriverProfile,
  type TransitRoute,
  type TransitVehicle,
} from '../types/transit';

interface DriverViewProps {
  drivers: DriverProfile[];
  vehicles: TransitVehicle[];
  routesById: Record<string, TransitRoute>;
  onUpdateLocation: (
    driverId: string,
    payload: {
      isSharingLocation?: boolean;
      gpsSource?: 'gps' | 'corridor';
      lat?: number;
      lng?: number;
      speedKmh?: number;
    },
  ) => Promise<unknown>;
  onCreateAlert: (payload: {
    routeId: string;
    vehicleId: string;
    type: AlertType;
    severity: AlertSeverity;
    title: string;
    delayMinutes: number;
    source: 'driver';
  }) => Promise<unknown>;
}

const QUICK_REPORTS: Array<{
  label: string;
  title: string;
  type: AlertType;
  severity: AlertSeverity;
  delay: number;
  tone: string;
}> = [
  {
    label: 'Heavy Traffic (+8m)',
    title: 'Heavy road traffic ahead — moving slowly',
    type: 'delay',
    severity: 'warning',
    delay: 8,
    tone: 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100',
  },
  {
    label: 'Signal Delay (+5m)',
    title: 'Extended signal wait at upcoming junction',
    type: 'delay',
    severity: 'warning',
    delay: 5,
    tone: 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100',
  },
  {
    label: 'Vehicle Hold (+15m)',
    title: 'Temporary operational stop reported by driver',
    type: 'disruption',
    severity: 'critical',
    delay: 15,
    tone: 'bg-red-50 border-red-300 text-red-900 hover:bg-red-100',
  },
  {
    label: 'Road Clear / On Time',
    title: 'Traffic cleared — vehicle returning to schedule',
    type: 'clear',
    severity: 'info',
    delay: 0,
    tone: 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100',
  },
];

export function DriverView({
  drivers,
  vehicles,
  routesById,
  onUpdateLocation,
  onCreateAlert,
}: DriverViewProps) {
  const [activeDriverId, setActiveDriverId] = useState(drivers[0]?.id ?? '');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [busyReport, setBusyReport] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const driver = drivers.find((d) => d.id === activeDriverId) ?? drivers[0];
  const vehicle = driver ? vehicles.find((v) => v.id === driver.vehicleId) : undefined;
  const route = vehicle ? routesById[vehicle.routeId] : undefined;

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  if (!driver || !vehicle || !route) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <p className="text-base text-slate-600">No active driver shift found.</p>
      </div>
    );
  }

  const currentDriver = driver;
  const currentVehicle = vehicle;
  const currentRoute = route;

  async function handleToggleSharing() {
    const nextState = !currentDriver.isSharingLocation;
    if (!nextState && watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsMessage(
      nextState ? 'Sharing live location with passengers and control desk.' : 'Location sharing paused.',
    );
    await onUpdateLocation(currentDriver.id, {
      isSharingLocation: nextState,
      gpsSource: 'corridor',
    });
  }

  function handleUseDeviceGps() {
    if (!navigator.geolocation) {
      setGpsMessage('Device GPS is not available in this browser.');
      return;
    }
    setGpsMessage('Requesting GPS location...');
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsMessage(
          `Using live device GPS (±${Math.round(pos.coords.accuracy)} m accuracy).`,
        );
        void onUpdateLocation(currentDriver.id, {
          isSharingLocation: true,
          gpsSource: 'gps',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          speedKmh: pos.coords.speed ? pos.coords.speed * 3.6 : currentVehicle.speedKmh,
        });
      },
      () => {
        setGpsMessage('GPS permission declined — continuing on assigned corridor feed.');
        void onUpdateLocation(currentDriver.id, {
          isSharingLocation: true,
          gpsSource: 'corridor',
        });
      },
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
  }

  async function handleQuickAlert(item: (typeof QUICK_REPORTS)[number]) {
    setBusyReport(item.label);
    try {
      await onCreateAlert({
        routeId: currentRoute.id,
        vehicleId: currentVehicle.id,
        type: item.type,
        severity: item.severity,
        title: item.title,
        delayMinutes: item.delay,
        source: 'driver',
      });
    } finally {
      setBusyReport(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-6">
      {/* Driver Header — Large, crystal clear typography */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          {driver.avatarUrl ? (
            <img
              src={driver.avatarUrl}
              alt={`Portrait of driver ${driver.name}`}
              referrerPolicy="no-referrer"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-900 text-white font-display font-bold text-2xl flex items-center justify-center shrink-0">
              {driver.name.slice(0, 1)}
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {driver.name}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-0.5 tabular-nums">
              {MODE_META[vehicle.type].label} {vehicle.fleetNumber} · Route {route.code} · {driver.employeeCode}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto">
          <label htmlFor="driver-select" className="block text-xs font-semibold text-slate-500 mb-1">
            Switch active shift
          </label>
          <select
            id="driver-select"
            value={driver.id}
            onChange={(e) => setActiveDriverId(e.target.value)}
            className="w-full sm:w-56 h-12 px-3 text-base font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary Driver Action — Huge safe tap target */}
      <div className="grid sm:grid-cols-12 gap-4">
        <button
          type="button"
          onClick={() => void handleToggleSharing()}
          className={`sm:col-span-8 min-h-[76px] px-6 rounded-xl text-left flex items-center justify-between gap-4 border-2 transition-colors cursor-pointer ${
            driver.isSharingLocation
              ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
              : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-4">
            <Power className="w-8 h-8 shrink-0" aria-hidden="true" />
            <div>
              <span className="block font-display text-xl sm:text-2xl font-bold leading-tight">
                {driver.isSharingLocation ? 'Sharing Live Location' : 'Start Sharing Location'}
              </span>
              <span className="block text-sm opacity-90 mt-0.5">
                {driver.isSharingLocation
                  ? 'Tap to pause broadcasting to passengers'
                  : 'Tap to appear on the map and earn punctuality tips'}
              </span>
            </div>
          </div>
          <Navigation className="w-7 h-7 shrink-0 opacity-85" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleUseDeviceGps}
          className="sm:col-span-4 min-h-[76px] px-5 rounded-xl bg-white border-2 border-slate-300 text-slate-900 hover:bg-slate-50 flex items-center justify-center gap-3 text-base font-bold transition-colors cursor-pointer"
        >
          <LocateFixed className="w-6 h-6 text-blue-700 shrink-0" aria-hidden="true" />
          <span>Use Device GPS</span>
        </button>
      </div>

      {gpsMessage && (
        <p className="text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg px-4 py-3">
          {gpsMessage}
        </p>
      )}

      {/* High-legibility Glanceable Cab Readout */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-sm font-medium text-slate-600">Next Stop</span>
          <span className="block font-display text-xl font-bold text-slate-900 mt-1.5 leading-snug">
            {vehicle.nextStopName}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-sm font-medium text-slate-600">Arrival Countdown</span>
          <span className="block font-mono text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums mt-1">
            {vehicle.etaNextStopMin} min
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-sm font-medium text-slate-600">Current Speed</span>
          <span className="block font-mono text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums mt-1">
            {vehicle.speedKmh} <span className="text-lg font-medium text-slate-500">km/h</span>
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-sm font-medium text-slate-600">
            {vehicle.type === 'ebus' ? 'Battery Reserve' : 'Seat Load'}
          </span>
          <span className="flex items-center gap-2 font-mono text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums mt-1">
            {vehicle.type === 'ebus' && (
              <BatteryCharging className="w-7 h-7 text-emerald-600" aria-hidden="true" />
            )}
            <span>
              {vehicle.type === 'ebus'
                ? `${Math.round(vehicle.batteryPct ?? 80)}%`
                : `${vehicle.occupancyPct}%`}
            </span>
          </span>
        </div>
      </div>

      {/* Punctuality Bonus Tips & Government Rating */}
      <div className="grid md:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Punctuality Bonus and Tips
            </h2>
            <span className="text-sm font-semibold text-emerald-700 tabular-nums">
              {driver.streakDays}-day streak
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <span className="block text-sm text-slate-500">Tips earned today</span>
              <span className="font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                ₹{driver.tipsEarnedToday}
              </span>
            </div>
            <div>
              <span className="block text-sm text-slate-500">This month</span>
              <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                ₹{driver.tipsEarnedMonth.toLocaleString()}
              </span>
            </div>
          </div>

          <p className="text-sm text-slate-600">
            Consistent on-time sharing builds commuter trust and unlocks both passenger tips and government punctuality bonuses.
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Citizen Rating System
            </h2>
            <span className="text-sm font-semibold text-slate-700 tabular-nums">
              {driver.punctualityPct}% on time
            </span>
          </div>

          <div className="flex items-center gap-4 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5">
              <Star className="w-8 h-8 fill-amber-400 text-amber-500" aria-hidden="true" />
              <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
                {driver.ratingAvg.toFixed(1)}
              </span>
            </div>
            <div className="text-sm text-slate-600 tabular-nums">
              Average across {driver.ratingCount} verified passenger ratings
            </div>
          </div>

          <div className="text-sm text-slate-700">
            <span className="font-semibold">Recent rider notes: </span>
            {driver.recentFeedback.join(' · ')}
          </div>
        </section>
      </div>

      {/* One-Tap Large Delay Alert Buttons */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            One-Tap Road and Delay Updates
          </h2>
        </div>
        <p className="text-sm text-slate-600">
          Tap once to alert waiting commuters and the fleet desk right away.
        </p>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_REPORTS.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={busyReport !== null}
              onClick={() => void handleQuickAlert(item)}
              className={`min-h-[60px] px-4 py-3 rounded-xl border-2 text-base font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${item.tone}`}
            >
              {item.type === 'clear' && <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />}
              <span>{busyReport === item.label ? 'Sending...' : item.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
