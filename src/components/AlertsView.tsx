import { useState } from 'react';
import { Bell, BellRing, CheckCircle2, AlertTriangle, Info, Send } from 'lucide-react';
import type {
  AlertSeverity,
  AlertType,
  ServiceAlert,
  TransitRoute,
} from '../types/transit';

interface AlertsViewProps {
  alerts: ServiceAlert[];
  routes: TransitRoute[];
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => void;
  onCreateAlert: (payload: {
    routeId: string;
    type: AlertType;
    severity: AlertSeverity;
    title: string;
    description?: string;
    delayMinutes?: number;
    source: 'fleet_manager';
  }) => Promise<unknown>;
  onResolveAlert: (alertId: string) => Promise<unknown>;
}

function timeAgo(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  return `${hrs}h ago`;
}

export function AlertsView({
  alerts,
  routes,
  notificationPermission,
  onRequestNotifications,
  onCreateAlert,
  onResolveAlert,
}: AlertsViewProps) {
  const [filter, setFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [routeId, setRouteId] = useState(routes[0]?.id ?? '');
  const [alertType, setAlertType] = useState<AlertType>('delay');
  const [severity, setSeverity] = useState<AlertSeverity>('warning');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [delayMinutes, setDelayMinutes] = useState(8);
  const [submitting, setSubmitting] = useState(false);

  const visibleAlerts = alerts.filter((a) => {
    if (filter === 'active') return a.active;
    if (filter === 'resolved') return !a.active;
    return true;
  });

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreateAlert({
        routeId: routeId || routes[0]?.id || '',
        type: alertType,
        severity: alertType === 'clear' ? 'info' : severity,
        title: title.trim(),
        description: description.trim(),
        delayMinutes: alertType === 'clear' ? 0 : delayMinutes,
        source: 'fleet_manager',
      });
      setTitle('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Service Alerts and Notifications
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
            Live delay notices submitted by drivers and transit dispatchers, delivered immediately to connected commuters.
          </p>
        </div>

        <button
          type="button"
          onClick={onRequestNotifications}
          className={`px-4 py-2.5 text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
            notificationPermission === 'granted'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          {notificationPermission === 'granted' ? (
            <>
              <BellRing className="w-4 h-4" aria-hidden="true" />
              <span>Push Alerts Enabled</span>
            </>
          ) : (
            <>
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>Enable Push Notifications</span>
            </>
          )}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Alert Feed */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {(['active', 'resolved', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer min-h-[34px] ${
                    filter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {visibleAlerts.length} notices
            </span>
          </div>

          {visibleAlerts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900">All transit corridors clear</p>
              <p className="text-xs text-slate-500 mt-1">
                No {filter === 'all' ? '' : filter} service alerts at the moment.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleAlerts.map((alert) => {
                const isCritical = alert.severity === 'critical';
                const isWarning = alert.severity === 'warning';
                return (
                  <article
                    key={alert.id}
                    className={`bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                      !alert.active ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isCritical
                            ? 'bg-red-50 text-red-700'
                            : isWarning
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {isCritical || isWarning ? (
                          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Info className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            Route {alert.routeCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">
                            {alert.source === 'driver' ? 'Driver report' : 'Transit control'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{timeAgo(alert.createdAt)}</span>
                          {alert.delayMinutes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700 tabular-nums">
                                +{alert.delayMinutes} min delay
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-base font-bold text-slate-900 mt-1">
                          {alert.title}
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">{alert.description}</p>
                      </div>
                    </div>

                    {alert.active && (
                      <button
                        type="button"
                        onClick={() => void onResolveAlert(alert.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Broadcast New Alert Composer */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Broadcast Dispatch Alert
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Immediately pushes a notification to all open Live Transport sessions.
            </p>
          </div>

          <div>
            <label htmlFor="alert-route" className="block text-xs font-semibold text-slate-700 mb-1">
              Affected route
            </label>
            <select
              id="alert-route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="alert-type" className="block text-xs font-semibold text-slate-700 mb-1">
                Notice type
              </label>
              <select
                id="alert-type"
                value={alertType}
                onChange={(e) => setAlertType(e.target.value as AlertType)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="delay">Traffic Delay</option>
                <option value="disruption">Service Hold</option>
                <option value="roadwork">Road Work</option>
                <option value="weather">Weather Slowdown</option>
                <option value="clear">Service Cleared</option>
              </select>
            </div>
            <div>
              <label htmlFor="alert-sev" className="block text-xs font-semibold text-slate-700 mb-1">
                Severity
              </label>
              <select
                id="alert-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          {alertType !== 'clear' && (
            <div>
              <label htmlFor="alert-delay" className="block text-xs font-semibold text-slate-700 mb-1">
                Estimated delay (minutes)
              </label>
              <input
                id="alert-delay"
                type="number"
                min={1}
                max={120}
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <div>
            <label htmlFor="alert-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Headline
            </label>
            <input
              id="alert-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Signal outage slowing northbound trips"
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="alert-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              Passenger guidance
            </label>
            <textarea
              id="alert-desc"
              rows={3}
              maxLength={320}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional detour or alternate route advice"
              className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Broadcasting...' : 'Publish Live Alert'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
