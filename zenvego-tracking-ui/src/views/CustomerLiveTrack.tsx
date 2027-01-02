import { useEffect, useState } from 'react';
import { Bell, Clock, Gauge, MapPin, Phone, RefreshCw, Route, Sprout, UserCheck } from 'lucide-react';
import { ZenvegoGoogleMap } from '../components/ZenvegoGoogleMap';
import { StatusStepper } from '../components/StatusStepper';
import { fetchOrderTrackingSnapshot, mintDevToken } from '../services/trackingApi';
import { trackingSocket } from '../services/trackingSocket';
import {
  GeofenceBroadcast,
  GeoPoint,
  LiveLocationBroadcast,
  OrderStatus,
  OrderStatusBroadcast,
  OrderSummary,
  OrderTrackingSnapshot,
} from '../types/tracking';

interface CustomerLiveTrackProps {
  orders: OrderSummary[];
  onRefreshCatalog: () => void;
}

export function CustomerLiveTrack({ orders, onRefreshCatalog }: CustomerLiveTrackProps) {
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id ?? '');
  const [snapshot, setSnapshot] = useState<OrderTrackingSnapshot | null>(null);
  const [liveLocation, setLiveLocation] = useState<LiveLocationBroadcast | null>(null);
  const [trail, setTrail] = useState<GeoPoint[]>([]);
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('PENDING');
  const [geofenceAlert, setGeofenceAlert] = useState<GeofenceBroadcast | null>(null);
  const [connected, setConnected] = useState(false);
  const [followRider, setFollowRider] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedOrderId && orders.length > 0) {
      setSelectedOrderId(orders[0].id);
    }
  }, [orders, selectedOrderId]);

  useEffect(() => {
    const order = orders.find((o) => o.id === selectedOrderId);
    if (!order) return;

    let disposed = false;
    setError(null);
    setGeofenceAlert(null);
    setLiveLocation(null);
    setTrail([]);
    setOrderStatus(order.status);

    (async () => {
      try {
        const token = await mintDevToken(order.customerId, 'CUSTOMER', order.customerName);
        if (disposed) return;

        // Initial REST hydration
        const initial = await fetchOrderTrackingSnapshot(order.id, token);
        if (disposed) return;
        setSnapshot(initial);
        setOrderStatus(initial.order.status);
        setLiveLocation(initial.liveLocation);
        setTrail(initial.recentTrail.map((p) => ({ lat: p.lat, lng: p.lng })));

        // Connect Socket.IO & join private order room
        const socket = trackingSocket.connect(token);

        const onConnect = () => {
          setConnected(true);
          socket.emit('order:join', { orderId: order.id });
        };
        const onDisconnect = () => setConnected(false);
        const onSnapshot = (snap: OrderTrackingSnapshot) => {
          setSnapshot(snap);
          setOrderStatus(snap.order.status);
          if (snap.liveLocation) setLiveLocation(snap.liveLocation);
          setTrail(snap.recentTrail.map((p) => ({ lat: p.lat, lng: p.lng })));
        };
        const onLocation = (loc: LiveLocationBroadcast) => {
          setLiveLocation(loc);
          setOrderStatus(loc.orderStatus);
          setTrail((prev) => [...prev.slice(-199), { lat: loc.lat, lng: loc.lng }]);
        };
        const onStatus = (st: OrderStatusBroadcast) => {
          setOrderStatus(st.status);
          onRefreshCatalog();
        };
        const onGeofence = (ev: GeofenceBroadcast) => {
          setGeofenceAlert(ev);
        };

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('order:snapshot', onSnapshot);
        socket.on('order:location', onLocation);
        socket.on('order:status', onStatus);
        socket.on('order:geofence', onGeofence);

        if (socket.connected) onConnect();

        return () => {
          socket.emit('order:leave', { orderId: order.id });
          socket.off('connect', onConnect);
          socket.off('disconnect', onDisconnect);
          socket.off('order:snapshot', onSnapshot);
          socket.off('order:location', onLocation);
          socket.off('order:status', onStatus);
          socket.off('order:geofence', onGeofence);
        };
      } catch (err) {
        if (!disposed) {
          setError(err instanceof Error ? err.message : 'Unable to connect to tracking server');
        }
      }
    })();

    return () => {
      disposed = true;
    };
  }, [selectedOrderId]);

  const activeOrder = snapshot?.order ?? orders.find((o) => o.id === selectedOrderId) ?? null;

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-4 p-4 lg:grid-cols-[400px_1fr]">
      {/* Left Order Telemetry Rail */}
      <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="cust-order" className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Your Fresh Produce Order
            </label>
            <button
              type="button"
              onClick={onRefreshCatalog}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-zenvego-700 hover:bg-zenvego-50"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>
          <select
            id="cust-order"
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-zenvego-600 focus:outline-none focus:ring-2 focus:ring-zenvego-100"
          >
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} — {o.customerName} ({o.status})
              </option>
            ))}
          </select>

          <div className="mt-3 flex items-center justify-between text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${
                connected ? 'bg-zenvego-100 text-zenvego-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-zenvego-600' : 'bg-amber-600'}`} />
              {connected ? 'Live Room Connected' : 'Connecting…'}
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-600">
              <input
                type="checkbox"
                checked={followRider}
                onChange={(e) => setFollowRider(e.target.checked)}
                className="rounded border-slate-300 text-zenvego-600 focus:ring-zenvego-500"
              />
              Follow Rider
            </label>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {geofenceAlert && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-zenvego-200 bg-zenvego-50 p-3.5 text-zenvego-900 shadow-sm">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-zenvego-600" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-zenvego-700">
                {geofenceAlert.type === 'ARRIVING_SOON' ? 'Arriving Soon' : 'At Grower Pickup'}
              </div>
              <div className="text-sm font-medium">{geofenceAlert.message}</div>
            </div>
          </div>
        )}

        {/* ETA Hero Card */}
        <div className="rounded-2xl border border-zenvego-200 bg-gradient-to-br from-zenvego-700 to-zenvego-800 p-4 text-white shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-zenvego-100">
            <span>{activeOrder?.orderNumber || '—'}</span>
            <span>{orderStatus.replace(/_/g, ' ')}</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <div className="text-3xl font-extrabold tracking-tight">
              {orderStatus === 'DELIVERED'
                ? 'Delivered!'
                : liveLocation?.etaText ?? 'Waiting for GPS'}
            </div>
          </div>
          <div className="mt-1 text-xs text-zenvego-100">
            {liveLocation
              ? `Heading to ${liveLocation.target === 'PICKUP' ? 'grower pickup' : 'your doorstep'} • Haversine ETA (₹0 API cost)`
              : 'Live ETA updates appear automatically once partner tracking begins.'}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white/10 p-2.5 backdrop-blur">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-zenvego-100">
                <Route className="h-3 w-3" /> Left
              </div>
              <div className="mt-0.5 text-sm font-bold">{liveLocation?.remainingDistanceText ?? '—'}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5 backdrop-blur">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-zenvego-100">
                <Gauge className="h-3 w-3" /> Speed
              </div>
              <div className="mt-0.5 text-sm font-bold">
                {liveLocation ? `${liveLocation.speedKmh} km/h` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5 backdrop-blur">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-zenvego-100">
                <Clock className="h-3 w-3" /> Trail
              </div>
              <div className="mt-0.5 text-sm font-bold">{trail.length} pts</div>
            </div>
          </div>
        </div>

        {/* Status Stepper */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Delivery Progress
          </h3>
          <StatusStepper status={orderStatus} />
        </div>

        {/* Partner & Route Details */}
        {activeOrder && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zenvego-100 text-zenvego-700">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {snapshot?.partner?.name || activeOrder.partner?.name || 'Awaiting Partner'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {snapshot?.partner?.vehicleType || activeOrder.partner?.vehicleType || 'Fresh Produce Courier'}
                    {snapshot?.partner?.vehicleNumber ? ` • ${snapshot.partner.vehicleNumber}` : ''}
                  </div>
                </div>
              </div>
              {snapshot?.partner?.phone && (
                <a
                  href={`tel:${snapshot.partner.phone}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-zenvego-50 hover:text-zenvego-700"
                  title="Call Delivery Partner"
                >
                  <Phone className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-start gap-2">
                <Sprout className="mt-0.5 h-3.5 w-3.5 shrink-0 text-harvest-600" />
                <div>
                  <span className="font-semibold text-slate-800">{activeOrder.growerName}</span>
                  <div className="text-slate-500">{activeOrder.pickupAddress}</div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                <div>
                  <span className="font-semibold text-slate-800">{activeOrder.customerName}</span>
                  <div className="text-slate-500">{activeOrder.dropoffAddress}</div>
                </div>
              </div>
              {activeOrder.itemsSummary && (
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                  🧺 {activeOrder.itemsSummary}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Map Stage */}
      <div className="min-h-[420px]">
        <ZenvegoGoogleMap
          pickup={
            activeOrder
              ? { lat: activeOrder.pickupLat, lng: activeOrder.pickupLng, label: 'Grower' }
              : undefined
          }
          dropoff={
            activeOrder
              ? { lat: activeOrder.dropoffLat, lng: activeOrder.dropoffLng, label: 'Customer' }
              : undefined
          }
          rider={
            liveLocation
              ? {
                  lat: liveLocation.lat,
                  lng: liveLocation.lng,
                  heading: liveLocation.heading,
                  label: liveLocation.partnerName.split(' ')[0],
                }
              : null
          }
          trail={trail}
          followRider={followRider}
        />
      </div>
    </div>
  );
}
