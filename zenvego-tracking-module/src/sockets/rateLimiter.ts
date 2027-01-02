import { env } from '../config/env';

interface SocketRateState {
  lastAcceptedAtMs: number;
  droppedCount: number;
  windowStartMs: number;
  eventsInWindow: number;
}

/**
 * Per-socket GPS ping rate limiter to prevent faulty devices or malicious clients
 * from flooding the tracking engine and WebSocket broadcast rooms.
 */
export class SocketRateLimiter {
  private states = new Map<string, SocketRateState>();
  private readonly minIntervalMs: number;
  private readonly maxPerMinute: number;

  constructor(minIntervalMs: number = env.GPS_RATE_LIMIT_MS, maxPerMinute: number = 90) {
    this.minIntervalMs = minIntervalMs;
    this.maxPerMinute = maxPerMinute;
  }

  check(socketId: string, nowMs: number = Date.now()): {
    allowed: boolean;
    retryAfterMs?: number;
    reason?: 'MIN_INTERVAL' | 'WINDOW_EXCEEDED';
  } {
    let state = this.states.get(socketId);
    if (!state) {
      this.states.set(socketId, {
        lastAcceptedAtMs: nowMs,
        droppedCount: 0,
        windowStartMs: nowMs,
        eventsInWindow: 1,
      });
      return { allowed: true };
    }

    // Reset 60s sliding counter
    if (nowMs - state.windowStartMs >= 60_000) {
      state.windowStartMs = nowMs;
      state.eventsInWindow = 0;
    }

    const elapsed = nowMs - state.lastAcceptedAtMs;
    if (elapsed < this.minIntervalMs) {
      state.droppedCount += 1;
      return {
        allowed: false,
        retryAfterMs: this.minIntervalMs - elapsed,
        reason: 'MIN_INTERVAL',
      };
    }

    if (state.eventsInWindow >= this.maxPerMinute) {
      state.droppedCount += 1;
      return {
        allowed: false,
        retryAfterMs: Math.max(0, 60_000 - (nowMs - state.windowStartMs)),
        reason: 'WINDOW_EXCEEDED',
      };
    }

    state.lastAcceptedAtMs = nowMs;
    state.eventsInWindow += 1;
    return { allowed: true };
  }

  remove(socketId: string): void {
    this.states.delete(socketId);
  }

  getStats(): { trackedSockets: number; totalDropped: number } {
    let totalDropped = 0;
    for (const s of this.states.values()) {
      totalDropped += s.droppedCount;
    }
    return {
      trackedSockets: this.states.size,
      totalDropped,
    };
  }
}
