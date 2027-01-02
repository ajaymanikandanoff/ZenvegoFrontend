import path from 'path'
import { fileURLToPath } from 'url'
import type { CollectionConfig } from 'payload'
import { createFolderField, createTagField } from 'payload'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
    create: ({ req }) =>
      req.user?.collection === 'admins' ||
      (req.user?.collection === 'users' &&
        ((req.user.roles.includes('grower') && req.context?.listingPhoto === true) ||
          ((req.user.roles.includes('grower') || req.user.roles.includes('delivery')) &&
            req.context?.kycDoc === true) ||
          (req.user.roles.includes('delivery') && req.context?.proofPhoto === true) ||
          (req.user.roles.includes('customer') && req.context?.issuePhoto === true))),
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    createFolderField({ relationTo: 'folders' }),
    createTagField({ relationTo: 'tags' }),
  ],
  upload: {
    staticDir: path.resolve(dirname, '../../media'),
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600')
      return headers
    },
  },
}
