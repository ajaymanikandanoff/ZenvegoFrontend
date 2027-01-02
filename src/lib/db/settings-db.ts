import { BRAND_DOMAIN, SUPPORT_EMAIL } from '@/lib/local-market'
import { configureWal, getProcessDb } from './clients'

export type PlatformSettings = {
  brandDomain: string
  supportEmail: string
  googleMapsApiKey: string
  googleClientId: string
  googleClientSecret: string
}

let settingsInitPromise: Promise<void> | null = null

async function ensureSettingsTable() {
  if (!settingsInitPromise) {
    settingsInitPromise = (async () => {
      const db = getProcessDb('delivery')
      await configureWal(db)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS platform_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          brand_domain TEXT NOT NULL DEFAULT 'zenvego.in',
          support_email TEXT NOT NULL DEFAULT 'zenvego.in@gmail.com',
          google_maps_api_key TEXT NOT NULL DEFAULT '',
          google_client_id TEXT NOT NULL DEFAULT '',
          google_client_secret TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )
      `)
    })().catch((err) => {
      settingsInitPromise = null
      throw err
    })
  }
  await settingsInitPromise
  return getProcessDb('delivery')
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const db = await ensureSettingsTable()
  const res = await db.execute('SELECT * FROM platform_settings WHERE id = 1')
  const row = res.rows[0] as Record<string, unknown> | undefined
  return {
    brandDomain: String(row?.brand_domain || process.env.NEXT_PUBLIC_APP_DOMAIN || BRAND_DOMAIN),
    supportEmail: String(row?.support_email || process.env.NEXT_PUBLIC_SUPPORT_EMAIL || SUPPORT_EMAIL),
    googleMapsApiKey: String(row?.google_maps_api_key || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || ''),
    googleClientId: String(row?.google_client_id || process.env.GOOGLE_CLIENT_ID || ''),
    googleClientSecret: String(row?.google_client_secret || process.env.GOOGLE_CLIENT_SECRET || ''),
  }
}

export async function savePlatformSettings(input: Partial<PlatformSettings>): Promise<PlatformSettings> {
  const db = await ensureSettingsTable()
  const current = await getPlatformSettings()
  const next: PlatformSettings = {
    brandDomain: input.brandDomain?.trim() || current.brandDomain,
    supportEmail: input.supportEmail?.trim() || current.supportEmail,
    googleMapsApiKey: input.googleMapsApiKey !== undefined ? input.googleMapsApiKey.trim() : current.googleMapsApiKey,
    googleClientId: input.googleClientId !== undefined ? input.googleClientId.trim() : current.googleClientId,
    googleClientSecret:
      input.googleClientSecret && input.googleClientSecret.trim()
        ? input.googleClientSecret.trim()
        : current.googleClientSecret,
  }
  await db.execute({
    sql: `
      INSERT INTO platform_settings (id, brand_domain, support_email, google_maps_api_key, google_client_id, google_client_secret, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_domain = excluded.brand_domain,
        support_email = excluded.support_email,
        google_maps_api_key = excluded.google_maps_api_key,
        google_client_id = excluded.google_client_id,
        google_client_secret = excluded.google_client_secret,
        updated_at = excluded.updated_at
    `,
    args: [
      next.brandDomain,
      next.supportEmail,
      next.googleMapsApiKey,
      next.googleClientId,
      next.googleClientSecret,
      new Date().toISOString(),
    ],
  })
  return next
}
