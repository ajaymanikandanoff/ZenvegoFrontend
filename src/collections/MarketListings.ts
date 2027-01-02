import type { Access, CollectionConfig } from 'payload'
import { categories, listingUnits, validPostcode } from '@/lib/local-market'
import { deleteGrowerListing, upsertMarketListing } from '@/lib/db/market-db'

const managesListing: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  if (
    req.user?.collection === 'users' &&
    req.user.roles.includes('grower') &&
    (req.context?.listingForm === true || req.context?.stockForm === true)
  ) {
    return { owner: { equals: req.user.id } }
  }
  return false
}

export const MarketListings: CollectionConfig = {
  slug: 'market-listings',
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'category', 'postcode', 'stock'] },
  access: {
    read: ({ req }) =>
      req.user?.collection === 'admins' ||
      (req.user?.collection === 'users' && req.context?.marketRead === true),
    create: ({ req }) =>
      req.user?.collection === 'admins' ||
      (req.user?.collection === 'users' &&
        req.user.roles.includes('grower') &&
        req.context?.listingForm === true),
    update: managesListing,
    delete: managesListing,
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
    afterChange: [
      async ({ doc }) => {
        const ownerId = typeof doc.owner === 'object' && doc.owner ? String(doc.owner.id) : String(doc.owner)
        const photoUrl =
          typeof doc.photo === 'object' && doc.photo && doc.photo.url
            ? String(doc.photo.url)
            : typeof doc.imagePath === 'string'
              ? doc.imagePath
              : ''
        await upsertMarketListing({
          id: String(doc.id),
          ownerId,
          name: String(doc.name),
          grower: String(doc.grower),
          category: doc.category,
          unit: String(doc.unit),
          price: Number(doc.price),
          stock: Number(doc.stock),
          postcode: String(doc.postcode),
          latitude: Number(doc.latitude),
          longitude: Number(doc.longitude),
          image: photoUrl,
          createdAt: doc.createdAt ? String(doc.createdAt) : undefined,
        }).catch(() => {})
      },
    ],
    afterDelete: [
      async ({ doc }) => {
        const ownerId = typeof doc.owner === 'object' && doc.owner ? String(doc.owner.id) : String(doc.owner)
        await deleteGrowerListing(String(doc.id), ownerId).catch(() => {})
      },
    ],
  },
  fields: [
    { name: 'owner', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'name', type: 'text', required: true, maxLength: 90 },
    { name: 'grower', type: 'text', required: true, maxLength: 80 },
    { name: 'category', type: 'select', options: categories.map(({ value, label }) => ({ value, label })), required: true, index: true },
    { name: 'unit', type: 'select', options: [...listingUnits], required: true },
    { name: 'price', type: 'number', min: 1, max: 100000, required: true },
    { name: 'stock', type: 'number', min: 0, max: 10000, required: true },
    { name: 'postcode', type: 'text', required: true, maxLength: 6, index: true, validate: (value: unknown) => (typeof value === 'string' && validPostcode(value)) || 'Enter a six-digit PIN code.' },
    { name: 'latitude', type: 'number', min: -90, max: 90, required: true, index: true },
    { name: 'longitude', type: 'number', min: -180, max: 180, required: true, index: true },
    { name: 'photo', type: 'upload', relationTo: 'media' },
    { name: 'imagePath', type: 'text', admin: { readOnly: true } },
  ],
}
