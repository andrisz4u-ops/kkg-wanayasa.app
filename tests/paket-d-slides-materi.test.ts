import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { Hono } from 'hono';
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';

import { buildScene, sceneSvg } from '../public/static/js/slides/scene.js';
import { normalizeSlide } from '../public/static/js/slides/lesson-model.js';
import * as slideExport from '../public/static/js/slides/export.js';
const { populatePptx } = slideExport;
const resolveImageFetchUrl = (slideExport as any).resolveImageFetchUrl as (url: string) => string;
const embedImages = (slideExport as any).embedImages as (scenes: any[]) => Promise<void>;
import {
  sanitizeStorageFilename,
  sanitizeStorageFolder,
  uploadFile,
  hasZipMagicBytes,
  hasRarMagicBytes,
} from '../src/lib/storage';
import filesRoutes from '../src/routes/files';
import materiRoutes from '../src/routes/materi';
import { migratedDatabase } from './helpers/migrated-db';

const VALID_ZIP_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
const VALID_RAR4_BYTES = new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00, 0x01]);
const VALID_RAR5_BYTES = new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00, 0x02]);
const VALID_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);
const TINY_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=';

function createMemoryR2() {
  const store = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  return {
    store,
    async put(key: string, value: any, opts?: any) {
      const bytes = value instanceof Uint8Array
        ? new Uint8Array(value)
        : value instanceof ArrayBuffer
          ? new Uint8Array(value.slice(0))
          : new TextEncoder().encode(String(value));
      store.set(key, { bytes, contentType: opts?.httpMetadata?.contentType });
      return { key, size: bytes.byteLength } as any;
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      const copy = new Uint8Array(entry.bytes);
      return {
        key,
        size: copy.byteLength,
        body: new Response(copy.buffer).body,
        httpMetadata: { contentType: entry.contentType || 'application/octet-stream' },
        writeHttpMetadata(headers: Headers) {
          if (entry.contentType) headers.set('content-type', entry.contentType);
        },
      } as any;
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as any;
}

describe('Paket D — Slide Visual (scene.js) & PPTX Export (export.js)', () => {
  it('centers gridCards badge text strictly inside the pill box', () => {
    const slide = normalizeSlide({
      layout: 'gridCards',
      title: 'Wujud Benda di Sekitar Kita',
      cards: [
        { title: 'Padat', desc: 'Bentuk dan volume tetap.', badge: 'Batu' },
        { title: 'Cair', desc: 'Mengikuti bentuk wadah.', badge: 'Air Bersih' },
        { title: 'Gas', desc: 'Mengisi seluruh ruangan.', badge: 'Udara' },
      ],
    });
    const scene = buildScene(slide, 'jelajah-ipas', { aspectRatio: '16:9' });
    expect(scene.warnings).toEqual([]);

    const badgeTexts = scene.nodes.filter((n: any) => n.kind === 'text' && n.prop?.startsWith('card-badge-'));
    expect(badgeTexts).toHaveLength(3);

    for (const bt of badgeTexts as any[]) {
      const pill = scene.nodes.find((n: any) =>
        n.kind === 'rect' &&
        n.h === 30 &&
        Math.abs(n.y - (bt.y - 5)) < 1 &&
        bt.x >= n.x &&
        bt.x + bt.w <= n.x + n.w
      ) as any;
      expect(pill, `Badge "${bt.text}" must sit inside its pill rect`).toBeTruthy();
      const textCenter = bt.x + bt.w / 2;
      const pillCenter = pill.x + pill.w / 2;
      expect(Math.abs(textCenter - pillCenter)).toBeLessThan(0.5);
    }
  });

  it('renders all 5 nodes of a cycle diagram without dropping the 5th node or overlapping', () => {
    const labels = ['Evaporasi', 'Transpirasi', 'Kondensasi', 'Presipitasi', 'Infiltrasi'];
    const slide = normalizeSlide({
      layout: 'imageText',
      title: 'Siklus Air Lengkap',
      content: ['Air terus berputar di bumi melalui lima tahap utama.'],
      visual: {
        type: 'cycle',
        label: 'Siklus Air',
        nodes: labels.map(label => ({ label })),
      },
    });

    for (const aspectRatio of ['16:9', '4:3'] as const) {
      const scene = buildScene(slide, 'jelajah-ipas', { aspectRatio });
      expect(scene.warnings, `Cycle 5 nodes on ${aspectRatio}`).toEqual([]);
      const svg = sceneSvg(scene, slide.title);
      for (const label of labels) {
        expect(svg, `Missing label "${label}" on ${aspectRatio}`).toContain(label);
      }
      const triangles = scene.nodes.filter((n: any) => n.kind === 'triangle');
      expect(triangles).toHaveLength(5);

      const nodeBoxes = scene.nodes.filter((n: any) => n.kind === 'rect' && n.radius === 14) as any[];
      expect(nodeBoxes).toHaveLength(5);
      for (let i = 0; i < nodeBoxes.length; i++) {
        const a = nodeBoxes[i];
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(scene.width + 0.1);
        expect(a.y + a.h).toBeLessThanOrEqual(scene.height + 0.1);
        for (let j = i + 1; j < nodeBoxes.length; j++) {
          const b = nodeBoxes[j];
          const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
          const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlapX && overlapY, `Boxes ${i} and ${j} overlap on ${aspectRatio}`).toBe(false);
        }
      }
    }
  });

  it('exports positive line dimensions with flipH/flipV and rectRadius in PPTX XML', async () => {
    const slide = normalizeSlide({
      layout: 'imageText',
      title: 'Daur Hidup Kupu-Kupu',
      content: ['Metamorfosis sempurna memiliki beberapa tahap berurutan.'],
      visual: {
        type: 'cycle',
        label: 'Siklus 5 Tahap',
        nodes: [
          { label: 'Telur' },
          { label: 'Larva' },
          { label: 'Pupa' },
          { label: 'Imago Muda' },
          { label: 'Dewasa' },
        ],
      },
    });
    const scene = buildScene(slide, 'jelajah-ipas', { aspectRatio: '16:9' });
    const pptx = populatePptx(new PptxGenJS(), [scene], 'Siklus 5 Tahap', 'jelajah-ipas', '16:9');
    const buffer = await pptx.write({ outputType: 'nodebuffer' });
    const zip = await JSZip.loadAsync(buffer as any);
    const xml = await zip.file('ppt/slides/slide1.xml')!.async('string');

    // Zero negative extents anywhere in slide XML
    expect(xml).not.toMatch(/cx="-/);
    expect(xml).not.toMatch(/cy="-/);
    // Reverse cycle connectors must emit flipH / flipV
    expect(xml).toContain('flipH="1"');
    expect(xml).toContain('flipV="1"');
    // Rounded rectangles must emit OOXML adj geometry from rectRadius
    expect(xml).toContain('prst="roundRect"');
    expect(xml).toMatch(/<a:gd name="adj" fmla="val \d+"/);
  });

  it('routes external image URLs through /api/kisi/proxy-image in embedImages()', async () => {
    const externalUrl = 'https://upload.wikimedia.org/wikipedia/commons/example.png';
    expect(resolveImageFetchUrl(externalUrl)).toBe(`/api/kisi/proxy-image?url=${encodeURIComponent(externalUrl)}`);
    expect(resolveImageFetchUrl('/api/files/managed/files/abc')).toBe('/api/files/managed/files/abc');
    expect(resolveImageFetchUrl('/api/kisi/proxy-image?url=https%3A%2F%2Fx.test%2Fa.png'))
      .toBe('/api/kisi/proxy-image?url=https%3A%2F%2Fx.test%2Fa.png');

    const pngBytes = Uint8Array.from(atob(TINY_PNG_DATA_URL.split(',')[1]), ch => ch.charCodeAt(0));
    const fetchSpy = vi.fn<(...args: any[]) => Promise<Response>>(async () => new Response(pngBytes, { status: 200, headers: { 'Content-Type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('Image', class MockImage {
      naturalWidth = 320;
      naturalHeight = 200;
      src = '';
      async decode() { return; }
    });

    try {
      const scenes = [{ width: 1280, height: 720, nodes: [{ kind: 'image', x: 0, y: 0, w: 300, h: 200, url: externalUrl, alt: 'Foto' }] }];
      await embedImages(scenes);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0]).toBe(`/api/kisi/proxy-image?url=${encodeURIComponent(externalUrl)}`);
      expect(fetchSpy.mock.calls[0][1]).toMatchObject({ credentials: 'same-origin' });
      expect((scenes[0].nodes[0] as any).url).toMatch(/^data:image\/png;base64,/);
      expect((scenes[0].nodes[0] as any).imageWidth).toBe(320);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Paket D — Smart Content Bridge, DOM Leak, Fase A & Archive (slide.js)', () => {
  const apiMock = vi.fn();

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('crypto', webcrypto);
    localStorage.clear();
    sessionStorage.clear();
    document.body.innerHTML = '<div id="app"><main id="main-content" data-feature-page="slide"></main></div>';
    apiMock.mockReset().mockImplementation(async (path: string) => {
      if (path === '/ai-providers/active') return { success: true, data: [{ slug: 'api', name: 'Model Kelas', configured: 1 }] };
      if (path.startsWith('/document-drafts?')) return { success: true, data: [] };
      return { success: true, data: { revision: 1 } };
    });
    vi.doMock('../public/static/js/api.js', async original => ({ ...await original<any>(), api: apiMock }));
  });

  afterEach(() => {
    vi.doUnmock('../public/static/js/api.js');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('consumes RPP kkg_bridge_data from sessionStorage, fills brief, and removes key', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 501, nama: 'Guru RPP', role: 'user' } as any;

    sessionStorage.setItem('kkg_bridge_data', JSON.stringify({
      source: 'rpp',
      target: 'slide',
      mataPelajaran: 'Matematika',
      topik: 'Pecahan Senilai dengan Kertas Lipat',
      jenjangKelas: 'Kelas 4',
      semester: '2',
      strategi: 'Problem Based Learning',
    }));

    const studio = await import('../public/static/js/pages/slide.js');
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    expect(sessionStorage.getItem('kkg_bridge_data')).toBeNull();
    expect((document.querySelector('#sg-main-prompt') as unknown as HTMLTextAreaElement).value).toBe('Pecahan Senilai dengan Kertas Lipat');
    expect((document.querySelector('#sg-brief-form [name="mataPelajaran"]') as unknown as HTMLSelectElement).value).toBe('Matematika');
    expect((document.querySelector('#sg-brief-form [name="jenjangKelas"]') as unknown as HTMLSelectElement).value).toBe('Kelas 4');
    expect((document.querySelector('#sg-brief-form [name="semester"]') as unknown as HTMLSelectElement).value).toBe('2');
    expect((document.querySelector('#sg-brief-form [name="extraInstructions"]') as unknown as HTMLTextAreaElement).value).toContain('Problem Based Learning');
  });

  it('consumes Analisis CP kkg_bridge_data from localStorage and ignores non-slide targets', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 502, nama: 'Guru CP', role: 'user' } as any;

    // First verify target:'kisi' is NOT consumed by Slide Studio
    sessionStorage.setItem('kkg_bridge_data', JSON.stringify({
      source: 'analisis-cp',
      target: 'kisi',
      topik: 'Harus Tetap Untuk Kisi',
    }));
    const studio = await import('../public/static/js/pages/slide.js');
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();
    expect(sessionStorage.getItem('kkg_bridge_data')).not.toBeNull();
    expect((document.querySelector('#sg-main-prompt') as HTMLTextAreaElement).value).toBe('');
    sessionStorage.removeItem('kkg_bridge_data');

    // Now test localStorage fallback with target:'slide' + CP/TP
    localStorage.setItem('kkg_bridge_data', JSON.stringify({
      source: 'analisis-cp',
      target: 'slide',
      mataPelajaran: 'Bahasa Indonesia',
      jenjangKelas: 'Kelas 2',
      semester: 1,
      topik: 'Membaca Teks Pendek',
      capaian: 'Murid mampu memahami pesan lisan dan teks pendek.',
      tujuanPembelajaran: 'Mengidentifikasi tokoh utama dalam cerita.',
    }));
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    expect(localStorage.getItem('kkg_bridge_data')).toBeNull();
    const s = (window as any).slideGenState;
    expect(s.config.topik).toBe('Membaca Teks Pendek');
    expect(s.config.jenjangKelas).toBe('Kelas 2');
    expect(s.config.mataPelajaran).toBe('Bahasa Indonesia');
    expect(s.config.extraInstructions).toContain('Capaian Pembelajaran');
    expect(s.config.extraInstructions).toContain('Mengidentifikasi tokoh utama');
    expect(s.config).not.toHaveProperty('tujuanPembelajaran');
  });

  it('prevents #sg-teacher-review DOM leak and keeps provider badge during updateField()', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 503, nama: 'Guru Editor', role: 'user' } as any;

    const studio = await import('../public/static/js/pages/slide.js');
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    const s = (window as any).slideGenState;
    s.deck = {
      title: 'Ekosistem Sawah',
      slides: [
        normalizeSlide({
          layout: 'imageText',
          title: 'Produsen Sawah',
          content: ['Padi menghasilkan makanan melalui fotosintesis.'],
          image: { url: TINY_PNG_DATA_URL, alt: 'Padi', provider: 'scope', source: 'modelscope-ai' },
        }),
      ],
    };
    s.view = 'editor';
    s.index = 0;

    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    expect(document.querySelectorAll('#sg-teacher-review')).toHaveLength(1);
    expect(document.querySelector('#sg-slide-render-area .ss-image-provider-badge')?.textContent).toBe('scope');

    const titleInput = document.querySelector<HTMLInputElement>('[data-field="title"]')!;
    for (let i = 1; i <= 5; i++) {
      titleInput.value = `Produsen Sawah Edit ${i}`;
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(document.querySelectorAll('#sg-teacher-review')).toHaveLength(1);
    expect(document.querySelector('#sg-slide-render-area .ss-image-provider-badge')?.textContent).toBe('scope');
  });

  it('never defaults Fase A (Kelas 1–2) to IPAS and uses UI confirm dialog instead of native confirm', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 504, nama: 'Guru Kelas 1', role: 'user', kelas: '1' } as any;

    const studio = await import('../public/static/js/pages/slide.js');
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    const mapelSelect = document.querySelector('#sg-brief-form [name="mataPelajaran"]') as unknown as HTMLSelectElement;
    expect(mapelSelect.value).toBe('Bahasa Indonesia');
    expect(mapelSelect.value).not.toContain('IPAS');

    // Switching from Kelas 5 IPAS -> Kelas 2 automatically moves off IPAS
    const kelasSelect = document.querySelector('#sg-brief-form [name="jenjangKelas"]') as unknown as HTMLSelectElement;
    kelasSelect.value = 'Kelas 5';
    kelasSelect.dispatchEvent(new Event('input', { bubbles: true }));
    mapelSelect.value = 'Ilmu Pengetahuan Alam dan Sosial (IPAS)';
    mapelSelect.dispatchEvent(new Event('input', { bubbles: true }));
    kelasSelect.value = 'Kelas 2';
    kelasSelect.dispatchEvent(new Event('input', { bubbles: true }));
    expect(mapelSelect.value).toBe('Bahasa Indonesia');

    // Verify UI confirmation dialog opens on #sg-new (not native confirm)
    const s = (window as any).slideGenState;
    s.deck = { title: 'Deck Aktif', slides: [normalizeSlide({ layout: 'content', title: 'Judul', content: ['Isi'] })] };
    s.view = 'editor';
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    document.querySelector<HTMLButtonElement>('#sg-new')!.click();
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    dialog!.querySelector<HTMLButtonElement>('[data-confirm-action="cancel"]')!.click();
    await new Promise(r => setTimeout(r, 180));
    expect((window as any).slideGenState.deck.slides).toHaveLength(1);
  });

  it('preserves AI raster photos in archiveDeck() and uses Dark Mode safe tokens in slide.js', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 505, nama: 'Guru Arsip', role: 'user' } as any;

    const studio = await import('../public/static/js/pages/slide.js');
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    const s = (window as any).slideGenState;
    s.deck = {
      title: 'Fotosintesis',
      slides: [
        normalizeSlide({
          layout: 'imageText',
          title: 'Daun Hijau',
          content: ['Klorofil menangkap energi cahaya matahari.'],
          image: { url: TINY_PNG_DATA_URL, alt: 'Daun hijau', provider: 'vultr', source: 'vultr-ai' },
        }),
      ],
    };
    s.view = 'editor';
    document.querySelector('#main-content')!.innerHTML = studio.renderSlide();
    studio.initSlide();

    document.querySelector<HTMLButtonElement>('#sg-save-archive')!.click();
    const archived = JSON.parse(localStorage.getItem('kkg_archive_slide_505') || '[]');
    expect(archived).toHaveLength(1);
    expect(archived[0].content.deck.slides[0].image.url).toBe(TINY_PNG_DATA_URL);

    // Static checks for dark mode safety & zero onclick
    const slideSrc = readFileSync('public/static/js/pages/slide.js', 'utf8');
    expect(slideSrc).not.toContain('--kkg-');
    expect(slideSrc).not.toContain('background:#fff');
    expect(slideSrc).not.toMatch(/\bonclick=/i);
  });
});

