import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createInitialSnapshot } from './server/seedData.ts';
import type {
  TransitSnapshot,
  TransitVehicle,
  ServiceAlert,
  ServerMessage,
  VehicleType,
  VehicleStatus,
  OwnershipType,
  AlertType,
  AlertSeverity,
} from './src/types/transit.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'transit-state.json');

function loadState(): TransitSnapshot {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as TransitSnapshot;
      if (parsed && Array.isArray(parsed.routes) && Array.isArray(parsed.vehicles)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not read persisted transit state, seeding fresh state:', err);
  }
  return createInitialSnapshot();
}

let state: TransitSnapshot = loadState();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Failed to persist transit state:', err);
    }
  }, 600);
}

function calculateHeading(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const rLat1 = (lat1 * Math.PI) / 180;
  const rLat2 = (lat2 * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(rLat2);
  const x = Math.cos(rLat1) * Math.sin(rLat2) - Math.sin(rLat1) * Math.cos(rLat2) * Math.cos(dLng);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const VALID_VEHICLE_TYPES = new Set<VehicleType>(['ebus', 'bus', 'train', 'truck']);
const VALID_STATUSES = new Set<VehicleStatus>(['on_time', 'delayed', 'stopped']);
const VALID_OWNERSHIP = new Set<OwnershipType>(['government', 'private']);
const VALID_ALERT_TYPES = new Set<AlertType>(['delay', 'disruption', 'roadwork', 'weather', 'clear']);
const VALID_SEVERITIES = new Set<AlertSeverity>(['info', 'warning', 'critical']);

const app = express();
app.use(express.json({ limit: '100kb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(message: ServerMessage): void {
  const encoded = JSON.stringify(message);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(encoded);
    }
  });
}

wss.on('connection', (ws) => {
  const initMsg: ServerMessage = {
    type: 'init',
    payload: {
      ...state,
      serverTime: new Date().toISOString(),
    },
  };
  ws.send(JSON.stringify(initMsg));
});

// Server-authoritative corridor telemetry loop (advances active corridor vehicles smoothly)
setInterval(() => {
  const nowIso = new Date().toISOString();
  const routeById = new globalThis.Map(state.routes.map((r) => [r.id, r]));
  const driverById = new globalThis.Map(state.drivers.map((d) => [d.id, d]));

  for (const vehicle of state.vehicles) {
    const driver = driverById.get(vehicle.driverId);
    const route = routeById.get(vehicle.routeId);
    if (!route || route.stops.length < 2) continue;

    // Respect driver location sharing toggle or manual live GPS override
    if (!vehicle.isBroadcastActive || vehicle.status === 'stopped') {
      vehicle.speedKmh = 0;
      vehicle.lastUpdated = nowIso;
      continue;
    }

    if (driver && driver.gpsSource === 'gps' && driver.isSharingLocation) {
      vehicle.lastUpdated = nowIso;
      continue;
    }

    const baseStep =
      vehicle.type === 'train' ? 0.085 : vehicle.type === 'truck' ? 0.052 : 0.048;
    const delayFactor = vehicle.status === 'delayed' ? 0.55 : 1;
    let nextProgress = vehicle.segmentProgress + baseStep * delayFactor;

    let stopIndex = vehicle.stopIndex;
    let direction = vehicle.direction;

    if (nextProgress >= 1) {
      nextProgress = nextProgress - 1;
      stopIndex += direction;
      if (stopIndex >= route.stops.length - 1) {
        stopIndex = route.stops.length - 1;
        direction = -1;
      } else if (stopIndex <= 0) {
        stopIndex = 0;
        direction = 1;
      }
    }

    const targetIdx = clamp(stopIndex + direction, 0, route.stops.length - 1);
    const fromStop = route.stops[stopIndex];
    const toStop = route.stops[targetIdx];

    vehicle.stopIndex = stopIndex;
    vehicle.direction = direction;
    vehicle.segmentProgress = Number(nextProgress.toFixed(4));
    vehicle.lat = Number((fromStop.lat + (toStop.lat - fromStop.lat) * nextProgress).toFixed(6));
    vehicle.lng = Number((fromStop.lng + (toStop.lng - fromStop.lng) * nextProgress).toFixed(6));
    vehicle.heading = Math.round(calculateHeading(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng));

    const nominalSpeed =
      vehicle.type === 'train' ? 60 : vehicle.type === 'truck' ? 44 : vehicle.type === 'ebus' ? 32 : 27;
    vehicle.speedKmh = Math.max(
      12,
      Math.round(nominalSpeed * delayFactor + (Math.sin(Date.now() / 5000 + stopIndex) * 4)),
    );

    const segMinutes = Math.max(
      2,
      Math.abs(toStop.scheduledMinutesFromStart - fromStop.scheduledMinutesFromStart),
    );
    vehicle.nextStopName = toStop.name;
    vehicle.etaNextStopMin = Math.max(
      1,
      Math.round(segMinutes * (1 - nextProgress) + (vehicle.status === 'delayed' ? vehicle.delayMinutes : 0)),
    );

    if (vehicle.type === 'ebus' && typeof vehicle.batteryPct === 'number') {
      vehicle.batteryPct = Number(Math.max(18, vehicle.batteryPct - 0.015).toFixed(1));
      vehicle.co2SavedKgToday = Number(((vehicle.co2SavedKgToday ?? 80) + 0.04).toFixed(1));
    }

    vehicle.lastUpdated = nowIso;
  }

  state.serverTime = nowIso;
  broadcast({
    type: 'vehicles:tick',
    payload: { vehicles: state.vehicles, serverTime: nowIso },
  });
}, 2500);

// REST API Routes
app.get('/api/state', (_req, res) => {
  res.json({
    ...state,
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/drivers/:driverId/location', (req, res) => {
  const driver = state.drivers.find((d) => d.id === req.params.driverId);
  if (!driver) {
    res.status(404).json({ error: 'Driver not found' });
    return;
  }
  const vehicle = state.vehicles.find((v) => v.id === driver.vehicleId);
  if (!vehicle) {
    res.status(404).json({ error: 'Assigned vehicle not found' });
    return;
  }

  const { isSharingLocation, gpsSource, lat, lng, speedKmh } = req.body as {
    isSharingLocation?: boolean;
    gpsSource?: 'gps' | 'corridor';
    lat?: number;
    lng?: number;
    speedKmh?: number;
  };

  if (typeof isSharingLocation === 'boolean') {
    driver.isSharingLocation = isSharingLocation;
    vehicle.isBroadcastActive = isSharingLocation;
  }
  if (gpsSource === 'gps' || gpsSource === 'corridor') {
    driver.gpsSource = gpsSource;
  }
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    vehicle.lat = Number(lat.toFixed(6));
    vehicle.lng = Number(lng.toFixed(6));
    if (typeof speedKmh === 'number' && Number.isFinite(speedKmh)) {
      vehicle.speedKmh = clamp(Math.round(speedKmh), 0, 140);
    }
  }
  vehicle.lastUpdated = new Date().toISOString();

  schedulePersist();
  broadcast({ type: 'driver:updated', payload: driver });
  broadcast({ type: 'vehicle:updated', payload: vehicle });
  res.json({ driver, vehicle });
});

app.post('/api/vehicles', (req, res) => {
  const body = req.body as {
    fleetNumber?: string;
    routeId?: string;
    type?: string;
    ownership?: string;
    driverName?: string;
    cargoNote?: string;
  };

  const fleetNumber = sanitizeText(body.fleetNumber, 20).toUpperCase();
  const route = state.routes.find((r) => r.id === body.routeId) ?? state.routes[0];
  const type: VehicleType = VALID_VEHICLE_TYPES.has(body.type as VehicleType)
    ? (body.type as VehicleType)
    : route.type;
  const ownership: OwnershipType = VALID_OWNERSHIP.has(body.ownership as OwnershipType)
    ? (body.ownership as OwnershipType)
    : type === 'truck'
      ? 'private'
      : 'government';

  if (!fleetNumber) {
    res.status(400).json({ error: 'Fleet number is required' });
    return;
  }

  const startStop = route.stops[0];
  const nextStop = route.stops[1] ?? startStop;
  const nowIso = new Date().toISOString();
  const driverId = `drv-${Date.now()}`;
  const vehicleId = `veh-${Date.now()}`;
  const driverName = sanitizeText(body.driverName, 50) || 'Assigned Operator';

  const newDriver = {
    id: driverId,
    name: driverName,
    employeeCode: `${ownership === 'government' ? 'GOV' : 'PRV'}-${type.toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`,
    vehicleId,
    ratingAvg: 4.8,
    ratingCount: 1,
    punctualityPct: 95,
    tipsEarnedToday: 0,
    tipsEarnedMonth: 0,
    streakDays: 1,
    isSharingLocation: true,
    gpsSource: 'corridor' as const,
    recentFeedback: ['Newly deployed unit'],
  };

  const newVehicle: TransitVehicle = {
    id: vehicleId,
    fleetNumber,
    routeId: route.id,
    type,
    ownership,
    status: 'on_time',
    delayMinutes: 0,
    lat: startStop.lat,
    lng: startStop.lng,
    heading: Math.round(calculateHeading(startStop.lat, startStop.lng, nextStop.lat, nextStop.lng)),
    speedKmh: 28,
    stopIndex: 0,
    segmentProgress: 0.05,
    direction: 1,
    nextStopName: nextStop.name,
    etaNextStopMin: Math.max(2, Math.abs(nextStop.scheduledMinutesFromStart - startStop.scheduledMinutesFromStart)),
    occupancyPct: 18,
    ...(type === 'ebus' ? { batteryPct: 98, co2SavedKgToday: 12 } : {}),
    ...(type === 'truck' && body.cargoNote ? { cargoNote: sanitizeText(body.cargoNote, 80) } : {}),
    driverId,
    lastUpdated: nowIso,
    isBroadcastActive: true,
  };

  state.drivers.push(newDriver);
  state.vehicles.unshift(newVehicle);
  schedulePersist();

  broadcast({ type: 'driver:updated', payload: newDriver });
  broadcast({ type: 'vehicle:added', payload: newVehicle });
  res.status(201).json({ vehicle: newVehicle, driver: newDriver });
});

app.patch('/api/vehicles/:id', (req, res) => {
  const vehicle = state.vehicles.find((v) => v.id === req.params.id);
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found' });
    return;
  }

  const { status, delayMinutes, isBroadcastActive } = req.body as {
    status?: string;
    delayMinutes?: number;
    isBroadcastActive?: boolean;
  };

  if (status && VALID_STATUSES.has(status as VehicleStatus)) {
    vehicle.status = status as VehicleStatus;
    if (status === 'on_time') {
      vehicle.delayMinutes = 0;
    } else if (status === 'delayed' && typeof delayMinutes === 'number') {
      vehicle.delayMinutes = clamp(Math.round(delayMinutes), 1, 90);
    } else if (status === 'stopped') {
      vehicle.speedKmh = 0;
    }
  }
  if (typeof delayMinutes === 'number' && Number.isFinite(delayMinutes)) {
    vehicle.delayMinutes = clamp(Math.round(delayMinutes), 0, 90);
    if (vehicle.delayMinutes > 0 && vehicle.status === 'on_time') {
      vehicle.status = 'delayed';
    }
  }
  if (typeof isBroadcastActive === 'boolean') {
    vehicle.isBroadcastActive = isBroadcastActive;
  }
  vehicle.lastUpdated = new Date().toISOString();

  schedulePersist();
  broadcast({ type: 'vehicle:updated', payload: vehicle });
  res.json(vehicle);
});

app.post('/api/alerts', (req, res) => {
  const body = req.body as {
    routeId?: string;
    vehicleId?: string;
    type?: string;
    severity?: string;
    title?: string;
    description?: string;
    delayMinutes?: number;
    source?: string;
  };

  const route = state.routes.find((r) => r.id === body.routeId) ?? state.routes[0];
  const title = sanitizeText(body.title, 120);
  if (!title) {
    res.status(400).json({ error: 'Alert title is required' });
    return;
  }

  const alertType: AlertType = VALID_ALERT_TYPES.has(body.type as AlertType)
    ? (body.type as AlertType)
    : 'delay';
  const severity: AlertSeverity = VALID_SEVERITIES.has(body.severity as AlertSeverity)
    ? (body.severity as AlertSeverity)
    : alertType === 'clear'
      ? 'info'
      : 'warning';
  const delayMinutes = clamp(Number(body.delayMinutes) || 0, 0, 120);

  const alert: ServiceAlert = {
    id: `alt-${Date.now()}`,
    routeId: route.id,
    routeCode: route.code,
    vehicleId: body.vehicleId ? sanitizeText(body.vehicleId, 40) : undefined,
    type: alertType,
    severity,
    title,
    description: sanitizeText(body.description, 320) || `Live service update reported for Route ${route.code}.`,
    delayMinutes,
    createdAt: new Date().toISOString(),
    active: true,
    source: body.source === 'driver' ? 'driver' : 'fleet_manager',
  };

  state.alerts.unshift(alert);

  // Sync linked vehicle status if reported
  if (alert.vehicleId) {
    const vehicle = state.vehicles.find((v) => v.id === alert.vehicleId);
    if (vehicle) {
      if (alert.type === 'clear') {
        vehicle.status = 'on_time';
        vehicle.delayMinutes = 0;
      } else if (alert.type === 'disruption') {
        vehicle.status = 'stopped';
        vehicle.delayMinutes = delayMinutes || 15;
        vehicle.speedKmh = 0;
      } else {
        vehicle.status = 'delayed';
        vehicle.delayMinutes = delayMinutes || 8;
      }
      vehicle.lastUpdated = new Date().toISOString();
      broadcast({ type: 'vehicle:updated', payload: vehicle });
    }
  }

  schedulePersist();
  broadcast({ type: 'alert:created', payload: alert });
  res.status(201).json(alert);
});

app.patch('/api/alerts/:id/resolve', (req, res) => {
  const alert = state.alerts.find((a) => a.id === req.params.id);
  if (!alert) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }
  alert.active = false;
  if (alert.vehicleId) {
    const vehicle = state.vehicles.find((v) => v.id === alert.vehicleId);
    if (vehicle && vehicle.status !== 'on_time') {
      vehicle.status = 'on_time';
      vehicle.delayMinutes = 0;
      vehicle.lastUpdated = new Date().toISOString();
      broadcast({ type: 'vehicle:updated', payload: vehicle });
    }
  }
  schedulePersist();
  broadcast({ type: 'alert:resolved', payload: alert });
  res.json(alert);
});

