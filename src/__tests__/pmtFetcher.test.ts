import { describe, expect, it, vi } from 'vitest';
import { fetchOfficialExamPdfs, isPdfBuffer } from '../engine/pmtFetcher';

describe('pmtFetcher (direct official PDF loading)', () => {
  it('validates %PDF- magic header accurately', () => {
    const valid = new TextEncoder().encode('%PDF-1.7 sample').buffer;
    const invalid = new TextEncoder().encode('<html>Not a PDF</html>').buffer;
    expect(isPdfBuffer(valid)).toBe(true);
    expect(isPdfBuffer(invalid)).toBe(false);
  });

  it('fetches both official QP.pdf and MS.pdf buffers and extracts filenames', async () => {
    const fakePdf = new TextEncoder().encode('%PDF-1.5 official').buffer;
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => fakePdf.slice(0),
    }));
    vi.stubGlobal('fetch', mockFetch);

    const res = await fetchOfficialExamPdfs(
      'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-1/QP/June%202024%20QP.pdf',
      'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-1/MS/June%202024%20MS.pdf'
    );
    expect(isPdfBuffer(res.qpBuffer)).toBe(true);
    expect(res.msBuffer && isPdfBuffer(res.msBuffer)).toBe(true);
    expect(res.qpFileName).toBe('June 2024 QP.pdf');
    expect(res.msFileName).toBe('June 2024 MS.pdf');

    vi.unstubAllGlobals();
  });
});
