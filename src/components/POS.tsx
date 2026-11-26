import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import CheckoutModal from './CheckoutModal'
import CustomerModal from './CustomerModal'
import { Invoice } from './Invoice'
import RefundView from './RefundView'
import { useCartStore, type Product } from '../store/cartStore'
import { isAgentRunning, printReceiptViaAgent, openCashDrawerViaAgent } from '../lib/printAgent'
import { Search, Trash2, Plus, Minus, CreditCard, Banknote, ShoppingBag, Package, Sparkles, X, Wallet, Pause, Play, User, ArrowLeftRight, DoorOpen, Percent, Ticket, BarChart2, Printer, CheckCircle, AlertCircle, AlertTriangle, Eye, EyeOff } from 'lucide-react'

function ActionButton({ icon, label, sub, color, onClick, disabled, active }: any) {
  return (
    <button
      onClick={onClick} disabled={disabled}
      className={`flex flex-col items-center justify-center rounded-xl border p-2 transition-all active:scale-[0.97] ${disabled ? 'opacity-40 cursor-not-allowed border-[#E5E7EB] bg-white' : active ? 'bg-[#ED4C7B] border-[#ED4C7B] text-white' : 'border-[#E5E7EB] bg-white hover:border-[#ED4C7B] hover:shadow-sm'}`}
    >
      <div style={{ color: active ? 'white' : color }} className="mb-1">{icon}</div>
      <span className={`text-[10px] font-bold ${active ? 'text-white' : 'text-[#27346A]'}`}>{label}</span>
      {sub && <span className={`text-[8px] font-bold ${active ? 'text-white/80' : 'text-[#9CA3AF]'}`}>{sub}</span>}
    </button>
  );
}

