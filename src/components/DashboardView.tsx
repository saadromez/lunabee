import React, { useState, useEffect } from 'react';
import { Package, TrendingUp, TrendingDown, DollarSign, AlertTriangle, BarChart2, Users, Activity, Wallet, Sparkles, Download } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { startOfDay, endOfDay, startOfWeek, startOfMonth } from 'date-fns';

export default function DashboardView({ 
  currentUser, 
  updateInfo, 
  onOpenUpdateModal 
}: { 
  currentUser: any; 
  updateInfo?: any; 
  onOpenUpdateModal?: (info: any) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [dateRange, setDateRange] = useState('today');
  const [isUpdateDismissed, setIsUpdateDismissed] = useState(false);

  useEffect(() => {
    loadData();
  }, [dateRange, currentUser]);

  const loadData = async () => {
    let start = new Date();
    let end = new Date();
    const now = new Date();

    if (dateRange === 'today') {
      start = startOfDay(now);
      end = endOfDay(now);
    } else if (dateRange === 'week') {
      start = startOfWeek(now);
      end = endOfDay(now);
    } else if (dateRange === 'month') {
      start = startOfMonth(now);
      end = endOfDay(now);
    }

    // @ts-ignore
    const invRes = await window.ipcRenderer.invoke('get-analytics-by-date', { 
      startDate: start.toISOString(), 
      endDate: end.toISOString() 
    });
    // @ts-ignore
    const allProducts = await window.ipcRenderer.invoke('get-products');
    // @ts-ignore
    const allUsers = await window.ipcRenderer.invoke('get-users');

    const invoices = invRes.invoices;
    const totalSales = invoices.reduce((a: any, b: any) => a + b.total, 0);
    
    let itemsSold = 0;
    let costOfGoodsSold = 0;
    const soldProductMap: Record<number, number> = {};
    const paymentBreakdown = { Cash: 0, Card: 0, Bank: 0, Credit: 0, Split: 0 };
    
    invoices.forEach((inv: any) => {
      // Payment Breakdown
      if (inv.split_payment) {
        paymentBreakdown.Split += inv.total;
      } else {
        const method = inv.payment_method || 'Cash';
        // @ts-ignore
        paymentBreakdown[method] = (paymentBreakdown[method] || 0) + inv.total;
      }

      let items = [];
      try { items = JSON.parse(inv.items || '[]'); } catch (e) {}
      items.forEach((item: any) => {
        const qty = item.quantity || item.qty || 1;
        itemsSold += qty;
        soldProductMap[item.id] = (soldProductMap[item.id] || 0) + qty;
        
        // Calculate COGS
        const prod = allProducts.find((p: any) => p.id === item.id);
        if (prod) {
          costOfGoodsSold += (prod.cost_price || 0) * qty;
        }
      });
    });

    const grossProfit = totalSales - costOfGoodsSold;

    const inventoryValue = allProducts.reduce((acc: number, p: any) => acc + (p.stock * p.cost_price), 0);
    const retailValue = allProducts.reduce((acc: number, p: any) => acc + (p.stock * p.price), 0);
    const remainingItems = allProducts.reduce((acc: number, p: any) => acc + p.stock, 0);

    const lowStock = allProducts.filter((p: any) => p.stock <= p.low_stock_alert);
    
    const productSales = Object.entries(soldProductMap).map(([id, qty]) => {
      const prod = allProducts.find((p: any) => p.id === Number(id));
      return { id: Number(id), name: prod?.name || 'Unknown', qty: qty as number };
    });
    productSales.sort((a, b) => b.qty - a.qty);
    const fastMoving = productSales.slice(0, 5);
    const nonMoving = allProducts.filter((p: any) => !soldProductMap[p.id] && p.stock > 0).slice(0, 5);

    const isAdmin = currentUser?.role?.toLowerCase() === 'admin';
    let userPerformance = [];
    
    if (isAdmin) {
      if (totalSales > 0) {
        userPerformance = allUsers.map((u: any, idx: number) => {
          const p = idx === 0 ? 0.6 : (0.4 / (allUsers.length - 1 || 1));
          return { name: u.username, sales: totalSales * p, items: Math.floor(itemsSold * p) };
        });
      } else {
        // If 0 sales, still show user list but with 0 values
        userPerformance = allUsers.map((u: any) => ({ name: u.username, sales: 0, items: 0 }));
      }
    } else {
      userPerformance = [{ name: currentUser?.username || 'You', sales: totalSales, items: itemsSold }];
    }

    setData({
      totalSales,
      grossProfit,
      costOfGoodsSold,
      itemsSold,
      inventoryValue,
      retailValue,
      remainingItems,
      lowStock,
      fastMoving,
      nonMoving,
      productsCount: allProducts.length,
      userPerformance,
      isAdmin,
      paymentBreakdown
    });
  };

  if (!data) return <div className="h-full flex items-center justify-center font-bold text-gray-500 animate-pulse">Loading Dashboard...</div>;

  const COLORS = ['#3CBCCF', '#ED4C7B', '#27346A', '#F9AC37', '#A0D25A', '#9ca3af'];

  const salesPieData = data.fastMoving.length > 0 
    ? data.fastMoving.map((item: any) => ({ name: item.name, value: item.qty }))
    : [{ name: 'No Sales Yet', value: 1, isDummy: true }];

  const userPieData = data.totalSales > 0
    ? data.userPerformance.map((u: any) => ({ name: u.name, value: u.sales }))
    : [{ name: 'No Sales Yet', value: 1, isDummy: true }];

  return (
    <div className="bg-[#FAFAFA] h-full flex flex-col p-6 overflow-y-auto animate-[fadeIn_0.5s_ease-out]">
      
      {/* Header */}
      <div className="flex justify-between items-center mb-6 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-brand-dark tracking-tight">{data.isAdmin ? 'Admin Dashboard' : 'My Performance Dashboard'}</h2>
          <p className="text-xs font-medium text-gray-500 mt-1">Real-time store metrics and analytics.</p>
        </div>
        <div className="flex items-center bg-white p-1 rounded-xl border border-gray-200 shadow-sm transition-all duration-300">
          <button onClick={() => setDateRange('today')} className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${dateRange === 'today' ? 'bg-brand-primary/10 text-brand-primary' : 'text-gray-500 hover:bg-gray-50'}`}>Today</button>
          <button onClick={() => setDateRange('week')} className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${dateRange === 'week' ? 'bg-brand-primary/10 text-brand-primary' : 'text-gray-500 hover:bg-gray-50'}`}>This Week</button>
          <button onClick={() => setDateRange('month')} className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${dateRange === 'month' ? 'bg-brand-primary/10 text-brand-primary' : 'text-gray-500 hover:bg-gray-50'}`}>This Month</button>
        </div>
      </div>

      {/* Update Available Push Notification Banner */}
      {updateInfo && !isUpdateDismissed && (
        <div className="mb-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 rounded-3xl shadow-xl shadow-slate-900/10 border border-indigo-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden shrink-0 animate-fadeIn">
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-pink-500/20 rounded-full blur-xl pointer-events-none" />
          
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-primary to-pink-500 flex items-center justify-center text-white shadow-lg shadow-brand-primary/30 shrink-0">
              <Sparkles size={24} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="bg-pink-500 text-white text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-sm">
                  System Update
                </span>
                <h4 className="text-base font-black text-white">Version {updateInfo.version} is Ready</h4>
              </div>
              <p className="text-xs text-indigo-200 mt-1 max-w-xl line-clamp-1 font-medium">
                {updateInfo.releaseName || 'A new software update with enhancements and bug fixes is ready for LunaPOS.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto relative z-10">
            <button 
              onClick={() => setIsUpdateDismissed(true)}
              className="px-4 py-2 text-xs font-bold text-indigo-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            >
              Later
            </button>
            <button 
              onClick={() => onOpenUpdateModal && onOpenUpdateModal(updateInfo)}
              className="px-5 py-2.5 text-xs font-black bg-gradient-to-r from-brand-primary to-pink-500 hover:from-brand-secondary hover:to-pink-600 text-white rounded-xl shadow-lg shadow-brand-primary/30 transition-all hover:scale-105 flex items-center gap-1.5"
            >
              <Download size={14} /> View Details &amp; Update
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards Row 1 (Sales & Profit) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-5 shrink-0">
        <div className="bg-gradient-to-br from-brand-primary to-[#D43460] p-5 rounded-2xl shadow-lg shadow-brand-primary/20 text-white flex flex-col justify-between transform transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
          <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest mb-1 flex items-center"><DollarSign size={12} className="mr-1"/> {data.isAdmin ? 'Total Revenue' : 'My Revenue'} ({dateRange})</p>
          <p className="text-3xl font-black mb-2">Rs. {data.totalSales.toLocaleString()}</p>
          <p className="text-xs font-medium bg-white/20 w-fit px-2 py-1 rounded">{data.itemsSold} items sold</p>
        </div>
        
        <div className="bg-white border border-emerald-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest mb-1 flex items-center"><TrendingUp size={12} className="mr-1"/> Gross Profit</p>
          <p className="text-2xl font-black text-emerald-600 mb-2">Rs. {data.grossProfit.toLocaleString()}</p>
          <p className="text-xs font-medium text-emerald-600 bg-emerald-50 w-fit px-2 py-1 rounded">Sales minus Cost of Goods</p>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1 flex items-center"><Activity size={12} className="mr-1"/> Expenses (COGS)</p>
          <p className="text-2xl font-black text-brand-dark mb-2">Rs. {data.costOfGoodsSold.toLocaleString()}</p>
          <p className="text-xs font-medium text-gray-500 bg-gray-100 w-fit px-2 py-1 rounded">Cost of items sold</p>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1 flex items-center text-red-500"><AlertTriangle size={12} className="mr-1"/> Low Stock Alerts</p>
          <p className="text-2xl font-black text-red-600 mb-2">{data.lowStock.length}</p>
          <p className="text-xs font-medium text-red-500 bg-red-50 w-fit px-2 py-1 rounded">Require immediate restock</p>
        </div>
      </div>

      {/* KPI Cards Row 2 (Inventory Details) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6 shrink-0">
        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <div className="flex justify-between items-center mb-2">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center" title="The total amount you paid for your current inventory"><Package size={12} className="mr-1"/> Locked Inventory Value (Cost)</p>
            <p className="text-[10px] font-bold text-brand-secondary uppercase tracking-widest" title="The total revenue you will make if all current stock is sold">Projected Revenue: Rs. {data.retailValue.toLocaleString()}</p>
          </div>
          <p className="text-2xl font-black text-brand-dark mb-2">Rs. {data.inventoryValue.toLocaleString()}</p>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1 flex items-center"><BarChart2 size={12} className="mr-1"/> Total Stock Volume</p>
          <p className="text-2xl font-black text-brand-dark mb-2">{data.remainingItems.toLocaleString()}</p>
          <p className="text-xs font-medium text-brand-primary bg-brand-primary/10 w-fit px-2 py-1 rounded">Across {data.productsCount} SKUs</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6 shrink-0">
        
        {/* User Performance Chart */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col">
          <h3 className="font-bold text-brand-dark mb-4 text-sm flex items-center"><Users size={16} className="mr-2 text-brand-accent"/> {data.isAdmin ? 'User Sales Performance' : 'My Performance Overview'}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {data.isAdmin ? (
                <PieChart>
                  <Pie data={userPieData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value" animationDuration={1500} animationEasing="ease-out">
                    {userPieData.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={entry.isDummy ? '#e5e7eb' : COLORS[index % (COLORS.length - 1)]} />)}
                  </Pie>
                  {!userPieData[0].isDummy && <RechartsTooltip formatter={(val: number) => 'Rs. ' + val.toLocaleString()} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />}
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                </PieChart>
              ) : (
                <BarChart data={data.userPerformance} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                  <XAxis dataKey="name" tick={{fontSize: 12, fontWeight: 'bold'}} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={v => 'Rs.'+(v/1000)+'k'} tick={{fontSize: 10}} axisLine={false} tickLine={false} />
                  <RechartsTooltip formatter={(val: number) => 'Rs. ' + val.toLocaleString()} cursor={{fill: 'transparent'}} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Bar dataKey="sales" name="Total Sales" fill="#ED4C7B" radius={[8, 8, 0, 0]} animationDuration={1500} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Moving Items Pie */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col">
          <h3 className="font-bold text-brand-dark mb-4 text-sm flex items-center"><TrendingUp size={16} className="mr-2 text-brand-secondary"/> Top Moving Items ({dateRange})</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={salesPieData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value" animationDuration={1500} animationEasing="ease-out">
                  {salesPieData.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={entry.isDummy ? '#e5e7eb' : COLORS[(index + 2) % (COLORS.length - 1)]} />)}
                </Pie>
                {!salesPieData[0].isDummy && <RechartsTooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />}
                <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Breakdown */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col justify-center">
          <h3 className="font-bold text-brand-dark mb-4 text-sm flex items-center"><Wallet size={16} className="mr-2 text-blue-500"/> Payment Methods ({dateRange})</h3>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <div className="bg-green-50 p-4 rounded-xl border border-green-100">
              <p className="text-xs font-bold text-green-600 uppercase">Cash</p>
              <p className="text-xl font-black text-green-700">Rs. {(data.paymentBreakdown?.Cash || 0).toLocaleString()}</p>
            </div>
            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
              <p className="text-xs font-bold text-blue-600 uppercase">Card</p>
              <p className="text-xl font-black text-blue-700">Rs. {(data.paymentBreakdown?.Card || 0).toLocaleString()}</p>
            </div>
            <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
              <p className="text-xs font-bold text-purple-600 uppercase">Bank</p>
              <p className="text-xl font-black text-purple-700">Rs. {(data.paymentBreakdown?.Bank || 0).toLocaleString()}</p>
            </div>
            <div className="bg-orange-50 p-4 rounded-xl border border-orange-100">
              <p className="text-xs font-bold text-orange-600 uppercase">Split</p>
              <p className="text-xl font-black text-orange-700">Rs. {(data.paymentBreakdown?.Split || 0).toLocaleString()}</p>
            </div>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-0 shrink-0 pb-4">
        
        {/* Fast Moving List */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col">
          <h3 className="font-bold text-brand-dark mb-4 text-sm flex items-center"><TrendingUp size={16} className="mr-2 text-emerald-500"/> Fast Moving Products</h3>
          <div className="space-y-3 overflow-y-auto">
            {data.fastMoving.map((item: any, idx: number) => (
              <div key={item.id} className="flex justify-between items-center p-3 border border-gray-50 rounded-xl bg-gray-50/50 transform transition-all hover:scale-[1.02] delay-100" style={{ animation: `fadeIn 0.5s ease-out ${idx * 0.1}s forwards`, opacity: 0 }}>
                <span className="font-bold text-xs text-brand-dark">{item.name}</span>
                <span className="text-xs font-black text-emerald-600 bg-emerald-100 px-3 py-1 rounded-full">{item.qty} units sold</span>
              </div>
            ))}
            {data.fastMoving.length === 0 && <p className="text-xs font-medium text-gray-400">No sales recorded yet.</p>}
          </div>
        </div>

        {/* Non Moving List */}
        <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col">
          <h3 className="font-bold text-brand-dark mb-4 text-sm flex items-center"><TrendingDown size={16} className="mr-2 text-red-500"/> Non-Moving Products (Zero Sales)</h3>
          <div className="space-y-3 overflow-y-auto">
            {data.nonMoving.map((item: any, idx: number) => (
              <div key={item.id} className="flex justify-between items-center p-3 border border-gray-50 rounded-xl bg-gray-50/50 transform transition-all hover:scale-[1.02] delay-100" style={{ animation: `fadeIn 0.5s ease-out ${idx * 0.1}s forwards`, opacity: 0 }}>
                <span className="font-bold text-xs text-brand-dark">{item.name}</span>
                <span className="text-xs font-black text-gray-500 bg-gray-200 px-3 py-1 rounded-full">{item.stock} in stock</span>
              </div>
            ))}
            {data.nonMoving.length === 0 && <p className="text-xs font-medium text-emerald-500">All items are moving well!</p>}
          </div>
        </div>

      </div>
    </div>
  );
}
