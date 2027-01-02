import { EventEmitter } from 'events';
import {
  GeofenceBroadcast,
  LiveLocationBroadcast,
  OrderStatusBroadcast,
  TrackingStartSignal,
  TrackingStopSignal,
} from '../types/tracking.types';

export interface TrackingEventMap {
  'partner:gps_start': { partnerId: string; signal: TrackingStartSignal };
  'partner:gps_stop': { partnerId: string; signal: TrackingStopSignal };
  'location:updated': LiveLocationBroadcast;
  'session:updated': OrderStatusBroadcast;
  'geofence:event': GeofenceBroadcast;
}

type EventKey = keyof TrackingEventMap;

/**
 * Typed internal pub/sub bridge decoupling the Tracking Engine state machine
 * from Socket.IO, FCM push wake-up hooks, and external analytics consumers.
 */
class TrackingEventBus extends EventEmitter {
  private pushWakeupHandler?: (partnerId: string, signal: TrackingStartSignal | TrackingStopSignal) => Promise<void>;

  constructor() {
    super();
    this.setMaxListeners(50);
  }

  emitEvent<K extends EventKey>(event: K, payload: TrackingEventMap[K]): boolean {
    return super.emit(event, payload);
  }

  onEvent<K extends EventKey>(event: K, listener: (payload: TrackingEventMap[K]) => void): this {
    return super.on(event, listener);
  }

  offEvent<K extends EventKey>(event: K, listener: (payload: TrackingEventMap[K]) => void): this {
    return super.off(event, listener);
  }

  /**
   * Register an optional push notification adapter (e.g. Firebase Cloud Messaging / APNs)
   * to wake up backgrounded Android/iOS Delivery Partner devices and launch their
   * Foreground Location Service when their WebSocket is disconnected.
   */
  registerPushWakeupAdapter(
    handler: (partnerId: string, signal: TrackingStartSignal | TrackingStopSignal) => Promise<void>
  ): void {
    this.pushWakeupHandler = handler;
  }

  async notifyPushWakeup(partnerId: string, signal: TrackingStartSignal | TrackingStopSignal): Promise<void> {
    if (this.pushWakeupHandler) {
      await this.pushWakeupHandler(partnerId, signal);
      return;
    }
    // Structured hook log for integration visibility during local dev
    console.log(
      `[PushWakeupHook] Partner ${partnerId} offline on WS — would send high-priority FCM data message: action=${signal.action} order=${signal.orderNumber}`
    );
  }
}

export const trackingEventBus = new TrackingEventBus();
