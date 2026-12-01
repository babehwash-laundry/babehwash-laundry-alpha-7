import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  postgres: vi.fn((_url: string, _options?: Record<string, unknown>) => ({ end: vi.fn() })),
  drizzle: vi.fn(() => ({})),
}))

vi.mock('postgres', () => ({ default: mocks.postgres }))
vi.mock('drizzle-orm/postgres-js', () => ({ drizzle: mocks.drizzle }))

import { createDatabase, resolvePostgresSslOption } from './client'

describe('resolvePostgresSslOption', () => {
  it('returns undefined for local hosts (localhost, 127.0.0.1, ::1, bracketed, case-insensitive)', () => {
    expect(
      resolvePostgresSslOption('postgres://user:pass@localhost:5432/babehwash'),
    ).toBeUndefined()
    expect(
      resolvePostgresSslOption('postgres://user:pass@LOCALHOST:5432/babehwash'),
    ).toBeUndefined()
    expect(
      resolvePostgresSslOption('postgres://user:pass@127.0.0.1:5432/babehwash'),
    ).toBeUndefined()
    expect(resolvePostgresSslOption('postgres://user:pass@[::1]:5432/babehwash')).toBeUndefined()
    expect(resolvePostgresSslOption('postgres:///babehwash')).toBeUndefined()
  })

  it('returns undefined for Cloudflare Hyperdrive synthetic hosts (*.hyperdrive.local)', () => {
    expect(
      resolvePostgresSslOption('postgresql://user:pass@abc123.hyperdrive.local:5432/postgres'),
    ).toBeUndefined()
    expect(
      resolvePostgresSslOption('postgresql://user:pass@HYPERDRIVE.LOCAL:5432/postgres'),
    ).toBeUndefined()
  })

  it('returns "require" for non-local hosts unless sslmode=disable is set', () => {
    expect(
      resolvePostgresSslOption('postgresql://postgres:secret@db.abcdef.supabase.co:5432/postgres'),
    ).toBe('require')
    expect(
      resolvePostgresSslOption(
        'postgres://postgres.proj:secret@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
      ),
    ).toBe('require')
    expect(
      resolvePostgresSslOption('postgres://user:pass@localhost.example.com:5432/babehwash'),
    ).toBe('require')
    expect(
      resolvePostgresSslOption('postgres://user:pass@10.0.0.12:5432/babehwash?sslmode=require'),
    ).toBe('require')
  })

  it('returns undefined when sslmode=disable is explicitly set in the URL query string', () => {
    expect(
      resolvePostgresSslOption(
        'postgresql://postgres:secret@db.abcdef.supabase.co:5432/postgres?sslmode=disable',
      ),
    ).toBeUndefined()
    expect(
      resolvePostgresSslOption('postgres://user:pass@10.0.0.12:5432/babehwash?sslmode=DISABLE'),
    ).toBeUndefined()
  })

  it('returns undefined for invalid URLs', () => {
    expect(resolvePostgresSslOption('not-a-valid-url')).toBeUndefined()
  })
})

describe('createDatabase', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sets ssl: "require" for non-local hosts and omits it for local or sslmode=disable URLs', () => {
    const remoteUrl = 'postgresql://postgres:secret@db.abcdef.supabase.co:5432/postgres'
    createDatabase(remoteUrl)
    expect(mocks.postgres).toHaveBeenLastCalledWith(
      remoteUrl,
      expect.objectContaining({
        prepare: false,
        ssl: 'require',
      }),
    )

    const localUrl = 'postgres://postgres:postgres@localhost:5432/babehwash'
    createDatabase(localUrl)
    const localOptions = mocks.postgres.mock.calls.at(-1)?.[1] as Record<string, unknown>
    expect(localOptions).not.toHaveProperty('ssl')

    const disabledSslUrl = `${remoteUrl}?sslmode=disable`
    createDatabase(disabledSslUrl)
    const disabledOptions = mocks.postgres.mock.calls.at(-1)?.[1] as Record<string, unknown>
    expect(disabledOptions).not.toHaveProperty('ssl')

    const hyperdriveUrl = 'postgresql://user:pass@abc123.hyperdrive.local:5432/postgres'
    createDatabase(hyperdriveUrl)
    const hyperdriveOptions = mocks.postgres.mock.calls.at(-1)?.[1] as Record<string, unknown>
    expect(hyperdriveOptions).not.toHaveProperty('ssl')
  })
})
