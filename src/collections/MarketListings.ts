import type { Access, CollectionConfig } from 'payload'
import { categories, listingUnits, validPostcode } from '@/lib/local-market'

const ownInventory: Access = ({ req }) =>
  req.user?.collection === 'users' && req.user.roles.includes('grower')
    ? { owner: { equals: req.user.id } }
    : false

export const MarketListings: CollectionConfig = {
  slug: 'market-listings',
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'category', 'postcode', 'stock'] },
  access: {
    read: (args) => {
      const { user, context } = args.req
      if (user?.collection === 'admins') return true
      if (context.marketRead === 'inventory') return ownInventory(args)
      return context.marketRead === 'nearby' &&
        user?.collection === 'users' &&
        user.roles.includes('customer')
        ? { stock: { greater_than: 0 } }
        : false
    },
    create: ({ req }) =>
      req.user?.collection === 'admins' ||
      (req.user?.collection === 'users' &&
        req.user.roles.includes('grower') &&
        req.context?.listingForm === true),
    update: (args) =>
      args.req.user?.collection === 'admins' ||
      (args.req.context.stockForm === true && ownInventory(args)),
    delete: ({ req }) => req.user?.collection === 'admins',
  },
  hooks: {
    beforeValidate: [
      ({ operation, data, req }) => {
        if (!data) return data
        if (typeof data.latitude === 'number') data.latitude = Number(data.latitude.toFixed(2))
        if (typeof data.longitude === 'number') data.longitude = Number(data.longitude.toFixed(2))
        if (operation === 'create' && req.user?.collection === 'users') data.owner = req.user.id
        return data
      },
    ],
  },
  fields: [
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: {
        create: ({ req }) =>
          req.user?.collection === 'admins' ||
          (req.user?.collection === 'users' && req.context?.listingForm === true),
        update: ({ req }) => req.user?.collection === 'admins',
      },
    },
    { name: 'name', type: 'text', required: true, maxLength: 90 },
    { name: 'grower', type: 'text', required: true, maxLength: 80 },
    {
      name: 'category',
      type: 'select',
      options: categories.map(({ value, label }) => ({ value, label })),
      required: true,
      index: true,
    },
    { name: 'unit', type: 'select', options: [...listingUnits], required: true },
    { name: 'price', type: 'number', min: 1, max: 100000, required: true },
    { name: 'stock', type: 'number', min: 0, max: 10000, required: true },
    {
      name: 'postcode',
      type: 'text',
      required: true,
      maxLength: 6,
      index: true,
      validate: (value: unknown) =>
        (typeof value === 'string' && validPostcode(value)) || 'Enter a six-digit PIN code.',
    },
    { name: 'latitude', type: 'number', min: -90, max: 90, required: true, index: true },
    { name: 'longitude', type: 'number', min: -180, max: 180, required: true, index: true },
    { name: 'photo', type: 'upload', relationTo: 'media' },
  ],
}
