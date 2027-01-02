import type { Access, CollectionConfig } from 'payload'
import {
  addressProofTypes,
  kycStatuses,
  listLimit,
  validPostcode,
  vehicleTypes,
} from '@/lib/local-market'

const isAdmin: Access = ({ req }) => req.user?.collection === 'admins'
const ownAccount: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  return req.user?.collection === 'users' ? { id: { equals: req.user.id } } : false
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', defaultColumns: ['email', 'name', 'roles', 'postcode', 'createdAt'] },
  auth: { tokenExpiration: 60 * 60 * 8, maxLoginAttempts: 5, lockTime: 10 * 60 * 1000 },
  access: {
    admin: () => false,
    create: ({ req }) =>
      req.user?.collection === 'admins' ||
      (!req.user && (req.context?.customerSignup === true || req.context?.selfSignup === true)),
    read: ownAccount,
    update: (args) =>
      args.req.user?.collection === 'admins' ||
      ((args.req.context?.accountForm === true || args.req.context?.partnerForm === true) && ownAccount(args)),
    delete: isAdmin,
  },
  fields: [
    { name: 'name', type: 'text', maxLength: 100 },
    { name: 'phone', type: 'text', maxLength: 16 },
    { name: 'businessName', type: 'text', maxLength: 100, label: 'Garden / Selling Point Name' },
    {
      name: 'vehicleType',
      type: 'select',
      options: vehicleTypes.map((v) => ({ label: v.label, value: v.value })),
    },
    { name: 'vehicleNumber', type: 'text', maxLength: 24 },
    { name: 'locationAddress', type: 'text', maxLength: 180, label: 'Pickup / Base Address' },
    {
      name: 'postcode',
      type: 'text',
      maxLength: 6,
      validate: (value: unknown) =>
        !value || (typeof value === 'string' && validPostcode(value)) || 'Enter a six-digit PIN code.',
    },
    { name: 'latitude', type: 'number', min: -90, max: 90 },
    { name: 'longitude', type: 'number', min: -180, max: 180 },
    { name: 'locationEnabled', type: 'checkbox', defaultValue: false },
    { name: 'googleId', type: 'text', admin: { readOnly: true } },
    { name: 'dateOfBirth', type: 'text', maxLength: 10, label: 'Date of Birth (18+ Mandatory)' },
    { name: 'aadhaarNumber', type: 'text', maxLength: 14, label: 'Aadhaar Number (12 digits)' },
    { name: 'aadhaarPhone', type: 'text', maxLength: 16, label: 'Aadhaar-linked Mobile Number' },
    {
      name: 'addressProofType',
      type: 'select',
      options: [...addressProofTypes],
      label: 'Address Proof Type',
    },
    { name: 'drivingLicenceNumber', type: 'text', maxLength: 24, label: 'Driving Licence Number' },
    { name: 'drivingLicenceExpiry', type: 'text', maxLength: 10, label: 'Driving Licence Expiry' },
    { name: 'aadhaarDocUrl', type: 'text', label: 'Aadhaar Card Document URL' },
    { name: 'addressProofDocUrl', type: 'text', label: 'Address Proof Document URL' },
    { name: 'drivingLicenceDocUrl', type: 'text', label: 'Driving Licence Document URL' },
    { name: 'operatingHours', type: 'text', maxLength: 60, defaultValue: '6:00 AM – 8:00 PM' },
    { name: 'harvestNotes', type: 'text', maxLength: 200 },
    {
      name: 'kycStatus',
      type: 'select',
      options: [...kycStatuses],
      defaultValue: 'pending',
      access: {
        create: ({ req }) => req.user?.collection === 'admins' || req.context?.seed === true,
        update: ({ req }) => req.user?.collection === 'admins',
      },
    },
    {
      name: 'kycNotes',
      type: 'text',
      maxLength: 240,
      access: {
        create: ({ req }) => req.user?.collection === 'admins',
        update: ({ req }) => req.user?.collection === 'admins',
      },
    },
    {
      name: 'shoppingList',
      type: 'array',
      maxRows: listLimit,
      admin: { hidden: true },
      access: {
        create: () => false,
        update: ({ req }) =>
          req.user?.collection === 'users' &&
          req.user.roles.includes('customer') &&
          req.context?.listForm === true,
      },
      fields: [
        { name: 'name', type: 'text', maxLength: 90 },
        { name: 'amount', type: 'text', maxLength: 30 },
        { name: 'done', type: 'checkbox', defaultValue: false },
      ],
    },
    {
      name: 'roles',
      type: 'select',
      hasMany: true,
      required: true,
      defaultValue: ['customer'],
      options: [
        { label: 'Customer', value: 'customer' },
        { label: 'Home Grower', value: 'grower' },
        { label: 'Delivery Partner', value: 'delivery' },
      ],
      access: {
        create: ({ req }) => req.user?.collection === 'admins' || req.context?.selfSignup === true,
        update: ({ req }) => req.user?.collection === 'admins',
      },
      hooks: {
        beforeValidate: [
          ({ value, operation, req }) => {
            if (operation !== 'create') return value
            if (req.user?.collection === 'admins' || req.context?.seed === true) return value
            if (req.context?.selfSignup === true && Array.isArray(value)) {
              const allowed = ['customer', 'grower', 'delivery']
              const filtered = value.filter((r) => typeof r === 'string' && allowed.includes(r))
              return filtered.length ? [filtered[0]] : ['customer']
            }
            return ['customer']
          },
        ],
      },
    },
  ],
}
