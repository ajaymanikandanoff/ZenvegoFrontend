import { io, Socket } from 'socket.io-client';
import { mapsConfig } from '../config/mapsConfig';

/**
 * Singleton Socket.IO client manager with token switching and automatic reconnect.
 * Reuses a single WebSocket connection per active role session.
 */
class TrackingSocketManager {
  private socket: Socket | null = null;
  private currentToken: string | null = null;

  connect(token: string): Socket {
    if (this.socket && this.currentToken === token) {
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    this.disconnect();
    this.currentToken = token;

    this.socket = io(mapsConfig.trackingApiUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    return this.socket;
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.currentToken = null;
  }
}

export const trackingSocket = new TrackingSocketManager();
