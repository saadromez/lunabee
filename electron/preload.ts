import { ipcRenderer, contextBridge } from 'electron'

contextBridge.exposeInMainWorld('ipcRenderer', {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args
    return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args
    return ipcRenderer.off(channel, ...omit)
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  sendSync(channel: string, ...args: any[]) {
    return ipcRenderer.sendSync(channel, ...args)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },
})

contextBridge.exposeInMainWorld('db', {
  invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
  getProducts: () => ipcRenderer.invoke('get-products'),
  getCategories: () => ipcRenderer.invoke('get-categories'),
  addProduct: (product: any) => ipcRenderer.invoke('add-product', product),
  checkout: (data: any) => ipcRenderer.invoke('checkout', data),
  getActiveSession: () => ipcRenderer.invoke('get-active-session'),
  openSession: (openingCash: number) => ipcRenderer.invoke('open-session', openingCash),
  closeSession: (data: any) => ipcRenderer.invoke('close-session', data),
  getSuppliers: () => ipcRenderer.invoke('get-suppliers'),
  addSupplier: (supplier: any) => ipcRenderer.invoke('add-supplier', supplier),
  getPOs: () => ipcRenderer.invoke('get-pos'),
  createPO: (supplierId: number) => ipcRenderer.invoke('create-po', supplierId),
  getPromotions: () => ipcRenderer.invoke('get-promotions'),
  addPromotion: (promo: any) => ipcRenderer.invoke('add-promotion', promo),
  getInvoices: () => ipcRenderer.invoke('get-invoices'),
  getVariants: (productId: number) => ipcRenderer.invoke('get-variants', productId),
  addVariant: (variant: any) => ipcRenderer.invoke('add-variant', variant),
  updateVariantStock: (data: any) => ipcRenderer.invoke('update-variant-stock', data),
  getCustomers: () => ipcRenderer.invoke('get-customers'),
  addCustomer: (customer: any) => ipcRenderer.invoke('add-customer', customer),
  getBatches: () => ipcRenderer.invoke('get-batches'),
  addBatch: (batch: any) => ipcRenderer.invoke('add-batch', batch),
  login: (credentials: any) => ipcRenderer.invoke('login', credentials),
  getUsers: () => ipcRenderer.invoke('get-users'),
  addUser: (user: any) => ipcRenderer.invoke('add-user', user),
  updateUser: (user: any) => ipcRenderer.invoke('update-user', user),
  deleteUser: (id: number) => ipcRenderer.invoke('delete-user', id),
  getAllSessions: () => ipcRenderer.invoke('get-all-sessions'),
  deleteSession: (id: number) => ipcRenderer.invoke('delete-session', id),
  deletePO: (id: number) => ipcRenderer.invoke('delete-po', id),
  getGRNs: () => ipcRenderer.invoke('get-grns'),
  deleteGRN: (id: number) => ipcRenderer.invoke('delete-grn', id),
  updatePOStatus: (data: any) => ipcRenderer.invoke('update-po-status', data)
})
