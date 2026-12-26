export type VehicleType = 'ebus' | 'bus' | 'train' | 'truck';

export type VehicleStatus = 'on_time' | 'delayed' | 'stopped';

export type OwnershipType = 'government' | 'private';

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface RouteStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  scheduledMinutesFromStart: number;
  platform?: string;
}

export interface TransitRoute {
  id: string;
  code: string;
  name: string;
  type: VehicleType;
  ownership: OwnershipType;
  color: string;
  frequencyMin: number;
  avgTravelMin: number;
  distanceKm: number;
  fareLabel: string;
  firstDeparture: string;
  lastDeparture: string;
  stops: RouteStop[];
}

export interface DriverProfile {
  id: string;
  name: string;
  employeeCode: string;
  vehicleId: string;
  avatarUrl?: string;
  ratingAvg: number;
  ratingCount: number;
  punctualityPct: number;
  tipsEarnedToday: number;
  tipsEarnedMonth: number;
  streakDays: number;
  isSharingLocation: boolean;
  gpsSource: 'gps' | 'corridor';
  recentFeedback: string[];
}

export interface TransitVehicle {
  id: string;
  fleetNumber: string;
  routeId: string;
  type: VehicleType;
  ownership: OwnershipType;
  status: VehicleStatus;
  delayMinutes: number;
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
  stopIndex: number;
  segmentProgress: number;
  direction: 1 | -1;
  nextStopName: string;
  etaNextStopMin: number;
  occupancyPct: number;
  batteryPct?: number;
  co2SavedKgToday?: number;
  driverId: string;
  lastUpdated: string;
  isBroadcastActive: boolean;
  cargoNote?: string;
}

export type AlertType = 'delay' | 'disruption' | 'roadwork' | 'weather' | 'clear';
export type AlertSeverity = 'info' | 'warning' | 'critical';

export interface ServiceAlert {
  id: string;
  routeId: string;
  routeCode: string;
  vehicleId?: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  delayMinutes: number;
  createdAt: string;
  active: boolean;
  source: 'driver' | 'fleet_manager';
}

export interface TipEvent {
  id: string;
  vehicleId: string;
  driverId: string;
  amount: number;
  note: string;
  createdAt: string;
}

export interface RatingEvent {
  id: string;
  vehicleId: string;
  driverId: string;
  stars: number;
  tag: string;
  comment: string;
  createdAt: string;
}

export interface TransitSnapshot {
  routes: TransitRoute[];
  vehicles: TransitVehicle[];
  drivers: DriverProfile[];
  alerts: ServiceAlert[];
  recentTips: TipEvent[];
  recentRatings: RatingEvent[];
  serverTime: string;
}

export type AppView = 'map' | 'schedules' | 'driver' | 'fleet' | 'alerts';

export type ServerMessage =
  | { type: 'init'; payload: TransitSnapshot }
  | { type: 'vehicles:tick'; payload: { vehicles: TransitVehicle[]; serverTime: string } }
  | { type: 'vehicle:updated'; payload: TransitVehicle }
  | { type: 'vehicle:added'; payload: TransitVehicle }
  | { type: 'driver:updated'; payload: DriverProfile }
  | { type: 'alert:created'; payload: ServiceAlert }
  | { type: 'alert:resolved'; payload: ServiceAlert }
  | { type: 'tip:created'; payload: TipEvent }
  | { type: 'rating:created'; payload: RatingEvent };

export const MODE_META: Record<
  VehicleType,
  { label: string; shortLabel: string; color: string; bgClass: string; textClass: string; borderClass: string }
> = {
  ebus: {
    label: 'E-Bus',
    shortLabel: 'E-Bus',
    color: '#059669',
    bgClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
  },
  bus: {
    label: 'Govt Bus',
    shortLabel: 'Bus',
    color: '#1d4ed8',
    bgClass: 'bg-blue-700',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200',
  },
  train: {
    label: 'Metro Rail',
    shortLabel: 'Train',
    color: '#4338ca',
    bgClass: 'bg-indigo-700',
    textClass: 'text-indigo-700',
    borderClass: 'border-indigo-200',
  },
  truck: {
    label: 'Freight Truck',
    shortLabel: 'Truck',
    color: '#b45309',
    bgClass: 'bg-amber-700',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
  },
};
