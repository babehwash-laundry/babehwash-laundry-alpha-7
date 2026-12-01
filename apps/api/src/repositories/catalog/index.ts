import type { Database } from '../../db/client'
import type { CatalogRepository } from './catalogTypes'
import {
  createFragrance,
  deleteFragrance,
  findFragranceById,
  findFragranceList,
  updateFragrance,
} from './fragrances'
import {
  createMasterItem,
  deleteMasterItem,
  findMasterItemById,
  findMasterItemList,
  updateMasterItem,
} from './masterItems'
import {
  createPaymentMethod,
  deletePaymentMethod,
  findPaymentMethodById,
  findPaymentMethodList,
  updatePaymentMethod,
} from './paymentMethods'
import {
  createService,
  deleteService,
  findServiceById,
  findServiceList,
  updateService,
} from './services'
import {
  createVoucher,
  deleteVoucher,
  findVoucherById,
  findVoucherList,
  updateVoucher,
  validateVoucher,
} from './vouchers'

export * from './catalogTypes'
export * from './fragrances'
export * from './masterItems'
export * from './paymentMethods'
export * from './services'
export * from './vouchers'

/** Creates a Drizzle-backed CatalogRepository bound to the given Database instance. */
export function createCatalogRepository(db: Database): CatalogRepository {
  return {
    listServices: (organizationId, query) => findServiceList({ db, organizationId, query }),
    getService: (organizationId, serviceId) => findServiceById({ db, organizationId, serviceId }),
    createService: (organizationId, input, actor) =>
      createService({ db, organizationId, input, actor }),
    updateService: (organizationId, serviceId, input, actor) =>
      updateService({ db, organizationId, serviceId, input, actor }),
    deleteService: (organizationId, serviceId, actor) =>
      deleteService({ db, organizationId, serviceId, actor }),

    listFragrances: (organizationId, query) => findFragranceList({ db, organizationId, query }),
    getFragrance: (organizationId, fragranceId) =>
      findFragranceById({ db, organizationId, fragranceId }),
    createFragrance: (organizationId, input, actor) =>
      createFragrance({ db, organizationId, input, actor }),
    updateFragrance: (organizationId, fragranceId, input, actor) =>
      updateFragrance({ db, organizationId, fragranceId, input, actor }),
    deleteFragrance: (organizationId, fragranceId, actor) =>
      deleteFragrance({ db, organizationId, fragranceId, actor }),

    listMasterItems: (organizationId, query) => findMasterItemList({ db, organizationId, query }),
    getMasterItem: (organizationId, masterItemId) =>
      findMasterItemById({ db, organizationId, masterItemId }),
    createMasterItem: (organizationId, input, actor) =>
      createMasterItem({ db, organizationId, input, actor }),
    updateMasterItem: (organizationId, masterItemId, input, actor) =>
      updateMasterItem({ db, organizationId, masterItemId, input, actor }),
    deleteMasterItem: (organizationId, masterItemId, actor) =>
      deleteMasterItem({ db, organizationId, masterItemId, actor }),

    listPaymentMethods: (organizationId, query) =>
      findPaymentMethodList({ db, organizationId, query }),
    getPaymentMethod: (organizationId, paymentMethodId) =>
      findPaymentMethodById({ db, organizationId, paymentMethodId }),
    createPaymentMethod: (organizationId, input, actor) =>
      createPaymentMethod({ db, organizationId, input, actor }),
    updatePaymentMethod: (organizationId, paymentMethodId, input, actor) =>
      updatePaymentMethod({ db, organizationId, paymentMethodId, input, actor }),
    deletePaymentMethod: (organizationId, paymentMethodId, actor) =>
      deletePaymentMethod({ db, organizationId, paymentMethodId, actor }),

    listVouchers: (organizationId, query) => findVoucherList({ db, organizationId, query }),
    getVoucher: (organizationId, voucherId) => findVoucherById({ db, organizationId, voucherId }),
    createVoucher: (organizationId, input, actor) =>
      createVoucher({ db, organizationId, input, actor }),
    updateVoucher: (organizationId, voucherId, input, actor) =>
      updateVoucher({ db, organizationId, voucherId, input, actor }),
    deleteVoucher: (organizationId, voucherId, actor) =>
      deleteVoucher({ db, organizationId, voucherId, actor }),
    validateVoucher: (organizationId, input) => validateVoucher({ db, organizationId, input }),
  }
}
