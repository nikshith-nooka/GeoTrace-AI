import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, exportScanFeedback, getScanFeedback, recordScanFeedback } from '../services/feedback';

beforeEach(() => db.scans.clear());

describe('photo feedback on the device', () => {
  it('stores the features, what the app said and what the person chose', async () => {
    await recordScanFeedback({ riskScore: 81, predicted: 'hazy', features: [0.1, 0.2] }, 'clear');
    const [row] = await getScanFeedback();
    expect(row).toMatchObject({ riskScore: 81, predicted: 'hazy', label: 'clear', features: [0.1, 0.2] });
    expect(row.at).toMatch(/^\d{4}-\d\d-\d\dT/);
  });
  it('exports JSON that the retraining script reads', async () => {
    await recordScanFeedback({ riskScore: 10, predicted: 'clear', features: [1] }, 'clear');
    await recordScanFeedback({ riskScore: 90, predicted: 'hazy', features: [2] }, 'hazy');
    const rows = JSON.parse(await exportScanFeedback());
    expect(rows.map((r: { label: string }) => r.label)).toEqual(['clear', 'hazy']);
    expect(Object.keys(rows[0])).toEqual(expect.arrayContaining(['features', 'label', 'predicted']));
  });
});
