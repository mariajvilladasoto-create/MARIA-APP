export interface FetchedOfficialExam {
  qpBuffer: ArrayBuffer;
  msBuffer?: ArrayBuffer;
  qpFileName: string;
  msFileName?: string;
}

export function isPdfBuffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 5) return false;
  const header = new Uint8Array(buf, 0, 5);
  // "%PDF-"
  return (
    header[0] === 0x25 &&
    header[1] === 0x50 &&
    header[2] === 0x44 &&
    header[3] === 0x46 &&
    header[4] === 0x2d
  );
}

function fileNameFromUrl(url: string, fallback: string): string {
  try {
    const u = new URL(url);
    const seg = decodeURIComponent(u.pathname.split('/').pop() || '');
    return seg.toLowerCase().endsWith('.pdf') ? seg : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchPdfArrayBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`No se pudo descargar el PDF oficial (HTTP ${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  if (!isPdfBuffer(buf)) {
    throw new Error('El archivo recibido no es un PDF válido.');
  }
  return buf;
}

/**
 * Downloads the official Question Paper (QP.pdf) and optionally the official Mark Scheme (MS.pdf)
 * directly in the browser from CORS-enabled CDNs like pmt.physicsandmathstutor.com.
 */
export async function fetchOfficialExamPdfs(
  qpPdfUrl: string,
  msPdfUrl?: string
): Promise<FetchedOfficialExam> {
  const qpBuffer = await fetchPdfArrayBuffer(qpPdfUrl);
  let msBuffer: ArrayBuffer | undefined;
  if (msPdfUrl) {
    try {
      msBuffer = await fetchPdfArrayBuffer(msPdfUrl);
    } catch {
      // Allow opening the official QP even if the MS file is temporarily unavailable
      msBuffer = undefined;
    }
  }
  return {
    qpBuffer,
    msBuffer,
    qpFileName: fileNameFromUrl(qpPdfUrl, 'Official-QP.pdf'),
    msFileName: msBuffer && msPdfUrl ? fileNameFromUrl(msPdfUrl, 'Official-MS.pdf') : undefined,
  };
}
