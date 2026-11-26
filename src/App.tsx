import React, { useEffect, useState } from 'react'
import TitleBar from './components/TitleBar'
import UsersView from './components/UsersView'
import StaffView from './components/StaffView'
import VouchersView from './components/VouchersView'
import RefundView from './components/RefundView'
import LoginSplash from './components/LoginSplash'
import POS from './components/POS'
import RestockModal from './components/RestockModal'
import DayEndModal from './components/DayEndModal'
import OpenSessionModal from './components/OpenSessionModal'
import PurchasingView from './components/PurchasingView'
import InventoryLedgerView from './components/InventoryLedgerView'
import ProductsView from './components/ProductsView'
import DaySaleView from './components/DaySaleView'
import SalesHistoryView from './components/SalesHistoryView'
import SuppliersView from './components/SuppliersView'
import CreditMgmtView from './components/CreditMgmtView'
import ReportsView from './components/ReportsView'
import AnalyticsView from './components/AnalyticsView'
import DashboardView from './components/DashboardView'
import SettingsView from './components/SettingsView'
import PromotionsView from './components/PromotionsView'
import ExpensesView from './components/ExpensesView'
import ExpiryAlertsView from './components/ExpiryAlertsView'
import ProductPriceListView from './components/ProductPriceListView'
import UpdateModal, { type UpdateInfo } from './components/UpdateModal'
import ErrorBoundary from './components/ErrorBoundary'
import { openCashDrawerViaAgent } from './lib/printAgent'
import { 
  LayoutDashboard, ShoppingCart, Users, Package, 
  Tag, FileText, AlertTriangle, ChevronDown, ChevronUp, Plus, 
  Settings, HelpCircle, LogOut, Search, Bell, Mail, ArrowUpRight,
  BarChart2, Wallet, CreditCard, DollarSign, X, Trash2, Key, RotateCcw
} from 'lucide-react'

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [currentView, setCurrentView] = useState<string>('dashboard')
  const [products, setProducts] = useState([])
  const [session, setSession] = useState<any>(null)
  const [suppliers, setSuppliers] = useState([])
  const [pos, setPOs] = useState([])
  const [promotions, setPromotions] = useState([])
  const [invoices, setInvoices] = useState([])
  const [customers, setCustomers] = useState([])
  const [batches, setBatches] = useState([])
  
  // Modals & Inputs
  const [openingCashInput, setOpeningCashInput] = useState('0')
  const [closingCashInput, setClosingCashInput] = useState('0')
  const [variantStockInputs, setVariantStockInputs] = useState<Record<number, string>>({})

  // Matrix State
  const [expandedProduct, setExpandedProduct] = useState<number | null>(null)
  const [productVariants, setProductVariants] = useState<any[]>([])
  const [newVariant, setNewVariant] = useState({ name: '', stock: 0, barcode: '' })

  const [newProduct, setNewProduct] = useState({ name: '', price: 0, cost_price: 0, stock: 0, barcode: '', item_code: '', low_stock_alert: 5, supplier_id: 0, attributes: { brand: '', ageGroup: '', gender: '' } })
  const [showAddProductModal, setShowAddProductModal] = useState(false)
  const [newSupplier, setNewSupplier] = useState({ name: '', contact: '' })
  const [showGRNModal, setShowGRNModal] = useState<any>(null)
  const [showDayEndModal, setShowDayEndModal] = useState(false)
  const [newPromo, setNewPromo] = useState({ name: '', type: 'PERCENTAGE', value: 0 })
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', barcode: '' })
  const [newBatch, setNewBatch] = useState({ productId: 0, batchNo: '', expiryDate: '', quantity: 0 })

  // Auto Updater State
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null)
  const [showUpdateModal, setShowUpdateModal] = useState(false)
  const [appVersion, setAppVersion] = useState('0.1.0')

  useEffect(() => {
    // Listen for update notifications from main process
    // @ts-ignore
    if (window.ipcRenderer) {
      const handleUpdateAvailable = (_: any, info: any) => {
        if (info && info.version) {
          setAvailableUpdate(info);
        }
      };

      // @ts-ignore
      const cleanup = window.ipcRenderer.on('update-available', handleUpdateAvailable);

      // @ts-ignore
      window.ipcRenderer.invoke('get-app-version').then((ver: string) => {
        if (ver) setAppVersion(ver);
      }).catch(() => {});

      return () => {
        if (typeof cleanup === 'function') {
          cleanup();
        } else if (window.ipcRenderer?.off) {
          // @ts-ignore
          window.ipcRenderer.off('update-available', handleUpdateAvailable);
        }
      };
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+D or Cmd+D to open cash drawer anywhere
      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        openCashDrawerViaAgent().catch(() => {});
        return;
      }

      // Don't trigger if user is typing in an input field
      const tag = document.activeElement?.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === '/') {
        e.preventDefault();
        setCurrentView('pos');
      }
    };
    const handleNav = (e: any) => setCurrentView(e.detail);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('navigate', handleNav);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('navigate', handleNav);
    }
  }, []);

  useEffect(() => {
    loadSession()
    if (currentView === 'dashboard') {
      loadProducts()
      loadInvoices()
    } else if (currentView === 'products') {
      loadProducts()
    } else if (currentView === 'inventory_ledger') {
      loadProducts()
    } else if (currentView === 'purchasing') {
      loadSuppliers()
      loadPOs()
    } else if (currentView === 'promotions') {
      loadPromotions()
    } else if (currentView === 'reports') {
      loadInvoices()
    } else if (currentView === 'customers') {
      loadCustomers()
    } else if (currentView === 'expiry') {
      loadBatches()
      loadProducts()
    }
  }, [currentView])

  const loadBatches = async () => {
    // @ts-ignore
    setBatches(await window.db.getBatches())
  }

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newBatch.productId) return alert('Select a product')
    // @ts-ignore
    await window.db.addBatch({ ...newBatch, productId: Number(newBatch.productId), quantity: Number(newBatch.quantity) })
    setNewBatch({ productId: 0, batchNo: '', expiryDate: '', quantity: 0 })
    loadBatches()
  }

  const loadCustomers = async () => {
    // @ts-ignore
    setCustomers(await window.db.getCustomers())
  }

  const [editingCustomerId, setEditingCustomerId] = useState<number | null>(null)
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false)

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (editingCustomerId) {
      // @ts-ignore
      await window.db.invoke('update-customer', { ...newCustomer, id: editingCustomerId })
    } else {
      // @ts-ignore
      await window.db.addCustomer(newCustomer)
    }
    setEditingCustomerId(null)
    setNewCustomer({ name: '', phone: '', barcode: '' })
    loadCustomers()
  }

  const handleEditCustomer = (c: any) => {
    setNewCustomer({ name: c.name, phone: c.phone, barcode: c.barcode || '' })
    setEditingCustomerId(c.id)
  }

  const handleDeleteCustomer = async (id: number) => {
    if (!confirm('Are you sure you want to delete this customer?')) return
    // @ts-ignore
    await window.db.invoke('delete-customer', id)
    loadCustomers()
  }

  const [showOpenSessionModal, setShowOpenSessionModal] = useState(false)

  const handleOpenSession = async (openingCash: number) => {
    try {
      // @ts-ignore
      await window.db.invoke('open-session', openingCash);
      setShowOpenSessionModal(false);
      loadSession();
    } catch(e: any) {
      alert(e.message || 'Failed to open session');
    }
  }

  const loadInvoices = async () => {
    // @ts-ignore
    setInvoices(await window.db.getInvoices())
  }

  const loadPromotions = async () => {
    // @ts-ignore
    setPromotions(await window.db.getPromotions())
  }

  const handleAddPromotion = async (e: React.FormEvent) => {
    e.preventDefault()
    // @ts-ignore
    await window.db.addPromotion(newPromo)
    setNewPromo({ name: '', type: 'PERCENTAGE', value: 0 })
    loadPromotions()
  }

  const loadProducts = async () => {
    // @ts-ignore
    setProducts(await window.db.invoke('get-products-advanced'))
  }

  const loadSession = async () => {
    // @ts-ignore
    setSession(await window.db.getActiveSession())
  }

  const loadSuppliers = async () => {
    // @ts-ignore
    setSuppliers(await window.db.getSuppliers())
  }

  const loadPOs = async () => {
    // @ts-ignore
    setPOs(await window.db.getPOs())
  }



  const handleCloseSessionWithCash = async (actualCash: number) => {
    // @ts-ignore
    await window.db.closeSession({ 
      sessionId: session.id, 
      expectedCash: session.opening_cash + invoices.filter((i: any) => i.session_id === session.id && i.payment_method === 'Cash').reduce((sum: number, i: any) => sum + i.total, 0), 
      actualCash: actualCash 
    })
    setSession(null)
    setClosingCashInput('0')
    loadSession()
  }

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    // Clean empty attributes
    const cleanAttrs = Object.fromEntries(Object.entries(newProduct.attributes).filter(([_, v]) => v !== ''))
    
    // @ts-ignore
    await window.db.addProduct({
      ...newProduct, 
      category_id: 1, 
      attributes: Object.keys(cleanAttrs).length > 0 ? cleanAttrs : null 
    })
    setNewProduct({ name: '', price: 0, cost_price: 0, stock: 0, barcode: '', item_code: '', low_stock_alert: 5, supplier_id: 0, attributes: { brand: '', ageGroup: '', gender: '' } })
    setShowAddProductModal(false)
    loadProducts()
  }

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    // @ts-ignore
    await window.db.addSupplier(newSupplier)
    setNewSupplier({ name: '', contact: '' })
    loadSuppliers()
  }

  const handleCreatePO = async (supplierId: number) => {
    // @ts-ignore
    await window.db.createPO(supplierId)
    loadPOs()
  }

  const toggleExpandProduct = async (productId: number) => {
    if (expandedProduct === productId) {
      setExpandedProduct(null)
    } else {
      setExpandedProduct(productId)
      // @ts-ignore
      const variants = await window.db.getVariants(productId)
      setProductVariants(variants)
      const inputs: any = {}
      variants.forEach((v: any) => inputs[v.id] = String(v.stock))
      setVariantStockInputs(inputs)
    }
  }

  const handleAddVariant = async (e: React.FormEvent, productId: number) => {
    e.preventDefault()
    // @ts-ignore
    await window.db.addVariant({ productId, name: newVariant.name, stock: newVariant.stock, barcode: newVariant.barcode })
    setNewVariant({ name: '', stock: 0, barcode: '' })
    // @ts-ignore
    const variants = await window.db.getVariants(productId)
    setProductVariants(variants)
    loadProducts() 
  }

  const handleUpdateVariantStock = async (variantId: number, productId: number, oldStock: number) => {
    const newStock = Number(variantStockInputs[variantId] || oldStock)
    // @ts-ignore
    await window.db.updateVariantStock({ id: variantId, productId, newStock, oldStock })
    // @ts-ignore
    const variants = await window.db.getVariants(productId)
    setProductVariants(variants)
    const inputs = {...variantStockInputs}
    variants.forEach((v: any) => inputs[v.id] = String(v.stock))
    setVariantStockInputs(inputs)
    loadProducts()
  }

  if (!isAuthenticated) {
    return (
      <div className="h-screen flex flex-col pt-8 relative bg-brand-bg">
        <TitleBar />
        <LoginSplash onLoginSuccess={(u) => { setCurrentUser(u); setIsAuthenticated(true); }} />
      </div>
    );
  }

  if (currentView === 'pos') {
    return (
      <div className="h-screen flex flex-col bg-brand-bg pt-8 relative">
        <TitleBar />
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 shrink-0 z-10">
          <div className="flex items-center gap-3">
            {/* Logo pill */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-2.5 py-1.5 cursor-pointer" onClick={() => setCurrentView('dashboard')}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                background: 'linear-gradient(135deg,#1F2954,#27346A)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 0 8px rgba(39,52,106,0.3)',
              }}>
                <img src="./logo.png" alt="" style={{ width: 22, height: 22, objectFit: 'contain', borderRadius: '50%' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              </div>
              <span className="text-xs font-bold text-slate-700 hover:text-brand-primary" style={{ letterSpacing: '0.03em' }}>
                Exit POS 
              </span>
            </div>
            <div className="h-5 w-px bg-slate-200 block" />
            <div>
              <h1 className="text-base font-bold capitalize text-slate-900">Sales Terminal</h1>
              <p className="text-[11px] text-slate-400">LuniBee Retail • {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right block">
              <p className="text-[11px] text-slate-400">{currentUser?.username} <span className="capitalize text-brand-primary font-bold">{currentUser?.role}</span></p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: 'linear-gradient(135deg,#1F2954,#27346A)' }}>{(currentUser?.username||'A').charAt(0).toUpperCase()}</div>
          </div>
        </header>
        <div className="flex-1 overflow-hidden">
          <ErrorBoundary fallbackTitle="Sales Terminal Error" onReset={() => setCurrentView('dashboard')}>
            <POS currentUser={currentUser} />
          </ErrorBoundary>
        </div>
      </div>
    )
  }

        const NavItem = ({ icon: Icon, label, id, isSub = false }: any) => {
    const active = currentView === id
    return (
      <button 
        onClick={() => setCurrentView(id)}
        className={`w-full flex items-center px-6 py-3 text-sm font-medium transition-all duration-200 border-l-4 ${
          active 
            ? 'bg-brand-accent/20 text-brand-primary border-brand-primary' 
            : 'text-gray-500 border-transparent hover:bg-gray-50 hover:text-brand-dark'
        }`}
      >
        <Icon size={18} className={`mr-3 ${active ? 'text-brand-primary' : 'text-gray-400'}`} />
        {label}
      </button>
    )
  }

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 pt-8 relative">
      <TitleBar />
      
      {/* Sidebar */}
            <aside className="flex h-full w-56 flex-col border-r border-slate-200 bg-white transition-all duration-300 lg:static z-10 shrink-0">
        
        {/* Sidebar header with logo */}
        <div
          className="relative shrink-0 flex flex-col items-center border-b border-slate-200 px-4 py-5 gap-0 overflow-hidden"
          style={{ background: 'linear-gradient(160deg, #1A2347 0%, #27346A 60%, #35478D 100%)' }}
        >
          <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(237,76,123,0.18) 0%, transparent 70%)' }} />
          <div className="relative flex w-full items-center justify-between">
            <div className="flex items-center gap-3">
              <div style={{
                width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
                background: 'rgba(255,255,255,0.07)', border: '1.5px solid rgba(255,255,255,0.14)',
                boxShadow: '0 0 18px rgba(237,76,123,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <img src="./lunibee-logo.png" alt="logo" style={{ width: 34, height: 34, objectFit: 'contain', borderRadius: '50%' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight" style={{ color: '#F5C842', letterSpacing: '0.04em' }}>LuniBee Retail</p>
                <p className="text-[10px] font-medium tracking-widest uppercase" style={{ color: 'rgba(160,210,90,0.6)' }}>LunaPOS</p>
              </div>
            </div>
          </div>
          <div className="mt-3 w-full h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(245,200,66,0.35), transparent)' }} />
        </div>

        {/* Back to POS button */}
        <div className="shrink-0 p-4">
          <button onClick={() => setCurrentView('pos')} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-primary to-[#D43460] px-4 py-3 text-sm font-bold text-white transition-transform hover:scale-105 shadow-lg shadow-brand-primary/30">
            <ShoppingCart size={18} />
            <span>Launch POS</span>
          </button>
        </div>

        <div className="shrink-0 px-3 pb-1">
          <p className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Management</p>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto space-y-0.5 p-3 pt-1">
          {(!currentUser || currentUser.permissions.includes('POS')) && <NavItem icon={LayoutDashboard} label="Dashboard" id="dashboard" />}
          {(!currentUser || currentUser.permissions.includes('POS')) && <NavItem icon={ShoppingCart} label="POS Sales" id="pos" />}
          {(!currentUser || currentUser.permissions.includes('Reports')) && <NavItem icon={Wallet} label="Day Sale" id="day_sale" />}
          {(!currentUser || currentUser.permissions.includes('Inventory')) && <NavItem icon={Package} label="Products" id="products" />}
          {(!currentUser || currentUser.permissions.includes('Inventory')) && <NavItem icon={BarChart2} label="Inventory" id="inventory_ledger" />}
          
          {(!currentUser || currentUser.permissions.includes('Reports')) && <NavItem icon={FileText} label="Sales History" id="sales_history" />}
          {(!currentUser || currentUser.permissions.includes('Inventory')) && <NavItem icon={Package} label="Purchasing" id="purchasing" />}
          {(!currentUser || currentUser.permissions.includes('Inventory')) && <NavItem icon={Users} label="Suppliers" id="suppliers" />}
          {(!currentUser || currentUser.permissions.includes('POS')) && <NavItem icon={CreditCard} label="Credit Mgmt" id="credit" />}
          {(!currentUser || currentUser.permissions.includes('POS')) && <NavItem icon={Users} label="Customers" id="customers" />}
          {(!currentUser || currentUser.permissions.includes('Settings')) && <NavItem icon={Tag} label="Promotions" id="promotions" />}
          {(!currentUser || currentUser.permissions.includes('Reports')) && <NavItem icon={FileText} label="Reports" id="reports" />}
          {(!currentUser || currentUser.permissions.includes('Reports')) && <NavItem icon={DollarSign} label="Expenses" id="expenses" />}
          {(!currentUser || currentUser.permissions.includes('Reports')) && <NavItem icon={BarChart2} label="Analytics" id="analytics" />}
          {(!currentUser || currentUser.permissions.includes('Inventory')) && <NavItem icon={AlertTriangle} label="Expiry Alerts" id="expiry" />}
          {(!currentUser || currentUser.permissions.includes('Settings')) && <NavItem icon={Settings} label="Settings" id="settings" />}
          {(!currentUser || currentUser.permissions.includes('Settings')) && <NavItem icon={RotateCcw} label="Refunds & Returns" id="refunds" />}
          {(!currentUser || currentUser.permissions.includes('Settings')) && <NavItem icon={Tag} label="Vouchers & Gifts" id="vouchers" />}
          {(!currentUser || currentUser.permissions.includes('Users')) && <NavItem icon={Users} label="Staff & Employees" id="staff" />}
          {(!currentUser || currentUser.permissions.includes('Users')) && <NavItem icon={Key} label="Login Accounts" id="users" />}
        </nav>

        <div className="shrink-0 border-t border-slate-200 p-3">
          <div className="mb-2 flex items-center gap-2 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-700">{(currentUser?.username||'A').charAt(0).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{currentUser?.username||'Admin'}</p>
              <p className="text-xs capitalize text-slate-500">{currentUser?.role||''}</p>
            </div>
          </div>
          {session && (
            <button onClick={() => setCurrentView('day_sale')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand-dark transition-colors hover:bg-gray-100 mb-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>Day End</span>
            </button>
          )}
          {!session && (
            <button onClick={() => setShowOpenSessionModal(true)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-emerald-600 transition-colors hover:bg-emerald-50 mb-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>Open Session</span>
            </button>
          )}
          <button onClick={() => { setIsAuthenticated(false); setCurrentUser(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50">
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden flex flex-col">
        {/* Top Header */}
        

        {/* Scrollable Content */}
        <div className={`flex-1 ${currentView === 'day_sale' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto pb-8'}`}>

          {currentView === 'dashboard' && (
            <DashboardView 
              currentUser={currentUser} 
              updateInfo={availableUpdate} 
              onOpenUpdateModal={(info) => {
                if (info) setAvailableUpdate(info);
                setShowUpdateModal(true);
              }} 
            />
          )}

          {currentView === 'customers' && (
              <div className="m-6 flex flex-col h-full">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-black text-brand-dark">Customers</h2>
                    <p className="text-sm text-gray-500 mt-0.5">Manage your customer database & loyalty points</p>
                  </div>
                  <button onClick={() => { setNewCustomer({ name: '', phone: '', barcode: '' }); setEditingCustomerId(null); setShowAddCustomerModal(true); }} className="bg-brand-primary text-white px-5 py-2.5 rounded-full font-bold flex items-center hover:bg-brand-secondary transition-colors shadow-md text-sm">
                    <Plus size={18} className="mr-2" /> Add Customer
                  </button>
                </div>

                {/* Customer Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {customers.map((c: any) => (
                    <div key={c.id} className="p-5 bg-white border border-gray-100 rounded-2xl hover:border-brand-primary/30 hover:shadow-md transition-all flex flex-col group">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center">
                          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-brand-primary to-brand-secondary text-white flex items-center justify-center font-black text-lg mr-3 shadow-sm">{(c.name || 'U').charAt(0).toUpperCase()}</div>
                          <div>
                            <div className="font-bold text-brand-dark text-base">{c.name || 'Unknown'}</div>
                            <div className="text-sm text-gray-400 font-medium">{c.phone}</div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                            <div className="opacity-0 group-hover:opacity-100 flex items-center space-x-1 transition-opacity">
                              <button onClick={() => { handleEditCustomer(c); setShowAddCustomerModal(true); }} className="p-1.5 text-gray-400 hover:text-brand-primary bg-gray-50 rounded-lg border border-gray-100 transition-all">
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                              </button>
                              <button onClick={() => handleDeleteCustomer(c.id)} className="p-1.5 text-gray-400 hover:text-red-500 bg-gray-50 rounded-lg border border-gray-100 transition-all">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="mt-auto pt-3 border-t border-gray-50 flex items-center justify-between">
                        <span className="text-xs text-gray-400 font-medium">Loyalty Points</span>
                        <span className="text-sm font-black text-brand-primary bg-brand-accent/20 px-3 py-1 rounded-full">{c.points ?? 0} Pts</span>
                      </div>
                    </div>
                  ))}
                  {customers.length === 0 && (
                    <div className="col-span-3 text-center py-20 text-gray-400">
                      <Users size={48} className="mx-auto mb-3 opacity-30" />
                      <p className="font-bold text-lg">No customers yet</p>
                      <p className="text-sm">Click "Add Customer" to get started.</p>
                    </div>
                  )}
                </div>

                {/* Add / Edit Customer Modal */}
                {showAddCustomerModal && (
                  <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl">
                      <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-brand-dark text-xl">{editingCustomerId ? 'Edit Customer' : 'New Customer'}</h3>
                        <button onClick={() => setShowAddCustomerModal(false)} className="text-gray-400 hover:text-red-500 bg-gray-100 p-2 rounded-full"><X size={18}/></button>
                      </div>
                      <form onSubmit={(e) => { handleAddCustomer(e); setShowAddCustomerModal(false); }} className="space-y-4">
                        <div>
                          <label className="block text-sm font-bold text-gray-700 mb-1.5">Customer Name</label>
                          <input type="text" placeholder="e.g. John Smith" className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary font-medium" value={newCustomer.name} onChange={e => setNewCustomer({...newCustomer, name: e.target.value})} required autoFocus />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-1.5">Phone Number</label>
                            <input type="text" placeholder="e.g. 0300-1234567" className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary font-medium" value={newCustomer.phone} onChange={e => setNewCustomer({...newCustomer, phone: e.target.value})} required />
                          </div>
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-1.5">Loyalty Card Barcode</label>
                            <input type="text" placeholder="Scan or enter code" className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary font-medium" value={newCustomer.barcode} onChange={e => setNewCustomer({...newCustomer, barcode: e.target.value})} />
                          </div>
                        </div>
                        <div className="flex space-x-3 pt-2">
                          <button type="button" onClick={() => setShowAddCustomerModal(false)} className="flex-1 px-4 py-3 rounded-xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200">Cancel</button>
                          <button type="submit" className="flex-1 px-4 py-3 rounded-xl font-bold text-white bg-brand-primary hover:bg-brand-secondary shadow-lg shadow-brand-primary/30">{editingCustomerId ? 'Save Changes' : 'Add Customer'}</button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            )
          }

          {currentView === 'purchasing' && (
            <PurchasingView suppliers={suppliers} products={products} loadProducts={loadProducts} loadSuppliers={loadSuppliers} handleAddSupplier={handleAddSupplier} newSupplier={newSupplier} setNewSupplier={setNewSupplier} />
          )}

          {currentView === 'expiry' && <ExpiryAlertsView />}

          {currentView === 'settings' && (
            <SettingsView 
              onOpenUpdateModal={(info) => {
                if (info) setAvailableUpdate(info);
                setShowUpdateModal(true);
              }} 
            />
          )}
          {currentView === 'refunds' && <RefundView />}
          {currentView === 'users' && <UsersView />}
          {currentView === 'staff' && <StaffView />}
          {currentView === 'vouchers' && <VouchersView currentUser={currentUser} />}
          {currentView === 'analytics' && <AnalyticsView />}
          {currentView === 'reports' && <ReportsView invoices={invoices} products={products} currentUser={currentUser} loadInvoices={loadInvoices} />}
          {currentView === 'expenses' && <ExpensesView currentUser={currentUser} />}
          {currentView === 'promotions' && <PromotionsView products={products} currentUser={currentUser} />}
          {currentView === 'suppliers' && <SuppliersView currentUser={currentUser} suppliers={suppliers} loadSuppliers={loadSuppliers} />}
          {currentView === 'credit' && <CreditMgmtView currentUser={currentUser} />}
          {currentView === 'inventory_ledger' && <InventoryLedgerView products={products} onRestock={() => setShowGRNModal({ id: null, name: 'Direct Restock' })} currentUser={currentUser} loadProducts={loadProducts} />}
          {currentView === 'day_sale' && <DaySaleView session={session} invoices={invoices} loadSession={loadSession} loadInvoices={loadInvoices} currentUser={currentUser} />}
          {currentView === 'sales_history' && <SalesHistoryView currentUser={currentUser} />}
          {currentView === 'products' && <ProductsView products={products} loadProducts={loadProducts} currentUser={currentUser} />}
          {currentView === 'price_list' && <ProductPriceListView currentUser={currentUser} />}

        </div>

        {/* MODALS */}
        {showAddProductModal && (
          <div className="fixed inset-0 bg-brand-dark/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col h-[90vh]">
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <h2 className="text-xl font-bold text-brand-dark">Create New Product</h2>
                <button onClick={() => setShowAddProductModal(false)} className="text-gray-400 hover:text-red-500 font-bold"><X size={24} /></button>
              </div>
              <form onSubmit={handleAddProduct} className="p-6 flex flex-col flex-1 overflow-y-auto space-y-8">
                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Core Details</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="col-span-2">
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Product Name *</label>
                      <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Item Code</label>
                      <div className="flex">
                        <input type="text" className="w-full border border-gray-200 rounded-l-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50" value={newProduct.item_code} onChange={e => setNewProduct({...newProduct, item_code: e.target.value})} />
                        <button type="button" onClick={() => setNewProduct({...newProduct, item_code: 'ITM-' + Math.floor(Math.random()*10000)})} className="bg-gray-200 px-3 rounded-r-xl text-xs font-bold text-gray-600 hover:bg-gray-300">Gen</button>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Barcode</label>
                      <div className="flex">
                        <input type="text" className="w-full border border-gray-200 rounded-l-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50" value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} />
                        <button type="button" onClick={() => setNewProduct({...newProduct, barcode: '8' + Math.floor(Math.random()*100000000000)})} className="bg-gray-200 px-3 rounded-r-xl text-xs font-bold text-gray-600 hover:bg-gray-300">Gen</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-100">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Pricing &amp; Inventory</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Cost Price (Rs)</label>
                      <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50" value={newProduct.cost_price || ''} onChange={e => setNewProduct({...newProduct, cost_price: Number(e.target.value)})} />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-brand-primary mb-1 block">Sale Price (Rs) *</label>
                      <input type="number" className="w-full border border-brand-primary/30 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-bold text-brand-primary bg-brand-primary/5" value={newProduct.price || ''} onChange={e => setNewProduct({...newProduct, price: Number(e.target.value)})} required />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Opening Stock *</label>
                      <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50" value={newProduct.stock || ''} onChange={e => setNewProduct({...newProduct, stock: Number(e.target.value)})} required />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Low Stock Alert</label>
                      <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50" value={newProduct.low_stock_alert} onChange={e => setNewProduct({...newProduct, low_stock_alert: Number(e.target.value)})} />
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-100">
                  <h3 className="text-xs font-bold text-brand-primary uppercase tracking-wider mb-4">Baby Attributes</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Brand</label>
                      <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-white" placeholder="e.g. Huggies" value={newProduct.attributes.brand} onChange={e => setNewProduct({...newProduct, attributes: {...newProduct.attributes, brand: e.target.value}})} />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Age Group</label>
                      <select className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-white" value={newProduct.attributes.ageGroup} onChange={e => setNewProduct({...newProduct, attributes: {...newProduct.attributes, ageGroup: e.target.value}})}>
                        <option value="">Any Age</option>
                        <option value="Newborn">Newborn</option>
                        <option value="0-3M">0-3 Months</option>
                        <option value="3-6M">3-6 Months</option>
                        <option value="6-12M">6-12 Months</option>
                        <option value="1-2Y">1-2 Years</option>
                        <option value="Toddler">Toddler</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-500 mb-1 block">Gender</label>
                      <select className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-white" value={newProduct.attributes.gender} onChange={e => setNewProduct({...newProduct, attributes: {...newProduct.attributes, gender: e.target.value}})}>
                        <option value="">Any</option>
                        <option value="Boy">Boy</option>
                        <option value="Girl">Girl</option>
                        <option value="Unisex">Unisex</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-gray-100 flex justify-end space-x-3 shrink-0 mb-4">
                  <button type="button" onClick={() => setShowAddProductModal(false)} className="px-6 py-3 rounded-full font-bold text-gray-500 hover:bg-gray-100 transition-colors">Cancel</button>
                  <button type="submit" className="bg-brand-primary text-white px-8 py-3 rounded-full font-bold hover:bg-brand-secondary transition-colors shadow-lg shadow-brand-primary/30">Save Product</button>
                </div>
              </form>
            </div>
          </div>
        )}
        {showGRNModal && <RestockModal supplier={showGRNModal} products={products} onClose={() => setShowGRNModal(null)} onComplete={() => { setShowGRNModal(null); loadProducts(); }} />}
        {showOpenSessionModal && <OpenSessionModal onOpenSession={handleOpenSession} onClose={() => setShowOpenSessionModal(false)} />}
        
        {/* Global In-App Update Modal */}
        <UpdateModal 
          isOpen={showUpdateModal} 
          updateInfo={availableUpdate} 
          onClose={() => setShowUpdateModal(false)} 
          currentVersion={appVersion} 
        />
      </main>
    </div>
  )
}

export default App
