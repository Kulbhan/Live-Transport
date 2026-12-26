import { useMemo, useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import {
  MODE_META,
  type DriverProfile,
  type OwnershipType,
  type TransitRoute,
  type TransitVehicle,
  type VehicleStatus,
  type VehicleType,
} from '../types/transit';
import { TransitIcon } from './TransitIcon';

interface FleetDashboardViewProps {
  routes: TransitRoute[];
  vehicles: TransitVehicle[];
  drivers: DriverProfile[];
  routesById: Record<string, TransitRoute>;
  driversById: Record<string, DriverProfile>;
  onTrackVehicle: (vehicleId: string) => void;
  onUpdateVehicle: (
    vehicleId: string,
    payload: { status?: VehicleStatus; delayMinutes?: number; isBroadcastActive?: boolean },
  ) => Promise<unknown>;
  onAddVehicle: (payload: {
    fleetNumber: string;
    routeId: string;
    type: VehicleType;
    ownership: OwnershipType;
    driverName: string;
    cargoNote?: string;
  }) => Promise<unknown>;
}

const EBUS_IMAGE_URL = '/src/assets/images/ebus_city_transit_1798219493789.jpg';

export function FleetDashboardView({
  routes,
  vehicles,
  drivers,
  routesById,
  driversById,
  onTrackVehicle,
  onUpdateVehicle,
  onAddVehicle,
}: FleetDashboardViewProps) {
  const [ownerFilter, setOwnerFilter] = useState<'all' | OwnershipType>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add vehicle form state
  const [fleetNumber, setFleetNumber] = useState('');
  const [type, setType] = useState<VehicleType>('ebus');
  const [ownership, setOwnership] = useState<OwnershipType>('government');
  const [routeId, setRouteId] = useState(routes[0]?.id ?? '');
  const [driverName, setDriverName] = useState('');
  const [cargoNote, setCargoNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleVehicles = useMemo(
    () =>
      vehicles.filter((v) => ownerFilter === 'all' || v.ownership === ownerFilter),
    [vehicles, ownerFilter],
  );

  const onTimeCount = vehicles.filter((v) => v.status === 'on_time').length;
  const onTimePct = vehicles.length ? Math.round((onTimeCount / vehicles.length) * 100) : 0;
  const ebuses = vehicles.filter((v) => v.type === 'ebus');
  const totalCo2Saved = Math.round(
    ebuses.reduce((sum, v) => sum + (v.co2SavedKgToday ?? 0), 0),
  );
  const avgBattery = ebuses.length
    ? Math.round(
        ebuses.reduce((sum, v) => sum + (v.batteryPct ?? 0), 0) / ebuses.length,
      )
    : 0;
  const totalTipsToday = drivers.reduce((sum, d) => sum + d.tipsEarnedToday, 0);
  const estimatedFuelSavingsInr = Math.round(ebuses.length * 2450);

  async function handleDeployVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!fleetNumber.trim()) {
      setFormError('Enter a fleet number such as EB-305 or TRK-904.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await onAddVehicle({
        fleetNumber: fleetNumber.trim(),
        routeId: routeId || routes[0]?.id || '',
        type,
        ownership,
        driverName: driverName.trim() || 'Assigned Operator',
        cargoNote: type === 'truck' ? cargoNote.trim() : undefined,
      });
      setFleetNumber('');
      setDriverName('');
      setCargoNote('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to deploy vehicle.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Fleet Oversight Dashboard
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
            Unified command view for government public buses, electric E-Bus coaches, metro rail, and private commercial freight trucks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="px-4 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{showAddForm ? 'Close Form' : 'Deploy Vehicle'}</span>
        </button>
      </div>

      {/* Add Vehicle Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleDeployVehicle}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-900">
            Add Unit to Live Fleet
          </h2>
          {formError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="new-fleet" className="block text-xs font-semibold text-slate-700 mb-1">
                Fleet number
              </label>
              <input
                id="new-fleet"
                type="text"
                required
                value={fleetNumber}
                onChange={(e) => setFleetNumber(e.target.value)}
                placeholder="e.g. EB-305"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="new-type" className="block text-xs font-semibold text-slate-700 mb-1">
                Vehicle type
              </label>
              <select
                id="new-type"
                value={type}
                onChange={(e) => {
                  const val = e.target.value as VehicleType;
                  setType(val);
                  setOwnership(val === 'truck' ? 'private' : 'government');
                }}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="ebus">Electric E-Bus</option>
                <option value="bus">Government Bus</option>
                <option value="train">Metro Train</option>
                <option value="truck">Private Freight Truck</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-owner" className="block text-xs font-semibold text-slate-700 mb-1">
                Operator sector
              </label>
              <select
                id="new-owner"
                value={ownership}
                onChange={(e) => setOwnership(e.target.value as OwnershipType)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="government">Government</option>
                <option value="private">Private</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-route" className="block text-xs font-semibold text-slate-700 mb-1">
                Assigned route
              </label>
              <select
                id="new-route"
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-driver" className="block text-xs font-semibold text-slate-700 mb-1">
                Driver name
              </label>
              <input
                id="new-driver"
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="e.g. Sunita Devi"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          {type === 'truck' && (
            <div className="max-w-md">
              <label htmlFor="new-cargo" className="block text-xs font-semibold text-slate-700 mb-1">
                Cargo manifest note (optional)
              </label>
              <input
                id="new-cargo"
                type="text"
                value={cargoNote}
                onChange={(e) => setCargoNote(e.target.value)}
                placeholder="e.g. Regional depot supplies"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Deploying...' : 'Start Live Tracking'}
            </button>
          </div>
        </form>
      )}

      {/* Full-width 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500">Active Fleet</span>
          <span className="block font-mono text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            {vehicles.length}
          </span>
          <span className="block text-xs text-slate-500 mt-1 tabular-nums">
            {vehicles.filter((v) => v.ownership === 'government').length} govt ·{' '}
            {vehicles.filter((v) => v.ownership === 'private').length} private
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500">On-Time Performance</span>
          <span className="block font-mono text-3xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {onTimePct}%
          </span>
          <span className="block text-xs text-slate-500 mt-1 tabular-nums">
            {onTimeCount} of {vehicles.length} on schedule
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500">E-Bus CO2 Saved Today</span>
          <span className="block font-mono text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            {totalCo2Saved} kg
          </span>
          <span className="block text-xs text-slate-500 mt-1 tabular-nums">
            {ebuses.length} electric coaches · {avgBattery}% avg charge
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs font-medium text-slate-500">Driver Bonus Tips Today</span>
          <span className="block font-mono text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            ₹{totalTipsToday.toLocaleString()}
          </span>
          <span className="block text-xs text-slate-500 mt-1">
            Paid via citizen punctuality ratings
          </span>
        </div>
      </div>

      {/* Government E-Bus Public Profit Feature Split */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 min-h-[220px] bg-slate-100">
          <img
            src={EBUS_IMAGE_URL}
            alt="Modern electric government city bus parked at a glass transit hub"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-4">
          <div className="space-y-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Electric Bus Program and Public Savings
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl">
              Integrating government E-Buses into live tracking lowers operating fuel costs, reduces urban tailpipe emissions, and improves commuter confidence with exact arrival times.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-100">
            <div>
              <span className="block text-xs text-slate-500">Active E-Buses</span>
              <span className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {ebuses.length}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Est. Daily Fuel Saved</span>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                ₹{estimatedFuelSavingsInr.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Avg Battery Reserve</span>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {avgBattery}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Fleet Oversight Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Live Vehicle Roster
          </h2>
          <div
            role="group"
            aria-label="Filter fleet sector"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(['all', 'government', 'private'] as const).map((sector) => (
              <button
                key={sector}
                type="button"
                onClick={() => setOwnerFilter(sector)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
                  ownerFilter === sector
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sector === 'all' ? 'All Sectors' : sector}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-slate-500 border-b border-slate-200 bg-slate-50/70">
                <th className="px-5 py-3">Unit</th>
                <th className="px-4 py-3">Route &amp; Sector</th>
                <th className="px-4 py-3">Driver &amp; Rating</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Speed</th>
                <th className="px-4 py-3 text-right">Energy / Load</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleVehicles.map((vehicle) => {
                const route = routesById[vehicle.routeId];
                const driver = driversById[vehicle.driverId];
                const meta = MODE_META[vehicle.type];

                return (
                  <tr key={vehicle.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 ${meta.bgClass}`}
                        >
                          <TransitIcon type={vehicle.type} className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="font-mono font-semibold text-slate-900">
                            {vehicle.fleetNumber}
                          </div>
                          <div className="text-xs text-slate-500">{meta.label}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">
                        {route ? `${route.code} · ${route.name}` : 'Unassigned'}
                      </div>
                      <div className="text-xs text-slate-500 capitalize">
                        {vehicle.ownership} fleet
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">
                        {driver?.name ?? '—'}
                      </div>
                      {driver && (
                        <div className="text-xs text-slate-500 tabular-nums">
                          {driver.ratingAvg.toFixed(1)} rating · ₹{driver.tipsEarnedToday} tips
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Status for ${vehicle.fleetNumber}`}
                        value={vehicle.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as VehicleStatus;
                          void onUpdateVehicle(vehicle.id, {
                            status: nextStatus,
                            delayMinutes: nextStatus === 'delayed' ? 10 : nextStatus === 'on_time' ? 0 : 15,
                          });
                        }}
                        className={`h-9 px-2.5 text-xs font-semibold border rounded-lg bg-white cursor-pointer ${
                          vehicle.status === 'on_time'
                            ? 'text-emerald-700 border-emerald-200'
                            : vehicle.status === 'delayed'
                              ? 'text-amber-700 border-amber-200'
                              : 'text-red-700 border-red-200'
                        }`}
                      >
                        <option value="on_time">On time</option>
                        <option value="delayed">Delayed</option>
                        <option value="stopped">Stopped</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-800 tabular-nums">
                      {vehicle.speedKmh} km/h
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {vehicle.type === 'ebus'
                        ? `${Math.round(vehicle.batteryPct ?? 0)}% SoC`
                        : `${vehicle.occupancyPct}% load`}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onTrackVehicle(vehicle.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-50 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Track</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
