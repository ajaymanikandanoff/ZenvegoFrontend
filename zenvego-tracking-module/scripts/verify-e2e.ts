import assert from 'assert';
import crypto from 'crypto';
import { io, Socket } from 'socket.io-client';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:4050';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'zenvego-local-dev-webhook-secret';

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function mintToken(sub: string, role: 'CUSTOMER' | 'PARTNER' | 'ADMIN' | 'SYSTEM', name?: string) {
  const res = await fetch(`${BASE_URL}/api/tracking/dev-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sub, role, name }),
  });
  assert.strictEqual(res.status, 200, 'dev-token should return 200');
  const data = (await res.json()) as { token: string };
  return data.token;
}

function waitForEvent<T>(socket: Socket, eventName: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for socket event: ${eventName}`)), timeoutMs);
    socket.once(eventName, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function postWebhookHmac(path: string, body: Record<string, unknown>) {
  const raw = JSON.stringify(body);
  const signature = crypto.createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex');
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-zenvego-signature': `sha256=${signature}`,
    },
    body: raw,
  });
  return res;
}

async function run() {
  console.log(`🧪 Running Zenvego Tracking Module E2E Verification against ${BASE_URL}...\n`);

  // 1. Health check
  const healthRes = await fetch(`${BASE_URL}/api/tracking/health`);
  assert.strictEqual(healthRes.status, 200);
  const health = (await healthRes.json()) as { ok: boolean; database: string; store: { mode: string } };
  assert.strictEqual(health.ok, true);
  assert.strictEqual(health.database, 'connected');
  console.log(`✅ 1. Health check passed (store=${health.store.mode})`);

  // 2. Auth enforcement (401 without token)
  const unauthRes = await fetch(`${BASE_URL}/api/tracking/fleet`);
  assert.strictEqual(unauthRes.status, 401);
  console.log('✅ 2. Unauthenticated REST request correctly rejected (401)');

  // 3. Mint role JWTs & create isolated E2E test order
  const adminToken = await mintToken('admin-e2e', 'ADMIN', 'Admin HQ');
  const customerToken = await mintToken('cust-e2e-owner', 'CUSTOMER', 'E2E Customer');
  const intruderToken = await mintToken('cust-e2e-intruder', 'CUSTOMER', 'Intruder');
  const partnerToken = await mintToken('partner-arjun-01', 'PARTNER', 'Arjun Nair');

  const createOrderRes = await fetch(`${BASE_URL}/api/tracking/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      orderNumber: `ZVG-E2E-${Date.now()}`,
      customerId: 'cust-e2e-owner',
      customerName: 'E2E Customer',
      growerName: 'Indiranagar Urban Farm',
      partnerId: 'partner-arjun-01',
      pickupAddress: '100 Ft Rd, Indiranagar',
      pickupLat: 12.9784,
      pickupLng: 77.6408,
      dropoffAddress: 'Ulsoor Lake, Bengaluru',
      dropoffLat: 12.9817,
      dropoffLng: 77.6194,
    }),
  });
  assert.strictEqual(createOrderRes.status, 201);
  const { order } = (await createOrderRes.json()) as { order: { id: string; orderNumber: string } };
  console.log(`✅ 3. Created test order ${order.orderNumber} (${order.id})`);

  // 4. Cross-customer access denied (403)
  const intruderRes = await fetch(`${BASE_URL}/api/tracking/orders/${order.id}`, {
    headers: { Authorization: `Bearer ${intruderToken}` },
  });
  assert.strictEqual(intruderRes.status, 403);
  console.log('✅ 4. Cross-customer order read correctly blocked (403)');

  // 5. Connect Customer, Partner, and Admin Socket.IO clients
  const customerSocket = io(BASE_URL, { auth: { token: customerToken }, transports: ['websocket'] });
  const partnerSocket = io(BASE_URL, { auth: { token: partnerToken }, transports: ['websocket'] });
  const adminSocket = io(BASE_URL, { auth: { token: adminToken }, transports: ['websocket'] });
  const intruderSocket = io(BASE_URL, { auth: { token: intruderToken }, transports: ['websocket'] });

  await Promise.all([
    waitForEvent(customerSocket, 'connect'),
    waitForEvent(partnerSocket, 'connect'),
    waitForEvent(adminSocket, 'connect'),
    waitForEvent(intruderSocket, 'connect'),
  ]);

  // Customer joins private order room; intruder must be rejected
  const joinAck = await new Promise<{ ok: boolean }>((resolve) =>
    customerSocket.emit('order:join', { orderId: order.id }, resolve)
  );
  assert.strictEqual(joinAck.ok, true);

  const intruderAck = await new Promise<{ ok: boolean; code?: string }>((resolve) =>
    intruderSocket.emit('order:join', { orderId: order.id }, resolve)
  );
  assert.strictEqual(intruderAck.ok, false);
  assert.strictEqual(intruderAck.code, 'FORBIDDEN');
  console.log('✅ 5. Socket room authorization verified (owner allowed, intruder FORBIDDEN)');

  // 6. Trigger ASSIGNED webhook (HMAC-SHA256) -> must auto-emit tracking:start to Partner
  const startPromise = waitForEvent<{ action: string; orderId: string; config: { intervalMs: number } }>(
    partnerSocket,
    'tracking:start'
  );
  const assignRes = await postWebhookHmac(`/api/webhooks/orders/${order.id}/accept`, {
    partnerId: 'partner-arjun-01',
  });
  assert.strictEqual(assignRes.status, 200);
  const startSignal = await startPromise;
  assert.strictEqual(startSignal.action, 'START');
  assert.strictEqual(startSignal.orderId, order.id);
  console.log(`✅ 6. HMAC webhook ASSIGNED auto-emitted tracking:start (interval=${startSignal.config.intervalMs}ms)`);

  // 7. Advance to OUT_FOR_DELIVERY & test jitter rejection + rate limit + real-time broadcast
  await postWebhookHmac(`/api/webhooks/orders/${order.id}/dispatch`, {});

  const lowAccAck = await new Promise<{ accepted: boolean; code: string }>((resolve) =>
    partnerSocket.emit(
      'location:update',
      { orderId: order.id, lat: 12.9784, lng: 77.6408, accuracy: 500, speed: 20 },
      resolve
    )
  );
  assert.strictEqual(lowAccAck.accepted, false);
  assert.strictEqual(lowAccAck.code, 'LOW_ACCURACY');

  // Immediate back-to-back emit must hit rate limiter
  const rateLimitAck = await new Promise<{ ok: boolean; code: string }>((resolve) =>
    partnerSocket.emit(
      'location:update',
      { orderId: order.id, lat: 12.9784, lng: 77.6408, accuracy: 10, speed: 20 },
      resolve
    )
  );
  assert.strictEqual(rateLimitAck.ok, false);
  assert.strictEqual(rateLimitAck.code, 'RATE_LIMITED');
  console.log('✅ 7. GPS accuracy jitter filter & per-socket rate limiter verified');

  // Wait past rate limit window then stream valid route points
  await sleep(950);
  const custLocPromise = waitForEvent<{ remainingDistanceM: number; etaSeconds: number; lat: number }>(
    customerSocket,
    'order:location'
  );
  const fleetLocPromise = waitForEvent<{ orderId: string; remainingDistanceM: number }>(
    adminSocket,
    'fleet:location'
  );

  const validAck1 = await new Promise<{ accepted: boolean }>((resolve) =>
    partnerSocket.emit(
      'location:update',
      { orderId: order.id, lat: 12.9790, lng: 77.6380, accuracy: 10, speed: 24, timestamp: Date.now() },
      resolve
    )
  );
  assert.strictEqual(validAck1.accepted, true);

  const [custLoc, fleetLoc] = await Promise.all([custLocPromise, fleetLocPromise]);
  assert.ok(custLoc.remainingDistanceM > 0, 'Remaining distance should be > 0');
  assert.ok(custLoc.etaSeconds > 0, 'ETA should be > 0');
  assert.strictEqual(fleetLoc.orderId, order.id);
  console.log(
    `✅ 8. Live broadcasts verified (customer ETA=${custLoc.etaSeconds}s, dist=${custLoc.remainingDistanceM}m, admin fleet synced)`
  );

  // 9. Explicitly verify TELEPORT_SPIKE rejection (jumping ~1.95 km in <1s)
  await sleep(950);
  const teleportRes = await fetch(`${BASE_URL}/api/tracking/partners/me/location`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${partnerToken}`,
    },
    body: JSON.stringify({
      orderId: order.id,
      lat: 12.9815,
      lng: 77.6202,
      accuracy: 8,
      speed: 18,
      timestamp: Date.now(),
    }),
  });
  assert.strictEqual(teleportRes.status, 200);
  const teleportBody = (await teleportRes.json()) as { accepted: boolean; reason: string };
  assert.strictEqual(teleportBody.accepted, false);
  assert.strictEqual(teleportBody.reason, 'TELEPORT_SPIKE');
  console.log('✅ 9a. Teleportation spike filter verified (1.95 km in <1s rejected as TELEPORT_SPIKE)');

  // 9b. Verify HTTP REST fallback + ARRIVING_SOON geofence trigger (< 300m from dropoff)
  const geofencePromise = waitForEvent<{ type: string; distanceM: number }>(customerSocket, 'order:geofence');
  const httpFallbackRes = await fetch(`${BASE_URL}/api/tracking/partners/me/location`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${partnerToken}`,
    },
    body: JSON.stringify({
      orderId: order.id,
      lat: 12.9806,
      lng: 77.6265,
      accuracy: 8,
      speed: 22,
      timestamp: Date.now() + 200_000,
    }),
  });
  assert.strictEqual(httpFallbackRes.status, 202);

  // Final approach right outside customer's dropoff (enters < 300m geofence even after EMA smoothing)
  const approachRes = await fetch(`${BASE_URL}/api/tracking/partners/me/location`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${partnerToken}`,
    },
    body: JSON.stringify({
      orderId: order.id,
      lat: 12.9817,
      lng: 77.6194,
      accuracy: 6,
      speed: 14,
      timestamp: Date.now() + 330_000,
    }),
  });
  assert.strictEqual(approachRes.status, 202);

  const geofence = await geofencePromise;
  assert.strictEqual(geofence.type, 'ARRIVING_SOON');
  console.log(`✅ 9b. HTTP fallback & geofence alert verified (${geofence.type} at ${geofence.distanceM}m)`);

  // 10. Trigger DELIVERED webhook -> must emit tracking:stop and archive summary
  const stopPromise = waitForEvent<{ action: string; reason: string; summary: { breadcrumbCount: number; totalDistanceM: number } }>(
    partnerSocket,
    'tracking:stop'
  );
  const deliverRes = await postWebhookHmac(`/api/webhooks/orders/${order.id}/deliver`, {});
  assert.strictEqual(deliverRes.status, 200);
  const stopSignal = await stopPromise;
  assert.strictEqual(stopSignal.action, 'STOP');
  assert.strictEqual(stopSignal.reason, 'DELIVERED');
  assert.ok(stopSignal.summary.breadcrumbCount >= 2, 'Should archive at least 2 breadcrumbs');
  console.log(
    `✅ 10. DELIVERED webhook emitted tracking:stop (breadcrumbs=${stopSignal.summary.breadcrumbCount}, dist=${stopSignal.summary.totalDistanceM}m)`
  );

  // 11. Verify persisted DB history endpoint
  const histRes = await fetch(`${BASE_URL}/api/tracking/orders/${order.id}/history`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.strictEqual(histRes.status, 200);
  const histData = (await histRes.json()) as {
    history: { sessions: Array<{ status: string; breadcrumbs: unknown[] }> };
  };
  assert.strictEqual(histData.history.sessions[0].status, 'COMPLETED');
  assert.ok(histData.history.sessions[0].breadcrumbs.length >= 2);
  console.log(
    `✅ 11. Persisted route history archived in SQLite (status=COMPLETED, rows=${histData.history.sessions[0].breadcrumbs.length})`
  );

  // Cleanup sockets
  [customerSocket, partnerSocket, adminSocket, intruderSocket].forEach((s) => s.disconnect());
  console.log('\n🎉 ALL 11 E2E CHECKS PASSED!');
}

run().catch((err) => {
  console.error('\n❌ E2E Verification FAILED:', err);
  process.exit(1);
});
