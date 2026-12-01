import { createDatabase } from './client'
import {
  fragrances,
  inventoryItems,
  masterItems,
  organizations,
  outlets,
  paymentMethods,
  serviceInventoryUsages,
  services,
  type ServiceWorkflowStepJson,
} from './schema'

const SEED_ORG_ID = '00000000-0000-4000-8000-000000000101'
const SEED_OUTLET_ID = '00000000-0000-4000-8000-000000000201'

const SEED_SERVICES = {
  cuciKomplit: '00000000-0000-4000-8000-000000000301',
  cuciKeringLipat: '00000000-0000-4000-8000-000000000302',
  cuciSepatu: '00000000-0000-4000-8000-000000000303',
  setrikaSaja: '00000000-0000-4000-8000-000000000304',
} as const

const SEED_FRAGRANCES = [
  { id: '00000000-0000-4000-8000-000000000401', name: 'Downy Mystique' },
  { id: '00000000-0000-4000-8000-000000000402', name: 'Snappy Fresh' },
  { id: '00000000-0000-4000-8000-000000000403', name: 'Sakura Blossom' },
  { id: '00000000-0000-4000-8000-000000000404', name: 'Tanpa Parfum' },
] as const

const SEED_MASTER_ITEMS = [
  { id: '00000000-0000-4000-8000-000000000501', name: 'Kemeja' },
  { id: '00000000-0000-4000-8000-000000000502', name: 'Kaos' },
  { id: '00000000-0000-4000-8000-000000000503', name: 'Celana Panjang' },
  { id: '00000000-0000-4000-8000-000000000504', name: 'Jaket / Hoodie' },
  { id: '00000000-0000-4000-8000-000000000505', name: 'Bedcover' },
  { id: '00000000-0000-4000-8000-000000000506', name: 'Sepatu Sneakers' },
] as const

const SEED_PAYMENT_METHODS = [
  {
    id: '00000000-0000-4000-8000-000000000601',
    name: 'Tunai',
    channel: 'cash' as const,
    accountNumber: null,
    accountHolder: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000602',
    name: 'Transfer BCA',
    channel: 'transfer' as const,
    accountNumber: '1234567890',
    accountHolder: 'BabehWash Laundry',
  },
  {
    id: '00000000-0000-4000-8000-000000000603',
    name: 'QRIS BabehWash',
    channel: 'qris' as const,
    accountNumber: null,
    accountHolder: 'BabehWash Laundry',
  },
] as const

const SEED_INVENTORY = {
  detergenCair: '00000000-0000-4000-8000-000000000701',
  parfumLaundry: '00000000-0000-4000-8000-000000000702',
  plastikPacking: '00000000-0000-4000-8000-000000000703',
  shoeCleaner: '00000000-0000-4000-8000-000000000704',
} as const

function buildWorkflowSteps(keys: readonly string[]): ServiceWorkflowStepJson[] {
  return keys.map((stepKey, idx) => ({
    stepKey,
    sortOrder: idx + 1,
    isRequired: true,
  }))
}

