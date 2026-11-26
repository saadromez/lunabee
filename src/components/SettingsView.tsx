import React, { useState, useEffect } from 'react';
import { Settings, Save, Printer, Monitor, ShieldCheck, Database, CheckCircle, AlertCircle, DoorOpen, Play, RefreshCw, Sparkles, Download, ArrowRight } from 'lucide-react';
import { syncAgentPrinter, getAgentPrinters, isAgentRunning, openCashDrawerViaAgent } from '../lib/printAgent';

export default function SettingsView({ onOpenUpdateModal }: { onOpenUpdateModal?: (info: any) => void }) {
  const [settings, setSettings] = useState<any>({
    storeName: 'LuniBee Retail',
    tagline: '123 Baby Street, Colombo',
    printer: '80mm',
    printerName: '',
    escposEnabled: 'true',
    autoOpenDrawer: true,
    taxRate: 0,
    taxInclusive: false
  });
  const [availablePrinters, setAvailablePrinters] = useState<string[]>([]);
  const [agentOnline, setAgentOnline] = useState<boolean>(false);
  const [startingAgent, setStartingAgent] = useState<boolean>(false);
  const [drawerTestStatus, setDrawerTestStatus] = useState<string>('');

  // Auto Updater State
  const [appVersion, setAppVersion] = useState<string>('0.1.0');
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updateStatus, setUpdateStatus] = useState<string>('');
  const [availableUpdate, setAvailableUpdate] = useState<any>(null);
  const [lastCheckedTime, setLastCheckedTime] = useState<string>('');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    // Check print agent status and printers
    const isUp = await isAgentRunning();
    setAgentOnline(isUp);
    let detectedPrinters: string[] = [];

    if (isUp) {
      const agentData = await getAgentPrinters();
      if (agentData && agentData.printers) {
        detectedPrinters = agentData.printers;
      }
    }

    // @ts-ignore
    if (window.db) {
      try {
        // @ts-ignore
        const sysPrinters = await window.db.invoke('get-printers');
        if (Array.isArray(sysPrinters)) {
          const names = sysPrinters.map((p: any) => p.name);
          detectedPrinters = Array.from(new Set([...detectedPrinters, ...names]));
        }
      } catch (e) {}
    }

    setAvailablePrinters(detectedPrinters);

    // @ts-ignore
    const saved = await window.db.invoke('get-settings');
    if (saved && Object.keys(saved).length > 0) {
      setSettings((prev: any) => ({ ...prev, ...saved }));
    } else if (detectedPrinters.length > 0) {
      // Default printer if none set
      setSettings((prev: any) => ({ ...prev, printerName: prev.printerName || detectedPrinters[0] }));
    }

    // Fetch current app version
    try {
      // @ts-ignore
      if (window.ipcRenderer) {
        // @ts-ignore
        const ver = await window.ipcRenderer.invoke('get-app-version');
        if (ver) setAppVersion(ver);
      }
    } catch {}
  };

  const handleCheckForUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateStatus('Connecting to update service...');
    try {
      // @ts-ignore
      if (window.ipcRenderer) {
        // @ts-ignore
        const res = await window.ipcRenderer.invoke('check-for-updates');
        setLastCheckedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        if (res.updateAvailable && res.updateInfo) {
          setAvailableUpdate(res.updateInfo);
          setUpdateStatus(`A new version (v${res.updateInfo.version}) is available!`);
        } else {
          setAvailableUpdate(null);
          setUpdateStatus(res.message || 'You are running the latest version of LunaPOS.');
        }
      } else {
        setUpdateStatus('Update service is available in the desktop application.');
      }
    } catch {
      setUpdateStatus('Unable to connect to the update service. Please check your internet connection.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleSave = async () => {
    // @ts-ignore
    await window.db.invoke('save-settings', settings);
    localStorage.setItem('escpos_enabled', settings.escposEnabled ?? 'true');

    if (settings.printerName) {
      await syncAgentPrinter(
        settings.printerName,
        80,
        settings.footerMsg || '',
        settings.receiptLanguage === 'si' ? 'Sinhala' : 'English'
      );
    }

    alert('Settings saved successfully!');
  };

  const handleStartAgent = async () => {
    setStartingAgent(true);
    // @ts-ignore
    if (window.db && typeof window.db.invoke === 'function') {
      try {
        // @ts-ignore
        await window.db.invoke('launch-print-agent');
      } catch (err) {}
    }
    // Poll for up to 5 seconds
    for (let i = 0; i < 6; i++) {
      await new Promise(r => setTimeout(r, 800));
      const up = await isAgentRunning();
      if (up) {
        setAgentOnline(true);
        const agentData = await getAgentPrinters();
        if (agentData?.printers) {
          setAvailablePrinters(prev => Array.from(new Set([...prev, ...agentData.printers])));
        }
        setStartingAgent(false);
        return;
      }
    }
    setStartingAgent(false);
    alert('Print Agent could not be reached. Ensure LunaPOSPrintAgent.exe is present in the application folder and not blocked by Windows Defender.');
  };

  const handleTestDrawer = async () => {
    setDrawerTestStatus('Sending kick signal to drawer...');
    const res = await openCashDrawerViaAgent(settings.printerName);
    if (res.ok) {
      setDrawerTestStatus(`✓ Drawer kick sent to "${res.printer || settings.printerName || 'Receipt Printer'}"!`);
      setTimeout(() => setDrawerTestStatus(''), 4000);
    } else {
      setDrawerTestStatus(`❌ ${res.error || 'Failed'}`);
      alert(`Could not open cash drawer: ${res.error}\n\nPlease check:\n1. Print Agent is Online (green status above).\n2. Receipt printer is turned ON and connected.\n3. Cash drawer's RJ11 cable is plugged into the printer's DK port.`);
    }
  };

  return (
    <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 h-full flex flex-col overflow-auto">
      <div className="flex justify-between items-center mb-8 shrink-0">
        <div>
          <h2 className="text-xl font-bold text-brand-dark">System Configuration</h2>
          <p className="text-sm text-gray-500">Manage hardware peripherals, receipt formats, and tax rules.</p>
        </div>
        <button onClick={handleSave} className="bg-brand-primary text-white px-6 py-3 rounded-full font-bold flex items-center hover:bg-brand-secondary transition-colors shadow-sm">
          <Save size={18} className="mr-2" /> Save Configuration
        </button>
      </div>

      <div className="grid grid-cols-2 gap-8">
        
        <div className="space-y-6">
          <div className="p-6 border border-gray-200 rounded-2xl">
            <h3 className="font-bold text-brand-dark text-lg mb-4 flex items-center"><Monitor size={20} className="mr-2 text-brand-primary"/> Store Profile</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Store Name</label>
                <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-2 outline-none bg-gray-50 focus:bg-white focus:border-brand-primary transition-colors" value={settings.storeName || ''} onChange={e => setSettings({...settings, storeName: e.target.value})} />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Address / Tagline</label>
                <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-2 outline-none bg-gray-50 focus:bg-white focus:border-brand-primary transition-colors" value={settings.tagline || ''} onChange={e => setSettings({...settings, tagline: e.target.value})} />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Default POS Layout</label>
                <select className="w-full border border-gray-200 rounded-xl px-4 py-2 outline-none bg-gray-50" value={settings.posLayout || 'grid'} onChange={e => setSettings({...settings, posLayout: e.target.value})}>
                  <option value="grid">Grid (Images)</option>
                  <option value="list">List (Compact Rows)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Receipt Language</label>
                <select className="w-full border border-gray-200 rounded-xl px-4 py-2 outline-none bg-gray-50 mb-3" value={settings.receiptLanguage || 'en'} onChange={e => setSettings({...settings, receiptLanguage: e.target.value})}>
                  <option value="en">English (Default)</option>
                  <option value="si">Sinhala (සිංහල)</option>
                </select>
                <label className="flex items-center space-x-2 cursor-pointer mt-4">
                  <input type="checkbox" className="w-5 h-5 accent-brand-primary" checked={settings.escposEnabled === 'true'} onChange={e => setSettings({...settings, escposEnabled: e.target.checked ? 'true' : 'false'})} />
                  <span className="text-sm font-bold text-gray-700">Use C# ESC/POS Agent (localhost:7777)</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Invoice Logo</label>
                <div className="flex items-center space-x-4">
                  {settings.invoiceLogo && (
                    <img src={settings.invoiceLogo} alt="Invoice Logo" className="w-16 h-16 object-contain border border-gray-200 rounded-lg p-1" />
                  )}
                  <input type="file" accept="image/*" className="text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand-primary/10 file:text-brand-primary hover:file:bg-brand-primary/20" 
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onloadend = () => setSettings({...settings, invoiceLogo: reader.result});
                        reader.readAsDataURL(file);
                      }
                    }} 
                  />
                </div>
                <p className="text-[10px] text-gray-400 mt-1">Recommended size: 200x200px or similar aspect ratio. Transparent PNG works best.</p>
                </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Invoice Footer Message</label>
                <textarea 
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 text-sm font-medium h-20" 
                  value={settings.footerMsg || ''} 
                  onChange={e => setSettings({...settings, footerMsg: e.target.value})} 
                  placeholder="e.g. Thank you for shopping with us!" 
                />
              </div>
            </div>
          </div>
          <div className="p-6 border border-gray-200 rounded-2xl bg-white shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-brand-dark text-lg flex items-center"><Printer size={20} className="mr-2 text-brand-primary"/> Peripherals</h3>
              {agentOnline ? (
                <div className="flex items-center gap-2">
                  <span className="flex items-center text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    <CheckCircle size={14} className="mr-1 text-emerald-500" /> Print Agent Online (7777)
                  </span>
                  <button onClick={loadSettings} title="Refresh connection" className="p-1 rounded-full hover:bg-gray-100 text-gray-500">
                    <RefreshCw size={14} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="flex items-center text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                    <AlertCircle size={14} className="mr-1 text-amber-500" /> Agent Offline
                  </span>
                  <button 
                    onClick={handleStartAgent} 
                    disabled={startingAgent}
                    className="flex items-center gap-1 text-xs bg-brand-primary text-white font-bold px-3 py-1 rounded-full hover:bg-brand-secondary transition-colors disabled:opacity-50"
                  >
                    <Play size={12} /> {startingAgent ? 'Starting...' : 'Start Agent'}
                  </button>
                </div>
              )}
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Receipt Printer</label>
                <div className="flex gap-2">
                  <select className="flex-1 border border-gray-200 rounded-xl px-4 py-2 outline-none bg-gray-50 text-sm font-medium" value={settings.printerName || ''} onChange={e => setSettings({...settings, printerName: e.target.value})}>
                    <option value="">Prompt standard print window</option>
                    {availablePrinters.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>
                <p className="text-[10px] text-gray-400 mt-1">Select your thermal receipt printer (e.g. POS-80) for silent 1-click printing.</p>
              </div>

              <div className="pt-2 border-t border-gray-100 space-y-3">
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input type="checkbox" className="w-5 h-5 text-brand-primary rounded" checked={settings.autoOpenDrawer !== false} onChange={e => setSettings({...settings, autoOpenDrawer: e.target.checked})} />
                  <span className="font-bold text-gray-700 text-sm">Auto-open Cash Drawer on Cash Sale</span>
                </label>

                <div className="flex items-center gap-3 pt-1">
                  <button 
                    type="button" 
                    onClick={handleTestDrawer}
                    className="px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                  >
                    <DoorOpen size={16} /> Test Cash Drawer (Open Now)
                  </button>
                  {drawerTestStatus && (
                    <span className="text-xs font-bold text-gray-700 animate-fade-in">{drawerTestStatus}</span>
                  )}
                </div>
                <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3 text-[11px] text-blue-900 leading-relaxed">
                  <p className="font-bold mb-0.5">ℹ️ Cash Drawer Connection Note:</p>
                  <span>Cash drawers connect via telephone-style RJ11 cable directly into the back of your thermal receipt printer (marked <strong>DK</strong> or <strong>Drawer</strong>). Ensure the printer is ON and selected above.</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="p-6 border border-gray-200 rounded-2xl">
            <h3 className="font-bold text-brand-dark text-lg mb-4 flex items-center"><ShieldCheck size={20} className="mr-2 text-brand-primary"/> Tax & Compliance</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Default Tax Rate (%)</label>
                <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-2 outline-none bg-gray-50" value={settings.taxRate} onChange={e => setSettings({...settings, taxRate: Number(e.target.value)})} />
              </div>
              <label className="flex items-center space-x-3 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 text-brand-primary rounded" checked={settings.taxInclusive} onChange={e => setSettings({...settings, taxInclusive: e.target.checked})} />
                <span className="font-bold text-gray-700 text-sm">Prices include Tax (Tax Inclusive)</span>
              </label>
            </div>
          </div>

          <div className="p-6 border border-gray-200 rounded-2xl">
            <h3 className="font-bold text-brand-dark text-lg mb-4 flex items-center"><Database size={20} className="mr-2 text-brand-primary"/> Database Backup</h3>
            <p className="text-sm text-gray-500 mb-4">Export your SQLite database securely or sync to cloud.</p>
            <button className="w-full border-2 border-brand-primary text-brand-primary py-3 rounded-xl font-bold hover:bg-brand-primary/10 transition-colors">
              Export Database Snapshot (.sqlite)
            </button>
          </div>

          {/* Software & System Updates Card */}
          <div className="p-6 border border-gray-200 rounded-2xl bg-white shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-brand-dark text-lg flex items-center">
                <Sparkles size={20} className="mr-2 text-brand-primary" /> Software Updates
              </h3>
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                v{appVersion}
              </span>
            </div>

            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Keep your POS system up to date with the latest features, security patches, and performance optimizations.
            </p>

            {/* Status Feedback Box */}
            {updateStatus && (
              <div className={`p-3.5 rounded-xl text-xs font-semibold mb-4 border flex items-start gap-2.5 ${
                availableUpdate 
                  ? 'bg-pink-50 border-pink-200 text-pink-800' 
                  : updateStatus.toLowerCase().includes('unable') || updateStatus.toLowerCase().includes('fail')
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                {availableUpdate ? (
                  <Sparkles size={16} className="text-brand-primary shrink-0 mt-0.5" />
                ) : updateStatus.toLowerCase().includes('unable') || updateStatus.toLowerCase().includes('fail') ? (
                  <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <span>{updateStatus}</span>
                  {availableUpdate && (
                    <button 
                      onClick={() => onOpenUpdateModal && onOpenUpdateModal(availableUpdate)}
                      className="mt-2 text-xs font-black bg-brand-primary text-white px-3 py-1.5 rounded-lg flex items-center gap-1.5 hover:bg-brand-secondary transition-all shadow-sm"
                    >
                      <Download size={13} /> Review &amp; Install Update <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Check Button & Last Checked Info */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleCheckForUpdates}
                disabled={checkingUpdate}
                className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
              >
                <RefreshCw size={14} className={checkingUpdate ? 'animate-spin' : ''} />
                <span>{checkingUpdate ? 'Checking Server...' : 'Check for Updates'}</span>
              </button>
              
              {lastCheckedTime && (
                <span className="text-[10px] text-gray-400 font-semibold whitespace-nowrap">
                  Checked {lastCheckedTime}
                </span>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}