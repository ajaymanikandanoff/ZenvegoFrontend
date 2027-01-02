import type { Access, CollectionConfig } from 'payload'
import { listLimit } from '@/lib/local-market'

const isAdmin: Access = ({ req }) => req.user?.collection === 'admins'
const ownAccount: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  return req.user?.collection === 'users' ? { id: { equals: req.user.id } } : false
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', defaultColumns: ['email', 'roles', 'createdAt'] },
  auth: { tokenExpiration: 60 * 60 * 8, maxLoginAttempts: 5, lockTime: 10 * 60 * 1000 },
  access: {
    admin: () => false,
    create: ({ req }) =>
      req.user?.collection === 'admins' || (!req.user && req.context?.customerSignup === true),
    read: ownAccount,
    update: (args) =>
      args.req.user?.collection === 'admins' ||
      (args.req.context?.accountForm === true && ownAccount(args)),
    delete: isAdmin,
  },
  fields: [
    { name: 'name', type: 'text', maxLength: 100 },
    { name: 'phone', type: 'text', maxLength: 16 },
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
          req.context.listForm === true,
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
        create: ({ req }) => req.user?.collection === 'admins',
        update: ({ req }) => req.user?.collection === 'admins',
      },
      hooks: {
        beforeValidate: [
          ({ value, operation, req }) =>
            operation === 'create' && req.user?.collection !== 'admins' ? ['customer'] : value,
        ],
      },
    },
  ],
}
