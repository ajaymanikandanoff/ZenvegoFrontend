import { GeoPoint } from '../types/tracking.types';
import { env } from '../config/env';

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Validate latitude / longitude bounds and guard against NaN / Infinity / (0,0) null-island bugs. */
export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

/** Great-circle Haversine distance in meters between two WGS-84 coordinates. */
export function haversineDistanceMeters(from: GeoPoint, to: GeoPoint): number {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const a =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
}

/** Forward azimuth bearing in degrees [0, 360) from point A to point B. */
export function calculateBearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Estimate ETA in seconds using blended instant + baseline urban speed
 * so traffic-light stops never cause ETA to explode to infinity.
 * Includes a 1.25x road-tortuosity multiplier over straight-line Haversine distance.
 */
export function estimateEtaSeconds(
  remainingStraightLineMeters: number,
  instantSpeedKmh?: number | null,
  fallbackAverageKmh: number = env.DEFAULT_AVERAGE_SPEED_KMH
): number {
  if (remainingStraightLineMeters <= 15) return 0;

  const roadDistanceMeters = remainingStraightLineMeters * 1.25;
  const clampedInstant =
    instantSpeedKmh != null && Number.isFinite(instantSpeedKmh) && instantSpeedKmh > 2
      ? Math.min(Math.max(instantSpeedKmh, 8), 60)
      : fallbackAverageKmh;

  // Blend 45% live speed + 55% baseline urban average for smooth, realistic ETA
  const effectiveSpeedKmh = clampedInstant * 0.45 + fallbackAverageKmh * 0.55;
  const effectiveSpeedMps = effectiveSpeedKmh / 3.6;

  return Math.max(0, Math.round(roadDistanceMeters / effectiveSpeedMps));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Arriving now';
  if (seconds < 60) return '< 1 min';
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export interface JitterFilterState {
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number | null;
  timestampMs: number;
}

export interface FilterResult {
  accepted: boolean;
  reason?:
    | 'INVALID_COORDINATE'
    | 'LOW_ACCURACY'
    | 'TELEPORT_SPIKE'
    | 'STATIONARY_JITTER'
    | 'OUT_OF_ORDER_TIMESTAMP';
  smoothedLat: number;
  smoothedLng: number;
  smoothedSpeedKmh: number;
  heading: number | null;
  deltaDistanceM: number;
}

/**
 * Per-session GPS jitter filter and exponential moving average (EMA) smoother.
 * Rejects low-accuracy fixes, impossible teleport spikes, out-of-order packets,
 * and sub-threshold stationary drift (while still permitting periodic heartbeats).
 */
export class GpsJitterFilter {
  private readonly maxAccuracyM: number;
  private readonly minDistanceM: number;
  private readonly maxSpeedKmh: number;
  private readonly heartbeatMs: number;
  private readonly coordAlpha = 0.65; // higher = faster response, lower = smoother
  private readonly speedAlpha = 0.4;

  constructor(options?: {
    maxAccuracyM?: number;
    minDistanceM?: number;
    maxSpeedKmh?: number;
    heartbeatMs?: number;
  }) {
    this.maxAccuracyM = options?.maxAccuracyM ?? env.GPS_MAX_ACCURACY_METERS;
    this.minDistanceM = options?.minDistanceM ?? env.GPS_MIN_DISTANCE_METERS;
    this.maxSpeedKmh = options?.maxSpeedKmh ?? env.GPS_MAX_SPEED_KMH;
    this.heartbeatMs = options?.heartbeatMs ?? env.GPS_HEARTBEAT_MS;
  }

  evaluate(
    prev: JitterFilterState | undefined,
    sample: {
      lat: number;
      lng: number;
      accuracyM: number | null;
      reportedSpeedKmh: number | null;
      reportedHeading: number | null;
      timestampMs: number;
    }
  ): FilterResult {
    if (!isValidCoordinate(sample.lat, sample.lng)) {
      return {
        accepted: false,
        reason: 'INVALID_COORDINATE',
        smoothedLat: sample.lat,
        smoothedLng: sample.lng,
        smoothedSpeedKmh: 0,
        heading: sample.reportedHeading,
        deltaDistanceM: 0,
      };
    }

    if (sample.accuracyM != null && sample.accuracyM > this.maxAccuracyM) {
      return {
        accepted: false,
        reason: 'LOW_ACCURACY',
        smoothedLat: prev?.lat ?? sample.lat,
        smoothedLng: prev?.lng ?? sample.lng,
        smoothedSpeedKmh: prev?.speedKmh ?? 0,
        heading: prev?.heading ?? sample.reportedHeading,
        deltaDistanceM: 0,
      };
    }

    // First fix for a session: accept immediately
    if (!prev) {
      const initialSpeed =
        sample.reportedSpeedKmh != null && Number.isFinite(sample.reportedSpeedKmh)
          ? Math.max(0, Math.min(sample.reportedSpeedKmh, this.maxSpeedKmh))
          : 0;
      return {
        accepted: true,
        smoothedLat: sample.lat,
        smoothedLng: sample.lng,
        smoothedSpeedKmh: Number(initialSpeed.toFixed(1)),
        heading: sample.reportedHeading != null ? normalizeHeading(sample.reportedHeading) : null,
        deltaDistanceM: 0,
      };
    }

    const dtMs = sample.timestampMs - prev.timestampMs;
    if (dtMs < -2000) {
      return {
        accepted: false,
        reason: 'OUT_OF_ORDER_TIMESTAMP',
        smoothedLat: prev.lat,
        smoothedLng: prev.lng,
        smoothedSpeedKmh: prev.speedKmh,
        heading: prev.heading,
        deltaDistanceM: 0,
      };
    }

    const rawDeltaM = haversineDistanceMeters(
      { lat: prev.lat, lng: prev.lng },
      { lat: sample.lat, lng: sample.lng }
    );

    const dtSeconds = Math.max(dtMs / 1000, 0.2);
    const impliedSpeedKmh = (rawDeltaM / dtSeconds) * 3.6;

    // Reject impossible teleportation spikes (multipath GPS bounce)
    if (rawDeltaM > 50 && impliedSpeedKmh > this.maxSpeedKmh) {
      return {
        accepted: false,
        reason: 'TELEPORT_SPIKE',
        smoothedLat: prev.lat,
        smoothedLng: prev.lng,
        smoothedSpeedKmh: prev.speedKmh,
        heading: prev.heading,
        deltaDistanceM: 0,
      };
    }

    // Suppress stationary GPS drift unless heartbeat interval elapsed
    if (rawDeltaM < this.minDistanceM && dtMs < this.heartbeatMs) {
      return {
        accepted: false,
        reason: 'STATIONARY_JITTER',
        smoothedLat: prev.lat,
        smoothedLng: prev.lng,
        smoothedSpeedKmh: prev.speedKmh,
        heading: prev.heading,
        deltaDistanceM: 0,
      };
    }

    // Smooth coordinate using EMA; snap faster when moving significantly
    const adaptiveAlpha = rawDeltaM > 25 ? 0.85 : this.coordAlpha;
    const smoothedLat = prev.lat + adaptiveAlpha * (sample.lat - prev.lat);
    const smoothedLng = prev.lng + adaptiveAlpha * (sample.lng - prev.lng);

    const effectiveRawSpeed =
      sample.reportedSpeedKmh != null && Number.isFinite(sample.reportedSpeedKmh) && sample.reportedSpeedKmh >= 0
        ? Math.min(sample.reportedSpeedKmh, this.maxSpeedKmh)
        : Math.min(impliedSpeedKmh, this.maxSpeedKmh);

    const smoothedSpeedKmh = Number(
      (prev.speedKmh + this.speedAlpha * (effectiveRawSpeed - prev.speedKmh)).toFixed(1)
    );

    const computedHeading =
      rawDeltaM >= 3
        ? calculateBearingDegrees({ lat: prev.lat, lng: prev.lng }, { lat: smoothedLat, lng: smoothedLng })
        : prev.heading;

    const heading =
      sample.reportedHeading != null && Number.isFinite(sample.reportedHeading)
        ? normalizeHeading(sample.reportedHeading)
        : computedHeading != null
          ? Number(computedHeading.toFixed(1))
          : null;

    const deltaDistanceM =
      rawDeltaM >= this.minDistanceM
        ? haversineDistanceMeters(
            { lat: prev.lat, lng: prev.lng },
            { lat: smoothedLat, lng: smoothedLng }
          )
        : 0;

    return {
      accepted: true,
      smoothedLat: Number(smoothedLat.toFixed(6)),
      smoothedLng: Number(smoothedLng.toFixed(6)),
      smoothedSpeedKmh,
      heading,
      deltaDistanceM,
    };
  }
}

function normalizeHeading(deg: number): number {
  return Number((((deg % 360) + 360) % 360).toFixed(1));
}
