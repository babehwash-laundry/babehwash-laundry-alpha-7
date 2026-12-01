import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { dbSchema } from './schema'

export type Database = ReturnType<typeof drizzle<typeof dbSchema>>

export type DatabaseInstance = {
  db: Database
  client: ReturnType<typeof postgres>
}

const developmentDatabaseCache = new Map<string, DatabaseInstance>()
const LOCAL_POSTGRES_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

export function resolvePostgresSslOption(databaseUrl: string): 'require' | undefined {
  let parsed: URL
  try {
    parsed = new URL(databaseUrl)
  } catch {
    return undefined
  }

  const sslMode = parsed.searchParams.get('sslmode')?.trim().toLowerCase()
  if (sslMode === 'disable') {
    return undefined
  }

  const normalizedHost = parsed.hostname
    .trim()
    .toLowerCase()
    .replace(/^\[(.*)\]$/, '$1')
  if (
    !normalizedHost ||
    LOCAL_POSTGRES_HOSTS.has(normalizedHost) ||
    normalizedHost === 'hyperdrive.local' ||
    normalizedHost.endsWith('.hyperdrive.local')
  ) {
    return undefined
  }

  return 'require'
}

export function createDatabase(
  databaseUrl: string,
  options?: { max?: number; idleTimeout?: number },
): DatabaseInstance {
  const ssl = resolvePostgresSslOption(databaseUrl)
  const client = postgres(databaseUrl, {
    prepare: false,
    max: options?.max ?? 4,
    fetch_types: false,
    connect_timeout: 10,
    idle_timeout: options?.idleTimeout ?? 5,
    ...(ssl ? { ssl } : {}),
  })

  return {
    db: drizzle(client, { schema: dbSchema }),
    client,
  }
}

export function getDevelopmentDatabase(databaseUrl: string): DatabaseInstance {
  const existing = developmentDatabaseCache.get(databaseUrl)
  if (existing) return existing

  const instance = createDatabase(databaseUrl, { max: 5, idleTimeout: 30 })
  developmentDatabaseCache.set(databaseUrl, instance)
  return instance
}
