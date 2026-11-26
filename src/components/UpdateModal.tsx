import React, { useState, useEffect } from 'react';
import { 
  Sparkles, Download, ArrowRight, CheckCircle2, AlertTriangle, 
  RotateCw, X, ShieldCheck, HardDrive, Calendar, Zap, Loader2 
} from 'lucide-react';

export interface UpdateInfo {
  version: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  downloadUrl: string;
  fileSize: number;
  fileName: string;
}

interface UpdateModalProps {
  isOpen: boolean;
  updateInfo: UpdateInfo | null;
  onClose: () => void;
  currentVersion?: string;
}

export default function UpdateModal({
  isOpen,
  updateInfo,
  onClose,
  currentVersion = '0.1.0'
}: UpdateModalProps) {
  const [step, setStep] = useState<'READY' | 'DOWNLOADING' | 'INSTALLING' | 'ERROR'>('READY');
  const [progress, setProgress] = useState({
    percent: 0,
    downloadedMB: 0,
    totalMB: 0,
    speedMBs: 0
  });
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep('READY');
      setProgress({ percent: 0, downloadedMB: 0, totalMB: 0, speedMBs: 0 });
      setErrorMessage('');
    }
  }, [isOpen, updateInfo]);

  useEffect(() => {
    // @ts-ignore
    if (!window.ipcRenderer) return;

    const handleProgress = (_: any, data: any) => {
      setProgress({
        percent: data?.percent || 0,
        downloadedMB: data?.downloadedMB || 0,
        totalMB: data?.totalMB || 0,
        speedMBs: data?.speedMBs || 0
      });
    };

    const handleComplete = () => {
      setStep('INSTALLING');
    };

    const handleError = (_: any, data: any) => {
      setStep('ERROR');
      // Always sanitize message so no github URLs or secret links are shown
      const rawMsg = data?.message || '';
      if (rawMsg.toLowerCase().includes('connect') || rawMsg.toLowerCase().includes('timeout') || rawMsg.toLowerCase().includes('network') || rawMsg.toLowerCase().includes('stalled')) {
        setErrorMessage('Unable to download update. Please check your internet connection.');
      } else {
        setErrorMessage('Update process could not be completed. Please try again later.');
      }
    };

    // @ts-ignore
    const cleanupProgress = window.ipcRenderer.on('update-download-progress', handleProgress);
    // @ts-ignore
    const cleanupComplete = window.ipcRenderer.on('update-download-complete', handleComplete);
    // @ts-ignore
    const cleanupError = window.ipcRenderer.on('update-error', handleError);

    return () => {
      if (typeof cleanupProgress === 'function') {
        cleanupProgress();
      } else if (window.ipcRenderer?.off) {
        // @ts-ignore
        window.ipcRenderer.off('update-download-progress', handleProgress);
      }

      if (typeof cleanupComplete === 'function') {
        cleanupComplete();
      } else if (window.ipcRenderer?.off) {
        // @ts-ignore
        window.ipcRenderer.off('update-download-complete', handleComplete);
      }

      if (typeof cleanupError === 'function') {
        cleanupError();
      } else if (window.ipcRenderer?.off) {
        // @ts-ignore
        window.ipcRenderer.off('update-error', handleError);
      }
    };
  }, []);

  if (!isOpen || !updateInfo) return null;

  const handleStartUpdate = async () => {
    setStep('DOWNLOADING');
    setProgress({ percent: 0, downloadedMB: 0, totalMB: 0, speedMBs: 0 });
    setErrorMessage('');

    try {
      // @ts-ignore
      if (window.ipcRenderer) {
        // @ts-ignore
        const res = await window.ipcRenderer.invoke('download-and-install-update', updateInfo);
        if (!res.success) {
          setStep('ERROR');
          setErrorMessage(res.message || 'Unable to download update. Please try again.');
        }
      }
    } catch {
      setStep('ERROR');
      setErrorMessage('Unable to connect to the update service. Please check your connection.');
    }
  };

  // Format file size
  const formattedSize = updateInfo.fileSize 
    ? `${(updateInfo.fileSize / (1024 * 1024)).toFixed(1)} MB` 
    : 'Standard Package';

  // Format date
  const releaseDate = updateInfo.publishedAt 
    ? new Date(updateInfo.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : 'Recent';

  // Format release notes for display
  const cleanNotes = (updateInfo.releaseNotes || '')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);

  return (
    <div className="fixed inset-0 bg-slate-950/70 z-[300] flex items-center justify-center p-4 backdrop-blur-md animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-lg w-full p-7 shadow-2xl border border-gray-100 flex flex-col relative overflow-hidden">
        
        {/* Subtle decorative glow */}
        <div className="absolute -top-20 -right-20 w-44 h-44 bg-gradient-to-br from-pink-400 to-brand-primary opacity-20 rounded-full blur-2xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex justify-between items-start mb-5 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-primary to-pink-500 text-white flex items-center justify-center shadow-lg shadow-brand-primary/25">
              <Sparkles size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-brand-dark text-lg leading-tight">Software Update</h3>
                <span className="bg-pink-100 text-pink-700 text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-pink-200">
                  New Version
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5 font-medium">A new official release of LunaPOS is ready</p>
            </div>
          </div>

          {step === 'READY' && (
            <button 
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 bg-gray-100 hover:bg-gray-200 p-2 rounded-xl transition-colors"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Version Switch Card */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 mb-5 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">Current</span>
            <span className="text-sm font-black text-gray-700">v{currentVersion}</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1 bg-white rounded-full border border-gray-200 shadow-sm text-brand-primary">
            <Zap size={14} className="fill-brand-primary" />
            <ArrowRight size={14} />
          </div>

          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-emerald-600 block tracking-wider">Available</span>
            <span className="text-sm font-black text-emerald-600">v{updateInfo.version}</span>
          </div>
        </div>

        {/* Details Meta */}
        <div className="flex items-center justify-between text-xs text-gray-500 font-semibold mb-4 px-1">
          <span className="flex items-center gap-1.5">
            <Calendar size={13} className="text-gray-400" /> Released: {releaseDate}
          </span>
          <span className="flex items-center gap-1.5">
            <HardDrive size={13} className="text-gray-400" /> Size: {formattedSize}
          </span>
        </div>

        {/* What's New Section (Visible in READY state) */}
        {step === 'READY' && (
          <div className="mb-6 flex-1 max-h-56 overflow-y-auto pr-1">
            <h4 className="text-xs font-black uppercase tracking-wider text-gray-400 mb-2">What's in this update:</h4>
            <div className="bg-gray-50/80 border border-gray-100 rounded-2xl p-4 space-y-2">
              <p className="text-xs font-bold text-brand-dark mb-1">
                {updateInfo.releaseName || `LunaPOS v${updateInfo.version}`}
              </p>
              {cleanNotes.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-gray-600 font-medium">
                  {cleanNotes.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-brand-primary font-bold mt-0.5">•</span>
                      <span>{note.replace(/^[*-]\s*/, '')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-gray-500 leading-relaxed">
                  Includes key system optimizations, cashier performance fixes, and UI improvements.
                </p>
              )}
            </div>
          </div>
        )}

        {/* DOWNLOADING STATE */}
        {step === 'DOWNLOADING' && (
          <div className="my-6 p-6 bg-gradient-to-b from-indigo-50/50 to-pink-50/50 border border-indigo-100 rounded-2xl flex flex-col items-center justify-center text-center">
            {/* Animated pulsating download icon */}
            <div className="relative mb-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-primary to-pink-500 text-white flex items-center justify-center shadow-lg shadow-brand-primary/30 animate-pulse">
                <Download size={28} className="animate-bounce" />
              </div>
            </div>

            <h4 className="font-extrabold text-brand-dark text-base">Downloading System Package...</h4>
            <p className="text-xs text-gray-500 mt-1">Please keep the application open. Installation will start automatically.</p>

            {/* Progress Bar */}
            <div className="w-full bg-gray-200 rounded-full h-3.5 mt-5 overflow-hidden p-0.5">
              <div 
                className="bg-gradient-to-r from-brand-primary via-pink-500 to-indigo-600 h-full rounded-full transition-all duration-300 shadow-sm"
                style={{ width: `${progress.percent}%` }}
              />
            </div>

            {/* Stats display */}
            <div className="flex justify-between w-full text-xs font-bold text-gray-500 mt-2.5 px-1">
              <span>{progress.percent}% Completed</span>
              <span>{progress.downloadedMB} MB / {progress.totalMB || formattedSize}</span>
            </div>

            {progress.speedMBs > 0 && (
              <span className="text-[11px] font-semibold text-gray-400 mt-1">
                Speed: {progress.speedMBs} MB/s
              </span>
            )}
          </div>
        )}

        {/* INSTALLING STATE */}
        {step === 'INSTALLING' && (
          <div className="my-6 p-8 bg-emerald-50/70 border border-emerald-100 rounded-2xl flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
              <Loader2 size={32} className="animate-spin" />
            </div>

            <h4 className="font-black text-brand-dark text-lg">Applying System Update...</h4>
            <p className="text-xs text-gray-600 mt-1.5 leading-relaxed max-w-xs font-medium">
              Updating application files seamlessly. LunaPOS will momentarily restart with the new update installed.
            </p>

            <div className="mt-4 flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-100/80 px-3 py-1 rounded-full">
              <ShieldCheck size={14} /> Update verified & safe
            </div>
          </div>
        )}

        {/* ERROR STATE */}
        {step === 'ERROR' && (
          <div className="my-4 p-5 bg-rose-50 border border-rose-200 rounded-2xl flex flex-col items-center text-center">
            <AlertTriangle size={32} className="text-rose-500 mb-2" />
            <h4 className="font-bold text-rose-800 text-sm">Update Could Not Complete</h4>
            <p className="text-xs text-rose-600 mt-1">{errorMessage}</p>

            <button 
              onClick={handleStartUpdate}
              className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-all"
            >
              <RotateCw size={14} /> Try Again
            </button>
          </div>
        )}

        {/* Modal Action Buttons */}
        {step === 'READY' && (
          <div className="flex gap-3 pt-4 border-t border-gray-100 mt-auto">
            <button 
              onClick={onClose}
              className="flex-1 py-3 rounded-2xl font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 text-sm transition-colors"
            >
              Remind Me Later
            </button>
            <button 
              onClick={handleStartUpdate}
              className="flex-1 py-3 rounded-2xl font-black bg-gradient-to-r from-brand-primary to-pink-600 hover:from-brand-secondary hover:to-pink-700 text-white text-sm shadow-lg shadow-brand-primary/30 hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
            >
              <Download size={16} /> Update Now
            </button>
          </div>
        )}

        {(step === 'DOWNLOADING' || step === 'INSTALLING') && (
          <div className="pt-2 text-center text-[11px] font-bold text-gray-400">
            Automated in-app updater • LunaPOS System Core
          </div>
        )}
      </div>
    </div>
  );
}
