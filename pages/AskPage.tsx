import React, { useEffect, useRef, useState } from 'react';
import { chatWithAI, lastPlace } from '../services/geoService';
import { PageHeader, useOnline } from '../components/ui';
import { SendIcon } from '../components/icons';

const SUGGESTIONS = ['Is it safe to run?', 'When is the best time to go out?', 'Explain PM2.5 levels', 'Do masks help against smog?', "Today's health tip"];

/** The clean-air chat: safety rules, live answers for a named place, then 40 written notes. Runs on the device. */
const AskPage: React.FC = () => {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string; source?: string }[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const place = lastPlace();
  const online = useOnline();

  useEffect(() => { if (messages.length) box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [messages, typing]);

  const send = async (msg = text) => {
    if (!msg.trim() || typing) return;
    setMessages(m => [...m, { role: 'user', text: msg }]);
    setText(''); setTyping(true);
    try { const r = await chatWithAI(msg); setMessages(m => [...m, { role: 'ai', text: r.text, source: r.source }]); }
    catch { setMessages(m => [...m, { role: 'ai', text: 'That question could not be answered just now. Please try again.' }]); }
    finally { setTyping(false); }
  };

  return (
    <>
      <PageHeader title="Ask about clean air" sub={<>Ask about the air in any city, the best time to go out, or staying healthy when pollution is high. Questions without a place use {place.name}. Answers come from written rules, live data and a pretrained sentence encoder matching 40 written notes; no language model writes them.</>} />
      {!online && <p role="status" className="mb-3 rounded-card border border-line bg-sunken px-4 py-3 text-[15px]"><strong className="font-semibold">You are offline.</strong> General questions still get answers on this device. Live answers for a place need a connection; if one was saved recently, you get that, marked with its age.</p>}
      <div className="panel flex flex-col h-[min(70dvh,640px)] overflow-hidden">
        <div ref={box} className="flex-1 overflow-y-auto app-scroll p-4 sm:p-6 space-y-4" role="log" aria-live="polite" aria-label="Conversation">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-muted">Try one of these:</p>
              <div className="flex flex-wrap gap-2">{SUGGESTIONS.map(s => <button key={s} onClick={() => send(s)} className="btn btn-secondary btn-sm">{s}</button>)}</div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] sm:max-w-[70%] px-4 py-3 rounded-lg text-[15px] leading-relaxed ${m.role === 'user' ? 'bg-brand text-on-brand' : 'bg-sunken'}`}>
                <p><span className="sr-only">{m.role === 'user' ? 'You: ' : 'GeoTrace: '}</span>{m.text}</p>
                {m.source && <p className="mt-2 text-xs text-muted">Source: {m.source}</p>}
              </div>
            </div>
          ))}
          {typing && <p className="text-muted text-[15px]" aria-label="GeoTrace is answering">Thinking...</p>}
        </div>
        <form onSubmit={e => { e.preventDefault(); send(); }} className="flex gap-2 p-3 border-t border-line">
          <label htmlFor="ask" className="sr-only">Your question</label>
          <input id="ask" value={text} onChange={e => setText(e.target.value)} placeholder="Ask a question" className="field flex-1" autoComplete="off" />
          <button type="submit" disabled={!text.trim() || typing} className="btn btn-primary"><SendIcon className="w-4 h-4" /><span className="max-sm:sr-only">Send</span></button>
        </form>
      </div>
      <p className="hint mt-3">General guidance, not medical advice. For trouble breathing or chest pain, call your local emergency number.</p>
    </>
  );
};

export default AskPage;
