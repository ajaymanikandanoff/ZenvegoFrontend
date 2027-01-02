import { Check, Package, Bike, MapPin, Sprout, XCircle } from 'lucide-react';
import { OrderStatus } from '../types/tracking';

interface StatusStepperProps {
  status: OrderStatus;
  compact?: boolean;
}

const STEPS: Array<{
  key: OrderStatus;
  label: string;
  sublabel: string;
  icon: typeof Check;
}> = [
  { key: 'ASSIGNED', label: 'Assigned', sublabel: 'Partner heading to grower', icon: Sprout },
  { key: 'PICKED_UP', label: 'Picked Up', sublabel: 'Fresh produce collected', icon: Package },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', sublabel: 'Live GPS en route', icon: Bike },
  { key: 'DELIVERED', label: 'Delivered', sublabel: 'GPS stopped & archived', icon: MapPin },
];

const ORDER_RANK: Record<OrderStatus, number> = {
  PENDING: -1,
  ASSIGNED: 0,
  PICKED_UP: 1,
  OUT_FOR_DELIVERY: 2,
  DELIVERED: 3,
  CANCELLED: -2,
};

export function StatusStepper({ status, compact = false }: StatusStepperProps) {
  if (status === 'CANCELLED') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700">
        <XCircle className="h-5 w-5 shrink-0" />
        <div>
          <div className="text-sm font-semibold">Order Cancelled</div>
          <div className="text-xs text-red-600">Delivery partner GPS tracking automatically shut down.</div>
        </div>
      </div>
    );
  }

  const currentRank = ORDER_RANK[status] ?? -1;

  return (
    <div className={compact ? 'grid grid-cols-4 gap-2' : 'space-y-3'}>
      {STEPS.map((step, idx) => {
        const Icon = step.icon;
        const isDone = currentRank > idx || status === 'DELIVERED';
        const isCurrent = currentRank === idx && status !== 'DELIVERED';

        if (compact) {
          return (
            <div key={step.key} className="flex flex-col items-center text-center">
              <div className="relative flex w-full items-center justify-center">
                {idx > 0 && (
                  <div
                    className={`absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 ${
                      isDone || isCurrent ? 'bg-zenvego-600' : 'bg-slate-200'
                    }`}
                  />
                )}
                <div
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors ${
                    isDone
                      ? 'border-zenvego-600 bg-zenvego-600 text-white'
                      : isCurrent
                        ? 'border-zenvego-600 bg-zenvego-50 text-zenvego-700 ring-4 ring-zenvego-100'
                        : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {isDone ? <Check className="h-4 w-4" /> : <Icon className="h-3.5 w-3.5" />}
                </div>
              </div>
              <span
                className={`mt-1.5 text-[11px] font-semibold leading-tight ${
                  isDone || isCurrent ? 'text-zenvego-800' : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        }

        return (
          <div key={step.key} className="flex items-start gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  isDone
                    ? 'border-zenvego-600 bg-zenvego-600 text-white'
                    : isCurrent
                      ? 'border-zenvego-600 bg-zenvego-50 text-zenvego-700 ring-4 ring-zenvego-100'
                      : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                {isDone ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </div>
              {idx < STEPS.length - 1 && (
                <div className={`mt-1 h-5 w-0.5 ${isDone ? 'bg-zenvego-600' : 'bg-slate-200'}`} />
              )}
            </div>
            <div className="pt-0.5">
              <div
                className={`text-sm font-semibold ${
                  isDone || isCurrent ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {step.label}
                {isCurrent && (
                  <span className="ml-2 inline-flex items-center rounded-full bg-zenvego-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zenvego-700">
                    Live
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500">{step.sublabel}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
