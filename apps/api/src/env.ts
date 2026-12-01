import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import type { createDatabase } from './db/client'
import type { AppRepository } from './db/types'
import type { AttachmentStorage } from './storage/r2'

export type ApiEnv = {
  Bindings: {
    WEB_ORIGIN?: string
    DATABASE_URL?: string
    SUPABASE_URL?: string
    SUPABASE_JWT_AUD?: string
    SUPABASE_JWT_ISSUER?: string
    HYPERDRIVE?: {
      connectionString: string
    }
    UPLOADS_BUCKET?: R2Bucket
    RECEIPTS_BUCKET?: R2Bucket
    IMAGES?: ImagesBinding
    /** Optional global fallback token for Fonnte WhatsApp API (outlet-level token overrides this). */
    FONNTE_API_TOKEN?: string
    /** Public frontend base URL used when building customer tracking links (e.g. `/track/:orderNumber`). */
    PUBLIC_APP_URL?: string
    /** Local `.dev.vars` only. Do not set in `wrangler.jsonc`. */
    ENVIRONMENT?: string
  }
  Variables: {
    authorization: string | null
    principal: MeResponseDTO | null
    organizationRole: RoleDTO | null
    verifyAccessToken: (token: string) => Promise<MeResponseDTO | null>
    getDatabase: () => ReturnType<typeof createDatabase> | null
    repository: AppRepository
    storage?: AttachmentStorage
  }
}