export default function POS({ currentUser }: any) {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<{id: number, name: string}[]>([])
  const [activeCategory, setActiveCategory] = useState<string>('All')
  const [search, setSearch] = useState('')
  const [variantModalProduct, setVariantModalProduct] = useState<Product | null>(null)
  const [addToCartModal, setAddToCartModal] = useState<{product: any, variant?: any, price: number} | null>(null)
  const [addQty, setAddQty] = useState(1)
  const [addPrice, setAddPrice] = useState(0)
  const [productVariants, setProductVariants] = useState<any[]>([])
  const [activePromos, setActivePromos] = useState<any[]>([])
  const [receiptData, setReceiptData] = useState<any>(null)
  const [printStatus, setPrintStatus] = useState<'idle' | 'printing' | 'success' | 'error'>('idle')
  const [printError, setPrintError] = useState<string>('')
  const [agentOnline, setAgentOnline] = useState<boolean>(false)
  const [showInvoicePreview, setShowInvoicePreview] = useState<boolean>(false)
  const [showHeldBills, setShowHeldBills] = useState(false)
  const [heldBills, setHeldBills] = useState<any[]>([])
  const [showDiscountModal, setShowDiscountModal] = useState(false)
  const [itemDiscountModal, setItemDiscountModal] = useState<any | null>(null)
  const [itemDiscType, setItemDiscType] = useState<'PERCENT' | 'FLAT'>('PERCENT')
  const [itemDiscVal, setItemDiscVal] = useState<number | ''>('')
  const [showVoucherModal, setShowVoucherModal] = useState(false)
  const [voucherCode, setVoucherCode] = useState('')
  const [voucherModalError, setVoucherModalError] = useState('')
  const [voucherModalResult, setVoucherModalResult] = useState<any>(null)
  const [isVoucherValidating, setIsVoucherValidating] = useState(false)
  const [appliedVoucher, setAppliedVoucher] = useState<any>(null)
  const [globalDiscount, setGlobalDiscount] = useState<number>(0)
  const cart = useCartStore()
  const [viewMode, setViewMode] = useState<'grid'|'list'>('grid')
  const [showRefundModal, setShowRefundModal] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [showPayModal, setShowPayModal] = useState(false)
  const [payMethod, setPayMethod] = useState<'Cash'|'Card'|'Bank'|'Credit'>('Cash')
  const [cashTendered, setCashTendered] = useState('')
  const [showCustomer, setShowCustomer] = useState(false)
  const [activeCustomer, setActiveCustomer] = useState<any>(null)

  const [settings, setSettings] = useState<any>({})

  const searchInputRef = useRef<HTMLInputElement>(null);
  const scanBufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);

  const isAnyModalActive = () => {
    return !!(
      showCheckout || showPayModal || showCustomer || showDiscountModal ||
      showVoucherModal || itemDiscountModal || variantModalProduct || addToCartModal ||
      receiptData || showHeldBills || showRefundModal
    );
  };

  const playScanBeep = (success = true) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      if (success) {
        osc.frequency.setValueAtTime(1760, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      } else {
        osc.frequency.setValueAtTime(320, ctx.currentTime);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
        osc.start();
        osc.stop(ctx.currentTime + 0.16);
      }
    } catch {}
  };

  const focusSearchInput = () => {
    setTimeout(() => {
      if (isAnyModalActive()) return;
      const el = searchInputRef.current || (document.getElementById('search-input') as HTMLInputElement | null);
      if (el) {
        el.focus();
      }
    }, 40);
  };

  const handleBarcodeScan = async (rawCode: string): Promise<boolean> => {
    const term = rawCode.replace(/[\r\n\t]/g, '').toLowerCase().trim();
    if (!term) return false;

    const clearInput = () => {
      setSearch('');
      const el = (searchInputRef.current || document.getElementById('search-input')) as HTMLInputElement | null;
      if (el) el.value = '';
    };

    // 1. Check customer barcode
    // @ts-ignore
    const custMatch = await window.db.invoke('get-customer-by-barcode', term);
    if (custMatch) {
      setActiveCustomer(custMatch);
      cart.setCustomer(custMatch.id, custMatch.name);
      clearInput();
      playScanBeep(true);
      focusSearchInput();
      return true;
    }

    // 2. Check variant barcode/item_code/sku FIRST in in-memory products
    for (const p of (products || [])) {
      if ((p as any).has_variants && Array.isArray((p as any).variants)) {
        const v = (p as any).variants.find((v: any) =>
          (v.barcode && String(v.barcode).toLowerCase().trim() === term) ||
          (v.item_code && String(v.item_code).toLowerCase().trim() === term) ||
          (v.sku && String(v.sku).toLowerCase().trim() === term)
        );
        if (v) {
          if (v.stock <= 0) {
            playScanBeep(false);
            alert(`"${p.name} (${v.size}${v.color ? ' - ' + v.color : ''})" is out of stock.`);
            focusSearchInput();
            return true;
          }
          cart.addItem(
            { id: p.id, name: p.name, price: v.price, stock: p.stock },
            { id: v.id, name: v.size + (v.color ? ' - ' + v.color : ''), stock: v.stock },
            1
          );
          clearInput();
          playScanBeep(true);
          focusSearchInput();
          return true;
        }
      }

      // 3. Check product-level barcode/item_code/sku
      if (
        (p.barcode && String(p.barcode).toLowerCase().trim() === term) ||
        ((p as any).item_code && String((p as any).item_code).toLowerCase().trim() === term) ||
        ((p as any).sku && String((p as any).sku).toLowerCase().trim() === term)
      ) {
        if ((p as any).has_variants) {
          setVariantModalProduct(p);
          clearInput();
          playScanBeep(true);
        } else {
          if (p.stock <= 0) {
            playScanBeep(false);
            alert(`"${p.name}" is out of stock.`);
            focusSearchInput();
            return true;
          }
          cart.addItem({ ...p, price: p.price }, null, 1);
          clearInput();
          playScanBeep(true);
          focusSearchInput();
        }
        return true;
      }
    }

    // 4. Exact product name match
    const exactMatches = products.filter(p => (p.name || '').toLowerCase().trim() === term);
    if (exactMatches.length === 1) {
      const p = exactMatches[0];
      if ((p as any).has_variants) {
        setVariantModalProduct(p);
        clearInput();
        playScanBeep(true);
        return true;
      } else {
        if (p.stock <= 0) {
          playScanBeep(false);
          alert(`"${p.name}" is out of stock.`);
          focusSearchInput();
          return true;
        }
        cart.addItem({ ...p, price: p.price }, null, 1);
        clearInput();
        playScanBeep(true);
        focusSearchInput();
        return true;
      }
    }

    // 5. Database direct lookup fallback (handles newly added variants/products)
    try {
      // @ts-ignore
      const dbMatch = await window.db.invoke('find-product-by-barcode', term);
      if (dbMatch) {
        if (dbMatch.type === 'variant' && dbMatch.variant) {
          const v = dbMatch.variant;
          const p = dbMatch.product;
          if (v.stock <= 0) {
            playScanBeep(false);
            alert(`"${p.name} (${v.name})" is out of stock.`);
            focusSearchInput();
            return true;
          }
          cart.addItem(
            { id: p.id, name: p.name, price: v.price, stock: p.stock },
            { id: v.id, name: v.name, stock: v.stock },
            1
          );
          clearInput();
          playScanBeep(true);
          focusSearchInput();
          return true;
        } else if (dbMatch.type === 'product' && dbMatch.product) {
          const p = dbMatch.product;
          if (p.has_variants) {
            setVariantModalProduct(p);
            clearInput();
            playScanBeep(true);
          } else {
            if (p.stock <= 0) {
              playScanBeep(false);
              alert(`"${p.name}" is out of stock.`);
              focusSearchInput();
              return true;
            }
            cart.addItem({ ...p, price: p.price }, null, 1);
            clearInput();
            playScanBeep(true);
            focusSearchInput();
          }
          return true;
        }
      }
    } catch (e) {}

    playScanBeep(false);
    return false;
  };

  useEffect(() => {
    if (!cart.items || cart.items.length === 0) return;
    
    let needsUpdate = false;
    const newDiscounts: Record<string, { promoDiscount: number, effectiveDiscount: number }> = {};

    cart.items.forEach((item: any) => {
      let bestPromoDiscount = 0;

      for (const promo of (activePromos || [])) {
        if (!promo || !Array.isArray(promo.items)) continue;
        const itemPromo = promo.items.find((i: any) => i && i.product_id === item.id);
        if (itemPromo) {
          const reqQty = Math.max(1, Number(itemPromo.required_qty) || 1);
          if (item.quantity >= reqQty) {
            const batches = Math.floor(item.quantity / reqQty);
            let calculatedDiscount = 0;
            if (promo.discount_type === 'PERCENT') {
              const qualifyingQty = reqQty === 1 ? item.quantity : (batches * reqQty);
              calculatedDiscount = qualifyingQty * (item.price * (Number(promo.discount_value) / 100));
            } else {
              // FLAT discount applied per qualifying batch:
              calculatedDiscount = batches * Number(promo.discount_value);
            }
            if (calculatedDiscount > bestPromoDiscount) {
              bestPromoDiscount = calculatedDiscount;
            }
          }
        }
      }

      // Check if user set a manual discount on this specific item:
      let targetDiscount = bestPromoDiscount;
      if (item.manualDiscount && item.manualDiscount > 0) {
        targetDiscount = item.manualDiscountType === 'PERCENT'
          ? (item.price * item.quantity) * (item.manualDiscount / 100)
          : Math.min(item.price * item.quantity, item.manualDiscount);
      }

      // Cap discount at total line subtotal:
      targetDiscount = Math.min(item.price * item.quantity, Math.max(0, targetDiscount));

      const curDiscount = Number(item.discount || 0);
      const curPromoDiscount = Number(item.promoDiscount || 0);
      if (Math.abs(curDiscount - targetDiscount) > 0.001 || Math.abs(curPromoDiscount - bestPromoDiscount) > 0.001) {
        newDiscounts[item.cartId] = { promoDiscount: bestPromoDiscount, effectiveDiscount: targetDiscount };
        needsUpdate = true;
      }
    });

    if (needsUpdate) {
      Object.keys(newDiscounts).forEach(cartId => {
        const { promoDiscount, effectiveDiscount } = newDiscounts[cartId];
        cart.applyDiscount(cartId, effectiveDiscount, promoDiscount);
      });
    }
  }, [cart.items.map((i: any) => `${i.cartId}:${i.quantity}:${i.manualDiscount || 0}:${i.manualDiscountType || ''}`).join(','), cart.items.length, activePromos]);

  useEffect(() => {
    loadProducts()
    loadCategories()
    loadSettings()
  }, [])

  
  useEffect(() => {
    if (receiptData) {
      isAgentRunning().then(setAgentOnline);
      setPrintStatus('idle');
      setPrintError('');
      setShowInvoicePreview(false);
    }
  }, [receiptData]);

  useEffect(() => {
    const handlePrintEvent = (e: any) => {
      setReceiptData(e.detail);
      setTimeout(() => executePrint(e.detail), 200);
    };
    window.addEventListener('print-receipt', handlePrintEvent);
    return () => window.removeEventListener('print-receipt', handlePrintEvent);
  }, [settings]);

  const loadSettings = async () => {
    // @ts-ignore
    const saved = await window.db.invoke('get-settings')
    if (saved) {
      setSettings(saved);
      if (saved.posLayout) setViewMode(saved.posLayout);
    }
  }

  useEffect(() => {
    if (!isAnyModalActive()) {
      focusSearchInput();
    }
  }, [showCheckout, showPayModal, showCustomer, showDiscountModal, itemDiscountModal, showVoucherModal, variantModalProduct, addToCartModal, receiptData, showHeldBills, showRefundModal]);

  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      // Ctrl+D or Cmd+D to open cash drawer
      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        openCashDrawerViaAgent(settings.printerName).catch(() => {});
        return;
      }

      const activeModal = isAnyModalActive();
      const tag = document.activeElement?.tagName.toLowerCase();
      const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'Escape') {
        setShowCheckout(false);
        setShowPayModal(false);
        setShowCustomer(false);
        setShowDiscountModal(false);
        setItemDiscountModal(null);
        setShowVoucherModal(false);
        setVariantModalProduct(null);
        setAddToCartModal(null);
        setReceiptData(null);
        setShowHeldBills(false);
        setShowRefundModal(false);
        setSearch('');
        const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
        if (searchEl) searchEl.value = '';
        focusSearchInput();
        return;
      }

      // Enter inside Receipt Modal -> Print
      if (e.key === 'Enter' && receiptData) {
        e.preventDefault();
        if (printStatus !== 'printing') {
          executePrint(receiptData);
        }
        return;
      }

      // Enter inside Add-to-Cart modal → confirm and add
      if (e.key === 'Enter' && addToCartModal && isInput) {
        e.preventDefault();
        const { product, variant } = addToCartModal;
        if (variant) {
          for (let i = 0; i < addQty; i++) {
            cart.addItem(
              { id: product.id, name: product.name, price: addPrice, stock: product.stock },
              { id: variant.id, name: variant.size + (variant.color ? ' - ' + variant.color : ''), stock: variant.stock },
              1
            );
          }
        } else {
          for (let i = 0; i < addQty; i++) {
            cart.addItem({ ...product, price: addPrice }, null, 1);
          }
        }
        setAddToCartModal(null);
        focusSearchInput();
        return;
      }

      if (e.key === 'F2') { e.preventDefault(); if (cart.items.length > 0) setShowCheckout(true); return; }
      if (e.key === 'F3') { e.preventDefault(); handleHoldBill(); return; }
      if (e.key === 'F4') { e.preventDefault(); loadHeldBills(); return; }
      if (e.key === 'F5') { e.preventDefault(); setShowCustomer(true); return; }
      if (e.key === 'F7') { e.preventDefault(); setShowRefundModal(true); return; }
      if (e.key === 'F9') { e.preventDefault(); cart.clearCart(); focusSearchInput(); return; }

      // Seamless scanner and keyboard handling when no modal is open:
      if (!activeModal) {
        // Pressing '/' focuses search bar
        if (e.key === '/' && !isInput) {
          e.preventDefault();
          focusSearchInput();
          return;
        }

        const now = Date.now();
        const gap = now - lastKeyTimeRef.current;
        lastKeyTimeRef.current = now;

        // Scanners fire keys with < 100ms intervals. If gap is longer, restart buffer.
        if (gap > 120) {
          scanBufferRef.current = '';
        }

        // Enter key: barcode scanner completed or cashier hit enter
        if (e.key === 'Enter') {
          const domInput = document.getElementById('search-input') as HTMLInputElement | null;
          const domVal = domInput?.value || '';
          const bufVal = scanBufferRef.current;
          
          // Test candidate barcodes (buffer takes precedence if it has content, fallback to DOM value)
          const candidate = (bufVal.length >= 2 ? bufVal : '') || domVal || search;
          const cleanCode = candidate.replace(/[\r\n\t]/g, '').trim();

          if (cleanCode) {
            e.preventDefault();
            e.stopPropagation();
            const matched = await handleBarcodeScan(cleanCode);
            scanBufferRef.current = '';
            if (matched) {
              setSearch('');
              if (domInput) domInput.value = '';
            }
            focusSearchInput();
            return;
          }
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          scanBufferRef.current += e.key;

          // If focus is NOT on search input, instantly direct focus to search input
          const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
          if (searchEl && document.activeElement !== searchEl) {
            searchEl.focus();
            setTimeout(() => {
              if (searchEl) {
                setSearch(searchEl.value);
              }
            }, 0);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    cart,
    addToCartModal,
    addQty,
    addPrice,
    receiptData,
    showPayModal,
    showCheckout,
    showCustomer,
    showDiscountModal,
    itemDiscountModal,
    showVoucherModal,
    showHeldBills,
    showRefundModal,
    variantModalProduct,
    search,
    products,
    settings
  ]);

  const handleHoldBill = async () => {
    if (cart.items.length === 0) return;
    // @ts-ignore
    await window.db.invoke('hold-bill', { items: cart.items, customerId: cart.customerId, customerName: cart.customerName })
    cart.clearCart()
  }

  const loadHeldBills = async () => {
    // @ts-ignore
    const bills = await window.db.invoke('get-held-bills')
    setHeldBills(bills || [])
    setShowHeldBills(true)
  }

  const retrieveBill = async (bill: any) => {
    cart.clearCart()
    const items = JSON.parse(bill.cart_data)
    items.forEach((item: any) => {
       cart.addItem({ id: item.id, name: item.name, price: item.price, stock: item.stock }, { id: item.variantId, name: item.variantName }, item.quantity)
    })
    if (bill.customerId) cart.setCustomer(bill.customerId, bill.customerName)
    // @ts-ignore
    await window.db.invoke('delete-held-bill', bill.id)
    setShowHeldBills(false)
  }

  const applyGlobalDiscount = () => {
    if (globalDiscount > 0) {
      const discountPerItem = globalDiscount / cart.items.length;
      cart.items.forEach(i => cart.applyDiscount(i.cartId, discountPerItem))
    }
    setShowDiscountModal(false)
  }

  const handleValidateVoucherInModal = async () => {
    const code = voucherCode.trim();
    if (!code) return;
    if (cart.items.length === 0) {
      setVoucherModalError('Please add items to cart before applying a voucher');
      return;
    }
    setIsVoucherValidating(true);
    setVoucherModalError('');
    setVoucherModalResult(null);

    try {
      // @ts-ignore
      const res = await window.db.invoke('validate-voucher', { 
        code, 
        cartItems: cart.items.map((i: any) => ({ ...i, qty: i.quantity })) 
      });
      setIsVoucherValidating(false);

      if (!res.valid) {
        setVoucherModalError(res.message || 'Invalid voucher');
      } else {
        setVoucherModalResult(res);
      }
    } catch (e: any) {
      setIsVoucherValidating(false);
      setVoucherModalError(e.message || 'Failed to validate voucher');
    }
  }

  const handleConfirmApplyVoucher = (isOverride = false) => {
    if (!voucherModalResult) return;
    setAppliedVoucher({
      ...voucherModalResult,
      isOverride
    });
    setShowVoucherModal(false);
    setVoucherCode('');
    setVoucherModalResult(null);
    setVoucherModalError('');
  }

  const handleRemoveAppliedVoucher = () => {
    setAppliedVoucher(null);
  }

  const loadProducts = async () => {
    try {
      // @ts-ignore
      const prod = await window.db.invoke('get-products-advanced')
      setProducts(Array.isArray(prod) ? prod : [])
    } catch (e) {
      console.error('Failed to load products:', e);
      setProducts([])
    }

    try {
      // @ts-ignore
      const promos = await window.db.invoke('get-promotions-advanced') || []
      const now = new Date()
      const active = (Array.isArray(promos) ? promos : []).filter((p: any) => {
        if (!p || p.status !== 'ACTIVE') return false;
        const start = new Date(p.start_date)
        const end = new Date(p.end_date)
        end.setHours(23, 59, 59, 999)
        return now >= start && now <= end
      })
      setActivePromos(active)
    } catch (e) {
      console.error('Failed to load promotions:', e);
      setActivePromos([])
    }
  }

  const loadCategories = async () => {
    try {
      // @ts-ignore
      const data = await window.db.getCategories()
      setCategories(Array.isArray(data) ? data : [])
    } catch (e) {
      console.error('Failed to load categories:', e);
      setCategories([])
    }
  }

  
  const executePrint = async (data: any) => {
    if (!data) return;
    setPrintStatus('printing');
    setPrintError('');

    const payload = {
      invoiceNo: String(data.invoiceNo),
      storeName: settings.storeName || 'LuniBee Retail',
      storeAddress: settings.tagline || '',
      storePhone: settings.phone || '',
      customerName: data.customer?.name || (typeof data.customer === 'string' ? data.customer : 'Walk-in'),
      customerPhone: data.customer?.phone || '',
      cashier: currentUser?.username || 'Cashier',
      paymentMethod: data.method || 'Cash',
      reference: '',
      createdAt: data.date || new Date().toLocaleString(),
      subtotal: Number(data.subtotal || 0),
      discount: Number(data.discount || 0),
      tax: 0,
      total: Number(data.total || 0),
      paid: data.method === 'Cash' ? Number(data.total || 0) + Number(data.change || 0) : Number(data.total || 0),
      cashGiven: data.method === 'Cash' ? Number(data.total || 0) + Number(data.change || 0) : 0,
      change: Number(data.change || 0),
      balance: 0,
      headerText: '',
      footerText: settings.footerMsg || 'Thank you for shopping with us!',
      logoUrl: settings.invoiceLogo || '',
      barcodeData: String(data.invoiceNo),
      saleType: data.saleType || 'sale',
      items: (data.items || []).map((i: any) => ({
        name: (i.product_name || i.name || 'Item') + (i.size ? ' (' + i.size + ')' : ''),
        qty: Number(i.quantity || 1),
        price: Number(i.price || 0),
        discount: Number(i.discount || 0),
        lineTotal: Number(i.total || (i.price * i.quantity) || 0)
      }))
    };

    // 1. Try C# Print Agent (localhost:7777)
    try {
      const isUp = await isAgentRunning();
      setAgentOnline(isUp);
      if (isUp) {
        const res = await printReceiptViaAgent(payload);
        if (res.ok) {
          setPrintStatus('success');
          return;
        } else {
          console.warn('Print agent returned:', res.error);
          setPrintError(res.error || 'Print agent error');
        }
      }
    } catch (e: any) {
      console.warn('Print agent connection failed:', e);
      setPrintError(e.message || 'Print agent connection failed');
    }

    // 2. Fallback to Electron IPC printing or window.print
    try {
      const html = document.getElementById('hidden-receipt-container')?.innerHTML || '';
      const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(el => el.outerHTML).join('\n');
      // @ts-ignore
      if (settings.printerName && window.ipcRenderer && html) {
        await window.ipcRenderer.invoke('print-invoice', { printerName: settings.printerName, html, styles });
      } else {
        window.print();
      }
      setPrintStatus('success');
    } catch (e: any) {
      setPrintStatus('error');
      setPrintError(e.message || 'System print failed');
    }
  };

  const handleCheckout = async (checkoutData: any) => {
    if (cart.items.length === 0) return alert('Cart is empty')
    let method = typeof checkoutData === 'string' ? checkoutData : checkoutData.method;
    let split = typeof checkoutData === 'object' ? checkoutData.split : null;
    let change = typeof checkoutData === 'object' ? checkoutData.change : 0;
    
    // @ts-ignore
    const session = await window.db.getActiveSession()
    if (!session) return alert('Please open a session from Day Sale tab first!')
    if (method === 'Credit' && !activeCustomer) {
      alert('You must select a customer for a Credit sale!');
      setShowCustomer(true);
      return;
    }
    
    const total = cart.getTotal()
    const allNeg = cart.items.every(i => i.quantity < 0)
    const someNeg = cart.items.some(i => i.quantity < 0)
    const saleType = allNeg ? 'refund' : (someNeg ? 'exchange' : 'sale')
    try {
      // @ts-ignore
      const invoiceId = await window.db.checkout({ total, discount: cart.getDiscountTotal(), method, items: cart.items, sessionId: session.id, customerId: activeCustomer?.id || null, saleType, parentInvoiceId: cart.parentInvoiceId, claimedPoints: activeCustomer?.claimed_points_this_tx || 0 })
      const finalReceipt = {
        saleType,
        storeName: settings.storeName || "LuniBee Retail",
        invoiceNo: String(invoiceId).padStart(4, '0'),
        date: new Date().toLocaleString(),
        items: [...cart.items],
        total,
        subtotal: cart.getSubtotal(),
        discount: cart.getDiscountTotal(),
        method,
        split,
        change,
        customer: activeCustomer
      };

      // Auto open drawer if Cash sale and enabled
      if (settings.autoOpenDrawer !== false && (method === 'Cash' || (split && split.cash > 0))) {
        openCashDrawerViaAgent(settings.printerName).catch(() => {});
      }

      // Claim voucher if used in split or checkoutData
      const voucherIdToClaim = checkoutData?.voucherId || appliedVoucher?.voucherId;
      const voucherAmountToClaim = checkoutData?.voucherAmount || (split?.voucher) || appliedVoucher?.applicableValue || appliedVoucher?.remainingValue;
      const isVoucherOverride = checkoutData?.isVoucherOverride || appliedVoucher?.isOverride || false;

      if (voucherIdToClaim && (voucherAmountToClaim > 0 || isVoucherOverride)) {
        try {
          // @ts-ignore
          await window.db.invoke('claim-voucher', { 
            voucherId: voucherIdToClaim, 
            amount: voucherAmountToClaim,
            forceFullClaim: isVoucherOverride
          });
        } catch (voucherErr) {
          console.error('Failed to claim voucher:', voucherErr);
        }
      }
      
      cart.clearCart()
      setAppliedVoucher(null)
      setShowCheckout(false)
      setActiveCustomer(null)
      setReceiptData(finalReceipt)
      loadProducts()
    } catch (e: any) { alert(e.message) }
  }

  const filteredProducts = products.filter(p => {
    const s = search.toLowerCase().trim();
    if (!s) return activeCategory === 'All' || (p as any).category_name === activeCategory;
    
    const matchesName = (p.name || '').toLowerCase().includes(s);
    const matchesBarcode = p.barcode?.toLowerCase() === s;
    const matchesItemCode = (p as any).item_code?.toLowerCase() === s;
    const matchesVariant = (p as any).variants?.some((v: any) => v.barcode?.toLowerCase() === s);
    
    return (matchesName || matchesBarcode || matchesItemCode || matchesVariant) && (activeCategory === 'All' || (p as any).category_name === activeCategory);
  })

  return (
    <div 
      className="flex h-full bg-[#F9FAFD] font-sans"
      onClick={(e) => {
        const target = e.target as HTMLElement;
        const tag = target.tagName.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !target.closest('.modal-container') && !isAnyModalActive()) {
          focusSearchInput();
        }
      }}
    >
      
      {/* Left: Actions Panel */}
      <div className="hidden lg:flex w-[200px] shrink-0 flex-col overflow-y-auto border-r border-[#E5E7EB] bg-[#FFFFFF] p-2.5 z-10">
        <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wide text-[#9CA3AF]">Actions</p>
        <div className="grid grid-cols-2 gap-2">
          <ActionButton icon={<CreditCard size={18} />} label="Checkout" sub="F2" color="#ED4C7B" onClick={() => { if(cart.items.length===0) return alert('Cart is empty'); setShowCheckout(true); }} />
          <ActionButton icon={<Pause size={18} />} label="Hold" sub="F3" color="#F9AC37" onClick={handleHoldBill} />
          <ActionButton icon={<Play size={18} />} label="Retrieve" sub="F4" color="#3CBCCF" onClick={loadHeldBills} />
          <ActionButton icon={<User size={18} />} label="Customer" sub="F5" color="#27346A" onClick={() => setShowCustomer(true)} />
          <ActionButton icon={<ArrowLeftRight size={18} />} label="Refund" sub="F7" color="#ED4C7B" onClick={() => setShowRefundModal(true)} />
          <ActionButton icon={<Trash2 size={18} />} label="Clear" sub="F9" color="#ED4C7B" onClick={() => cart.clearCart()} />
          <div className="my-1 border-t border-[#E5E7EB]"></div>
          <ActionButton icon={<DoorOpen size={18} />} label="Drawer" sub="Ctrl+D" color="#3CBCCF" onClick={() => {
            openCashDrawerViaAgent(settings.printerName).then(res => {
              if (!res.ok) alert('Drawer kick error: ' + (res.error || 'Agent unreachable'));
            });
          }} />
          <ActionButton icon={<Search size={18} />} label="Search" sub="/" color="#F9AC37" onClick={() => focusSearchInput()} />
          <ActionButton icon={<Percent size={18} />} label="Discount" sub="" color="#27346A" onClick={() => setShowDiscountModal(true)} />
          <ActionButton 
            icon={<Ticket size={18} />} 
            label="Voucher" 
            sub={appliedVoucher ? appliedVoucher.code : ""} 
            color="#F9AC37" 
            active={!!appliedVoucher}
            onClick={() => {
              setVoucherModalError('');
              setVoucherModalResult(null);
              setVoucherCode(appliedVoucher?.code || '');
              setShowVoucherModal(true);
            }} 
          />
          <ActionButton icon={<BarChart2 size={18} />} label="Stock" sub="" color="#3CBCCF" onClick={() => focusSearchInput()} />
        </div>
      </div>

      {/* Middle: Grid */}
      <div className="flex-1 flex flex-col min-w-0 p-4">
        <div className="mb-4 relative shrink-0">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]" size={18} />
          <input 
            ref={searchInputRef}
            id="search-input" 
            type="text" 
            autoComplete="off"
            placeholder="Search products or scan barcode (Ready anytime)..." 
            className="w-full pl-11 pr-32 py-3 rounded-xl bg-white border border-[#E5E7EB] focus:outline-none focus:border-[#ED4C7B] focus:ring-1 focus:ring-[#ED4C7B] text-sm font-medium shadow-sm transition-all" 
            value={search} 
            onChange={e => setSearch(e.target.value)} 
            onBlur={() => {
              setTimeout(() => {
                if (!isAnyModalActive()) {
                  const active = document.activeElement;
                  const tag = active?.tagName.toLowerCase();
                  if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
                    focusSearchInput();
                  }
                }
              }, 80);
            }}
            onKeyDown={async (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const val = (e.currentTarget.value || search || '').replace(/[\r\n\t]/g, '').trim();
                if (val) {
                  await handleBarcodeScan(val);
                  scanBufferRef.current = '';
                  setSearch('');
                  e.currentTarget.value = '';
                }
              }
            }}
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold select-none pointer-events-none">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Scanner Ready</span>
          </div>
        </div>

        {/* Categories */}
        <div className="flex gap-2 overflow-x-auto pb-2 shrink-0 hide-scrollbar mt-4">
          {(categories || []).map(c => (
            <button key={c.id} onClick={() => setActiveCategory(c.name)} className={`whitespace-nowrap px-4 py-2 rounded-full font-bold text-xs transition-colors ${activeCategory === c.name ? 'bg-brand-primary text-white shadow-md shadow-brand-primary/20' : 'bg-gray-100 text-brand-dark hover:bg-gray-200'}`}>{c.name}</button>
          ))}
        </div>

        {/* Products Grid */}
        <div className="flex-1 overflow-y-auto mt-4 pr-2 pb-4 relative">
          <div className={`${viewMode === 'grid' ? 'grid grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4' : 'flex flex-col space-y-2'}`}>
            {(products || []).filter(p => {
              if (!p) return false;
              const s = (search || '').toLowerCase().trim();
              if (!s) return activeCategory === 'All' || (p as any).category_name === activeCategory;
              
              const matchesName = (p.name || '').toLowerCase().includes(s);
              const matchesBarcode = p.barcode ? String(p.barcode).toLowerCase() === s : false;
              const matchesItemCode = (p as any).item_code ? String((p as any).item_code).toLowerCase() === s : false;
              const matchesVariant = Array.isArray((p as any).variants) && (p as any).variants.some((v: any) => v.barcode && String(v.barcode).toLowerCase() === s);
              
              return (activeCategory === 'All' || (p as any).category_name === activeCategory) && (matchesName || matchesBarcode || matchesItemCode || matchesVariant);
            }).map((product: any) => {
              const stock = product.has_variants && Array.isArray(product.variants)
                ? product.variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0)
                : (Number(product.stock) || 0);
              const promo = (activePromos || []).find(p => Array.isArray(p.items) && p.items.some((i: any) => i.product_id === product.id));
              const promoItem = promo && Array.isArray(promo.items) ? promo.items.find((i: any) => i.product_id === product.id) : null;
              
              return (
                <button
                  key={product.id}
                  onClick={() => {
                    if (product.has_variants) {
                      setVariantModalProduct(product);
                    } else {
                      if (stock <= 0) { alert('Out of stock'); return; }
                      cart.addItem({ ...product, price: product.price }, null, 1);
                    }
                  }}
                  className={`${viewMode === 'grid' ? 'flex flex-col text-left' : 'flex items-center'} bg-white rounded-2xl border border-gray-100 hover:border-brand-primary hover:shadow-lg hover:shadow-brand-primary/10 transition-all overflow-hidden group relative`}
                >
                  {promoItem && (
                    <div className="absolute top-2 left-2 bg-brand-primary text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm z-10">
                      PROMO BUY {promoItem.required_qty || 1}
                    </div>
                  )}
                  <div className={`${viewMode === 'grid' ? 'h-32 w-full relative bg-gray-50' : 'h-16 w-16 shrink-0 bg-gray-50'}`}>
                    {product.image_data ? (
                      <img src={product.image_data} alt={product.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center opacity-20 group-hover:opacity-40 transition-opacity">
                        <Package size={viewMode === 'grid' ? 32 : 20} />
                      </div>
                    )}
                    {(product.has_variants || false) && <div className="absolute top-2 right-2 bg-white/90 backdrop-blur text-brand-dark text-[9px] font-black px-1.5 py-0.5 rounded shadow-sm">OPTIONS</div>}
                  </div>
                  <div className={`${viewMode === 'grid' ? 'p-3 w-full' : 'p-3 flex-1 flex items-center justify-between'}`}>
                    <div className={`${viewMode === 'list' && 'flex-1'}`}>
                      <h3 className={`font-black text-brand-dark leading-tight ${viewMode === 'grid' ? 'text-xs mb-1 line-clamp-2 h-8' : 'text-sm'}`}>{product.name}</h3>
                      {viewMode === 'grid' && <p className="text-[9px] font-bold text-gray-400 uppercase">{product.category_name}</p>}
                    </div>
                    <div className={`flex ${viewMode === 'grid' ? 'mt-1 items-end justify-between' : 'flex-row items-center gap-6'}`}>
                      {viewMode === 'list' && <span className={`font-medium ${stock > 0 ? 'text-gray-400' : 'text-red-400'} text-xs w-16 text-right`}>{stock} in stock</span>}
                      <span className={`font-black text-[#ED4C7B] ${viewMode === 'grid' ? 'text-[10px]' : 'text-sm w-20 text-right'}`}>Rs.{product.price}</span>
                      {viewMode === 'grid' && <span className={`font-medium text-gray-400 text-[8px]`}>QTY:{stock}</span>}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Right: Cart */}
      <div className="w-[300px] bg-white border-l border-gray-100 flex flex-col relative z-20 shadow-sm shrink-0">
        <div className="px-4 py-3 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-primary/10"><Wallet size={14} className="text-brand-primary" /></div>
            <h2 className="text-sm font-bold text-brand-dark">Current Sale</h2>
          </div>
          {cart.items.length > 0 && <button onClick={() => cart.clearCart()} className="text-xs font-bold text-gray-400 hover:text-red-500">Clear</button>}
        </div>
        
        {activeCustomer && (
          <div className="px-4 py-2 bg-brand-primary/5 border-b border-brand-primary/10 flex justify-between items-center">
            <div>
              <p className="text-xs font-bold text-brand-dark">{activeCustomer.name}</p>
              <p className="text-[10px] text-brand-primary font-medium">{activeCustomer.points} Points Available</p>
            </div>
            {activeCustomer.points > 0 && !activeCustomer.claimed_points_this_tx && (
              <div className="flex items-center space-x-1">
                <input id="loyalty-input" type="number" max={activeCustomer.points} placeholder="Pts" className="w-12 px-1 py-1 text-[10px] font-bold border border-brand-primary/30 rounded outline-none" />
                <button onClick={() => {
                  const ptsNum = Number((document.getElementById('loyalty-input') as HTMLInputElement).value);
                  if (ptsNum > 0 && ptsNum <= activeCustomer.points) {
                    const val = Number(settings.loyalty_point_value || 1);
                    const discountVal = ptsNum * val;
                    // Apply points discount across items evenly
                    const discountPerItem = discountVal / cart.items.length;
                    cart.items.forEach((i: any) => cart.applyDiscount(i.cartId, discountPerItem));
                    
                    setActiveCustomer({...activeCustomer, points: activeCustomer.points - ptsNum, claimed_points_this_tx: ptsNum});
                    alert(`Applied Rs. ${discountVal} discount using ${ptsNum} points.`);
                    document.getElementById('search-input')?.focus();
                  } else {
                    alert('Invalid points amount');
                  }
                }} className="text-[10px] font-bold bg-brand-primary text-white px-2 py-1 rounded hover:bg-brand-secondary transition-colors">Claim</button>
              </div>
            )}
            {activeCustomer.claimed_points_this_tx > 0 && (
               <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded">Claimed {activeCustomer.claimed_points_this_tx} Pts</span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-2 bg-gray-50/30">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center opacity-50">
              <ShoppingBag size={48} className="mb-4 text-gray-400" />
              <p className="text-sm font-bold text-brand-dark">Cart is empty</p>
              <p className="mt-1 text-[10px] text-gray-400">Scan items or select from grid</p>
            </div>
          ) : (
            cart.items.map((item) => (
              <div key={item.cartId} className="bg-white p-2.5 rounded-2xl border border-gray-100 shadow-sm flex flex-col group relative">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex-1 pr-2">
                    <div className="flex items-center space-x-1 overflow-hidden">
                      <h3 className="text-[11px] font-black text-brand-dark leading-tight truncate">{item.name}</h3>
                      {item.manualDiscount ? (
                        <span className="text-[8px] font-bold text-white bg-indigo-600 px-1.5 py-0.5 rounded-sm shrink-0">
                          {item.manualDiscountType === 'PERCENT' ? `${item.manualDiscount}% OFF` : `Rs.${item.manualDiscount} OFF`}
                        </span>
                      ) : (item.discount > 0 ? (
                        <span className="text-[8px] font-bold text-white bg-brand-primary px-1.5 py-0.5 rounded-sm shrink-0">
                          PROMO
                        </span>
                      ) : null)}
                    </div>
                    {item.variantName && <p className="text-[9px] font-bold text-brand-secondary mt-0.5">{item.variantName}</p>}
                    <div className="flex items-center mt-1 space-x-2">
                      {item.discount > 0 ? (
                        <>
                          <span className="text-[9px] font-bold text-gray-400 line-through">Rs. {(item.price * item.quantity).toFixed(2)}</span>
                          <span className="text-[11px] font-black text-brand-primary">Rs. {((item.price * item.quantity) - (item.discount || 0)).toFixed(2)}</span>
                        </>
                      ) : (
                        <span className="text-[11px] font-black text-brand-primary">Rs. {(item.price * item.quantity).toFixed(2)}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-auto pt-1 border-t border-gray-50">
                  <div className="flex items-center bg-gray-50 rounded-lg border border-gray-200">
                    <button onClick={() => cart.updateQuantity(item.cartId, item.quantity - 1)} className="p-1 hover:bg-brand-primary hover:text-white rounded-l-lg transition-colors text-gray-500"><Minus size={12} /></button>
                    <input 
                      type="number" 
                      value={item.quantity} 
                      onChange={(e) => cart.updateQuantity(item.cartId, Number(e.target.value))}
                      className="w-8 text-center text-xs font-bold text-brand-dark bg-transparent outline-none focus:bg-white hide-spin-button p-0"
                    />
                    <button onClick={() => cart.updateQuantity(item.cartId, item.quantity + 1)} className="p-1 hover:bg-brand-primary hover:text-white rounded-r-lg transition-colors text-gray-500"><Plus size={12} /></button>
                  </div>
                  
                  {/* Item Discount button */}
                  <button 
                    onClick={() => {
                      setItemDiscountModal(item);
                      setItemDiscType(item.manualDiscountType || 'PERCENT');
                      setItemDiscVal(item.manualDiscount || '');
                    }}
                    title="Add or edit item discount"
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors ${
                      item.manualDiscount 
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100' 
                        : 'bg-gray-50 text-gray-600 hover:bg-brand-primary/10 hover:text-brand-primary border border-gray-200'
                    }`}
                  >
                    <Percent size={11} />
                    <span>{item.manualDiscount ? 'Edit Disc' : 'Discount'}</span>
                  </button>

                  <button onClick={() => cart.removeItem(item.cartId)} className="text-gray-400 hover:text-red-500 p-1 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={14} /></button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-3 bg-white border-t border-gray-100 shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
          <div className="space-y-1 mb-3 text-[11px] font-medium">
            <div className="flex justify-between text-gray-500"><span>Subtotal</span><span className="text-brand-dark">Rs. {cart.getSubtotal().toLocaleString()}</span></div>
            {cart.getDiscountTotal() > 0 && <div className="flex justify-between text-red-500"><span>Discount</span><span>- Rs. {cart.getDiscountTotal().toLocaleString()}</span></div>}
            {appliedVoucher && (
              <div className="flex justify-between items-center bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
                <div className="flex items-center gap-1.5 overflow-hidden">
                  <span className="font-bold text-emerald-800 text-[10px] truncate">VOUCHER: {appliedVoucher.code}</span>
                  {appliedVoucher.isOverride && <span className="text-[8px] bg-amber-100 text-amber-800 font-bold px-1 rounded">Override</span>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-emerald-700 font-bold text-[11px]">- Rs. {Math.min(cart.getTotal(), appliedVoucher.remainingValue).toLocaleString()}</span>
                  <button 
                    onClick={handleRemoveAppliedVoucher}
                    title="Remove voucher"
                    className="text-gray-400 hover:text-red-500 font-bold ml-1 text-xs"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-between font-black text-sm text-brand-dark mt-1 pt-1 border-t border-gray-100">
              <span>{appliedVoucher ? 'Net Due' : 'Total'}</span>
              <span className="text-brand-primary">
                Rs. {appliedVoucher ? Math.max(0, cart.getTotal() - appliedVoucher.remainingValue).toLocaleString() : cart.getTotal().toLocaleString()}
              </span>
            </div>
          </div>
          
          <button onClick={() => { if(cart.items.length===0) return alert('Cart is empty'); setShowCheckout(true); }} className="w-full bg-brand-primary text-white py-4 rounded-xl font-bold text-lg hover:bg-brand-secondary transition-colors shadow-lg shadow-brand-primary/30 flex justify-center items-center">Checkout</button>
        </div>

      </div>
      
      {/* ── Add to Cart Modal ── */}
      {addToCartModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setAddToCartModal(null)}>
          <form
            className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAddToCartModal(null); } }}
            onSubmit={e => {
              e.preventDefault();
              const { product, variant } = addToCartModal;
              if (variant) {
                for (let i = 0; i < addQty; i++) {
                  cart.addItem(
                    { id: product.id, name: product.name, price: addPrice, stock: product.stock },
                    { id: variant.id, name: variant.size + (variant.color ? ' - ' + variant.color : ''), stock: variant.stock },
                    1
                  );
                }
              } else {
                for (let i = 0; i < addQty; i++) {
                  cart.addItem({ ...product, price: addPrice }, null, 1);
                }
              }
              setAddToCartModal(null);
            }}
          >
            <div className="px-6 pt-6 pb-4 border-b border-gray-100 flex justify-between items-start bg-gray-50">
              <div>
                <h3 className="font-black text-xl text-brand-dark">{addToCartModal.product.name}</h3>
                {addToCartModal.variant && <p className="text-sm font-bold text-brand-secondary mt-0.5">{addToCartModal.variant.size} {addToCartModal.variant.color}</p>}
              </div>
              <div className="text-right">
                <p className="text-lg font-black text-brand-primary">Rs. {addPrice}</p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wide block mb-1">Quantity</label>
                <div className="flex items-center bg-gray-50 rounded-xl border border-gray-200 p-1">
                  <button type="button" onClick={() => setAddQty(Math.max(1, addQty - 1))} className="p-3 hover:bg-brand-primary hover:text-white rounded-lg transition-colors text-gray-500"><Minus size={16} /></button>
                  <input type="number" min="1" autoFocus value={addQty} onChange={e => setAddQty(Number(e.target.value))} className="flex-1 text-center text-xl font-black text-brand-dark bg-transparent outline-none focus:bg-white hide-spin-button" />
                  <button type="button" onClick={() => setAddQty(addQty + 1)} className="p-3 hover:bg-brand-primary hover:text-white rounded-lg transition-colors text-gray-500"><Plus size={16} /></button>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wide block mb-1">Custom Price (Optional)</label>
                <input type="number" step="0.01" value={addPrice} onChange={e => setAddPrice(Number(e.target.value))} className="w-full text-center text-lg font-bold text-brand-dark border-2 border-gray-200 rounded-xl py-3 outline-none focus:border-brand-primary transition-colors" />
              </div>
              <button type="submit" className="w-full py-4 rounded-xl font-black bg-brand-primary text-white hover:bg-brand-secondary transition-colors mt-2">Add to Cart (Enter)</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Held Bills Modal ── */}
      {showHeldBills && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowHeldBills(false)}>
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[80vh]" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-bold text-xl text-brand-dark">Held Transactions</h3>
              <button onClick={() => setShowHeldBills(false)} className="text-gray-400 hover:text-red-500"><X size={20}/></button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {heldBills.length === 0 ? (
                <p className="text-center text-gray-500 py-10 font-medium">No held bills found.</p>
              ) : (
                heldBills.map((bill: any) => (
                  <div key={bill.id} className="p-4 border-b border-gray-50 hover:bg-gray-50/50 flex justify-between items-center">
                    <div>
                      <p className="font-bold text-brand-dark">Hold #{bill.id}</p>
                      <p className="text-xs text-gray-500 mt-1">{new Date(bill.created_at).toLocaleString()}</p>
                      {bill.customer_name && <p className="text-xs font-bold text-brand-primary mt-1">{bill.customer_name}</p>}
                    </div>
                    <button onClick={() => retrieveBill(bill)} className="bg-brand-secondary/10 text-brand-secondary px-4 py-2 rounded-lg font-bold text-xs hover:bg-brand-secondary hover:text-white transition-colors">
                      Retrieve
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Post-Checkout Print Confirmation Modal ── */}
      {receiptData && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm print:hidden">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col w-full max-w-md max-h-[92vh] overflow-y-auto border border-gray-100">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center space-x-2">
                <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <CheckCircle size={20} />
                </div>
                <div>
                  <h3 className="font-black text-brand-dark text-lg leading-tight">
                    {receiptData.saleType === 'refund' ? 'Refund Processed ✓' : receiptData.saleType === 'exchange' ? 'Exchange Processed ✓' : 'Sale Completed! ✓'}
                  </h3>
                  <p className="text-xs text-gray-400 font-mono">Invoice #{receiptData.invoiceNo}</p>
                </div>
              </div>
              <button onClick={() => setReceiptData(null)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100">
                <X size={20}/>
              </button>
            </div>

            {/* Summary card */}
            <div className="bg-gray-50 border border-gray-100 rounded-2xl p-4 text-xs space-y-2 mb-4">
              <div className="flex justify-between items-center">
                <span className="text-gray-500 font-medium">Total Amount</span>
                <span className="text-base font-black text-brand-dark">Rs. {Number(receiptData.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 font-medium">Payment Method</span>
                <span className="font-bold text-gray-700">{receiptData.method}</span>
              </div>
              {receiptData.method === 'Cash' && receiptData.change > 0 && (
                <div className="flex justify-between items-center text-emerald-600 font-bold">
                  <span>Change to Return</span>
                  <span>Rs. {Number(receiptData.change || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              {receiptData.customer && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-medium">Customer</span>
                  <span className="font-bold text-gray-700">{receiptData.customer.name}</span>
                </div>
              )}
              <div className="flex justify-between items-center border-t border-gray-200/60 pt-2 mt-2">
                <span className="text-gray-500 font-medium">Print System</span>
                <span className={`font-semibold flex items-center gap-1 ${agentOnline ? 'text-emerald-600' : 'text-blue-600'}`}>
                  {agentOnline ? <><CheckCircle size={12}/> ESC/POS Agent (Port 7777)</> : 'System / Browser Print'}
                </span>
              </div>
            </div>

            {/* Print Status Feedback */}
            {printStatus === 'printing' && (
              <div className="flex items-center justify-center space-x-2 text-blue-600 bg-blue-50 py-2.5 px-3 rounded-xl font-medium text-xs mb-3 animate-pulse">
                <Printer size={15} />
                <span>Printing receipt via ESC/POS agent...</span>
              </div>
            )}
            {printStatus === 'success' && (
              <div className="flex items-center justify-center space-x-2 text-emerald-600 bg-emerald-50 py-2.5 px-3 rounded-xl font-medium text-xs mb-3">
                <CheckCircle size={15} />
                <span>Receipt printed successfully! ✓</span>
              </div>
            )}
            {printStatus === 'error' && (
              <div className="flex items-center justify-center space-x-2 text-rose-600 bg-rose-50 py-2.5 px-3 rounded-xl font-medium text-xs mb-3">
                <AlertCircle size={15} />
                <span>{printError || 'Print failed'}</span>
              </div>
            )}

            <p className="text-center font-bold text-gray-700 text-sm mb-4">
              Would you like to print the receipt?
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => executePrint(receiptData)}
                disabled={printStatus === 'printing'}
                className="flex-1 py-3 px-4 rounded-xl font-bold bg-[#ED4C7B] text-white shadow-lg shadow-[#ED4C7B]/20 hover:bg-[#d63d69] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 text-sm"
              >
                <Printer size={16} />
                {printStatus === 'printing' ? 'Printing...' : printStatus === 'success' ? 'Reprint (Enter)' : 'Print Receipt (Enter)'}
              </button>
              <button
                onClick={() => setReceiptData(null)}
                className="py-3 px-5 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 active:scale-[0.98] transition-all text-sm"
              >
                Skip (Esc)
              </button>
            </div>

            {/* Preview Toggle */}
            <button
              onClick={() => setShowInvoicePreview(!showInvoicePreview)}
              className="mt-4 text-xs font-semibold text-gray-400 hover:text-gray-600 flex items-center justify-center gap-1.5 transition-colors"
            >
              {showInvoicePreview ? <><EyeOff size={14}/> Hide Preview</> : <><Eye size={14}/> View Invoice Preview</>}
            </button>

            {showInvoicePreview && (
              <div className="mt-4 border border-gray-100 rounded-2xl p-3 bg-gray-50 flex justify-center max-h-64 overflow-y-auto">
                <div className="w-80 shadow-md bg-white">
                  <Invoice sale={receiptData} items={receiptData.items} settings={settings} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {receiptData && createPortal(
        <div className="print-only" id="hidden-receipt-container">
          <Invoice 
            sale={{ 
              id: receiptData.invoiceNo, 
 
              invoice_no: receiptData.invoiceNo, 
              created_at: new Date(), 
              total: receiptData.total, 
              subtotal: receiptData.subtotal, 
              discount: receiptData.subtotal - receiptData.total,
              split: receiptData.split 
            }} 
            items={receiptData.items} 
            paymentMethod={receiptData.method} 
            amountPaid={receiptData.method === 'Cash' ? receiptData.total + receiptData.change : receiptData.total} 
            settings={settings}
          />
        </div>,
        document.body
      )}

      {/* ── Variant Selection Modal ── */}
      {variantModalProduct && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setVariantModalProduct(null)}>
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="px-6 pt-6 pb-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="font-black text-xl text-brand-dark">{variantModalProduct.name}</h3>
                <p className="text-xs text-gray-400 mt-0.5">Select a variant</p>
              </div>
              <button onClick={() => setVariantModalProduct(null)} className="text-gray-400 hover:text-red-500"><X size={20}/></button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto">
              {(Array.isArray((variantModalProduct as any).variants) ? (variantModalProduct as any).variants : []).map((v: any) => (
                <button
                  key={v.id}
                  disabled={v.stock <= 0}
                  onClick={() => {
                    setVariantModalProduct(null);
                    setAddToCartModal({ product: variantModalProduct, variant: v, price: v.price });
                    setAddQty(1);
                    setAddPrice(v.price);
                  }}
                  className={`flex flex-col items-start p-4 rounded-2xl border-2 transition-all text-left ${
                    v.stock <= 0
                      ? 'border-gray-100 bg-gray-50 opacity-50 cursor-not-allowed'
                      : 'border-gray-200 hover:border-brand-primary hover:shadow-md hover:shadow-brand-primary/10'
                  }`}
                >
                  <span className="font-black text-brand-dark text-sm">{v.size}{v.color ? ` - ${v.color}` : ''}</span>
                  <span className="font-bold text-brand-primary text-sm mt-1">Rs. {v.price}</span>
                  <span className={`text-[10px] font-bold mt-1 ${v.stock > 0 ? 'text-gray-400' : 'text-red-400'}`}>{v.stock > 0 ? `${v.stock} in stock` : 'Out of stock'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showCheckout && (
        <CheckoutModal 
          total={cart.getTotal()} 
          cartItems={cart.items} 
          customer={activeCustomer} 
          initialVoucher={appliedVoucher}
          onComplete={handleCheckout} 
          onCancel={() => setShowCheckout(false)} 
        />
      )}

      {showCustomer && (
        <CustomerModal 
          onSelect={(cust: any) => {
            setActiveCustomer(cust);
            setShowCustomer(false);
          }} 
          onClose={() => setShowCustomer(false)} 
        />
      )}

      {/* Discount Modal */}
      {showDiscountModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowDiscountModal(false)}>
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-xl text-brand-dark">Apply Global Discount</h3>
              <button onClick={() => setShowDiscountModal(false)} className="text-gray-400 hover:text-red-500"><X size={20}/></button>
            </div>
            <p className="text-xs text-gray-500 mb-3">Enter total discount amount in Rs to distribute evenly across all items.</p>
            <input 
              type="number" 
              placeholder="Discount Amount (Rs)" 
              value={globalDiscount || ''} 
              onChange={e => setGlobalDiscount(Number(e.target.value))} 
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand-primary outline-none font-bold text-lg mb-4" 
              autoFocus 
            />
            <div className="flex gap-2">
              <button onClick={() => setShowDiscountModal(false)} className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200">Cancel</button>
              <button onClick={applyGlobalDiscount} className="flex-1 py-3 rounded-xl font-bold bg-brand-primary text-white hover:bg-brand-secondary">Apply</button>
            </div>
          </div>
        </div>
      )}

      {/* Item-level Discount Modal */}
      {itemDiscountModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setItemDiscountModal(null)}>
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600">
                  <Percent size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-brand-dark">Item Discount</h3>
                  <p className="text-xs text-gray-500 truncate max-w-[280px]">
                    {itemDiscountModal.name} {itemDiscountModal.variantName ? `(${itemDiscountModal.variantName})` : ''}
                  </p>
                </div>
              </div>
              <button onClick={() => setItemDiscountModal(null)} className="text-gray-400 hover:text-red-500 p-1"><X size={20}/></button>
            </div>

            {/* Price breakdown */}
            <div className="bg-gray-50 rounded-2xl p-3.5 mb-4 text-xs space-y-1.5 border border-gray-100">
              <div className="flex justify-between text-gray-600">
                <span>Unit Price:</span>
                <span className="font-bold text-brand-dark">Rs. {Number(itemDiscountModal.price).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Quantity:</span>
                <span className="font-bold text-brand-dark">{itemDiscountModal.quantity}</span>
              </div>
              <div className="flex justify-between text-gray-700 font-bold border-t border-gray-200/60 pt-1.5">
                <span>Line Subtotal:</span>
                <span>Rs. {(itemDiscountModal.price * itemDiscountModal.quantity).toLocaleString()}</span>
              </div>
            </div>

            {/* Type Toggle: % or Rs */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl mb-4">
              <button
                type="button"
                onClick={() => setItemDiscType('PERCENT')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  itemDiscType === 'PERCENT'
                    ? 'bg-white text-brand-dark shadow-sm'
                    : 'text-gray-500 hover:text-brand-dark'
                }`}
              >
                Percentage (%)
              </button>
              <button
                type="button"
                onClick={() => setItemDiscType('FLAT')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  itemDiscType === 'FLAT'
                    ? 'bg-white text-brand-dark shadow-sm'
                    : 'text-gray-500 hover:text-brand-dark'
                }`}
              >
                Flat Amount (Rs.)
              </button>
            </div>

            {/* Value Input */}
            <div className="mb-3">
              <label className="block text-xs font-bold text-gray-600 mb-1.5">
                {itemDiscType === 'PERCENT' ? 'Discount Percentage (%)' : 'Discount Amount (Rs.)'}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max={itemDiscType === 'PERCENT' ? 100 : (itemDiscountModal.price * itemDiscountModal.quantity)}
                  placeholder={itemDiscType === 'PERCENT' ? "e.g. 10" : "e.g. 50"}
                  value={itemDiscVal}
                  onChange={e => setItemDiscVal(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-brand-primary outline-none font-black text-lg bg-white"
                  autoFocus
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">
                  {itemDiscType === 'PERCENT' ? '%' : 'Rs'}
                </span>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5 mb-4">
              {itemDiscType === 'PERCENT' ? (
                [5, 10, 15, 20, 25, 50].map(pct => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setItemDiscVal(pct)}
                    className="px-2.5 py-1 text-xs font-bold rounded-lg bg-gray-100 hover:bg-brand-primary hover:text-white transition-colors"
                  >
                    {pct}%
                  </button>
                ))
              ) : (
                [50, 100, 200, 500].map(amt => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setItemDiscVal(amt)}
                    className="px-2.5 py-1 text-xs font-bold rounded-lg bg-gray-100 hover:bg-brand-primary hover:text-white transition-colors"
                  >
                    Rs.{amt}
                  </button>
                ))
              )}
            </div>

            {/* Live Calculation preview */}
            {(() => {
              const subtotal = itemDiscountModal.price * itemDiscountModal.quantity;
              const val = Number(itemDiscVal) || 0;
              const calcDiscount = itemDiscType === 'PERCENT'
                ? subtotal * (val / 100)
                : Math.min(subtotal, val);
              const finalLineTotal = Math.max(0, subtotal - calcDiscount);
              return (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 mb-4 text-xs">
                  <div className="flex justify-between text-emerald-800 font-medium">
                    <span>Discount Saving:</span>
                    <span className="font-bold">- Rs. {calcDiscount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-950 font-black text-sm mt-1 pt-1 border-t border-emerald-200/60">
                    <span>New Item Total:</span>
                    <span>Rs. {finalLineTotal.toFixed(2)}</span>
                  </div>
                </div>
              );
            })()}

            {/* Action buttons */}
            <div className="flex gap-2">
              {itemDiscountModal.manualDiscount && (
                <button
                  type="button"
                  onClick={() => {
                    cart.removeItemManualDiscount(itemDiscountModal.cartId);
                    setItemDiscountModal(null);
                    focusSearchInput();
                  }}
                  className="px-3 py-3 rounded-xl font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-colors text-xs"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setItemDiscountModal(null);
                  focusSearchInput();
                }}
                className="flex-1 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = Number(itemDiscVal) || 0;
                  if (val > 0) {
                    cart.setItemManualDiscount(itemDiscountModal.cartId, val, itemDiscType);
                  } else {
                    cart.removeItemManualDiscount(itemDiscountModal.cartId);
                  }
                  setItemDiscountModal(null);
                  focusSearchInput();
                }}
                className="flex-1 py-3 rounded-xl font-bold bg-brand-primary text-white hover:bg-brand-secondary transition-colors text-xs shadow-md shadow-brand-primary/20"
              >
                Apply Discount
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voucher Modal */}
      {showVoucherModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowVoucherModal(false)}>
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <Ticket className="text-brand-primary" size={22} />
                <h3 className="font-bold text-xl text-brand-dark">Apply Voucher / Gift Card</h3>
              </div>
              <button onClick={() => setShowVoucherModal(false)} className="text-gray-400 hover:text-red-500"><X size={20}/></button>
            </div>
            <p className="text-xs text-gray-500 mb-4">Enter voucher code to validate against cart value.</p>
            
            <div className="flex gap-2 mb-3">
              <input 
                id="voucher-input"
                type="text" 
                placeholder="e.g. TEST" 
                value={voucherCode} 
                onChange={e => {
                  setVoucherCode(e.target.value.toUpperCase());
                  setVoucherModalError('');
                  setVoucherModalResult(null);
                }} 
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleValidateVoucherInModal();
                  }
                }}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:border-brand-primary outline-none font-black text-base uppercase" 
                autoFocus 
              />
              <button 
                type="button"
                onClick={handleValidateVoucherInModal} 
                disabled={isVoucherValidating || !voucherCode.trim()}
                className="px-5 py-3 rounded-xl font-bold bg-brand-primary text-white hover:bg-brand-secondary transition-all disabled:opacity-40"
              >
                {isVoucherValidating ? 'Checking...' : 'Check'}
              </button>
            </div>

            {/* Error Message */}
            {voucherModalError && (
              <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs mb-3 font-semibold">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{voucherModalError}</span>
              </div>
            )}

            {/* Voucher Valid Results */}
            {voucherModalResult && (
              <div className="space-y-3 mb-4">
                <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <CheckCircle size={15} className="text-emerald-600" />
                        <span className="font-black text-sm text-emerald-900">{voucherModalResult.voucher.code}</span>
                      </div>
                      <p className="text-[11px] text-emerald-700 mt-0.5">{voucherModalResult.voucher.note || 'Gift Card / Discount Voucher'}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-emerald-900">Rs. {voucherModalResult.remainingValue.toLocaleString()}</span>
                      <p className="text-[10px] text-emerald-600 font-bold uppercase">{voucherModalResult.voucher.type}</p>
                    </div>
                  </div>
                </div>

                {/* Case 1: Cart is insufficient for fixed voucher */}
                {!voucherModalResult.isCartSufficient && (
                  <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl text-amber-900 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-xs text-amber-950">Cart Total is Below Voucher Value</p>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          Current Cart: <strong>Rs. {voucherModalResult.cartTotal.toLocaleString()}</strong>. Cart needs at least <strong>Rs. {voucherModalResult.deficit.toLocaleString()}</strong> more to reach voucher value.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowVoucherModal(false)}
                        className="flex-1 py-2 px-3 rounded-lg text-xs font-bold bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
                      >
                        + Add Items to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmApplyVoucher(true)}
                        className="flex-1 py-2 px-3 rounded-lg text-xs font-bold bg-amber-600 text-white hover:bg-amber-700"
                      >
                        Override & Apply
                      </button>
                    </div>
                  </div>
                )}

                {/* Case 2: Cart is sufficient */}
                {voucherModalResult.isCartSufficient && (
                  <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl text-xs text-blue-900 flex justify-between items-center">
                    <div>
                      <span className="font-bold">Cart is sufficient ✓</span>
                      <p className="text-[10px] text-blue-700">Remaining to pay: Rs. {Math.max(0, voucherModalResult.cartTotal - voucherModalResult.remainingValue).toLocaleString()}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConfirmApplyVoucher(false)}
                      className="py-2 px-4 rounded-lg font-bold bg-emerald-600 text-white hover:bg-emerald-700 text-xs"
                    >
                      Apply Voucher
                    </button>
                  </div>
                )}
              </div>
            )}

            {appliedVoucher && !voucherModalResult && (
              <div className="bg-gray-50 border border-gray-200 p-3 rounded-xl mb-4 flex justify-between items-center text-xs">
                <div>
                  <span className="font-bold text-gray-700">Currently Applied: {appliedVoucher.code}</span>
                  <p className="text-[10px] text-gray-500">Value: Rs. {appliedVoucher.remainingValue.toLocaleString()}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleRemoveAppliedVoucher();
                    setShowVoucherModal(false);
                  }}
                  className="px-3 py-1.5 rounded-lg font-bold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 text-xs"
                >
                  Remove Voucher
                </button>
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-gray-100">
              <button onClick={() => setShowVoucherModal(false)} className="w-full py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 text-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {showRefundModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl h-[85vh] overflow-hidden flex flex-col relative shadow-2xl">
            <button onClick={() => setShowRefundModal(false)} className="close-refund-modal absolute top-4 right-4 z-10 p-2 bg-gray-100 text-gray-500 hover:text-red-500 rounded-full"><X size={24}/></button>
            <div className="flex-1 overflow-y-auto w-full h-full p-2">
              <RefundView />
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
