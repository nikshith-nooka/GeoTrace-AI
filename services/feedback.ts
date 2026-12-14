// Photo check feedback, stored on this device (IndexedDB via Dexie, see db.ts). After a photo check the person can
// say whether the photo looked clear or hazy to them. We keep the photo's 768 image features (not the photo),
// what the app said and what the person chose. "Download my feedback" exports them as JSON for retraining:
// ml/.venv/bin/python ml/train.py --feedback <file>.
import { db, type HazeLabel, type ScanFeedback } from './db';

export { db };
export type { HazeLabel, ScanFeedback };

export async function recordScanFeedback(scan: { riskScore: number; predicted: HazeLabel; features: number[] }, label: HazeLabel): Promise<void> {
  await db.scans.add({ at: new Date().toISOString(), predicted: scan.predicted, riskScore: scan.riskScore, label, features: scan.features });
}

export const getScanFeedback = () => db.scans.toArray();

export async function exportScanFeedback(): Promise<string> {
  return JSON.stringify(await getScanFeedback());
}
