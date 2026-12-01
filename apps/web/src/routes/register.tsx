import { useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { MailCheckIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  OwnerRegisterFormSchema,
  extractRegisterFieldErrors,
  registerOwnerAccount,
  type OwnerRegisterFieldErrors,
} from '@/components/public/owner-register-api'
import { PublicPageShell } from '@/components/public/public-shell'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { laundryKeys } from '@/hooks/api/useLaundryMe'
import { restoreSession } from '@/lib/auth-client'
import { meQueryOptions } from '@/lib/me'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/register')({
  ssr: false,
  beforeLoad: async () => {
    const restored = await restoreSession()
    if (restored.session && !restored.expired) {
      throw redirect({
        href: '/app',
        replace: true,
      })
    }
  },
  head: () => ({
    meta: [
      { title: 'Daftar Owner - BabehWash Laundry' },
      {
        name: 'description',
        content: 'Buat akun owner dan siapkan outlet laundry pertama Anda di BabehWash.',
      },
    ],
  }),
  component: OwnerRegisterPage,
})

function OwnerRegisterPage() {
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [outletName, setOutletName] = useState('')

  const [fieldErrors, setFieldErrors] = useState<OwnerRegisterFieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null)

  function clearFieldError(field: keyof OwnerRegisterFieldErrors) {
    if (!fieldErrors[field]) return
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const parsed = OwnerRegisterFormSchema.safeParse({
      fullName,
      email,
      phone,
      password,
      outletName,
    })

    if (!parsed.success) {
      setFieldErrors(extractRegisterFieldErrors(parsed.error))
      setFormError(null)
      return
    }

    setFieldErrors({})
    setFormError(null)
    setPending(true)

    try {
      const result = await registerOwnerAccount(parsed.data)
      if (result.status === 'confirmation-required') {
        setConfirmationEmail(result.email)
        return
      }

      queryClient.setQueryData(meQueryOptions().queryKey, result.me)
      await queryClient.invalidateQueries({ queryKey: laundryKeys.all })
      await router.invalidate()
      await navigate({ href: '/app/core-data' })
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Pendaftaran tidak dapat diselesaikan saat ini. Coba lagi.',
      )
    } finally {
      setPending(false)
    }
  }

  if (confirmationEmail) {
    return (
      <PublicPageShell currentRoute="register">
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <MailCheckIcon className="size-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
            Periksa email konfirmasi Anda
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Tautan verifikasi dikirim ke{' '}
            <span className="font-semibold text-foreground">{confirmationEmail}</span>. Setelah
            konfirmasi, masuk untuk mulai mengelola outlet pertama Anda.
          </p>
          <div className="mt-5 flex flex-col gap-3">
            <Link to="/login" className={cn(buttonVariants({ variant: 'default' }), 'h-11 w-full')}>
              Masuk ke akun
            </Link>
            <Link to="/" className={cn(buttonVariants({ variant: 'outline' }), 'h-11 w-full')}>
              Kembali ke halaman lacak
            </Link>
          </div>
        </Card>
      </PublicPageShell>
    )
  }

  return (
    <PublicPageShell currentRoute="register">
      <div className="space-y-5">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
            Daftarkan outlet laundry
          </h1>
          <p className="text-base leading-6 text-muted-foreground">
            Buat akun owner dan siapkan outlet pertama Anda untuk mulai mencatat transaksi.
          </p>
        </div>

        <Card className="p-5 shadow-xs sm:p-6">
          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <FormErrorAlert message={formError} />

            <FormField
              label="Nama lengkap"
              htmlFor="register-full-name"
              required
              error={fieldErrors.fullName}
            >
              <Input
                id="register-full-name"
                name="fullName"
                value={fullName}
                autoComplete="name"
                placeholder="Contoh: Budi Santoso"
                required
                disabled={pending}
                className="h-11 text-base"
                onChange={(event) => {
                  setFullName(event.target.value)
                  clearFieldError('fullName')
                }}
              />
            </FormField>

            <FormField label="Email" htmlFor="register-email" required error={fieldErrors.email}>
              <Input
                id="register-email"
                name="email"
                type="email"
                value={email}
                autoComplete="email"
                placeholder="owner@laundryanda.id"
                required
                disabled={pending}
                className="h-11 text-base"
                onChange={(event) => {
                  setEmail(event.target.value)
                  clearFieldError('email')
                }}
              />
            </FormField>

            <FormField
              label="Nomor telepon"
              htmlFor="register-phone"
              required
              helperText="Nomor WhatsApp aktif outlet atau pemilik."
              error={fieldErrors.phone}
            >
              <Input
                id="register-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                value={phone}
                autoComplete="tel"
                placeholder="081234567890"
                required
                disabled={pending}
                className="h-11 text-base"
                onChange={(event) => {
                  setPhone(event.target.value)
                  clearFieldError('phone')
                }}
              />
            </FormField>

            <FormField
              label="Kata sandi"
              htmlFor="register-password"
              required
              helperText="Minimal 8 karakter."
              error={fieldErrors.password}
            >
              <PasswordInput
                id="register-password"
                name="password"
                value={password}
                autoComplete="new-password"
                placeholder="Minimal 8 karakter"
                required
                disabled={pending}
                className="h-11 text-base"
                onChange={(event) => {
                  setPassword(event.target.value)
                  clearFieldError('password')
                }}
              />
            </FormField>

            <FormField
              label="Nama usaha / outlet pertama"
              htmlFor="register-outlet-name"
              required
              error={fieldErrors.outletName}
            >
              <Input
                id="register-outlet-name"
                name="outletName"
                value={outletName}
                autoComplete="organization"
                placeholder="Contoh: BabehWash Kemang"
                required
                disabled={pending}
                className="h-11 text-base"
                onChange={(event) => {
                  setOutletName(event.target.value)
                  clearFieldError('outletName')
                }}
              />
            </FormField>

            <div className="flex flex-col gap-3 pt-1">
              <Button type="submit" loading={pending} className="h-11 w-full">
                {pending ? 'Menyiapkan akun & outlet…' : 'Buat akun owner'}
              </Button>
              <Link to="/login" className={cn(buttonVariants({ variant: 'ghost' }), 'h-11 w-full')}>
                Sudah punya akun? Masuk
              </Link>
            </div>
          </form>
        </Card>
      </div>
    </PublicPageShell>
  )
}
