/**
 * On-demand cached loader for heavy third-party browser CDN libraries.
 * Keeps Landing, Login, Dashboard, and general pages free of ~1 MB unused JS.
 */

const CDN_SPECS = {
  docx: {
    url: 'https://cdn.jsdelivr.net/npm/docx@7.1.0/build/index.js',
    check: () => typeof window !== 'undefined' && Boolean(window.docx),
  },
  filesaver: {
    url: 'https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js',
    check: () => typeof window !== 'undefined' && typeof window.saveAs === 'function',
  },
  pdfjs: {
    url: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    check: () => typeof window !== 'undefined' && Boolean(window.pdfjsLib),
  },
  chartjs: {
    url: 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
    check: () => typeof window !== 'undefined' && Boolean(window.Chart),
  },
  jspdf: {
    url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    check: () => typeof window !== 'undefined' && Boolean(window.jspdf?.jsPDF),
  },
  html5qrcode: {
    url: 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js',
    check: () => typeof window !== 'undefined' && Boolean(window.Html5Qrcode),
  },
};

const inFlight = new Map();

export function ensureExternalLib(name) {
  const spec = CDN_SPECS[name];
  if (!spec) return Promise.reject(new Error(`Unknown external library: ${name}`));
  if (spec.check()) return Promise.resolve();
  if (typeof document === 'undefined') return Promise.resolve();
  if (inFlight.has(name)) return inFlight.get(name);

  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${spec.url}"]`);
    if (existing) {
      if (spec.check()) { resolve(); return; }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        existing.remove();
        inFlight.delete(name);
        reject(new Error(`Gagal memuat library ${name}`));
      }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = spec.url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      inFlight.delete(name);
      reject(new Error(`Gagal memuat library ${name}. Periksa koneksi internet Anda.`));
    };
    document.head.appendChild(script);
  });

  inFlight.set(name, promise);
  return promise;
}

export async function ensureDocxLibs() {
  await Promise.all([ensureExternalLib('docx'), ensureExternalLib('filesaver')]);
}