async function seed() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run the seed script.')
  }

  const { db, client } = createDatabase(databaseUrl, { max: 1 })

  try {
    await db
      .insert(organizations)
      .values({
        id: SEED_ORG_ID,
        name: 'BabehWash Laundry',
        currency: 'IDR',
        currencyScale: 0,
      })
      .onConflictDoNothing()

    await db
      .insert(outlets)
      .values({
        id: SEED_OUTLET_ID,
        organizationId: SEED_ORG_ID,
        code: 'MAIN',
        name: 'BabehWash Pusat',
        address: 'Jl. Kemang Raya No. 12, Jakarta Selatan',
        phone: '081234567890',
        taxRateBps: 0,
        serviceFee: 0,
        isActive: true,
      })
      .onConflictDoNothing()

    await db
      .insert(services)
      .values([
        {
          id: SEED_SERVICES.cuciKomplit,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Cuci Komplit Reguler',
          description: 'Cuci, kering, setrika uap, dan packing rapi (48 jam)',
          unit: 'kg',
          price: 8000,
          estimatedHours: 48,
          workflowSteps: buildWorkflowSteps([
            'label',
            'sortir',
            'cuci',
            'kering',
            'setrika',
            'pengemasan',
            'rak_penyimpanan',
          ]),
          isActive: true,
        },
        {
          id: SEED_SERVICES.cuciKeringLipat,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Cuci Kering Lipat',
          description: 'Cuci, kering, dan lipat rapi tanpa setrika (24 jam)',
          unit: 'kg',
          price: 6000,
          estimatedHours: 24,
          workflowSteps: buildWorkflowSteps([
            'label',
            'sortir',
            'cuci',
            'kering',
            'lipat',
            'pengemasan',
            'rak_penyimpanan',
          ]),
          isActive: true,
        },
        {
          id: SEED_SERVICES.cuciSepatu,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Deep Clean Sepatu',
          description: 'Pembersihan menyeluruh upper, midsole, outsole, dan insole',
          unit: 'pasang',
          price: 35000,
          estimatedHours: 72,
          workflowSteps: buildWorkflowSteps([
            'label',
            'cleaning',
            'spotting',
            'detailing',
            'kering',
            'pengemasan',
            'rak_penyimpanan',
          ]),
          isActive: true,
        },
        {
          id: SEED_SERVICES.setrikaSaja,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Setrika Uap Saja',
          description: 'Setrika uap licin dan wangi (24 jam)',
          unit: 'kg',
          price: 5000,
          estimatedHours: 24,
          workflowSteps: buildWorkflowSteps(['label', 'setrika', 'pengemasan', 'rak_penyimpanan']),
          isActive: true,
        },
      ])
      .onConflictDoNothing()

    await db
      .insert(fragrances)
      .values(
        SEED_FRAGRANCES.map((item) => ({
          id: item.id,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: item.name,
          isActive: true,
        })),
      )
      .onConflictDoNothing()

    await db
      .insert(masterItems)
      .values(
        SEED_MASTER_ITEMS.map((item) => ({
          id: item.id,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: item.name,
          isActive: true,
        })),
      )
      .onConflictDoNothing()

    await db
      .insert(paymentMethods)
      .values(
        SEED_PAYMENT_METHODS.map((pm) => ({
          id: pm.id,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: pm.name,
          channel: pm.channel,
          accountNumber: pm.accountNumber,
          accountHolder: pm.accountHolder,
          isActive: true,
        })),
      )
      .onConflictDoNothing()

    await db
      .insert(inventoryItems)
      .values([
        {
          id: SEED_INVENTORY.detergenCair,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Detergen Cair Konsentrat',
          unit: 'ml',
          stockQty: '5000.000',
          minStockQty: '1000.000',
          isActive: true,
        },
        {
          id: SEED_INVENTORY.parfumLaundry,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Parfum Laundry Grade A',
          unit: 'ml',
          stockQty: '2500.000',
          minStockQty: '500.000',
          isActive: true,
        },
        {
          id: SEED_INVENTORY.plastikPacking,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Plastik Packing PE',
          unit: 'pcs',
          stockQty: '300.000',
          minStockQty: '50.000',
          isActive: true,
        },
        {
          id: SEED_INVENTORY.shoeCleaner,
          organizationId: SEED_ORG_ID,
          outletId: SEED_OUTLET_ID,
          name: 'Shoe Cleaner Foam',
          unit: 'ml',
          stockQty: '1000.000',
          minStockQty: '200.000',
          isActive: true,
        },
      ])
      .onConflictDoNothing()

    await db
      .insert(serviceInventoryUsages)
      .values([
        {
          id: '00000000-0000-4000-8000-000000000801',
          organizationId: SEED_ORG_ID,
          serviceId: SEED_SERVICES.cuciKomplit,
          inventoryItemId: SEED_INVENTORY.detergenCair,
          qtyPerServiceUnit: '25.000',
        },
        {
          id: '00000000-0000-4000-8000-000000000802',
          organizationId: SEED_ORG_ID,
          serviceId: SEED_SERVICES.cuciKomplit,
          inventoryItemId: SEED_INVENTORY.parfumLaundry,
          qtyPerServiceUnit: '15.000',
        },
        {
          id: '00000000-0000-4000-8000-000000000803',
          organizationId: SEED_ORG_ID,
          serviceId: SEED_SERVICES.cuciKeringLipat,
          inventoryItemId: SEED_INVENTORY.detergenCair,
          qtyPerServiceUnit: '25.000',
        },
        {
          id: '00000000-0000-4000-8000-000000000804',
          organizationId: SEED_ORG_ID,
          serviceId: SEED_SERVICES.cuciSepatu,
          inventoryItemId: SEED_INVENTORY.shoeCleaner,
          qtyPerServiceUnit: '20.000',
        },
      ])
      .onConflictDoNothing()

    console.log('Seed completed cleanly for BabehWash Laundry.')
  } finally {
    await client.end()
  }
}

void seed().catch((error: unknown) => {
  console.error('Seed failed:', error)
  process.exitCode = 1
})
