
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

// Guest-only (no accounts), so the welcome navbar has no sign-in button.
const Navbar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const navLinks = [
    { name: 'About', path: '/about' },
    { name: 'Contact', path: '#contact' },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 px-6 py-8 flex justify-center pointer-events-none">
      <div className="max-w-[1400px] w-full flex items-center justify-between bg-white/90 backdrop-blur-2xl px-10 py-5 rounded-[2.5rem] border border-white shadow-xl shadow-slate-200/50 pointer-events-auto">
        <div 
          className="flex items-center gap-4 group cursor-pointer active:scale-95 transition-transform"
          onClick={() => navigate('/')}
        >
          <div className="w-11 h-11 rounded-xl bg-slate-900 flex items-center justify-center text-white font-black shadow-lg shadow-slate-900/10 transition-transform">
            G
          </div>
          <span className="brand-font text-2xl font-black tracking-tighter text-slate-900">GEOTRACE AI</span>
        </div>

        <div className="hidden sm:flex items-center gap-12">
          {navLinks.map((link) => (
            link.path.startsWith('#') ? (
              <a 
                key={link.name} 
                href={link.path}
                onClick={e => { e.preventDefault(); document.getElementById(link.path.slice(1))?.scrollIntoView({ behavior: 'smooth' }); }}
                className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 hover:text-slate-900 transition-all"
              >
                {link.name}
              </a>
            ) : (
              <Link
                key={link.name}
                to={link.path}
                className={`text-[10px] font-black uppercase tracking-[0.4em] transition-all relative group ${
                  location.pathname === link.path ? 'text-sky-500' : 'text-slate-400 hover:text-slate-900'
                }`}
              >
                {link.name}
              </Link>
            )
          ))}
        </div>

      </div>
    </nav>
  );
};

export default Navbar;
