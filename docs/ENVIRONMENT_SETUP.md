# Environment Setup SOP — BabehWash Laundry

Panduan konfigurasi environment untuk **Local + Remote Staging**, **Local + Docker**, **Cloudflare Workers Runtime Secrets**, dan **GitHub Repository Secrets**.

> **Penting (Supabase API Keys 2027):** Gunakan **Publishable Key** (`sb_publishable_...`) melalui `VITE_SUPABASE_PUBLISHABLE_KEY`, `PROD_SUPABASE_PUBLISHABLE_KEY`, dan `PREVIEW_SUPABASE_PUBLISHABLE_KEY`. Legacy `anon` JWT key hanya didukung sebagai fallback sementara.

---

## 1. Mode 1: Local + Remote Staging (Direkomendasikan)

1. **`apps/web/.env.local`**
   ```env
   VITE_API_URL=http://localhost:3080
   VITE_SUPABASE_URL=https://iuvtwfaxggekbacgnazj.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
2. **`apps/api/.dev.vars`** (dibaca oleh `wrangler dev`) & **`apps/api/.env.local`** (dibaca oleh `drizzle-kit` / seed):
   ```env
   ENVIRONMENT=staging
   WEB_ORIGIN=http://localhost:3008,http://127.0.0.1:3008
   SUPABASE_URL=https://iuvtwfaxggekbacgnazj.supabase.co
   DATABASE_URL=postgresql://postgres.iuvtwfaxggekbacgnazj:<URL_ENCODED_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
   CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://postgres.iuvtwfaxggekbacgnazj:<URL_ENCODED_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
   FONNTE_API_TOKEN=<TOKEN_FONNTE_ANDA>
   PUBLIC_APP_URL=http://localhost:3008
   ```
   - Gunakan **Session Pooler (port 5432)** dari Supabase Dashboard -> Connect.
   - Pastikan karakter spesial pada password database (misal `@`, `#`, `:`, `/`, `%`) sudah di-**URL-encode**.

---

## 2. Mode 2: Local + Docker (Supabase CLI Lokal)

1. Jalankan Supabase lokal (`supabase start`, port default di proyek ini `:3081` API / `:3082` DB).
2. Isi `apps/web/.env.local`:
   ```env
   VITE_API_URL=http://localhost:3080
   VITE_SUPABASE_URL=http://127.0.0.1:3081
   VITE_SUPABASE_PUBLISHABLE_KEY=<local-supabase-publishable-key>
   ```
3. Isi `apps/api/.dev.vars` & `apps/api/.env.local`:
   ```env
   ENVIRONMENT=development
   WEB_ORIGIN=http://localhost:3008,http://127.0.0.1:3008
   SUPABASE_URL=http://127.0.0.1:3081
   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:3082/postgres
   CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://postgres:postgres@127.0.0.1:3082/postgres
   ```

---

## 3. Cloudflare Workers Runtime Secrets (Staging & Production)

Set runtime secrets pada API Worker menggunakan profil Wrangler yang sesuai (jangan jalankan perintah mutasi tanpa profil/target):

```bash
# Contoh untuk production API Worker
wrangler secret put DATABASE_URL --env production
wrangler secret put SUPABASE_URL --env production
wrangler secret put FONNTE_API_TOKEN --env production
```

Pastikan `HYPERDRIVE` ID di `apps/api/wrangler.jsonc` sudah diisi dengan ID Hyperdrive masing-masing environment.

---

## 4. GitHub Repository Secrets (CI/CD)

Tambahkan secrets berikut di **GitHub Repository -> Settings -> Secrets and variables -> Actions**:

| Secret / Variable                  | Kegunaan                                          |
| ---------------------------------- | ------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`             | Deploy Workers & Pages via CI                     |
| `CLOUDFLARE_ACCOUNT_ID`            | ID akun Cloudflare                                |
| `PROD_SUPABASE_URL`                | URL project Supabase Production                   |
| `PROD_SUPABASE_PUBLISHABLE_KEY`    | Publishable key (`sb_publishable_...`) Production |
| `PROD_DATABASE_URL`                | Connection string Session Pooler Production       |
| `PREVIEW_SUPABASE_PUBLISHABLE_KEY` | _(Opsional)_ Publishable key untuk PR Preview     |
