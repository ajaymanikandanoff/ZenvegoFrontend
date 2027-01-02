import fs from 'fs'
import path from 'path'
import { createClient, type Client } from '@libsql/client'

export type ProcessDbName = 'market' | 'orders' | 'delivery'

const globalForDb = globalThis as unknown as {
  __zenvegoProcessClients?: Partial<Record<ProcessDbName, Client>>
}

function getDataDir() {
  const dir = path.resolve(process.cwd(), 'data')
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

function getDbUrl(name: ProcessDbName): string {
  const envMap: Record<ProcessDbName, string | undefined> = {
    market: process.env.MARKET_DB_URL,
    orders: process.env.ORDERS_DB_URL,
    delivery: process.env.DELIVERY_DB_URL,
  }
  const configured = envMap[name]
  if (configured) return configured
  const filePath = path.join(getDataDir(), `${name}.db`).replace(/\\/g, '/')
  return `file:${filePath}`
}

export function getProcessDb(name: ProcessDbName): Client {
  if (!globalForDb.__zenvegoProcessClients) {
    globalForDb.__zenvegoProcessClients = {}
  }
  if (!globalForDb.__zenvegoProcessClients[name]) {
    const client = createClient({ url: getDbUrl(name) })
    globalForDb.__zenvegoProcessClients[name] = client
  }
  return globalForDb.__zenvegoProcessClients[name]!
}

export async function configureWal(client: Client) {
  await client.execute('PRAGMA journal_mode = WAL')
  await client.execute('PRAGMA synchronous = NORMAL')
  await client.execute('PRAGMA busy_timeout = 5000')
  await client.execute('PRAGMA foreign_keys = ON')
}
