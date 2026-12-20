import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyzeAirQualityImage } from '../services/geoService';
import { isOffline } from '../services/airData';
import { exportScanFeedback, recordScanFeedback, type HazeLabel } from '../services/feedback';
import { ErrorText, PageHeader, Spinner } from '../components/ui';
import { CameraIcon, CheckIcon, DownloadIcon, GaugeIcon } from '../components/icons';
import { useToast } from '../components/Toast';

type Result = Awaited<ReturnType<typeof analyzeAirQualityImage>>;

const MAX_BYTES = 25_000_000;

/** Photo haze check: a small image model on this device estimates how hazy the sky in a photo looks. */
const PhotoPage: React.FC = () => {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [answered, setAnswered] = useState(false);
  const [drag, setDrag] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const check = (file: File | undefined) => {
    if (!file || busy) return; // a second photo dropped mid-check would show the first one's result
    if (!file.type.startsWith('image/')) return setError('That file is not a photo. Choose a JPG, PNG or WebP picture of an outdoor scene.');
    if (file.size > MAX_BYTES) return setError('That photo is over 25 MB. Choose a smaller one.');
    setPreview(URL.createObjectURL(file));
    setBusy(true); setError(''); setResult(null); setAnswered(false);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try { setResult(await analyzeAirQualityImage((reader.result as string).split(',')[1])); }
      catch (e) { setError(isOffline() || (e as Error)?.name === 'ModelError' ? 'The photo check needs its model, which downloads the first time you use it online (about 24 MB), and that did not work. Check your connection and try again.' : 'This photo could not be read. Try a JPG or PNG photo of an outdoor scene.'); }
      finally { setBusy(false); }
    };
    reader.readAsDataURL(file);
  };

  const answer = async (label: HazeLabel) => {
    if (!result) return;
    try { await recordScanFeedback(result, label); setAnswered(true); toast('Saved on this device. Thank you.'); }
    catch { toast('Your answer could not be saved in this browser.', 'error'); }
  };

  const download = async () => {
    const blob = new Blob([await exportScanFeedback()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'geotrace-photo-feedback.json'; a.click(); URL.revokeObjectURL(a.href);
    toast('Downloaded your photo feedback.');
  };

  return (
    <>
      <PageHeader title="Photo haze check" sub="Choose an outdoor photo that shows the sky. A small trained model on your device estimates how hazy it looks. The photo never leaves your device." />
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <label
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); check(e.dataTransfer.files[0]); }}
          className={`relative flex flex-col items-center justify-center text-center gap-3 min-h-[18rem] rounded-card border-2 border-dashed cursor-pointer overflow-hidden transition-colors ${drag ? 'border-brand bg-brand/5' : 'border-line bg-surface hover:bg-sunken'}`}>
          <input ref={input} type="file" accept="image/*" className="sr-only" onChange={e => { check(e.target.files?.[0]); e.target.value = ''; }} />
          {preview ? <img src={preview} alt="The photo you chose" className="absolute inset-0 w-full h-full object-cover" /> : (
            <span className="p-6 flex flex-col items-center gap-3">
              <CameraIcon className="w-10 h-10 text-brand" />
              <span className="font-semibold text-lg">Choose a photo</span>
              <span className="text-muted max-w-xs">or drop it here. Works best with the horizon in view.</span>
            </span>
          )}
          {preview && <span className="absolute bottom-3 left-3 btn btn-secondary btn-sm shadow-lift">Choose another photo</span>}
        </label>

        <section aria-live="polite" aria-busy={busy} className="panel p-6 min-h-[18rem]">
          {busy && <p className="flex items-center gap-3 text-muted"><Spinner className="w-5 h-5" />Checking the photo. The first check loads a 23 MB model and takes a few seconds.</p>}
          {!busy && error && <ErrorText>{error}</ErrorText>}
          {!busy && !error && !result && <p className="text-muted">The result appears here: a haze score from 0 to 100, what the photo shows, and what to do next.</p>}
          {!busy && result && (
            <div className="space-y-5">
              <div className="flex items-end gap-4">
                <p className="font-display text-7xl font-semibold leading-[0.85] tabular">{result.riskScore}</p>
                <p className="pb-1 text-muted">haze score out of 100<br /><strong className="text-ink">Estimate from the photo only</strong></p>
              </div>
              <p className="text-xl font-semibold">{result.pollutant}</p>
              <p className="text-sm text-muted">Source: trained model, a small logistic-regression head (trained on SAPID and Wikimedia Commons photos, <Link className="link" to="/about">tested</Link>) on a pretrained image encoder (DINOv2-small), run on this device.</p>
              <p className="text-[17px]">{result.recommendation}</p>
              <ul className="text-[15px] text-muted list-disc pl-5 space-y-1">{result.insights.map(i => <li key={i}>{i}</li>)}</ul>
              <Link to="/dashboard" className="btn btn-secondary btn-sm"><GaugeIcon className="w-4 h-4" />See the live AQI</Link>
              <div className="pt-4 border-t border-line space-y-2">
                {answered ? <p className="flex items-center gap-2 text-success font-semibold"><CheckIcon className="w-5 h-5" />Thanks, your answer is saved on this device.</p> : (
                  <>
                    <p className="font-semibold">Did the sky look like this to you?</p>
                    <div className="flex gap-2"><button onClick={() => answer('clear')} className="btn btn-secondary btn-sm">It looked clear</button><button onClick={() => answer('hazy')} className="btn btn-secondary btn-sm">It looked hazy</button></div>
                    <p className="hint">Answers keep the photo's numeric features, not the photo, to help retrain the check.</p>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
      <button onClick={download} className="btn btn-ghost btn-sm mt-6"><DownloadIcon className="w-4 h-4" />Download my photo feedback</button>
    </>
  );
};

export default PhotoPage;
