import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AlertSeverity,
  AlertType,
  DriverProfile,
  OwnershipType,
  RatingEvent,
  ServerMessage,
  ServiceAlert,
  TipEvent,
  TransitRoute,
  TransitSnapshot,
  TransitVehicle,
  VehicleStatus,
  VehicleType,
} from '../types/transit';

export interface ToastNotice {
  id: string;
  title: string;
  description: string;
  severity: AlertSeverity | 'success';
  routeCode?: string;
}

const EMPTY_SNAPSHOT: TransitSnapshot = {
  routes: [],
  vehicles: [],
  drivers: [],
  alerts: [],
  recentTips: [],
  recentRatings: [],
  serverTime: new Date().toISOString(),
};

export function useTransitLive() {
  const [snapshot, setSnapshot] = useState<TransitSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ ...notice, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const triggerBrowserNotification = useCallback((alert: ServiceAlert) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        new Notification(`Live Transport · Route ${alert.routeCode}`, {
          body: alert.title,
          tag: alert.id,
        });
      } catch {
        // Silently skip in restricted iframe environments
      }
    }
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast({
        title: 'In-app alerts active',
        description: 'Browser notifications are not supported here; alerts appear live inside the app.',
        severity: 'info',
      });
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        pushToast({
          title: 'Delay notifications enabled',
          description: 'You will receive real-time alerts for route delays and disruptions.',
          severity: 'success',
        });
      } else {
        pushToast({
          title: 'Using in-app delay alerts',
          description: 'Browser permission was declined. Live alerts will continue showing inside Live Transport.',
          severity: 'info',
        });
      }
    } catch {
      pushToast({
        title: 'In-app delay alerts active',
        description: 'Live alerts will show automatically as updates arrive.',
        severity: 'info',
      });
    }
  }, [pushToast]);

  // Initial REST fetch + WebSocket real-time subscription
  useEffect(() => {
    let active = true;

    async function fetchInitial() {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        const data = (await res.json()) as TransitSnapshot;
        if (!active) return;
        setSnapshot(data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach Live Transport server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchInitial();

    function connectWs() {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setConnected(true);
        setError(null);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const message = JSON.parse(event.data as string) as ServerMessage;
          switch (message.type) {
            case 'init':
              setSnapshot(message.payload);
              setLoading(false);
              break;
            case 'vehicles:tick':
              setSnapshot((prev) => ({
                ...prev,
                vehicles: message.payload.vehicles,
                serverTime: message.payload.serverTime,
              }));
              break;
            case 'vehicle:updated':
              setSnapshot((prev) => ({
                ...prev,
                vehicles: prev.vehicles.map((v) =>
                  v.id === message.payload.id ? message.payload : v,
                ),
              }));
              break;
            case 'vehicle:added':
              setSnapshot((prev) => {
                if (prev.vehicles.some((v) => v.id === message.payload.id)) return prev;
                return {
                  ...prev,
                  vehicles: [message.payload, ...prev.vehicles],
                };
              });
              break;
            case 'driver:updated':
              setSnapshot((prev) => {
                const exists = prev.drivers.some((d) => d.id === message.payload.id);
                return {
                  ...prev,
                  drivers: exists
                    ? prev.drivers.map((d) => (d.id === message.payload.id ? message.payload : d))
                    : [...prev.drivers, message.payload],
                };
              });
              break;
            case 'alert:created':
              setSnapshot((prev) => {
                if (prev.alerts.some((a) => a.id === message.payload.id)) return prev;
                return {
                  ...prev,
                  alerts: [message.payload, ...prev.alerts],
                };
              });
              pushToast({
                title: `Route ${message.payload.routeCode}: ${message.payload.title}`,
                description:
                  message.payload.delayMinutes > 0
                    ? `Estimated delay +${message.payload.delayMinutes} min`
                    : message.payload.description,
                severity: message.payload.severity,
                routeCode: message.payload.routeCode,
              });
              triggerBrowserNotification(message.payload);
              break;
            case 'alert:resolved':
              setSnapshot((prev) => ({
                ...prev,
                alerts: prev.alerts.map((a) =>
                  a.id === message.payload.id ? message.payload : a,
                ),
              }));
              break;
            case 'tip:created':
              setSnapshot((prev) => {
                if (prev.recentTips.some((t) => t.id === message.payload.id)) return prev;
                return {
                  ...prev,
                  recentTips: [message.payload, ...prev.recentTips].slice(0, 30),
                };
              });
              break;
            case 'rating:created':
              setSnapshot((prev) => {
                if (prev.recentRatings.some((r) => r.id === message.payload.id)) return prev;
                return {
                  ...prev,
                  recentRatings: [message.payload, ...prev.recentRatings].slice(0, 30),
                };
              });
              break;
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        reconnectTimerRef.current = setTimeout(connectWs, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connectWs();

    return () => {
      active = false;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [pushToast, triggerBrowserNotification]);

  // Action Helpers
  const updateDriverLocation = useCallback(
    async (
      driverId: string,
      payload: {
        isSharingLocation?: boolean;
        gpsSource?: 'gps' | 'corridor';
        lat?: number;
        lng?: number;
        speedKmh?: number;
      },
    ) => {
      const res = await fetch(`/api/drivers/${encodeURIComponent(driverId)}/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Could not update driver location');
      return (await res.json()) as { driver: DriverProfile; vehicle: TransitVehicle };
    },
    [],
  );

  const addVehicle = useCallback(
    async (payload: {
      fleetNumber: string;
      routeId: string;
      type: VehicleType;
      ownership: OwnershipType;
      driverName: string;
      cargoNote?: string;
    }) => {
      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Could not add vehicle');
      }
      const data = (await res.json()) as { vehicle: TransitVehicle; driver: DriverProfile };
      pushToast({
        title: `Vehicle ${data.vehicle.fleetNumber} deployed`,
        description: `Now broadcasting live on its assigned corridor.`,
        severity: 'success',
      });
      return data;
    },
    [pushToast],
  );

  const updateVehicle = useCallback(
    async (
      vehicleId: string,
      payload: { status?: VehicleStatus; delayMinutes?: number; isBroadcastActive?: boolean },
    ) => {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Could not update vehicle status');
      return (await res.json()) as TransitVehicle;
    },
    [],
  );

  const createAlert = useCallback(
    async (payload: {
      routeId: string;
      vehicleId?: string;
      type: AlertType;
      severity: AlertSeverity;
      title: string;
      description?: string;
      delayMinutes?: number;
      source?: 'driver' | 'fleet_manager';
    }) => {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Could not publish service alert');
      }
      return (await res.json()) as ServiceAlert;
    },
    [],
  );

  const resolveAlert = useCallback(
    async (alertId: string) => {
      const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/resolve`, {
        method: 'PATCH',
      });
      if (!res.ok) throw new Error('Could not resolve alert');
      const resolved = (await res.json()) as ServiceAlert;
      pushToast({
        title: `Route ${resolved.routeCode} cleared`,
        description: 'Service alert marked resolved.',
        severity: 'success',
      });
      return resolved;
    },
    [pushToast],
  );

  const sendTip = useCallback(
    async (driverId: string, amount: number, note: string) => {
      const res = await fetch(`/api/drivers/${encodeURIComponent(driverId)}/tip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, note }),
      });
      if (!res.ok) throw new Error('Could not send tip');
      const data = (await res.json()) as { driver: DriverProfile; tip: TipEvent };
      pushToast({
        title: `₹${amount} bonus tip sent`,
        description: `Thank you for rewarding ${data.driver.name}'s punctual service.`,
        severity: 'success',
      });
      return data;
    },
    [pushToast],
  );

  const submitRating = useCallback(
    async (driverId: string, stars: number, tag: string, comment: string) => {
      const res = await fetch(`/api/drivers/${encodeURIComponent(driverId)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stars, tag, comment }),
      });
      if (!res.ok) throw new Error('Could not submit rating');
      const data = (await res.json()) as { driver: DriverProfile; rating: RatingEvent };
      pushToast({
        title: `Rating recorded for ${data.driver.name}`,
        description: `Updated citizen average: ${data.driver.ratingAvg.toFixed(1)} / 5`,
        severity: 'success',
      });
      return data;
    },
    [pushToast],
  );

  // Derived lookup dictionaries (avoid global Map collision)
  const routesById: Record<string, TransitRoute> = {};
  for (const r of snapshot.routes) routesById[r.id] = r;

  const driversById: Record<string, DriverProfile> = {};
  for (const d of snapshot.drivers) driversById[d.id] = d;

  const activeAlertsCount = snapshot.alerts.filter((a) => a.active && a.type !== 'clear').length;

  return {
    snapshot,
    routesById,
    driversById,
    activeAlertsCount,
    loading,
    error,
    connected,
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
  };
}