describe('Paket D — File Storage, Windows ZIP/RAR, Content-Disposition & Logo Fallback', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let r2: ReturnType<typeof createMemoryR2>;
  let app: Hono<any>;

  const envObj = () => ({ DB: db as any, STORAGE: r2 as any });
  const reqWithCookie = (path: string, cookie: string, init: RequestInit = {}) => {
    const req = new Request(`http://localhost${path}`, init);
    const origGet = req.headers.get.bind(req.headers);
    req.headers.get = (name: string) => (name.toLowerCase() === 'cookie' ? cookie : origGet(name));
    return app.fetch(req, envObj());
  };

  beforeEach(() => {
    db = migratedDatabase();
    r2 = createMemoryR2();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active, tenant_id) VALUES
        (201, 'Super Admin', 'sa@kkg.id', 'h', 'user', 'user', 'super_admin', 'SDN 1', 1, 1, 'kkg-gugus-3-wanayasa'),
        (202, 'Guru Upload', 'guru@kkg.id', 'h', 'user', 'user', 'user', 'SDN 2', 1, 1, 'kkg-gugus-3-wanayasa');
      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_sa', 201, datetime('now', '+1 day')),
        ('sess_guru', 202, datetime('now', '+1 day'));
    `);
    app = new Hono();
    app.route('/api/files', filesRoutes);
    app.route('/api/materi', materiRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('normalizes storage filenames and folders to eliminate ".." consistently', async () => {
    expect(sanitizeStorageFilename('RPP..Kelas 5...final.pdf')).toBe('RPP.Kelas_5.final.pdf');
    expect(sanitizeStorageFilename('../../rahasia..doc.pdf')).toBe('rahasia.doc.pdf');
    expect(sanitizeStorageFilename('....')).toBe('file');
    expect(sanitizeStorageFolder('../materi//../2026')).toBe('materi/2026');

    const file = new File([VALID_PDF_BYTES], 'Modul..Ajar...Kelas5.pdf', { type: 'application/pdf' });
    const uploaded = await uploadFile({ STORAGE: r2 }, file, '../materi');
    expect(uploaded.error).toBeUndefined();
    expect(uploaded.path).not.toContain('..');
    expect(uploaded.path).toMatch(/^materi\/\d+_Modul\.Ajar\.Kelas5\.pdf$/);
  });

  it('accepts Windows ZIP/RAR MIME types with strict PK/Rar! magic bytes and rejects spoofed files', async () => {
    expect(hasZipMagicBytes(VALID_ZIP_BYTES)).toBe(true);
    expect(hasZipMagicBytes(new Uint8Array([1, 2, 3, 4]))).toBe(false);
    expect(hasRarMagicBytes(VALID_RAR4_BYTES)).toBe(true);
    expect(hasRarMagicBytes(VALID_RAR5_BYTES)).toBe(true);
    expect(hasRarMagicBytes(new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x99]))).toBe(false);

    // 1. Windows application/x-zip-compressed on /api/files/upload
    const zipForm = new FormData();
    zipForm.append('file', new File([VALID_ZIP_BYTES], 'perangkat..ajar.zip', { type: 'application/x-zip-compressed' }));
    const zipRes = await reqWithCookie('/api/files/upload', 'session=sess_guru', {
      method: 'POST',
      body: zipForm,
    });
    expect(zipRes.status).toBe(201);
    const zipJson: any = await zipRes.json();
    expect(zipJson.data.contentType).toBe('application/zip');
    expect(zipJson.data.filename).not.toContain('..');

    // 2. Windows application/vnd.rar on /api/materi
    const rarForm = new FormData();
    rarForm.append('judul', 'Arsip Modul RAR5');
    rarForm.append('file', new File([VALID_RAR5_BYTES], 'paket-modul.rar', { type: 'application/vnd.rar' }));
    const rarRes = await reqWithCookie('/api/materi', 'session=sess_guru', {
      method: 'POST',
      body: rarForm,
    });
    expect(rarRes.status).toBe(201);

    // 3. Windows application/octet-stream with valid .zip magic bytes on /api/materi
    const octetZipForm = new FormData();
    octetZipForm.append('judul', 'Arsip Octet ZIP');
    octetZipForm.append('file', new File([VALID_ZIP_BYTES], 'lampiran.zip', { type: 'application/octet-stream' }));
    const octetZipRes = await reqWithCookie('/api/materi', 'session=sess_guru', {
      method: 'POST',
      body: octetZipForm,
    });
    expect(octetZipRes.status).toBe(201);

    // 4. Spoofed .zip with application/octet-stream and invalid magic bytes MUST FAIL (400)
    const fakeZipForm = new FormData();
    fakeZipForm.append('judul', 'Fake ZIP');
    fakeZipForm.append('file', new File([new TextEncoder().encode('<script>alert(1)</script>')], 'fake.zip', { type: 'application/octet-stream' }));
    const fakeZipRes = await reqWithCookie('/api/materi', 'session=sess_guru', {
      method: 'POST',
      body: fakeZipForm,
    });
    expect(fakeZipRes.status).toBe(400);

    // 5. Spoofed .exe / .html with application/octet-stream MUST FAIL (400)
    const exeForm = new FormData();
    exeForm.append('file', new File([VALID_ZIP_BYTES], 'evil.html', { type: 'application/octet-stream' }));
    const exeRes = await reqWithCookie('/api/files/upload', 'session=sess_guru', {
      method: 'POST',
      body: exeForm,
    });
    expect(exeRes.status).toBe(400);
  });

  it('sets safe Content-Disposition filename and restricts logo redirect strictly to logos/ image assets', async () => {
    const pdfForm = new FormData();
    pdfForm.append('file', new File([VALID_PDF_BYTES], 'Modul "Kelas 5";v1..pdf', { type: 'application/pdf' }));
    const upRes = await reqWithCookie('/api/files/upload', 'session=sess_guru', {
      method: 'POST',
      body: pdfForm,
    });
    expect(upRes.status).toBe(201);
    const upJson: any = await upRes.json();
    const key = upJson.data.key;

    // Default download -> attachment with sanitized filename="..."
    const dlRes = await reqWithCookie(`/api/files/${key}`, 'session=sess_guru');
    expect(dlRes.status).toBe(200);
    const cd = dlRes.headers.get('content-disposition') || '';
    expect(cd).toMatch(/^attachment; filename="[^"]+"; filename\*=UTF-8''/);
    expect(cd).not.toContain('..');

    // Inline PDF preview -> inline with frame-ancestors 'self'
    const inlineRes = await reqWithCookie(`/api/files/${key}?inline=1`, 'session=sess_guru');
    expect(inlineRes.status).toBe(200);
    expect(inlineRes.headers.get('content-disposition')).toMatch(/^inline; filename="[^"]+"/);
    expect(inlineRes.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");

    // Missing PDF containing "logo" must NEVER redirect to PNG logo
    const missingMateriLogoPdf = await reqWithCookie('/api/files/materi/panduan-logo-kkg.pdf', 'session=sess_guru');
    expect(missingMateriLogoPdf.status).toBe(404);

    const missingLogosPdf = await app.request('/api/files/logos/pedoman-logo.pdf', {}, envObj());
    expect(missingLogosPdf.status).toBe(404);

    // Missing logos/*.png DOES redirect cleanly to fallback logo PNG
    const missingLogoPng = await app.request('/api/files/logos/gugus-3.png', {}, envObj());
    expect(missingLogoPng.status).toBe(302);
    expect(missingLogoPng.headers.get('location')).toBe('/static/img/logo-kkg.png');
  });
});

describe('Paket D — Pustaka Materi UI (materi.js)', () => {
  const apiMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    document.body.innerHTML = '<div id="app"><main id="main-content"></main></div>';
    apiMock.mockReset();
    vi.doMock('../public/static/js/api.js', async original => ({
      ...await original<any>(),
      api: apiMock,
      getCsrfToken: () => 'csrf-test-token',
      refreshCsrfToken: async () => 'csrf-test-token',
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock('../public/static/js/api.js');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('tracks download count, supports super_admin controls, debounces search, and opens PDF/image preview modal', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 901, nama: 'Super Admin UI', role: 'user', role_extended: 'super_admin' } as any;

    const sampleItems = [
      {
        id: 11,
        judul: 'Modul Pecahan PDF',
        deskripsi: 'Panduan belajar pecahan untuk murid SD.',
        jenis: 'Modul',
        jenjang: 'Kelas 5',
        kategori: 'Matematika',
        file_key: 'managed/files/pdf-11',
        file_name: 'modul-pecahan.pdf',
        file_size: 204800,
        uploaded_by: 999,
        download_count: 3,
        avg_rating: 4.5,
        total_reviews: 2,
      },
      {
        id: 12,
        judul: 'Poster Siklus Air',
        deskripsi: 'Gambar ilustrasi siklus air.',
        jenis: 'Media Ajar',
        jenjang: 'Kelas 4',
        kategori: 'IPAS',
        file_key: 'managed/files/img-12',
        file_name: 'siklus-air.png',
        file_size: 51200,
        uploaded_by: 999,
        download_count: 7,
        avg_rating: 5,
        total_reviews: 1,
      },
    ];

    apiMock.mockImplementation(async (path: string, opts?: any) => {
      if (path === '/materi/11/download' && opts?.method === 'POST') {
        return { success: true, data: { id: 11, download_count: 4 } };
      }
      if (path.startsWith('/materi')) {
        return { success: true, data: sampleItems };
      }
      return { success: true, data: {} };
    });

    // @ts-expect-error JS browser page module without ambient .d.ts
    const materiMod: any = await import('../public/static/js/pages/materi.js');
    expect(materiMod.isMateriAdmin({ role: 'super_admin' })).toBe(true);
    expect(materiMod.isMateriAdmin({ role: 'user', role_extended: 'super_admin' })).toBe(true);
    expect(materiMod.isMateriAdmin({ role: 'user', role_extended: 'user' })).toBe(false);

    document.querySelector('#main-content')!.innerHTML = await materiMod.renderMateri();
    await vi.waitFor(() => expect(document.querySelectorAll('[data-materi-card]')).toHaveLength(2));

    // super_admin sees edit & delete controls even when uploaded_by !== state.user.id
    expect(document.querySelectorAll('[data-action="edit-materi"]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-action="delete-materi"]')).toHaveLength(2);

    // Clicking Download increments download counter via POST /materi/11/download
    const dlLink = document.querySelector<HTMLAnchorElement>('[data-materi-card="11"] [data-action="download-materi"]')!;
    dlLink.addEventListener('click', ev => ev.preventDefault());
    dlLink.click();
    await vi.waitFor(() => expect(document.querySelector('[data-download-count="11"]')?.textContent).toBe('4'));
    expect(apiMock).toHaveBeenCalledWith('/materi/11/download', { method: 'POST' });

    // Debounced search: rapid inputs collapse into 1 API call
    vi.useFakeTimers();
    apiMock.mockClear();
    const searchInput = document.querySelector<HTMLInputElement>('#filter-search')!;
    searchInput.value = 'P';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    searchInput.value = 'Pec';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    searchInput.value = 'Pecahan';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(apiMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(320);
    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(apiMock.mock.calls[0][0]).toBe('/materi?search=Pecahan');
    vi.useRealTimers();

    // In-app PDF preview modal + image preview modal
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-preview');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(VALID_PDF_BYTES, { status: 200, headers: { 'Content-Type': 'application/pdf' } })));

    document.querySelector<HTMLButtonElement>('[data-materi-card="11"] [data-action="preview-materi"]')!.click();
    await vi.waitFor(() => expect(document.querySelector('#materi-preview-pdf')).not.toBeNull());
    expect((document.querySelector('#materi-preview-pdf') as HTMLIFrameElement).src).toBe('blob:mock-preview');

    // Escape closes modal & revokes blob URL
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('#materi-preview-modal')).toBeNull();
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-preview');

    // Image preview modal
    document.querySelector<HTMLButtonElement>('[data-materi-card="12"] [data-action="preview-materi"]')!.click();
    await vi.waitFor(() => expect(document.querySelector('#materi-preview-image')).not.toBeNull());
    document.querySelector<HTMLButtonElement>('#btn-close-preview-modal')!.click();
    expect(document.querySelector('#materi-preview-modal')).toBeNull();
  });

  it('wires #upload-progress to XHR progress events without location.reload() and passes static hygiene checks', async () => {
    const { state } = await import('../public/static/js/state.js');
    state.user = { id: 902, nama: 'Guru Upload UI', role: 'user' } as any;
    apiMock.mockResolvedValue({ success: true, data: [] });

    class MockXHR {
      status = 201;
      responseText = JSON.stringify({ success: true, data: { id: 55, judul: 'Test Upload' } });
      withCredentials = false;
      headers: Record<string, string> = {};
      upload: { onprogress?: (ev: any) => void } = {};
      onload?: () => void;
      open() {}
      setRequestHeader(k: string, v: string) { this.headers[k] = v; }
      send() {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
        expect(document.getElementById('upload-progress')?.classList.contains('hidden')).toBe(false);
        expect(document.getElementById('progress-text')?.textContent).toBe('50%');
        expect((document.getElementById('progress-bar') as HTMLElement)?.style.width).toBe('50%');
        this.onload?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', MockXHR);

    // @ts-expect-error JS browser page module without ambient .d.ts
    const materiMod: any = await import('../public/static/js/pages/materi.js');
    document.querySelector('#main-content')!.innerHTML = await materiMod.renderMateri();
    materiMod.initMateri();

    document.querySelector<HTMLButtonElement>('#btn-show-upload-materi')!.click();
    const form = document.querySelector<HTMLFormElement>('#upload-materi-form')!;
    (form.elements.namedItem('judul') as HTMLInputElement).value = 'Modul Uji Progress';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(document.getElementById('upload-materi-modal')?.classList.contains('hidden')).toBe(true));

    // Static hygiene contracts on materi.js
    const materiSrc = readFileSync('public/static/js/pages/materi.js', 'utf8');
    expect(materiSrc).not.toContain('type="button" type="button"');
    expect(materiSrc).not.toContain('bg-[#111111]');
    expect(materiSrc).not.toContain('location.reload');
    expect(materiSrc).not.toMatch(/\bon(click|change|keyup|submit|dragover|dragleave|drop)=/i);
  });
});
