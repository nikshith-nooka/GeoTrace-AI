import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertIcon, CloseIcon } from './icons';

// Small notices after an action ("Saved", "Copied"). One polite live region; each toast closes itself after 4.5 s.
type Toast = { id: number; text: string; tone: 'info' | 'error' };
const Ctx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export const useToast = () => useContext(Ctx);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const dismiss = (id: number) => setToasts(t => t.filter(x => x.id !== id));
  const show = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = next.current++;
    setToasts(t => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => dismiss(id), 4500);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="fixed z-[200] left-1/2 -translate-x-1/2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6 flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className="toast pointer-events-auto flex items-start gap-3 rounded-md bg-ink text-canvas px-4 py-3 shadow-float">
            {t.tone === 'error' && <AlertIcon className="w-5 h-5 mt-0.5 shrink-0" />}
            <p className={`flex-1 text-[15px] ${t.tone === 'error' ? 'font-semibold' : ''}`}>{t.tone === 'error' && <span className="sr-only">Error: </span>}{t.text}</p>
            <button onClick={() => dismiss(t.id)} className="opacity-70 hover:opacity-100 -mr-1 p-0.5" aria-label="Close notice"><CloseIcon className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
};
