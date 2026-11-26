import { create } from 'zustand'

export interface Product {
  id: number
  name: string
  price: number
  stock: number
  barcode?: string
  attributes?: string
}

export interface CartItem extends Product {
  cartId: string
  quantity: number
  discount: number
  manualDiscount?: number
  manualDiscountType?: 'FLAT' | 'PERCENT'
  promoDiscount?: number
  variantId?: number
  variantName?: string
}

export interface CartStore {
  items: CartItem[]
  customerId: string | null
  customerName: string | null
  parentInvoiceId: number | null
  setCustomer: (id: string | null, name: string | null) => void
  setParentInvoiceId: (id: number | null) => void
  addItem: (product: Product, variant?: any, quantity?: number) => void
  removeItem: (cartId: string) => void
  updateQuantity: (cartId: string, quantity: number) => void
  updatePrice: (cartId: string, price: number) => void
  applyDiscount: (cartId: string, discount: number, promoDiscount?: number) => void
  setItemManualDiscount: (cartId: string, value: number, type: 'FLAT' | 'PERCENT') => void
  removeItemManualDiscount: (cartId: string) => void
  clearCart: () => void
  getTotal: () => number
  getSubtotal: () => number
  getDiscountTotal: () => number
}

export const useCartStore = create<CartStore>((set, get) => ({
  items: [],
  customerId: null,
  customerName: null,
  parentInvoiceId: null,
  setCustomer: (id, name) => set({ customerId: id, customerName: name }),
  setParentInvoiceId: (id) => set({ parentInvoiceId: id }),
  addItem: (product, variant = null, quantity = 1) => set((state) => {
    // Check if same product AND same variant exists
    const existing = state.items.find(i => i.id === product.id && i.variantId === variant?.id)
    const availableStock = variant ? variant.stock : product.stock;
    
    if (existing) {
      const newQty = existing.quantity + quantity;
      if (newQty > availableStock) {
        alert(`Cannot add more. Only ${availableStock} in stock.`);
        return { items: state.items };
      }
      return {
        items: state.items.map(i => {
          if (i.cartId === existing.cartId) {
            let disc = i.discount;
            if (i.manualDiscount && i.manualDiscount > 0) {
              disc = i.manualDiscountType === 'PERCENT'
                ? (i.price * newQty) * (i.manualDiscount / 100)
                : Math.min(i.price * newQty, i.manualDiscount);
            }
            return { ...i, quantity: newQty, discount: disc };
          }
          return i;
        })
      }
    }
    
    if (quantity > availableStock) {
      alert(`Cannot add more. Only ${availableStock} in stock.`);
      return { items: state.items };
    }
    
    return {
      items: [...state.items, { 
        ...product, 
        cartId: Math.random().toString(36).substr(2, 9), 
        quantity, 
        discount: 0,
        variantId: variant?.id,
        variantName: variant?.name,
        stock: availableStock
      }]
    }
  }),
  removeItem: (cartId) => set((state) => ({
    items: state.items.filter(i => i.cartId !== cartId)
  })),
  updateQuantity: (cartId, quantity) => set((state) => ({
    items: state.items.map(i => {
      if (i.cartId === cartId) {
        const targetQty = quantity > i.stock && quantity > 0 ? i.stock : (quantity !== 0 ? quantity : 1);
        if (quantity > i.stock && quantity > 0) {
          alert(`Cannot increase quantity. Only ${i.stock} in stock.`);
        }
        let disc = i.discount;
        if (i.manualDiscount && i.manualDiscount > 0) {
          disc = i.manualDiscountType === 'PERCENT'
            ? (i.price * targetQty) * (i.manualDiscount / 100)
            : Math.min(i.price * targetQty, i.manualDiscount);
        }
        return { ...i, quantity: targetQty, discount: disc };
      }
      return i;
    })
  })),
  updatePrice: (cartId, price) => set((state) => ({
    items: state.items.map(i => i.cartId === cartId ? { ...i, price: Math.max(0, price) } : i)
  })),
  applyDiscount: (cartId, discount, promoDiscount) => set((state) => ({
    items: state.items.map(i => {
      if (i.cartId === cartId) {
        return {
          ...i,
          discount,
          promoDiscount: promoDiscount !== undefined ? promoDiscount : i.promoDiscount
        };
      }
      return i;
    })
  })),
  setItemManualDiscount: (cartId, value, type) => set((state) => ({
    items: state.items.map(i => {
      if (i.cartId === cartId) {
        const val = Math.max(0, value);
        const itemSubtotal = i.price * i.quantity;
        const discountAmount = type === 'PERCENT'
          ? itemSubtotal * (val / 100)
          : Math.min(itemSubtotal, val);
        return {
          ...i,
          manualDiscount: val > 0 ? val : undefined,
          manualDiscountType: val > 0 ? type : undefined,
          discount: Math.min(itemSubtotal, discountAmount)
        };
      }
      return i;
    })
  })),
  removeItemManualDiscount: (cartId) => set((state) => ({
    items: state.items.map(i => {
      if (i.cartId === cartId) {
        return {
          ...i,
          manualDiscount: undefined,
          manualDiscountType: undefined,
          discount: i.promoDiscount || 0
        };
      }
      return i;
    })
  })),
  clearCart: () => set({ items: [], customerId: null, customerName: null, parentInvoiceId: null }),
  getSubtotal: () => get().items.reduce((total, item) => total + (item.price * item.quantity), 0),
  getDiscountTotal: () => get().items.reduce((total, item) => total + (item.discount || 0), 0),
  getTotal: () => {
    const state = get()
    return Math.max(0, state.getSubtotal() - state.getDiscountTotal())
  }
}))
