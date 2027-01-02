import type { Access, CollectionConfig, Where } from 'payload'

const isAdmin: Access = ({ req }) => req.user?.collection === 'admins'

const canReadOrder: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  if (req.user?.collection !== 'users') return false
  if (req.user.roles.includes('delivery')) return true
  const or: Where[] = [
    { customer: { equals: req.user.id } },
    { grower: { equals: req.user.id } },
    { deliveryPartner: { equals: req.user.id } },
  ]
  return { or }
}

export const orderStatuses = [
  'New order',
  'Accepted',
  'Delayed',
  'Rejected',
  'Picked up',
  'Delivered',
  'Cancelled',
] as const

export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    useAsTitle: 'orderNumber',
    defaultColumns: ['orderNumber', 'status', 'total', 'postcode', 'createdAt'],
  },
  access: {
    read: canReadOrder,
    create: ({ req }) =>
      req.user?.collection === 'admins' ||
      (req.user?.collection === 'users' &&
        req.user.roles.includes('customer') &&
        req.context?.orderWrite === true),
    update: ({ req }) =>
      req.user?.collection === 'admins' ||
      (req.user?.collection === 'users' && req.context?.orderWrite === true),
    delete: isAdmin,
  },
  fields: [
    { name: 'orderNumber', type: 'number', required: true, unique: true, index: true },
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'grower', type: 'relationship', relationTo: 'users', index: true },
    { name: 'deliveryPartner', type: 'relationship', relationTo: 'users', index: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'New order',
      options: [...orderStatuses],
      index: true,
    },
    { name: 'itemsSummary', type: 'text', required: true },
    { name: 'itemsJson', type: 'json', required: true },
    { name: 'total', type: 'number', required: true, min: 0 },
    { name: 'deliveryFee', type: 'number', min: 0, defaultValue: 0 },
    { name: 'partnerPayout', type: 'number', min: 0, defaultValue: 0 },
    { name: 'platformFee', type: 'number', min: 0, defaultValue: 0 },
    { name: 'distanceKm', type: 'number', min: 0, defaultValue: 0 },
    { name: 'pricingSlab', type: 'text' },
    { name: 'postcode', type: 'text', maxLength: 6, index: true },
    { name: 'pickupLabel', type: 'text' },
    { name: 'dropoffLabel', type: 'text' },
    { name: 'acceptedAt', type: 'date' },
    { name: 'pickedUpAt', type: 'date' },
    { name: 'deliveredAt', type: 'date' },
  ],
}
