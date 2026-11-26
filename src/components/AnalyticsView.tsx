import React, { useState, useEffect } from 'react';
import { Calendar, TrendingUp, TrendingDown, DollarSign, Package, AlertCircle, Ghost, ArrowUpRight, MoreHorizontal, Download, Wallet } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { subDays, startOfDay, endOfDay, startOfWeek, startOfMonth, startOfYear } from 'date-fns';

export default function AnalyticsView() {
  const [data, setData] = useState<any>(null);
  const [dateRange, setDateRange] = useState('month');
  
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [error, setError] = useState<string|null>(null);

  useEffect(() => {
    loadData();
  }, [dateRange, customStart, customEnd]);

  const loadData = async () => {
    setError(null);
    try {
      let start = new Date();
      let end = new Date();

      const now = new Date();
      if (dateRange === 'today') {
        start = startOfDay(now);
        end = endOfDay(now);
      } else if (dateRange === 'yesterday') {
        start = startOfDay(subDays(now, 1));
        end = endOfDay(subDays(now, 1));
      } else if (dateRange === 'week') {
        start = startOfWeek(now);
        end = endOfDay(now);
      } else if (dateRange === 'month') {
        start = startOfMonth(now);
        end = endOfDay(now);
      } else if (dateRange === '3month') {
        start = startOfMonth(subDays(now, 90));
        end = endOfDay(now);
      } else if (dateRange === 'year') {
        start = startOfYear(now);
        end = endOfDay(now);
      } else if (dateRange === 'custom') {
        if (!customStart || !customEnd) return;
        start = startOfDay(new Date(customStart));
        end = endOfDay(new Date(customEnd));
      }

      // @ts-ignore
      const res = await window.ipcRenderer.invoke('get-analytics-by-date', { 
        startDate: start.toISOString(), 
        endDate: end.toISOString() 
      });
      
      // @ts-ignore
      const babyRes = await window.ipcRenderer.invoke('get-baby-analytics');

      setData({
        invoices: res?.invoices || [],
        transactions: res?.transactions || [],
        ...(babyRes || { deadStock: [], marginProducts: [], totalRevenue: 0, totalCogs: 0 })
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to load analytics');
      // Set empty data so UI still renders
      setData({ invoices: [], transactions: [], deadStock: [], marginProducts: [], totalRevenue: 0, totalCogs: 0 });
    }
  };

  if (!data) return <div className="h-full flex items-center justify-center font-bold text-gray-500 animate-pulse">Loading Analytics...</div>;
  if (error) return <div className="h-full flex items-center justify-center flex-col gap-3 text-red-400"><AlertCircle size={36}/><p className="font-bold">{error}</p><button onClick={loadData} className="text-sm bg-brand-primary text-white px-4 py-2 rounded-xl font-bold">Retry</button></div>;

  const totalRevenue = data.invoices.reduce((a: any, b: any) => a + b.total, 0);
  // Estimate COGS from total / 1.5 as fallback if we don't map items
  const estimatedCogs = totalRevenue * 0.7; 
  const grossProfit = totalRevenue - estimatedCogs;
  const overallMargin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
  const deadStockValue = data.deadStock.reduce((acc: number, item: any) => acc + (item.stock * item.cost_price), 0);

  // Group invoices by day for chart
  const chartDataMap: Record<string, number> = {};
  data.invoices.forEach((inv: any) => {
    const d = new Date(inv.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    chartDataMap[d] = (chartDataMap[d] || 0) + inv.total;
  });
  const chartData = Object.keys(chartDataMap).map(k => ({ name: k, total: chartDataMap[k] }));

  return (
    <div className="bg-[#FAFAFA] p-6 h-full flex flex-col overflow-y-auto">
      
      <div className="flex justify-between items-center mb-6 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-brand-dark tracking-tight">Analytics Dashboard</h2>
          <p className="text-xs font-medium text-gray-500 mt-1">Real-time insights and enterprise reporting.</p>
        </div>
        
        <div className="flex items-center space-x-3 bg-white p-2 rounded-xl border border-gray-200 shadow-sm">
          <select 
            className="bg-transparent text-sm font-bold text-brand-dark outline-none cursor-pointer pr-4 border-r border-gray-100"
            value={dateRange}
            onChange={e => setDateRange(e.target.value)}
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="3month">Last 3 Months</option>
            <option value="year">This Year</option>
            <option value="custom">Custom Range</option>
          </select>

          {dateRange === 'custom' && (
            <div className="flex items-center space-x-2 px-2">
              <input type="date" className="text-xs font-bold outline-none text-gray-500" value={customStart} onChange={e => setCustomStart(e.target.value)} />
              <span className="text-gray-300">-</span>
              <input type="date" className="text-xs font-bold outline-none text-gray-500" value={customEnd} onChange={e => setCustomEnd(e.target.value)} />
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 shrink-0">
        
        <div className="bg-brand-dark border border-brand-dark p-5 rounded-2xl shadow-xl shadow-brand-dark/20 text-white flex flex-col justify-between transform transition-all hover:-translate-y-1">
          <div className="flex justify-between items-start mb-4">
            <h3 className="font-semibold opacity-80">Total Revenue</h3>
            <div className="bg-white/10 p-2 rounded-full"><DollarSign size={16} /></div>
          </div>
          <div>
            <p className="text-3xl font-black mb-2 tracking-tight">Rs. {totalRevenue.toLocaleString()}</p>
            <div className="flex items-center gap-1.5 text-xs font-medium bg-white/10 w-fit px-3 py-1.5 rounded-md">
              <TrendingUp size={12} />
              <span>Based on {data.invoices.length} invoices</span>
            </div>
          </div>
        </div>
        
        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all hover:-translate-y-1">
          <div className="flex justify-between items-start mb-4">
            <h3 className="font-semibold text-gray-800">Gross Profit (Est.)</h3>
            <div className="border border-gray-100 p-2 rounded-full text-brand-secondary"><TrendingUp size={16}/></div>
          </div>
          <div>
            <p className="text-2xl font-black text-brand-dark mb-2 tracking-tight">Rs. {grossProfit.toLocaleString()}</p>
            <div className="flex items-center gap-1.5 text-xs font-medium text-brand-secondary bg-brand-secondary/10 w-fit px-3 py-1.5 rounded-md">
              <TrendingUp size={12} />
              <span>Margin: {overallMargin.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all hover:-translate-y-1">
          <div className="flex justify-between items-start mb-4">
            <h3 className="font-semibold text-gray-800">Dead Stock Value</h3>
            <div className="border border-gray-100 p-2 rounded-full text-brand-primary"><Ghost size={16}/></div>
          </div>
          <div>
            <p className="text-2xl font-black text-brand-dark mb-2 tracking-tight">Rs. {deadStockValue.toLocaleString()}</p>
            <div className="flex items-center gap-1.5 text-xs font-medium text-brand-primary bg-brand-primary/10 w-fit px-3 py-1.5 rounded-md">
              <Ghost size={12} />
              <span>{data.deadStock.length} SKUs locked</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm flex flex-col justify-between transform transition-all hover:-translate-y-1">
          <div className="flex justify-between items-start mb-4">
            <h3 className="font-semibold text-gray-800">Low Margin Alerts</h3>
            <div className="border border-gray-100 p-2 rounded-full text-[#D43460]"><AlertCircle size={16}/></div>
          </div>
          <div>
            <p className="text-2xl font-black text-brand-dark mb-2 tracking-tight">{data.marginProducts.length}</p>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#D43460] bg-[#D43460]/10 w-fit px-3 py-1.5 rounded-md">
              <AlertCircle size={12} />
              <span>Needs attention</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-4 min-h-0 flex-1">
        
        {/* Left Column (Chart & Activity) */}
        <div className="flex-1 flex flex-col gap-4">
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm h-64">
            <h3 className="font-bold text-gray-800 mb-4">Revenue Trend</h3>
            <div className="h-44 w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3CBCCF" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#3CBCCF" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="name" tick={{fontSize: 10, fill: '#9ca3af'}} axisLine={false} tickLine={false} />
                    <YAxis tick={{fontSize: 10, fill: '#9ca3af'}} axisLine={false} tickLine={false} tickFormatter={value => 'Rs.'+value} width={60} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontWeight: 'bold' }} />
                    <Area type="monotone" dataKey="total" stroke="#3CBCCF" strokeWidth={3} fillOpacity={1} fill="url(#colorTotal)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm font-bold text-gray-400">No revenue data for this period</div>
              )}
            </div>
          </div>
          
          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex-1">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-gray-800">Margin Protection Watchlist</h3>
            </div>
            <div className="space-y-3 overflow-y-auto pr-2" style={{ maxHeight: '180px' }}>
               {data.marginProducts.slice(0, 10).map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between p-3 rounded-xl border border-gray-50 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center text-brand-primary">
                        <AlertCircle size={14} />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-brand-dark">{item.name}</p>
                        <p className="text-[10px] font-medium text-gray-400 uppercase tracking-widest mt-0.5">Cost: Rs.{item.cost_price} • Sale: Rs.{item.price}</p>
                      </div>
                    </div>
                    <span className="font-bold text-[10px] bg-red-50 text-red-600 border border-red-100 px-3 py-1.5 rounded-full shadow-sm">
                      {item.marginPercent.toFixed(1)}% Margin
                    </span>
                  </div>
                ))}
                {data.marginProducts.length === 0 && (
                  <div className="text-center py-8 text-gray-400 font-medium text-sm">All margins healthy.</div>
                )}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="w-[320px] flex flex-col gap-4">
          <div className="bg-gradient-to-br from-brand-primary to-brand-secondary rounded-2xl p-6 shadow-lg shadow-brand-primary/20 text-white">
            <h3 className="font-bold text-white/90 mb-4 flex items-center"><Download size={16} className="mr-2"/> Generate PDF Report</h3>
            <p className="text-xs font-medium text-white/80 mb-5 leading-relaxed">Download a comprehensive enterprise report for this period including full accounting logs.</p>
            <button className="w-full bg-white text-brand-dark font-black py-3 rounded-xl hover:scale-105 transition-transform shadow-md text-sm">
              Export Analysis
            </button>
          </div>

          <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex-1">
            <h3 className="font-bold text-gray-800 mb-6">Transaction Breakdown</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-500 flex items-center"><Wallet size={14} className="mr-2 text-emerald-500"/> Cash Sales</span>
                <span className="text-sm font-bold text-brand-dark">
                  {data.invoices.filter((i:any)=>i.payment_method==='Cash').length} txns
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-500 flex items-center"><DollarSign size={14} className="mr-2 text-blue-500"/> Card Sales</span>
                <span className="text-sm font-bold text-brand-dark">
                  {data.invoices.filter((i:any)=>i.payment_method==='Card').length} txns
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-500 flex items-center"><Package size={14} className="mr-2 text-purple-500"/> Total Items Sold</span>
                <span className="text-sm font-bold text-brand-dark">
                  {data.invoices.reduce((a:any,b:any)=> {
                    try { return a + JSON.parse(b.items || '[]').length; } catch { return a; }
                  }, 0)} items
                </span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}