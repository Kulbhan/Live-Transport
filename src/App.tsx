/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useTransitLive } from './hooks/useTransitLive';
import { TopNav } from './components/TopNav';
import { LiveMapView } from './components/LiveMapView';
import { SchedulesView } from './components/SchedulesView';
import { DriverView } from './components/DriverView';
import { FleetDashboardView } from './components/FleetDashboardView';
import { AlertsView } from './components/AlertsView';
import { TipRateModal } from './components/TipRateModal';
import type { AppView, DriverProfile, TransitVehicle } from './types/transit';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('map');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>('veh-eb101');
  const [tipTarget, setTipTarget] = useState<{
    vehicle: TransitVehicle;
    driver: DriverProfile;
  } | null>(null);
  const [mapQuotaExceeded, setMapQuotaExceeded] = useState(false);

  const {
    snapshot,
    routesById,
    driversById,
    activeAlertsCount,
    loading,
    error,
    toasts,
    dismissToast,
    notificationPermission,
    requestNotificationPermission,
    updateDriverLocation,
    addVehicle,
    updateVehicle,
    createAlert,
    resolveAlert,
    sendTip,
    submitRating,
  } = useTransitLive();

  // Listen for Google Maps Platform quota events (Case A Demo Key)
  useEffect(() => {
    const handleQuota = () => setMapQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const handleTrackVehicleOnMap = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    setActiveView('map');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Required non-intrusive quota notice banner when demo key quota is reached */}
      {mapQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopNav
        activeView={activeView}
        onChangeView={setActiveView}
        activeAlertsCount={activeAlertsCount}
      />

      <main className="flex-1">
        {loading && snapshot.vehicles.length === 0 ? (
          <div className="max-w-7xl mx-auto p-6 space-y-4" aria-busy="true">
            <div className="h-8 w-56 bg-slate-200 rounded-lg animate-pulse" />
            <div className="h-[480px] w-full bg-slate-200 rounded-xl animate-pulse" />
          </div>
        ) : error && snapshot.vehicles.length === 0 ? (
          <div className="max-w-lg mx-auto my-16 p-6 bg-white border border-slate-200 rounded-xl text-center space-y-3">
            <h1 className="font-display text-lg font-bold text-slate-900">
              Unable to load live transit data
            </h1>
            <p className="text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Retry connection
            </button>
          </div>
        ) : activeView === 'map' ? (
          <LiveMapView
            routes={snapshot.routes}
            vehicles={snapshot.vehicles}
            routesById={routesById}
            driversById={driversById}
            selectedVehicleId={selectedVehicleId}
            onSelectVehicle={setSelectedVehicleId}
            onOpenTipRate={(vehicle, driver) => setTipTarget({ vehicle, driver })}
            mapQuotaExceeded={mapQuotaExceeded}
          />
        ) : activeView === 'schedules' ? (
          <SchedulesView
            routes={snapshot.routes}
            vehicles={snapshot.vehicles}
            onTrackVehicle={handleTrackVehicleOnMap}
          />
        ) : activeView === 'driver' ? (
          <DriverView
            drivers={snapshot.drivers}
            vehicles={snapshot.vehicles}
            routesById={routesById}
            onUpdateLocation={updateDriverLocation}
            onCreateAlert={createAlert}
          />
        ) : activeView === 'fleet' ? (
          <FleetDashboardView
            routes={snapshot.routes}
            vehicles={snapshot.vehicles}
            drivers={snapshot.drivers}
            routesById={routesById}
            driversById={driversById}
            onTrackVehicle={handleTrackVehicleOnMap}
            onUpdateVehicle={updateVehicle}
            onAddVehicle={addVehicle}
          />
        ) : (
          <AlertsView
            alerts={snapshot.alerts}
            routes={snapshot.routes}
            notificationPermission={notificationPermission}
            onRequestNotifications={() => void requestNotificationPermission()}
            onCreateAlert={createAlert}
            onResolveAlert={resolveAlert}
          />
        )}
      </main>

      {/* In-app real-time toast stack for delay alerts and tips */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-16 md:bottom-5 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto bg-white border rounded-xl shadow-lg p-3.5 flex items-start justify-between gap-3 ${
                toast.severity === 'critical'
                  ? 'border-red-300'
                  : toast.severity === 'warning'
                    ? 'border-amber-300'
                    : toast.severity === 'success'
                      ? 'border-emerald-300'
                      : 'border-slate-200'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  {toast.title}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{toast.description}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Tip & Rate Modal */}
      {tipTarget && (
        <TipRateModal
          vehicle={tipTarget.vehicle}
          driver={tipTarget.driver}
          onClose={() => setTipTarget(null)}
          onSendTip={sendTip}
          onSubmitRating={submitRating}
        />
      )}
    </div>
  );
}
