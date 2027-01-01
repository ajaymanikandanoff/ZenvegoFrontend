import type { Access, CollectionConfig } from 'payload'
import { addressLabels, validPostcode } from '@/lib/local-market'

const ownAddress: Access = ({ req }) => req.user?.collection === 'admins'
  ? true
  : req.user?.collection === 'users' && req.user.roles.includes('customer')
    ? { owner: { equals: req.user.id } }
    : false
const addressWrite: Access = (args) => args.req.user?.collection === 'admins' || args.req.context?.addressForm === true && ownAddress(args)

export const Addresses: CollectionConfig = {
  slug: 'addresses',
  admin: { useAsTitle: 'label', defaultColumns: ['label', 'city', 'owner'] },
  access: {
    read: ownAddress,
    create: ({ req }) => req.user?.collection === 'admins'
      || req.user?.collection === 'users' && req.user.roles.includes('customer') && req.context?.addressForm === true,
    update: addressWrite,
    delete: addressWrite,
  },
  hooks: {
    beforeValidate: [({ operation, data, req }) => operation === 'create' && req.user?.collection === 'users'
      ? { ...data, owner: req.user.id }
      : data],
  },
  fields: [
    { name: 'owner', type: 'relationship', relationTo: 'users', required: true, index: true, access: { update: ({ req }) => req.user?.collection === 'admins' } },
    { name: 'label', type: 'select', options: [...addressLabels], required: true },
    { name: 'street', type: 'text', required: true, maxLength: 140 },
    { name: 'locality', type: 'text', required: true, maxLength: 100 },
    { name: 'city', type: 'text', required: true, maxLength: 80 },
    { name: 'postcode', type: 'text', required: true, maxLength: 6, validate: (value: unknown) => (typeof value === 'string' && validPostcode(value)) || 'Enter a six-digit PIN code.' },
    { name: 'landmark', type: 'text', maxLength: 100 },
    { name: 'latitude', type: 'number', min: -90, max: 90 },
    { name: 'longitude', type: 'number', min: -180, max: 180 },
  ],
}
