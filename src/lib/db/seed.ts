import { readFileSync } from 'fs'
import path from 'path'

// Load .env manually when invoked via `npm run seed`
try {
  const envPath = path.resolve(process.cwd(), '.env')
  const raw = readFileSync(envPath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx === -1) continue
    const key = trimmed.slice(0, idx).trim()
    const val = trimmed.slice(idx + 1).trim()
    if (!process.env[key]) process.env[key] = val
  }
} catch {
  // Ignore if .env doesn't exist
}

import { runSeed } from './bootstrap'

async function main() {
  await runSeed()
  console.log('Zenvego databases initialized and seeded:')
  console.log(' - CMS DB:      data/cms.db')
  console.log(' - Market DB:   data/market.db')
  console.log(' - Orders DB:   data/orders.db')
  console.log(' - Delivery DB: data/delivery.db')
  console.log('Demo accounts:')
  console.log(' - Admin:    admin@zenvego.local    / ZenvegoAdmin123!')
  console.log(' - Customer: customer@zenvego.local / ZenvegoCustomer123!')
  console.log(' - Grower:   grower@zenvego.local   / ZenvegoGrower123!')
  console.log(' - Delivery: delivery@zenvego.local / ZenvegoDelivery123!')
  console.log(' - Partner:  partner@zenvego.local  / ZenvegoPartner123! (all roles)')
  process.exit(0)
}

main().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
