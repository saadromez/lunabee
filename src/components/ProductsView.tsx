import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Package, Plus, Search, Layers, Briefcase, Trash2, X, FileText } from 'lucide-react';

const EMPTY_PRODUCT = {
  name: '', price: 0, cost_price: 0, stock: 0,
  barcode: '', item_code: '', low_stock_alert: 5,
  category_id: '', sub_category_id: '', brand_id: '', supplier_id: '',
  image_data: '', size: '', color: '', expiry_date: ''
}

export default function ProductsView({ products, loadProducts, currentUser }: any) {
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [showAddCat, setShowAddCat] = useState(false)
  const [showAddBrand, setShowAddBrand] = useState(false)
  const [activeTab, setActiveTab] = useState<'products' | 'categories' | 'brands'>('products')
  const [categories, setCategories] = useState<any[]>([])
  const [brands, setBrands] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [newProduct, setNewProduct] = useState({ ...EMPTY_PRODUCT })
  const [editingProductId, setEditingProductId] = useState<number | null>(null)
  const [newCat, setNewCat] = useState({ name: '', parent_id: '' })
  const [newBrand, setNewBrand] = useState('')
  const [activeProduct, setActiveProduct] = useState<any>(null)

  useEffect(() => { loadMeta() }, [])

  const loadMeta = async () => {
    // @ts-ignore
    setCategories(await window.db.getCategories() || [])
    // @ts-ignore
    setBrands(await window.db.invoke('get-brands') || [])
    // @ts-ignore
    setSuppliers(await window.db.getSuppliers() || [])
  }

  const handleDeleteProduct = async (id: number) => {
    if (!confirm('Delete this product?')) return
    // @ts-ignore
    await window.db.invoke('delete-product', id)
    setActiveProduct(null)
    if (loadProducts) loadProducts()
  }

  const handleEditProduct = (p?: any) => {
    const target = (p && !p.nativeEvent) ? p : activeProduct
    if (!target) return
    setNewProduct({
      name: target.name, price: target.price, cost_price: target.cost_price, stock: target.stock,
      barcode: target.barcode || '', item_code: target.item_code || '',
      low_stock_alert: target.low_stock_alert || 5,
      category_id: target.category_id || '', sub_category_id: '',
      brand_id: target.brand_id || '', supplier_id: target.supplier_id || '',
      image_data: target.image_data || '', size: target.size || '',
      color: target.color || '', expiry_date: target.expiry_date || ''
    })
    setEditingProductId(target.id)
    setShowAdd(true)
    setActiveProduct(null)
  }

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload = {
      ...newProduct,
      category_id: Number(newProduct.sub_category_id || newProduct.category_id || 1),
      brand_id: newProduct.brand_id ? Number(newProduct.brand_id) : null,
      supplier_id: newProduct.supplier_id ? Number(newProduct.supplier_id) : null
    }
    if (editingProductId) {
      // @ts-ignore
      await window.db.invoke('update-product', { ...payload, id: editingProductId })
    } else {
      // @ts-ignore
      await window.db.invoke('add-product', payload)
    }
    setShowAdd(false)
    setEditingProductId(null)
    setNewProduct({ ...EMPTY_PRODUCT })
    if (loadProducts) loadProducts()
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    // @ts-ignore
    await window.db.invoke('add-category', { name: newCat.name, parent_id: newCat.parent_id ? Number(newCat.parent_id) : null })
    setNewCat({ name: '', parent_id: '' })
    setShowAddCat(false)
    loadMeta()
  }

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault()
    // @ts-ignore
    await window.db.invoke('add-brand', newBrand)
    setNewBrand('')
    setShowAddBrand(false)
    loadMeta()
  }

  const deleteCategory = async (id: number) => {
    // @ts-ignore
    await window.db.invoke('delete-category', id)
    loadMeta()
  }

  const deleteBrand = async (id: number) => {
    // @ts-ignore
    await window.db.invoke('delete-brand', id)
    loadMeta()
  }

  const filtered = (products || []).filter((p: any) =>
    (p.name || '').toLowerCase().includes(search.toLowerCase()) ||
    (p.barcode || '').includes(search) ||
    (p.item_code || '').includes(search)
  )
  const parentCategories = categories.filter(c => !c.parent_id)
  const inp = 'w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 font-medium text-brand-dark bg-gray-50'

  return (
    <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 h-full flex flex-col relative z-0">
      <div className="flex justify-between items-center mb-6 shrink-0">
        <div>
          <h2 className="text-xl font-bold text-brand-dark">Product Master</h2>
          <p className="text-sm text-gray-500">Manage catalog, categories and brands.</p>
        </div>
        <div className="flex space-x-3">
          <div className="flex bg-gray-100 rounded-xl p-1">
            <button onClick={() => setActiveTab('products')} className={`px-4 py-1.5 rounded-lg text-sm font-bold ${activeTab === 'products' ? 'bg-white shadow-sm text-brand-dark' : 'text-gray-500'}`}>Products</button>
            <button onClick={() => setActiveTab('categories')} className={`px-4 py-1.5 rounded-lg text-sm font-bold ${activeTab === 'categories' ? 'bg-white shadow-sm text-brand-dark' : 'text-gray-500'}`}>Categories</button>
            <button onClick={() => setActiveTab('brands')} className={`px-4 py-1.5 rounded-lg text-sm font-bold ${activeTab === 'brands' ? 'bg-white shadow-sm text-brand-dark' : 'text-gray-500'}`}>Brands</button>
          </div>
          {activeTab === 'products' && (
            <>
              <button 
                onClick={() => window.dispatchEvent(new CustomEvent('navigate', { detail: 'price_list' }))}
                className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-4 py-2 rounded-full font-bold flex items-center hover:bg-indigo-100 transition-colors shadow-sm"
                title="View, Print (A4) or Export Product Price List with discounts"
              >
                <FileText size={18} className="mr-2" /> Price List (A4 / PDF)
              </button>
              <button onClick={() => { setEditingProductId(null); setNewProduct({ ...EMPTY_PRODUCT }); setShowAdd(true) }} className="bg-brand-primary text-white px-5 py-2 rounded-full font-bold flex items-center hover:bg-brand-secondary transition-colors">
                <Plus size={18} className="mr-2" /> New Product
              </button>
            </>
          )}
          {activeTab === 'categories' && (
            <button onClick={() => setShowAddCat(true)} className="bg-brand-primary text-white px-5 py-2 rounded-full font-bold flex items-center hover:bg-brand-secondary transition-colors">
              <Plus size={18} className="mr-2" /> New Category
            </button>
          )}
          {activeTab === 'brands' && (
            <button onClick={() => setShowAddBrand(true)} className="bg-brand-primary text-white px-5 py-2 rounded-full font-bold flex items-center hover:bg-brand-secondary transition-colors">
              <Plus size={18} className="mr-2" /> New Brand
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showAdd && createPortal((
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-brand-dark text-xl flex items-center">
                <Package size={24} className="mr-3 text-brand-primary"/>
                {editingProductId ? 'Edit Product' : 'New Product'}
              </h3>
              <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-red-500"><X size={24}/></button>
            </div>

            <form onSubmit={handleAddProduct} className="space-y-6">
              {/* Image + Name */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Product Name *</label>
                  <input type="text" className={inp} value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required autoFocus />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Product Image</label>
                  <div className="flex items-center gap-2">
                    {newProduct.image_data && <img src={newProduct.image_data} alt="" className="w-10 h-10 object-cover rounded-lg border border-gray-200 shrink-0" />}
                    <input type="file" accept="image/*" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-500 bg-gray-50" onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) { const r = new FileReader(); r.onloadend = () => setNewProduct({...newProduct, image_data: r.result as string}); r.readAsDataURL(file) }
                    }} />
                  </div>
                </div>
              </div>

              {/* Barcode / Item Code / Size / Color */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Barcode</label>
                  <div className="flex">
                    <input type="text" className="w-full border border-gray-200 rounded-l-xl px-3 py-3 outline-none font-medium text-brand-dark bg-gray-50 text-sm" value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} />
                    <button type="button" onClick={() => setNewProduct({...newProduct, barcode: '8' + Math.floor(Math.random()*100000000000)})} className="bg-gray-200 px-3 rounded-r-xl text-xs font-bold text-gray-600 hover:bg-gray-300">Gen</button>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Item Code</label>
                  <div className="flex">
                    <input type="text" className="w-full border border-gray-200 rounded-l-xl px-3 py-3 outline-none font-medium text-brand-dark bg-gray-50 text-sm" value={newProduct.item_code} onChange={e => setNewProduct({...newProduct, item_code: e.target.value})} />
                    <button type="button" onClick={() => setNewProduct({...newProduct, item_code: 'ITM-' + Math.floor(Math.random()*10000)})} className="bg-gray-200 px-3 rounded-r-xl text-xs font-bold text-gray-600 hover:bg-gray-300">Gen</button>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Size (Optional)</label>
                  <input type="text" placeholder="e.g. XL, 3-6M" className={inp} value={newProduct.size} onChange={e => setNewProduct({...newProduct, size: e.target.value})} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Color (Optional)</label>
                  <input type="text" placeholder="e.g. Red" className={inp} value={newProduct.color} onChange={e => setNewProduct({...newProduct, color: e.target.value})} />
                </div>
              </div>

              {/* Category / Sub / Brand / Supplier */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Category</label>
                  <select className={inp + ' bg-white'} value={newProduct.category_id} onChange={e => setNewProduct({...newProduct, category_id: e.target.value, sub_category_id: ''})}>
                    <option value="">None</option>
                    {parentCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Sub Category</label>
                  <select className={inp + ' bg-white disabled:opacity-50'} disabled={!newProduct.category_id} value={newProduct.sub_category_id} onChange={e => setNewProduct({...newProduct, sub_category_id: e.target.value})}>
                    <option value="">None</option>
                    {categories.filter(c => String(c.parent_id) === String(newProduct.category_id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Brand</label>
                  <select className={inp + ' bg-white'} value={newProduct.brand_id} onChange={e => setNewProduct({...newProduct, brand_id: e.target.value})}>
                    <option value="">None</option>
                    {brands.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Supplier</label>
                  <select className={inp + ' bg-white'} value={newProduct.supplier_id} onChange={e => setNewProduct({...newProduct, supplier_id: e.target.value})}>
                    <option value="">None</option>
                    {suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Pricing / Stock / Expiry */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-4 border-t border-gray-100">
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Cost Price (Rs)</label>
                  <input type="number" className={inp} value={newProduct.cost_price || ''} onChange={e => setNewProduct({...newProduct, cost_price: Number(e.target.value)})} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-brand-primary mb-1 block">Sale Price (Rs) *</label>
                  <input type="number" className="w-full border border-brand-primary/30 rounded-xl px-4 py-3 outline-none font-bold text-brand-primary bg-brand-primary/5" value={newProduct.price || ''} onChange={e => setNewProduct({...newProduct, price: Number(e.target.value)})} required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Stock *</label>
                  <input type="number" className={inp} value={newProduct.stock || ''} onChange={e => setNewProduct({...newProduct, stock: Number(e.target.value)})} required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 mb-1 block">Low Stock Alert</label>
                  <input type="number" className={inp} value={newProduct.low_stock_alert} onChange={e => setNewProduct({...newProduct, low_stock_alert: Number(e.target.value)})} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-amber-600 mb-1 block">Expiry Date</label>
                  <input type="date" className="w-full border border-amber-200 rounded-xl px-4 py-3 outline-none font-medium text-amber-900 bg-amber-50" value={newProduct.expiry_date} onChange={e => setNewProduct({...newProduct, expiry_date: e.target.value})} />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-6 py-3 rounded-full font-bold text-gray-500 hover:bg-gray-100">Cancel</button>
                <button type="submit" className="bg-brand-primary text-white px-8 py-3 rounded-full font-bold hover:bg-brand-secondary shadow-lg shadow-brand-primary/30">Save Product</button>
              </div>
            </form>
          </div>
        </div>
      ), document.body)}

      {/* Add Category Modal */}
      {showAddCat && createPortal((
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-brand-dark text-xl flex items-center"><Layers size={24} className="mr-3 text-brand-primary"/> Add Category</h3>
              <button onClick={() => setShowAddCat(false)} className="text-gray-400 hover:text-red-500"><X size={24}/></button>
            </div>
            <form onSubmit={handleAddCategory} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Category Name</label>
                <input type="text" className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary bg-white text-lg font-bold" value={newCat.name} onChange={e => setNewCat({...newCat, name: e.target.value})} required autoFocus />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Parent Category (Optional)</label>
                <select className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary bg-white text-lg font-bold" value={newCat.parent_id} onChange={e => setNewCat({...newCat, parent_id: e.target.value})}>
                  <option value="">None (Top Level)</option>
                  {parentCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <button type="submit" className="w-full mt-4 bg-brand-primary text-white py-4 rounded-xl font-bold text-lg hover:bg-brand-secondary shadow-lg shadow-brand-primary/30">Save Category</button>
            </form>
          </div>
        </div>
      ), document.body)}

      {/* Add Brand Modal */}
      {showAddBrand && createPortal((
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-brand-dark text-xl flex items-center"><Briefcase size={24} className="mr-3 text-brand-primary"/> Add Brand</h3>
              <button onClick={() => setShowAddBrand(false)} className="text-gray-400 hover:text-red-500"><X size={24}/></button>
            </div>
            <form onSubmit={handleAddBrand} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Brand Name</label>
                <input type="text" className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary bg-white text-lg font-bold" value={newBrand} onChange={e => setNewBrand(e.target.value)} required autoFocus />
              </div>
              <button type="submit" className="w-full mt-4 bg-brand-primary text-white py-4 rounded-xl font-bold text-lg hover:bg-brand-secondary shadow-lg shadow-brand-primary/30">Save Brand</button>
            </form>
          </div>
        </div>
      ), document.body)}

      {/* Product Detail Modal */}
      {activeProduct && createPortal((
        <div className="fixed inset-0 bg-black/60 z-[90] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl flex flex-col overflow-hidden">
            <div className="p-6 border-b border-gray-200 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="font-black text-2xl text-brand-dark">{activeProduct.name}</h3>
                <p className="text-sm text-gray-500 font-mono mt-1">
                  {activeProduct.item_code && <span>Code: {activeProduct.item_code} | </span>}
                  {activeProduct.barcode && <span>Barcode: {activeProduct.barcode}</span>}
                </p>
              </div>
              <div className="flex items-center space-x-3">
                {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                  <>
                    <button onClick={handleEditProduct} className="text-gray-500 hover:text-brand-primary bg-white px-4 py-2 rounded-xl border border-gray-200 font-bold text-sm shadow-sm">Edit</button>
                    <button onClick={() => handleDeleteProduct(activeProduct.id)} className="text-gray-500 hover:text-red-500 bg-white px-4 py-2 rounded-xl border border-gray-200 font-bold text-sm shadow-sm">Delete</button>
                  </>
                )}
                <button onClick={() => setActiveProduct(null)} className="text-gray-400 hover:text-red-500 bg-white p-2 rounded-full border border-gray-200"><X size={20}/></button>
              </div>
            </div>
            <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase">Sale Price</p>
                <p className="text-xl font-black text-brand-primary">Rs. {activeProduct.price}</p>
              </div>
              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase">Cost</p>
                <p className="text-xl font-black text-gray-600">Rs. {activeProduct.cost_price}</p>
              </div>
              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase">Stock</p>
                <p className="text-xl font-black text-emerald-600">{activeProduct.stock}</p>
              </div>
              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase">Category</p>
                <p className="text-lg font-bold text-brand-dark">{activeProduct.category_name || 'N/A'}</p>
              </div>
              {activeProduct.size && (
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <p className="text-xs font-bold text-gray-400 uppercase">Size</p>
                  <p className="text-lg font-bold text-brand-dark">{activeProduct.size}</p>
                </div>
              )}
              {activeProduct.color && (
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <p className="text-xs font-bold text-gray-400 uppercase">Color</p>
                  <p className="text-lg font-bold text-brand-dark">{activeProduct.color}</p>
                </div>
              )}
              {activeProduct.expiry_date && (
                <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100">
                  <p className="text-xs font-bold text-amber-500 uppercase">Expiry Date</p>
                  <p className="text-lg font-bold text-amber-700">{activeProduct.expiry_date}</p>
                </div>
              )}
              {activeProduct.image_data && (
                <div className="col-span-2 sm:col-span-4">
                  <img src={activeProduct.image_data} alt={activeProduct.name} className="h-32 object-contain rounded-xl border border-gray-100" />
                </div>
              )}
            </div>
          </div>
        </div>
      ), document.body)}

      {activeTab === 'products' && (
        <>
          <div className="relative mb-4 shrink-0 mt-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input type="text" placeholder="Search by name, barcode or item code..." className="w-full pl-11 pr-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 text-sm font-medium" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="flex-1 overflow-auto border border-gray-100 rounded-xl bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 sticky top-0 shadow-sm z-10">
                <tr>
                  <th className="p-4 font-bold text-gray-500 border-b border-gray-100">Product</th>
                  <th className="p-4 font-bold text-gray-500 border-b border-gray-100">Code / Barcode</th>
                  <th className="p-4 font-bold text-gray-500 border-b border-gray-100">Category</th>
                  <th className="p-4 font-bold text-gray-500 border-b border-gray-100 text-right">Cost</th>
                  <th className="p-4 font-bold text-gray-500 border-b border-gray-100 text-right">Price</th>
                  <th className="p-4 font-bold text-gray-500 border-b border-gray-100 text-right">Stock</th>
                  {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                    <th className="p-4 font-bold text-gray-500 border-b border-gray-100 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((p: any) => (
                  <tr key={p.id} onClick={() => setActiveProduct(p)} className="hover:bg-brand-primary/5 cursor-pointer transition-colors group">
                    <td className="p-4 font-bold text-brand-dark">
                      <div className="flex items-center gap-2">
                        {p.image_data
                          ? <img src={p.image_data} alt="" className="w-8 h-8 object-cover rounded-lg border border-gray-100 shrink-0" />
                          : <Package size={16} className="text-brand-primary opacity-40 group-hover:opacity-100 shrink-0" />
                        }
                        <span>{p.name}</span>
                        {p.size && <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-bold">{p.size}</span>}
                        {p.color && <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-bold">{p.color}</span>}
                      </div>
                    </td>
                    <td className="p-4 text-gray-500 font-mono text-[10px]">
                      <div>{p.item_code || '-'}</div>
                      <div className="text-gray-400">{p.barcode || '-'}</div>
                    </td>
                    <td className="p-4 text-gray-500">{p.category_name || '-'}</td>
                    <td className="p-4 text-right font-medium text-gray-600">Rs. {p.cost_price}</td>
                    <td className="p-4 text-right font-bold text-brand-dark">Rs. {p.price}</td>
                    <td className="p-4 text-right">
                      <span className={`font-bold ${p.stock <= (p.low_stock_alert || 5) ? 'text-red-500' : 'text-emerald-600'}`}>{p.stock}</span>
                    </td>
                    {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                      <td className="p-4 text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-end space-x-2">
                          <button onClick={() => handleEditProduct(p)} className="text-gray-400 hover:text-brand-primary bg-white p-1.5 rounded-lg border border-gray-100 shadow-sm">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          </button>
                          <button onClick={() => handleDeleteProduct(p.id)} className="text-gray-400 hover:text-red-500 bg-white p-1.5 rounded-lg border border-gray-100 shadow-sm">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {activeTab === 'categories' && (
        <div className="flex-1 border border-gray-100 rounded-2xl overflow-y-auto bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 sticky top-0 shadow-sm z-10">
              <tr>
                <th className="p-4 font-bold text-gray-500 border-b border-gray-100">Category Name</th>
                <th className="p-4 font-bold text-gray-500 border-b border-gray-100">Level</th>
                <th className="p-4 font-bold text-gray-500 border-b border-gray-100 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {categories.map((c: any) => (
                <tr key={c.id} className="hover:bg-gray-50/50">
                  <td className="p-4 font-bold text-brand-dark flex items-center">
                    {c.parent_id ? <span className="text-gray-300 mr-4">↳</span> : <Layers size={16} className="text-brand-primary opacity-50 mr-3" />}
                    {c.name}
                  </td>
                  <td className="p-4 text-gray-500 text-xs uppercase font-bold">{c.parent_id ? 'Sub-Category' : 'Parent'}</td>
                  <td className="p-4 text-right">
                    <button onClick={() => deleteCategory(c.id)} className="text-gray-400 hover:text-red-500"><Trash2 size={16}/></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'brands' && (
        <div className="flex-1 border border-gray-100 rounded-2xl overflow-y-auto bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 sticky top-0 shadow-sm z-10">
              <tr>
                <th className="p-4 font-bold text-gray-500 border-b border-gray-100">Brand Name</th>
                <th className="p-4 font-bold text-gray-500 border-b border-gray-100 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {brands.map((b: any) => (
                <tr key={b.id} className="hover:bg-gray-50/50">
                  <td className="p-4 font-bold text-brand-dark flex items-center">
                    <Briefcase size={16} className="text-brand-primary opacity-50 mr-3" />
                    {b.name}
                  </td>
                  <td className="p-4 text-right">
                    <button onClick={() => deleteBrand(b.id)} className="text-gray-400 hover:text-red-500"><Trash2 size={16}/></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
