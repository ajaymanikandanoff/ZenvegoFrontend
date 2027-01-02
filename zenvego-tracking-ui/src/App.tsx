import { useCallback, useEffect, useState } from 'react';
import { Bike, LayoutDashboard, Leaf, ShieldCheck, ShoppingBag } from 'lucide-react';
import { mapsConfig } from './config/mapsConfig';
import { checkBackendHealth, fetchDevCatalog } from './services/trackingApi';
import { trackingSocket } from './services/trackingSocket';
import { OrderSummary, PartnerSummary } from './types/tracking';
import { CustomerLiveTrack } from './views/CustomerLiveTrack';
import { PartnerDutyView } from './views/PartnerDutyView';
import { AdminFleetMap } from './views/AdminFleetMap';

type AppRoleTab = 'CUSTOMER' | 'PARTNER' | 'ADMIN';

export function App() {
  const [role, setRole] = useState<AppRoleTab>('CUSTOMER');
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [partners, setPartners] = useState<PartnerSummary[]>([]);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const [health, catalog] = await Promise.all([checkBackendHealth(), fetchDevCatalog()]);
      setBackendOnline(health.ok);
      setOrders(catalog.orders);
      setPartners(catalog.partners);
      setLoadError(null);
    } catch (err) {
      setBackendOnline(false);
      setLoadError(err instanceof Error ? err.message : 'Unable to reach tracking backend');
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    return () => trackingSocket.disconnect();
  }, [loadCatalog]);

  const handleRoleSwitch = (nextRole: AppRoleTab) => {
    if (nextRole === role) return;
    trackingSocket.disconnect();
    setRole(nextRole);
  };

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* Top Navigation & Role Switcher */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zenvego-700 text-white shadow-sm">
            <Leaf className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-slate-900">Zenvego</span>
              <span className="hidden rounded-full border border-zenvego-200 bg-zenvego-50 px-2 py-0.5 text-[10px] font-bold text-zenvego-700 sm:inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" />
                {mapsConfig.hasApiKey ? 'Google Maps Free Tier' : '₹0 Fallback Mode'}
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500">Real-Time Hyperlocal Delivery Tracking</p>
          </div>
        </div>

        {/* Role Switcher */}
        <nav className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => handleRoleSwitch('CUSTOMER')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              role === 'CUSTOMER'
                ? 'bg-zenvego-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => handleRoleSwitch('PARTNER')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              role === 'PARTNER'
                ? 'bg-zenvego-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bike className="h-3.5 w-3.5" />
            Delivery Partner
          </button>
          <button
            type="button"
            onClick={() => handleRoleSwitch('ADMIN')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              role === 'ADMIN'
                ? 'bg-zenvego-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Admin Fleet
          </button>
        </nav>

        {/* Backend Status Pill */}
        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            backendOnline
              ? 'bg-zenvego-50 text-zenvego-800 border border-zenvego-200'
              : backendOnline === false
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-slate-100 text-slate-500'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              backendOnline ? 'bg-zenvego-500' : backendOnline === false ? 'bg-red-500' : 'bg-slate-400'
            }`}
          />
          {backendOnline ? 'Backend Online' : backendOnline === false ? 'Backend Offline' : 'Checking…'}
        </div>
      </header>

      {loadError && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
          Could not connect to {mapsConfig.trackingApiUrl}: {loadError}. Ensure `zenvego-tracking-module` is running.
        </div>
      )}

      {/* Main Active Role View */}
      <main className="min-h-0 flex-1 overflow-auto">
        {role === 'CUSTOMER' && (
          <CustomerLiveTrack orders={orders} onRefreshCatalog={() => void loadCatalog()} />
        )}
        {role === 'PARTNER' && (
          <PartnerDutyView
            partners={partners}
            orders={orders}
            onRefreshCatalog={() => void loadCatalog()}
          />
        )}
        {role === 'ADMIN' && <AdminFleetMap />}
      </main>
    </div>
  );
}

export default App;
