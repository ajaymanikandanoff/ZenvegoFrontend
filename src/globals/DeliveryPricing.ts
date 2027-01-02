import type { GlobalConfig } from 'payload'
import { DEFAULT_PRICING_CONFIG, saveDeliveryPricingConfig } from '@/lib/db/pricing-db'

export const DeliveryPricing: GlobalConfig = {
  slug: 'delivery-pricing',
  label: 'Delivery Pricing (1–30 km)',
  access: {
    read: () => true,
    update: ({ req }) => req.user?.collection === 'admins',
  },
  hooks: {
    afterChange: [
      async ({ doc }) => {
        if (!doc) return
        await saveDeliveryPricingConfig({
          adminFixedLimitKm: Number(doc.adminFixedLimitKm ?? 15),
          maxRangeKm: Number(doc.maxRangeKm ?? 50),
          minimumOrderFee: Number(doc.minimumOrderFee ?? 20),
          defaultPartnerSharePct: Number(doc.defaultPartnerSharePct ?? 85),
          defaultExtraBaseAboveLimit: Number(doc.defaultExtraBaseAboveLimit ?? 60),
          defaultExtraPerKmAboveLimit: Number(doc.defaultExtraPerKmAboveLimit ?? 18),
          slabs: Array.isArray(doc.slabs)
            ? doc.slabs.map((s: Record<string, unknown>) => ({
                label: String(s.label ?? ''),
                minKm: Number(s.minKm ?? 0),
                maxKm: Number(s.maxKm ?? 30),
                baseFee: Number(s.baseFee ?? 20),
                perKmRate: Number(s.perKmRate ?? 8),
                partnerSharePct: Number(s.partnerSharePct ?? 85),
              }))
            : DEFAULT_PRICING_CONFIG.slabs,
        }).catch(() => {})
      },
    ],
  },
  fields: [
    {
      name: 'adminFixedLimitKm',
      type: 'number',
      label: 'Admin-Fixed Distance Limit (km)',
      required: true,
      min: 1,
      max: 30,
      defaultValue: 15,
    },
    {
      name: 'maxRangeKm',
      type: 'number',
      label: 'Maximum Delivery Range (km)',
      required: true,
      min: 5,
      max: 200,
      defaultValue: 50,
    },
    {
      name: 'defaultExtraBaseAboveLimit',
      type: 'number',
      label: 'Default Extra Base Above 15 km (₹)',
      required: true,
      min: 0,
      defaultValue: 60,
    },
    {
      name: 'defaultExtraPerKmAboveLimit',
      type: 'number',
      label: 'Default Extra Per-km Above 15 km (₹)',
      required: true,
      min: 0,
      defaultValue: 18,
    },
    {
      name: 'minimumOrderFee',
      type: 'number',
      label: 'Minimum Delivery Fee (₹)',
      required: true,
      min: 0,
      defaultValue: 20,
    },
    {
      name: 'defaultPartnerSharePct',
      type: 'number',
      label: 'Default Partner Payout Share (%)',
      required: true,
      min: 10,
      max: 100,
      defaultValue: 85,
    },
    {
      name: 'slabs',
      type: 'array',
      label: 'Distance Cost Splits (1 km – 30 km)',
      defaultValue: DEFAULT_PRICING_CONFIG.slabs,
      fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'minKm', type: 'number', required: true, min: 0, max: 30 },
        { name: 'maxKm', type: 'number', required: true, min: 1, max: 30 },
        { name: 'baseFee', type: 'number', label: 'Base Fee (₹)', required: true, min: 0 },
        { name: 'perKmRate', type: 'number', label: 'Per-km Rate (₹)', required: true, min: 0 },
        { name: 'partnerSharePct', type: 'number', label: 'Partner Share (%)', required: true, min: 10, max: 100 },
      ],
    },
  ],
}
