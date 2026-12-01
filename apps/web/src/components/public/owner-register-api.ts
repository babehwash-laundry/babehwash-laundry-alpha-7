import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { getSupabase } from '@/lib/supabase'
import { hasSupabaseConfig } from '@/lib/public-env'
import { fetchMe } from '@/lib/me'
import { writeClientSession, type ClientSession } from '@/lib/session'
import { syncSessionCookie } from '@/lib/session-cookie'
import { apiCall } from '@/services/http'

export const OwnerRegisterFormSchema = z.object({
  fullName: z
    .string()
    .check(
      z.trim(),
      z.minLength(2, 'Nama lengkap minimal 2 karakter'),
      z.maxLength(120, 'Nama lengkap maksimal 120 karakter'),
    ),
  email: z.string().check(z.trim(), z.email('Masukkan alamat email yang valid')),
  phone: z
    .string()
    .check(
      z.trim(),
      z.regex(/^(\+?62|0)8\d{7,12}$/, 'Masukkan nomor HP/WhatsApp yang valid (08…)'),
    ),
  password: z
    .string()
    .check(
      z.minLength(8, 'Kata sandi minimal 8 karakter'),
      z.maxLength(128, 'Kata sandi maksimal 128 karakter'),
    ),
  outletName: z
    .string()
    .check(
      z.trim(),
      z.minLength(2, 'Nama usaha atau outlet minimal 2 karakter'),
      z.maxLength(120, 'Nama usaha atau outlet maksimal 120 karakter'),
    ),
})

export type OwnerRegisterFormInput = z.infer<typeof OwnerRegisterFormSchema>
export type OwnerRegisterFieldKey = keyof OwnerRegisterFormInput
export type OwnerRegisterFieldErrors = Partial<Record<OwnerRegisterFieldKey, string>>

export function extractRegisterFieldErrors(error: z.core.$ZodError): OwnerRegisterFieldErrors {
  const fields: OwnerRegisterFieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if (
      (key === 'fullName' ||
        key === 'email' ||
        key === 'phone' ||
        key === 'password' ||
        key === 'outletName') &&
      !fields[key]
    ) {
      fields[key] = issue.message
    }
  }
  return fields
}

const RegisterOwnerApiResponseSchema = z.object({
  organization: z.object({ id: z.string(), name: z.string() }),
  outlet: z.object({ id: z.string() }),
  staff: z.object({ id: z.string() }),
})

export type RegisterOwnerFlowResult =
  | {
      status: 'registered'
      session: ClientSession
      me: Awaited<ReturnType<typeof fetchMe>>
    }
  | {
      status: 'confirmation-required'
      email: string
    }

function classifySignUpErrorMessage(message: string): string {
  const lowered = message.toLowerCase()
  if (lowered.includes('already registered') || lowered.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk dengan akun Anda.'
  }
  if (lowered.includes('rate limit') || lowered.includes('too many')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
  }
  if (lowered.includes('failed to fetch') || lowered.includes('network')) {
    return 'Tidak bisa menghubungi server autentikasi. Periksa sambungan internet Anda.'
  }
  if (lowered.includes('password')) {
    return 'Kata sandi belum memenuhi syarat keamanan minimal 8 karakter.'
  }
  return message || 'Pendaftaran akun gagal. Coba lagi.'
}

/**
 * Creates a Supabase Auth user and bootstraps their owner organization and first outlet.
 */
export async function registerOwnerAccount(
  input: OwnerRegisterFormInput,
): Promise<RegisterOwnerFlowResult> {
  if (!hasSupabaseConfig()) {
    throw new Error('Layanan pendaftaran belum terkonfigurasi. Hubungi administrator.')
  }

  const supabase = await getSupabase()
  if (!supabase) {
    throw new Error('Layanan pendaftaran belum terkonfigurasi. Hubungi administrator.')
  }

  const normalizedEmail = input.email.trim().toLowerCase()
  const fullName = input.fullName.trim()
  const phone = input.phone.trim()
  const outletName = input.outletName.trim()

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: input.password,
    options: {
      data: {
        full_name: fullName,
        phone,
      },
    },
  })

  if (error) {
    throw new Error(classifySignUpErrorMessage(error.message))
  }

  if (!data.session) {
    return {
      status: 'confirmation-required',
      email: normalizedEmail,
    }
  }

  const session: ClientSession = {
    accessToken: data.session.access_token,
    expiresAt: data.session.expires_at ?? null,
    email: data.session.user?.email ?? normalizedEmail,
  }
  writeClientSession(session)

  await apiCall({
    url: `${getApiBaseUrl()}/staff/register-owner`,
    schema: RegisterOwnerApiResponseSchema,
    token: session.accessToken,
    init: {
      method: 'POST',
      body: JSON.stringify({
        organizationName: outletName,
        outletName,
        outletPhone: phone,
      }),
    },
    fallbackErrorMessage: 'Akun berhasil dibuat, namun gagal menyiapkan outlet pertama.',
  })

  const me = await fetchMe(session.accessToken)
  await syncSessionCookie(session, me.activeOrganizationId)

  return {
    status: 'registered',
    session,
    me,
  }
}
