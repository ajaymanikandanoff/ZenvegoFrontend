import { useEffect, useMemo, useState } from 'react';
import { Bike, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { ZenvegoGoogleMap } from '../components/ZenvegoGoogleMap';
import { MapFleetMarker } from '../components/EmbedMapFallback';
import { fetchFleetSnapshot, mintDevToken } from '../services/trackingApi';
import { trackingSocket } from '../services/trackingSocket';
import {
  FleetMemberSnapshot,
  LiveLocationBroadcast,
  OrderStatusBroadcast,
} from '../types/tracking';

export function AdminFleetMap() {
  const [fleet, setFleet] = useState<FleetMemberSnapshot[]>([]);
  const [activeSessions, setActiveSessions] = useState(0);
  const [connected, setConnected] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;

    (async () => {
      try {
        const jwt = await mintDevToken('admin-hq-01', 'ADMIN', 'Zenvego Ops');
        if (disposed) return;
        setToken(jwt);

        const initial = await fetchFleetSnapshot(jwt);
        if (disposed) return;
        setFleet(initial.partners);
        setActiveSessions(initial.activeSessions);

        const socket = trackingSocket.connect(jwt);

        const onConnect = () => {
          setConnected(true);
          socket.emit('fleet:join');
        };
        const onDisconnect = () => setConnected(false);
        const onSnapshot = (snap: { partners: FleetMemberSnapshot[]; activeSessions: number }) => {
          setFleet(snap.partners);
          setActiveSessions(snap.activeSessions);
        };
        const onLocation = (loc: LiveLocationBroadcast) => {
          setFleet((prev) =>
            prev.map((m) =>
              m.partnerId === loc.partnerId
                ? {
                    ...m,
                    isOnline: true,
                    isTrackingActive: true,
                    activeOrderId: loc.orderId,
                    activeOrderNumber: loc.orderNumber,
                    orderStatus: loc.orderStatus,
                    lat: loc.lat,
                    lng: loc.lng,
                    heading: loc.heading,
                    speedKmh: loc.speedKmh,
                    remainingDistanceM: loc.remainingDistanceM,
                    remainingDistanceText: loc.remainingDistanceText,
                    etaSeconds: loc.etaSeconds,
                    etaText: loc.etaText,
                    lastSeenAt: loc.timestamp,
                  }
                : m
            )
          );
        };
        const onStatus = (st: OrderStatusBroadcast) => {
          if (!st.partnerId) return;
          setFleet((prev) => {
            const next = prev.map((m) =>
              m.partnerId === st.partnerId
                ? {
                    ...m,
                    isTrackingActive: st.isTrackingActive,
                    activeOrderId: st.isTrackingActive ? st.orderId : null,
                    activeOrderNumber: st.isTrackingActive ? st.orderNumber : null,
                    orderStatus: st.isTrackingActive ? st.status : null,
                    etaText: st.isTrackingActive ? m.etaText : null,
                  }
                : m
            );
            setActiveSessions(next.filter((x) => x.isTrackingActive).length);
            return next;
          });
        };

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('fleet:snapshot', onSnapshot);
        socket.on('fleet:location', onLocation);
        socket.on('fleet:status', onStatus);

        if (socket.connected) onConnect();

        return () => {
          socket.off('connect', onConnect);
          socket.off('disconnect', onDisconnect);
          socket.off('fleet:snapshot', onSnapshot);
          socket.off('fleet:location', onLocation);
          socket.off('fleet:status', onStatus);
        };
      } catch {
        setConnected(false);
      }
    })();

    return () => {
      disposed = true;
    };
  }, []);

  const refresh = async () => {
    if (!token) return;
    const data = await fetchFleetSnapshot(token);
    setFleet(data.partners);
    setActiveSessions(data.activeSessions);
  };

  const markers: MapFleetMarker[] = useMemo(
    () =>
      fleet
        .filter((m) => m.lat != null && m.lng != null)
        .map((m) => ({
          id: m.partnerId,
          label: m.name.split(' ')[0],
          lat: m.lat!,
          lng: m.lng!,
          heading: m.heading,
          active: m.isTrackingActive,
          subtitle: m.activeOrderNumber
            ? `${m.activeOrderNumber} • ETA ${m.etaText || '—'}`
            : m.isOnline
              ? 'Online (Idle)'
              : 'Offline',
        })),
    [fleet]
  );

  const onlineCount = fleet.filter((m) => m.isOnline || m.isTrackingActive).length;

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-4 p-4 lg:grid-cols-[410px_1fr]">
      <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Admin Fleet Command</h2>
              <p className="text-xs text-slate-500">All active Zenvego riders on one map</p>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-zenvego-50 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-zenvego-700">
                <Bike className="h-3 w-3" /> Active
              </div>
              <div className="mt-0.5 text-xl font-extrabold text-zenvego-900">{activeSessions}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                <Users className="h-3 w-3" /> Online
              </div>
              <div className="mt-0.5 text-xl font-extrabold text-slate-900">
                {onlineCount}/{fleet.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                <ShieldCheck className="h-3 w-3" /> Routes
              </div>
              <div className="mt-0.5 text-xl font-extrabold text-zenvego-700">₹0</div>
            </div>
          </div>

          <div className="mt-3 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${
                connected ? 'bg-zenvego-100 text-zenvego-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-zenvego-600' : 'bg-amber-600'}`} />
              {connected ? 'Subscribed to admin:fleet' : 'Connecting…'}
            </span>
          </div>
        </div>

        {/* Fleet Directory List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Delivery Partners
          </h3>
          <div className="space-y-2.5">
            {fleet.map((m) => (
              <div
                key={m.partnerId}
                className={`rounded-xl border p-3 transition ${
                  m.isTrackingActive
                    ? 'border-zenvego-200 bg-zenvego-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{m.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {m.vehicleType} {m.vehicleNumber ? `• ${m.vehicleNumber}` : ''}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      m.isTrackingActive
                        ? 'bg-zenvego-600 text-white'
                        : m.isOnline
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {m.isTrackingActive ? 'GPS ON' : m.isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <span>Order: <strong>{m.activeOrderNumber || 'Idle'}</strong></span>
                  <span>ETA: <strong className="text-zenvego-700">{m.etaText || '—'}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Global Fleet Map */}
      <div className="min-h-[420px]">
        <ZenvegoGoogleMap fleetMarkers={markers} followRider={false} />
      </div>
    </div>
  );
}
