import { useEffect, useRef, useState } from 'react';
import { Activity, CheckCircle2, Navigation, Power, Radio, Satellite, ShieldAlert } from 'lucide-react';
import { ZenvegoGoogleMap } from '../components/ZenvegoGoogleMap';
import {
  fetchPartnerActiveTask,
  mintDevToken,
  sendPartnerLocationFallback,
  triggerOrderLifecycleWebhook,
} from '../services/trackingApi';
import { trackingSocket } from '../services/trackingSocket';
import {
  GeoPoint,
  OrderSummary,
  PartnerSummary,
  TrackingStartSignal,
  TrackingStopSignal,
} from '../types/tracking';

interface PartnerDutyViewProps {
  partners: PartnerSummary[];
  orders: OrderSummary[];
  onRefreshCatalog: () => void;
}

export function PartnerDutyView({ partners, orders, onRefreshCatalog }: PartnerDutyViewProps) {
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(partners[0]?.id ?? '');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id ?? '');
  const [token, setToken] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const [useRealGps, setUseRealGps] = useState(false);
  const [activeTask, setActiveTask] = useState<TrackingStartSignal | null>(null);
  const [lastStop, setLastStop] = useState<TrackingStopSignal | null>(null);
  const [currentPos, setCurrentPos] = useState<(GeoPoint & { heading?: number | null }) | null>(null);
  const [trail, setTrail] = useState<GeoPoint[]>([]);
  const [pingsSent, setPingsSent] = useState(0);
  const [liveTelemetry, setLiveTelemetry] = useState<{ dist?: number; eta?: string }>({});
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const useRealGpsRef = useRef(useRealGps);
  useRealGpsRef.current = useRealGps;
  const tokenRef = useRef(token);
  tokenRef.current = token;

  useEffect(() => {
    if (!selectedPartnerId && partners.length > 0) setSelectedPartnerId(partners[0].id);
  }, [partners, selectedPartnerId]);

  useEffect(() => {
    if (!selectedOrderId && orders.length > 0) setSelectedOrderId(orders[0].id);
  }, [orders, selectedOrderId]);

  const appendLog = (msg: string) => {
    const t = new Date().toLocaleTimeString();
    setEventLog((prev) => [`[${t}] ${msg}`, ...prev].slice(0, 18));
  };

  const stopGpsHardware = (emitStatus = true) => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setGpsActive(false);

    if (emitStatus) {
      const sock = trackingSocket.getSocket();
      sock?.emit('tracking:gps_status', {
        active: false,
        mode: useRealGpsRef.current ? 'WEB_WATCH_POSITION' : 'SIMULATOR',
      });
    }
  };

  const sendLocation = (
    orderId: string,
    lat: number,
    lng: number,
    accuracy: number | null,
    speed: number | null,
    heading: number | null,
    speedUnit: 'kmh' | 'mps',
    timestamp: number
  ) => {
    setCurrentPos({ lat, lng, heading });
    const sock = trackingSocket.getSocket();

    if (sock?.connected) {
      sock.emit(
        'location:update',
        { orderId, lat, lng, accuracy, speed, heading, speedUnit, timestamp },
        (ack: { accepted?: boolean; code?: string; data?: { remainingDistanceM?: number; etaText?: string } }) => {
          if (ack?.accepted) {
            setPingsSent((n) => n + 1);
            setTrail((prev) => [...prev.slice(-199), { lat, lng }]);
            setLiveTelemetry({ dist: ack.data?.remainingDistanceM, eta: ack.data?.etaText });
          } else if (ack?.code && ack.code !== 'STATIONARY_JITTER') {
            appendLog(`Ping skipped: ${ack.code}`);
          }
        }
      );
    } else if (tokenRef.current) {
      // Automatic HTTP REST fallback when WebSocket drops
      sendPartnerLocationFallback(tokenRef.current, {
        orderId,
        lat,
        lng,
        accuracy,
        speed,
        heading,
        speedUnit,
        timestamp,
      })
        .then((res) => {
          if (res.accepted) {
            setPingsSent((n) => n + 1);
            setTrail((prev) => [...prev.slice(-199), { lat, lng }]);
            appendLog('Sent GPS via HTTP fallback');
          }
        })
        .catch(() => {});
    }
  };

  const startGpsHardware = (signal: TrackingStartSignal) => {
    stopGpsHardware(false);
    setActiveTask(signal);
    setLastStop(null);
    setGpsError(null);
    setTrail([]);
    setGpsActive(true);

    const sock = trackingSocket.getSocket();

    if (useRealGpsRef.current && navigator.geolocation) {
      appendLog(`AUTO-START: navigator.geolocation.watchPosition (${signal.orderNumber})`);
      sock?.emit('tracking:gps_status', {
        orderId: signal.orderId,
        active: true,
        permissionState: 'granted',
        mode: 'WEB_WATCH_POSITION',
      });
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          sendLocation(
            signal.orderId,
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy,
            pos.coords.speed,
            pos.coords.heading,
            'mps',
            pos.timestamp || Date.now()
          );
        },
        (err) => {
          setGpsError(err.message);
          appendLog(`GPS permission error: ${err.message}`);
          sock?.emit('tracking:gps_status', {
            orderId: signal.orderId,
            active: false,
            permissionState: 'denied',
            mode: 'WEB_WATCH_POSITION',
            errorMessage: err.message,
          });
        },
        signal.config.webOptions
      );
      return;
    }

    // Built-in simulator mode for desk verification (passes strict 130 km/h backend filter)
    appendLog(`AUTO-START: Route Simulator active for ${signal.orderNumber}`);
    sock?.emit('tracking:gps_status', {
      orderId: signal.orderId,
      active: true,
      permissionState: 'granted',
      mode: 'SIMULATOR',
    });

    let progress = 0;
    let virtualClockMs = Date.now();

    const tick = () => {
      progress = Math.min(1, progress + 0.03);
      virtualClockMs += 10_000; // ~10s virtual travel per 1.2s real tick => realistic urban pace
      const curve = Math.sin(progress * Math.PI) * 0.002;
      const lat = signal.pickup.lat + (signal.dropoff.lat - signal.pickup.lat) * progress + curve;
      const lng = signal.pickup.lng + (signal.dropoff.lng - signal.pickup.lng) * progress - curve * 0.45;
      sendLocation(signal.orderId, lat, lng, 7, 24, null, 'kmh', virtualClockMs);
    };

    tick();
    simTimerRef.current = window.setInterval(tick, 1200);
  };

  useEffect(() => {
    const partner = partners.find((p) => p.id === selectedPartnerId);
    if (!partner) return;

    let disposed = false;
    stopGpsHardware(false);
    setPingsSent(0);
    setTrail([]);
    setActiveTask(null);
    setLastStop(null);

    (async () => {
      try {
        const jwt = await mintDevToken(partner.id, 'PARTNER', partner.name);
        if (disposed) return;
        setToken(jwt);

        const socket = trackingSocket.connect(jwt);

        const onConnect = async () => {
          setConnected(true);
          appendLog(`Connected to partner:${partner.id} command room`);
          // App-launch recovery check (mirrors Android Foreground Service boot check)
          const recovery = await fetchPartnerActiveTask(jwt).catch(() => null);
          if (!disposed && recovery?.shouldTrackGps && recovery.trackingConfig) {
            appendLog(`Recovery: resuming active order ${recovery.trackingConfig.orderNumber}`);
            startGpsHardware(recovery.trackingConfig);
          }
        };
        const onDisconnect = () => {
          setConnected(false);
          appendLog('WebSocket disconnected (HTTP fallback ready)');
        };
        const onStart = (signal: TrackingStartSignal) => {
          appendLog(`Received tracking:start for ${signal.orderNumber} (${signal.orderStatus})`);
          startGpsHardware(signal);
        };
        const onStop = (signal: TrackingStopSignal) => {
          appendLog(
            `Received tracking:stop (${signal.reason}) • ${signal.summary.totalDistanceM}m, ${signal.summary.breadcrumbCount} pts`
          );
          stopGpsHardware(true);
          setActiveTask(null);
          setLastStop(signal);
          onRefreshCatalog();
        };

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('tracking:start', onStart);
        socket.on('tracking:stop', onStop);

        if (socket.connected) void onConnect();

        return () => {
          socket.off('connect', onConnect);
          socket.off('disconnect', onDisconnect);
          socket.off('tracking:start', onStart);
          socket.off('tracking:stop', onStop);
        };
      } catch (err) {
        appendLog(`Connection error: ${err instanceof Error ? err.message : 'failed'}`);
      }
    })();

    return () => {
      disposed = true;
      stopGpsHardware(false);
    };
  }, [selectedPartnerId]);

  const fireWebhook = async (action: 'accept' | 'pickup' | 'dispatch' | 'deliver' | 'cancel') => {
    if (!token || !selectedOrderId) return;
    try {
      const res = await triggerOrderLifecycleWebhook(
        selectedOrderId,
        action,
        token,
        action === 'accept' ? { partnerId: selectedPartnerId } : undefined
      );
      appendLog(`Webhook ${action} → ${res.order.status} (tracking: ${res.trackingAction})`);
      onRefreshCatalog();
    } catch (err) {
      appendLog(`Webhook error: ${err instanceof Error ? err.message : 'failed'}`);
    }
  };

  const partner = partners.find((p) => p.id === selectedPartnerId);

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-4 p-4 lg:grid-cols-[400px_1fr]">
      <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
        {/* Partner Device Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Partner Duty Device
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                connected ? 'bg-zenvego-100 text-zenvego-800' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Radio className="h-3 w-3" />
              {connected ? 'Socket Ready' : 'Offline'}
            </span>
          </div>

          <label className="text-[11px] font-semibold text-slate-600">Delivery Partner</label>
          <select
            value={selectedPartnerId}
            onChange={(e) => setSelectedPartnerId(e.target.value)}
            className="mb-2.5 mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-zenvego-600 focus:outline-none"
          >
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.vehicleType})
              </option>
            ))}
          </select>

          <label className="text-[11px] font-semibold text-slate-600">Order to Trigger</label>
          <select
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-zenvego-600 focus:outline-none"
          >
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} — {o.status}
              </option>
            ))}
          </select>

          <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={useRealGps}
              onChange={(e) => setUseRealGps(e.target.checked)}
              className="rounded border-slate-300 text-zenvego-600 focus:ring-zenvego-500"
            />
            <Satellite className="h-3.5 w-3.5 text-zenvego-600" />
            Use Real Browser GPS (<code className="text-[10px]">watchPosition</code>)
          </label>
        </div>

        {/* GPS Auto-Activation Banner */}
        <div
          className={`flex items-center justify-between rounded-2xl border p-4 shadow-sm transition-colors ${
            gpsActive
              ? 'border-zenvego-300 bg-zenvego-50 text-zenvego-900'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-full ${
                gpsActive ? 'bg-zenvego-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {gpsActive ? <Navigation className="h-5 w-5" /> : <Power className="h-5 w-5" />}
            </div>
            <div>
              <div className="text-sm font-bold">
                GPS Sensor: {gpsActive ? 'ACTIVE' : 'OFF (IDLE)'}
              </div>
              <div className="text-xs opacity-80">
                {gpsActive
                  ? `Auto-started for ${activeTask?.orderNumber}`
                  : 'Waits for backend tracking:start event'}
              </div>
            </div>
          </div>
          {gpsActive && (
            <span className="h-3 w-3 rounded-full bg-zenvego-500 shadow ring-4 ring-zenvego-200" />
          )}
        </div>

        {gpsError && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{gpsError}</span>
          </div>
        )}

        {lastStop && !gpsActive && (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <div className="font-bold">Route Archived ({lastStop.reason})</div>
              <div>
                {lastStop.summary.totalDistanceM} m • {lastStop.summary.breadcrumbCount} breadcrumbs •{' '}
                {lastStop.summary.durationSeconds}s
              </div>
            </div>
          </div>
        )}

        {/* Lifecycle Webhook Controls */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-800">
            Order Lifecycle Triggers (Webhooks)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void fireWebhook('accept')}
              className="rounded-lg bg-zenvego-700 px-3 py-2 text-xs font-bold text-white hover:bg-zenvego-600"
            >
              1. Assign (Start GPS)
            </button>
            <button
              type="button"
              onClick={() => void fireWebhook('pickup')}
              className="rounded-lg bg-zenvego-600 px-3 py-2 text-xs font-bold text-white hover:bg-zenvego-500"
            >
              2. Pick Up
            </button>
            <button
              type="button"
              onClick={() => void fireWebhook('dispatch')}
              className="rounded-lg bg-harvest-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-600"
            >
              3. Out for Delivery
            </button>
            <button
              type="button"
              onClick={() => void fireWebhook('deliver')}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              4. Deliver (Stop GPS)
            </button>
            <button
              type="button"
              onClick={() => void fireWebhook('cancel')}
              className="col-span-2 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
            >
              Cancel Order (Stop GPS)
            </button>
          </div>
        </div>

        {/* Telemetry Counters */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">Pings Sent</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900">{pingsSent}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">Remaining</div>
            <div className="mt-0.5 text-sm font-bold text-slate-900">
              {liveTelemetry.dist != null ? `${liveTelemetry.dist} m` : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">ETA</div>
            <div className="mt-0.5 text-sm font-bold text-zenvego-700">{liveTelemetry.eta ?? '—'}</div>
          </div>
        </div>

        {/* Compact Socket Log */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3 text-slate-200">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zenvego-400">
            <Activity className="h-3.5 w-3.5" /> Device Command Log
          </div>
          <div className="max-h-36 space-y-1 overflow-y-auto font-mono text-[10px] leading-relaxed">
            {eventLog.length === 0 ? (
              <div className="text-slate-500">Waiting for events…</div>
            ) : (
              eventLog.map((line, i) => (
                <div key={i} className="border-b border-slate-800 pb-0.5">
                  {line}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right Map Stage */}
      <div className="min-h-[420px]">
        <ZenvegoGoogleMap
          pickup={
            activeTask
              ? { lat: activeTask.pickup.lat, lng: activeTask.pickup.lng, label: 'Grower' }
              : undefined
          }
          dropoff={
            activeTask
              ? { lat: activeTask.dropoff.lat, lng: activeTask.dropoff.lng, label: 'Customer' }
              : undefined
          }
          rider={
            currentPos
              ? {
                  lat: currentPos.lat,
                  lng: currentPos.lng,
                  heading: currentPos.heading,
                  label: partner?.name.split(' ')[0] || 'You',
                }
              : partner?.lastLat != null && partner?.lastLng != null
                ? { lat: partner.lastLat, lng: partner.lastLng, label: partner.name.split(' ')[0] }
                : null
          }
          trail={trail}
        />
      </div>
    </div>
  );
}