app.post('/api/drivers/:driverId/tip', (req, res) => {
  const driver = state.drivers.find((d) => d.id === req.params.driverId);
  if (!driver) {
    res.status(404).json({ error: 'Driver not found' });
    return;
  }

  const amount = clamp(Math.round(Number((req.body as { amount?: number }).amount) || 0), 5, 500);
  const note = sanitizeText((req.body as { note?: string }).note, 100) || 'Punctuality bonus tip';

  driver.tipsEarnedToday += amount;
  driver.tipsEarnedMonth += amount;

  const tipEvent = {
    id: `tip-${Date.now()}`,
    vehicleId: driver.vehicleId,
    driverId: driver.id,
    amount,
    note,
    createdAt: new Date().toISOString(),
  };

  state.recentTips.unshift(tipEvent);
  if (state.recentTips.length > 30) state.recentTips = state.recentTips.slice(0, 30);

  schedulePersist();
  broadcast({ type: 'driver:updated', payload: driver });
  broadcast({ type: 'tip:created', payload: tipEvent });
  res.status(201).json({ driver, tip: tipEvent });
});

app.post('/api/drivers/:driverId/rate', (req, res) => {
  const driver = state.drivers.find((d) => d.id === req.params.driverId);
  if (!driver) {
    res.status(404).json({ error: 'Driver not found' });
    return;
  }

  const body = req.body as { stars?: number; tag?: string; comment?: string };
  const stars = clamp(Math.round(Number(body.stars) || 5), 1, 5);
  const tag = sanitizeText(body.tag, 40) || 'Punctual service';
  const comment = sanitizeText(body.comment, 180);

  const totalScore = driver.ratingAvg * driver.ratingCount + stars;
  driver.ratingCount += 1;
  driver.ratingAvg = Number((totalScore / driver.ratingCount).toFixed(2));
  if (tag && !driver.recentFeedback.includes(tag)) {
    driver.recentFeedback = [tag, ...driver.recentFeedback].slice(0, 5);
  }

  const ratingEvent = {
    id: `rat-${Date.now()}`,
    vehicleId: driver.vehicleId,
    driverId: driver.id,
    stars,
    tag,
    comment,
    createdAt: new Date().toISOString(),
  };

  state.recentRatings.unshift(ratingEvent);
  if (state.recentRatings.length > 30) state.recentRatings = state.recentRatings.slice(0, 30);

  schedulePersist();
  broadcast({ type: 'driver:updated', payload: driver });
  broadcast({ type: 'rating:created', payload: ratingEvent });
  res.status(201).json({ driver, rating: ratingEvent });
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Live Transport server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
