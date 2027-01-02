import fs from 'fs'
import path from 'path'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { en as adminLanguage } from '@payloadcms/translations/languages/en'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import { Admins } from './collections/Admins'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { Addresses } from './collections/Addresses'
import { MarketListings } from './collections/MarketListings'
import { Orders } from './collections/Orders'
import { DeliveryPricing } from './globals/DeliveryPricing'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const dataDir = path.resolve(dirname, '../data')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET || 'zenvego-dev-secret-replace-in-production',
  db: sqliteAdapter({
    client: {
      url: process.env.CMS_DB_URL || `file:${path.join(dataDir, 'cms.db').replace(/\\/g, '/')}`,
    },
    push: true,
  }),
  editor: lexicalEditor(),
  admin: {
    user: Admins.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  i18n: {
    fallbackLanguage: 'en',
    supportedLanguages: { en: adminLanguage },
  },
  collections: [Admins, Media, Folders, Tags, Users, Addresses, MarketListings, Orders],
  globals: [DeliveryPricing],
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  localization: {
    locales: [{ code: 'en', label: 'English' }],
    fallback: true,
    defaultLocale: 'en',
  },
  plugins: [mcpPlugin({})],
})
