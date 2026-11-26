import React, { useState, useEffect } from 'react';
import { Lock, User, ArrowRight, AlertCircle, Phone, Globe, Eye, EyeOff } from 'lucide-react';

export default function LoginSplash({ onLoginSuccess }: { onLoginSuccess: (user: any) => void }) {
  const [showBrand, setShowBrand] = useState(true);
  const [showLogin, setShowLogin] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Brand animation sequence
    const brandTimer = setTimeout(() => {
      setShowBrand(false);
    }, 2000);

    const loginTimer = setTimeout(() => {
      setShowLogin(true);
    }, 2500);

    return () => {
      clearTimeout(brandTimer);
      clearTimeout(loginTimer);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    
    setIsLoading(true);
    setError('');
    
    try {
      // @ts-ignore
      const user = await window.db.login({ username, password });
      
      if (user) {
        setTimeout(() => onLoginSuccess(user), 300);
      } else {
        setError('Invalid username or password');
        setIsLoading(false);
      }
    } catch (err) {
      console.error("Login failed:", err);
      setError('An error occurred during login');
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-brand-bg flex items-center justify-center z-50 overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute inset-0 pointer-events-none opacity-20" style={{ background: 'radial-gradient(circle at top right, rgba(237,76,123,0.8), transparent 40%), radial-gradient(circle at bottom left, rgba(60,188,207,0.8), transparent 40%)' }}></div>
      <div className="absolute inset-0 pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.03]"></div>

      {/* Initial LunaTech Brand Animation */}
      <div className={`absolute inset-0 flex flex-col items-center justify-center transition-all duration-700 ease-in-out ${showBrand ? 'opacity-100 scale-100' : 'opacity-0 scale-110 pointer-events-none'}`}>
        <img src="./lunapos-logo.png" alt="LunaPOS" className="w-32 h-32 object-contain mb-4 animate-bounce-subtle drop-shadow-xl" />
        <h1 className="text-5xl font-black text-brand-dark tracking-tighter mb-2">Luna<span className="text-brand-primary">POS</span></h1>
        <p className="text-sm font-bold text-gray-500 tracking-widest uppercase">By Lunatech Creations Pvt Ltd</p>
      </div>

      <div className={`relative z-10 w-full max-w-md transition-all duration-1000 ease-out ${showBrand ? 'opacity-0 translate-y-10' : 'opacity-100 translate-y-0'}`}>
        {/* Logo Animation (Customer Logo) */}
        <div className={`transition-all duration-1000 ease-out flex flex-col items-center ${showLogin ? 'translate-y-0 scale-100 mb-8' : 'translate-y-24 scale-150'}`}>
          <div className="w-28 h-28 rounded-full bg-white shadow-2xl flex items-center justify-center mb-6 relative overflow-hidden border border-gray-100">
            <div className="absolute inset-0 bg-gradient-to-tr from-brand-primary/10 to-brand-secondary/10"></div>
            <img src="./lunibee-logo.png" alt="LuniBee" className="w-24 h-24 object-contain relative z-10 animate-pulse" />
          </div>
          <h1 className="text-4xl font-black text-brand-dark tracking-tight">LuniBee <span className="text-brand-primary">Retail</span></h1>
          <p className="text-brand-secondary font-bold tracking-widest uppercase text-xs mt-2 opacity-80">Retail Management System</p>
        </div>

        {/* Login Form */}
        <div className={`transition-all duration-700 ease-out delay-300 ${showLogin ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          <div className="bg-white p-8 rounded-[2rem] shadow-2xl shadow-brand-dark/5 border border-white/50 backdrop-blur-sm relative">
            <h2 className="text-2xl font-bold text-brand-dark mb-1 text-center">Welcome Back</h2>
            <p className="text-sm text-gray-500 mb-8 text-center font-medium">Enter your credentials to access the terminal</p>

            <form onSubmit={handleSubmit} className="space-y-5">
              
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Username</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/50" size={18} />
                  <input 
                    type="text" 
                    className="w-full bg-gray-50/50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10 text-brand-dark font-bold transition-all" 
                    value={username} 
                    onChange={e => setUsername(e.target.value)} 
                    placeholder="e.g. Admin"
                    autoFocus
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/50" size={18} />
                  <input 
                    type={showPassword ? "text" : "password"} 
                    className="w-full bg-gray-50/50 border border-gray-200 rounded-2xl pl-11 pr-11 py-3.5 outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10 text-brand-dark font-bold transition-all" 
                    value={password} 
                    onChange={e => setPassword(e.target.value)} 
                    placeholder="Enter password"
                    required
                  />
                  <button 
                    type="button" 
                    onClick={() => setShowPassword(!showPassword)} 
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 text-red-500 p-3 rounded-xl text-sm font-bold flex items-center animate-shake">
                  <AlertCircle size={16} className="mr-2 shrink-0" />
                  {error}
                </div>
              )}

              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full bg-brand-dark text-white rounded-2xl py-4 font-bold flex items-center justify-center hover:bg-black transition-colors shadow-lg shadow-brand-dark/20 group disabled:opacity-70 mt-2"
              >
                {isLoading ? (
                  <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    Sign In <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
            
            {/* Tech Support Footer inside form card to keep it tidy */}
            <div className="mt-8 pt-6 border-t border-gray-100 text-center">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Technical Support</p>
              <div className="flex flex-col items-center space-y-2">
                <div className="flex items-center text-xs font-semibold text-brand-dark">
                  <Phone size={12} className="mr-2 text-brand-primary" /> 
                  +94 740 181 200 &nbsp;•&nbsp; 072 019 1200 &nbsp;•&nbsp; 078 800 0828
                </div>
                <div className="flex items-center text-xs font-semibold text-brand-dark">
                  <Globe size={12} className="mr-2 text-brand-secondary" /> 
                  lunapos.site
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
