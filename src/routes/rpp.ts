import { Hono } from 'hono';
import { getOrganizationSettings } from '../lib/organization';
import { streamSSE } from 'hono/streaming';
import { createStreamJob, requireSession } from '../lib/ai-stream-job';
import { AIService } from '../services/ai';
import { successResponse, Errors } from '../lib/response';
import { generateRppBuffer, type RppInputData, type RppContentData } from '../lib/docx-generator';
import { cpData, getOfficialCP, getDynamicCP } from '../lib/cp-data';
import { getCookie, getCurrentUser } from '../lib/auth';
import { recordAIGeneration, extractAiMetaTelemetry } from '../lib/telemetry';
import { replacePesertaDidik } from './analisis-cp';
import { type AppBindings } from '../types/env';
import { requireAIAdmission } from '../lib/ai-admission';
import { attachCurriculumProvenance, recordCurriculumSnapshot } from '../lib/curriculum-provenance';
import { getDynamicCPWithSource, getFaseFromKelas } from '../lib/cp-data';
import type { CurriculumOrigin } from '../lib/curriculum-provenance';
import { copyBytesToArrayBuffer } from '../lib/binary';
import { formatTopKVisualPromptBlock, generateVisualStimulus, detectStimulusFromSoalText } from '../lib/visual-engine';
import { isSafeLogoOrKopUrl } from '../lib/url-safety';
import { sanitizeMuridTerminology } from '../lib/terminology';

const rpp = new Hono<{ Bindings: AppBindings }>();

export function enrichRppLkpdVisuals(result: any, mataPelajaran?: string, topik?: string): number {
  if (!result || !Array.isArray(result.pertemuan)) return 0;
  let count = 0;
  for (const p of result.pertemuan) {
    if (!p?.lkpd || typeof p.lkpd !== 'object') continue;
    let spec: { type: string; params?: Record<string, any>; caption?: string } | null = null;
    if (p.lkpd.visual_stimulus && typeof p.lkpd.visual_stimulus === 'object' && p.lkpd.visual_stimulus.type) {
      spec = {
        type: String(p.lkpd.visual_stimulus.type),
        params: p.lkpd.visual_stimulus.params && typeof p.lkpd.visual_stimulus.params === 'object' ? p.lkpd.visual_stimulus.params : {},
        caption: p.lkpd.visual_stimulus.caption ? String(p.lkpd.visual_stimulus.caption) : undefined
      };
    }
    let rendered = spec ? generateVisualStimulus(spec) : null;
    if (!rendered) {
      const detected = detectStimulusFromSoalText(`${p.lkpd.masalah || ''} ${p.lkpd.aktivitas || ''} ${topik || ''}`, mataPelajaran || '');
      if (detected) {
        spec = detected;
        rendered = generateVisualStimulus(detected);
      }
    }
    if (rendered && spec) {
      p.lkpd.gambar = {
        type: spec.type,
        params: spec.params || {},
        svg: rendered.svg,
        dataUri: rendered.dataUri,
        title: rendered.title,
        width: rendered.width,
        height: rendered.height
      };
      count++;
    }
  }
  return count;
}

// Helper kalkulasi distribusi waktu RPP Deep Learning
export function calculateTimeDistribution(alokasiWaktu?: string) {
  const timeStr = alokasiWaktu || '';
  const match = timeStr.match(/(\d+)\s*[xX]\s*(\d+)/);
  const totalMinutes = match ? parseInt(match[1]) * parseInt(match[2]) : (parseInt(timeStr.replace(/\D/g, '')) || 70);

  const breakdown = {
    pendahuluan: Math.round(totalMinutes * (5 / 70)),
    mindful: Math.round(totalMinutes * (15 / 70)),
    meaningful: Math.round(totalMinutes * (30 / 70)),
    joyful: Math.round(totalMinutes * (15 / 70)),
    penutup: Math.round(totalMinutes * (5 / 70))
  };
  const currentSum = Object.values(breakdown).reduce((a, b) => a + b, 0);
  breakdown.meaningful += (totalMinutes - currentSum);

  const timeDist = {
    pen: `${breakdown.pendahuluan} Menit`,
    min: `${breakdown.mindful} Menit`,
    mea: `${breakdown.meaningful} Menit`,
    joy: `${breakdown.joyful} Menit`,
    clo: `${breakdown.penutup} Menit`
  };

  return { totalMinutes, timeDist, breakdown };
}

// Helper perumusan prompt RPP Deep Learning
export function buildRppPrompt(body: any, baseCP: string | null, timeDist: any, totalMinutes: number, curriculumSource?: { origin: Exclude<CurriculumOrigin, 'mixed'>; regulationLabel?: string | null }) {
  const {
    namaSekolah, namaGuru, mataPelajaran, topik, jenjangKelas,
    semester, alokasiWaktu, strategi, jumlahPertemuan,
    profilLulusan, lampirkanLKPD, aiProvider
  } = body;

  const numP = Math.max(1, parseInt(String(jumlahPertemuan), 10) || 1);

  const origin = curriculumSource?.origin;
  const sourceDescription = origin === 'user-input'
    ? 'masukan guru (belum ditinjau)'
    : origin === 'd1'
      ? `entri katalog D1 yang belum ditinjau${curriculumSource?.regulationLabel ? `; label tersimpan: ${curriculumSource.regulationLabel} (bukan verifikasi)` : ''}`
      : origin === 'static'
        ? 'fallback katalog statis aplikasi yang belum ditinjau'
        : 'sumber yang belum ditentukan dan belum diverifikasi';
  const userCP = baseCP
    ? `Gunakan teks CP dari ${sourceDescription} sebagai konteks, tanpa menganggapnya telah diverifikasi: "${baseCP}". Sesuaikan rumusan CP agar relevan dengan topik "${topik}".`
    : 'Tidak ada teks CP sumber yang tersedia; jangan menyajikan teks yang dibuat sebagai kutipan atau verifikasi resmi. Susun draf pembelajaran berdasarkan topik yang diberikan.';

  const profileDimensions = Array.isArray(profilLulusan)
    ? profilLulusan.join(', ')
    : (profilLulusan || '');

  const bedrockWarning = aiProvider === 'bedrock'
    ? "\n\n      PERINGATAN KRITIS LIMITASI TOKEN:\n      Anda sedang berjalan di sistem Bedrock dengan batas keras 4000 output token. Jika teks terlalu panjang, JSON akan terpotong (rusak)! Untuk mencegah ini:\n      1. WAJIB menggunakan poin-poin sangat singkat (maksimal 5-7 kata per poin).\n      2. JANGAN menulis narasi paragraf panjang.\n      3. Hapus semua kalimat pengantar/penutup basa-basi.\n      4. Jadikan setiap aktivitas sesingkat mungkin tapi tetap jelas."
    : "";

  return `
      Bertindaklah sebagai ahli kurikulum Deep Learning & Understanding by Design (UbD).
      Tugas Anda adalah menyusun RPP (Rencana Pelaksanaan Pembelajaran) yang MENDALAM, TERSTRUKTUR, dan SIAP AJAR.${bedrockWarning}
      
      Gunakan bahasa yang jelas, padat, dan tidak bertele-tele. Jangan gunakan kalimat pengisi (filler).

      DATA SEKOLAH:
      Sekolah: ${namaSekolah}
      Guru: ${namaGuru}
      Mapel: ${mataPelajaran}
      Topik: ${topik}
      Kelas: ${jenjangKelas}
      Semester: ${semester}
      Strategi: ${strategi}
      Alokasi: ${alokasiWaktu}
      Jumlah Pertemuan: ${jumlahPertemuan}

      BAGIAN 1: IDENTIFIKASI
      - Analisis kesiapan belajar murid: Jelaskan secara spesifik level kognitif murid saat ini, miskonsepsi yang mungkin terjadi, dan prasyarat pengetahuan (maks. 3 kalimat).
      - Karakteristik gaya belajar: Jelaskan implikasi sebaran gaya belajar (visual/auditori/kinestetik) di kelas ini.
      - Kebutuhan khusus: Jelaskan kebutuhan emosional atau dukungan khusus yang relevan dengan topik ${topik}.

      BAGIAN 2: DESAIN PEMBELAJARAN
      - ${userCP}
      - Deskripsi Strategi: Jelaskan secara padat bagaimana ${strategi} akan diterapkan.
      - Profil Lulusan: ${profileDimensions}. Jelaskan cara melatih dimensi ini dalam 1 kalimat.
      - Diferensiasi:
        * Visual: Sebutkan media spesifik (gambar/video/diagram).
        * Auditori: Sebutkan instruksi atau bentuk diskusi lisan spesifik.
        * Kinestetik: Sebutkan aktivitas fisik spesifik.
      - Tujuan Pembelajaran (TP): Minimal 3 TP per pertemuan (1 LOTS, 2 HOTS).

      BAGIAN 3: SKENARIO PEMBELAJARAN (INTI GENERATED RPP)
      Ini adalah bagian terpenting. Untuk SETIAP PERTEMUAN, buat skenario yang aplikatif dengan alur:

      1. PENDAHULUAN
         - Sapaan, doa, absensi, ice breaking (sebutkan aktivitas spesifiknya).
         - Apersepsi: Pertanyaan pemantik dan ekspektasi respon murid.
         - Penyampaian tujuan.

      2. MINDFUL (BERKESADARAN)
         - Tuliskan 1 instruksi verbal spesifik dari guru untuk memusatkan perhatian murid.
         - Kegiatan observasi atau stimulasi awal.

      3. MEANINGFUL (BERMAKNA)
         - Ini adalah inti materi. Tuliskan langkah konstruksi pemahaman secara berurutan.
         - Aktivitas kolaborasi atau eksperimen yang spesifik.
         - Kaitkan materi dengan dunia nyata murid.

      4. JOYFUL (MENGGEMBIRAKAN)
         - Aktivitas perayaan pemahaman (game atau kuis interaktif).
         - Relevansi: Bagaimana ini membuat murid merasa berhasil/bangga?

      5. PENUTUP
         - Refleksi bersama: 1 pertanyaan penutup dari guru.
         - Penyampaian tindak lanjut (tugas atau persiapan pertemuan berikutnya).
         - Doa dan salam.

      ATURAN KERAS (STRICT RULES):
      1. FORMAT STEP-BY-STEP: WAJIB memecah narasi menjadi poin-poin daftar kegiatan yang diawali simbol "- ". JANGAN menulis dalam satu paragraf blok besar.
      2. KUALITAS PER POIN: ${numP > 1
        ? `Karena menyusun ${numP} pertemuan sekaligus, tulis 1-2 kalimat operasional yang jelas, terarah, dan bermakna pada setiap poin. Hindari narasi bertele-tele agar seluruh pertemuan tersusun tuntas.`
        : `Setiap poin strip harus jelas dan mendetail (minimal 2-3 kalimat operasional per poin).`}
      3. KONSISTENSI: Pertemuan ke-2 sampai ke-${jumlahPertemuan} HARUS sama mutu dan strukturnya.
      4. KELENGKAPAN JUMLAH PERTEMUAN (MUTLAK): Array "pertemuan" WAJIB berisi tepat ${jumlahPertemuan} objek pertemuan (nomor 1 sampai nomor ${jumlahPertemuan}). Setiap pertemuan harus memuat kelima fase kegiatan secara utuh: pendahuluan, mindful, meaningful, joyful, dan penutup. DILARANG KERAS hanya menulis pertemuan pertama!
      5. EFISIENSI TOKEN & KELENGKAPAN OUTPUT (MUTLAK): Lakukan penalaran secara fokus pada inti materi. Kelola kapasitas token agar SEMUA ${jumlahPertemuan} pertemuan dari nomor 1 sampai ${jumlahPertemuan} selesai tuntas beserta asesmen tanpa terpotong di tengah jalan!
      6. ANTI-DUPLIKASI (CRITICAL): JANGAN PERNAH mengulang aktivitas atau pertanyaan yang sama di fase berbeda. Contoh: Jika pertanyaan pemantik sudah ada di Pendahuluan, JANGAN TULIS LAGI di Mindful. Setiap fase harus unik dan progressive.
      7. ALOKASI WAKTU (WAJIB IKUTI HITUNGAN INI): Pendahuluan=${timeDist.pen}, Mindful=${timeDist.min}, Meaningful=${timeDist.mea}, Joyful=${timeDist.joy}, Penutup=${timeDist.clo}. Total = ${totalMinutes} Menit. JANGAN UBAH ANGKA INI.

      ${lampirkanLKPD === 'Ya' ? (numP > 1 ? `WAJIB GENERATE LKM (Lembar Kerja Murid) untuk setiap pertemuan (lihat struktur JSON, tetap gunakan kunci JSON "lkpd"). Karena ada ${numP} pertemuan, sediakan 2-3 butir aktivitas/soal inti per LKM agar kapasitas token terjaga.` : `WAJIB GENERATE LKM (Lembar Kerja Murid) LENGKAP untuk setiap pertemuan (lihat struktur JSON, tetap gunakan kunci JSON "lkpd").`) : ''}

      Struktur JSON Output (Wajib Valid JSON):
      {
        "identifikasi": {
          "kesiapan": "Analisis kesiapan...",
          "karakteristik": "Karakteristik gaya belajar...",
          "kebutuhan": "Kebutuhan utama murid..."
        },
        "desain": {
          "capaian": "Capaian Pembelajaran...",
          "metode_relevan": "Daftar metode...",
          "metode_pembelajaran": {
            "strategi": "Nama metode pembelajaran",
            "langkah_langkah": [
              "Sintak 1: Deskripsi...",
              "Sintak 2: Deskripsi..."
            ]
          },
          "sarana_prasarana": {
            "sumber_belajar": "...",
            "media": "...",
            "alat_peraga": "..."
          },
          "diferensiasi": {
            "visual": "Kegiatan untuk murid visual...",
            "auditori": "Kegiatan untuk murid auditori...",
            "kinestetik": "Kegiatan untuk murid kinestetik..."
          }
        },
        "pertemuan": [
          {
            "nomor": 1,
            "tujuan_pertemuan": ["TP 1 (LOTS)", "TP 2 (HOTS)", "TP 3 (HOTS)"],
            "kegiatan": {
              "pendahuluan": { "isi": "Narasi panjang pendahuluan...", "waktu": "${timeDist.pen}" },
              "mindful": { "isi": "Narasi panjang mindful...", "waktu": "${timeDist.min}" },
              "meaningful": { "isi": "Narasi panjang meaningful...", "waktu": "${timeDist.mea}" },
              "joyful": { "isi": "Narasi panjang joyful...", "waktu": "${timeDist.joy}" },
              "penutup": { "isi": "Narasi panjang penutup...", "waktu": "${timeDist.clo}" }
            }${lampirkanLKPD === 'Ya' ? `,
            "lkpd": {
              "identitas_petunjuk": "Langkah-langkah pengerjaan...",
              "tujuan_siswa": "Tujuan dengan bahasa sederhana...",
              "masalah": "Kasus/masalah untuk didiskusikan...",
              "aktivitas": "Instruksi kerja murid...",
                "hasil_kerja": "Format pengisian jawaban...",
              "penilaian": "Minimal 5 soal latihan (Tuliskan secara naratif berurutan 1-5, jangan menggunakan format JSON di dalam field ini. Berikan pilihan A,B,C,D untuk PG atau soal terbuka untuk Esai).",
              "visual_stimulus": { "type": "id_template_svg_sd", "params": {}, "caption": "Keterangan gambar stimulus LKM" }
            }` : ''}
          }
        ],
        "asesmen": {
          "formatif": "...",
          "sumatif": "..."
        }
      }

      KHUSUS UNTUK LKM (kunci JSON "lkpd"):
      - identitas_petunjuk: Tuliskan cara murid mengerjakan LKM ini.
      - tujuan_siswa: Tuliskan tujuan pembelajaran yang ramah anak.
      - masalah: Berikan narasi masalah yang menantang.
      - aktivitas: Berikan langkah 1, 2, 3 untuk dikerjakan murid.
      - hasil_kerja: Berikan panduan apa yang harus ditulis di lembar jawaban.
      - penilaian: Wajib berikan minimal 5 soal (pilihan ganda atau esai).
      ${lampirkanLKPD === 'Ya' ? `- visual_stimulus: Pilih 1 ID diagram paling relevan dari daftar Katalog Visual Engine SD berikut untuk memperjelas kasus/aktivitas LKM (kosongkan atau abaikan jika materi murni naratif tanpa diagram):\n${formatTopKVisualPromptBlock(mataPelajaran, jenjangKelas, topik, 8)}` : ''}

      ATURAN TERMINOLOGI:
      - DILARANG MENGGUNAKAN KATA 'Peserta Didik', 'Siswa', atau 'LKPD'. Selalu gunakan kata 'Murid' / 'murid' dan 'LKM' (Lembar Kerja Murid).
    `;
}

// Generate RPP (Standar / Non-Streaming)
rpp.post('/generate', requireSession, requireAIAdmission, async (c) => {
  try {
    const body = await c.req.json();
    const {
      namaSekolah, namaGuru, mataPelajaran, topik, jenjangKelas,
      capaianPembelajaran, lampirkanLKPD, aiProvider
    } = body;

    const genStartedAt = Date.now();
    const ai = new AIService(c.env);
    ai.setAbortSignal(c.req.raw.signal);
    try { ai.setExecutionContext(c.executionCtx); } catch {}
    await ai.loadProviders(c.env.DB);

    const { totalMinutes, timeDist } = calculateTimeDistribution(body.alokasiWaktu);

    const cpSource = capaianPembelajaran && String(capaianPembelajaran).trim()
      ? { text: String(capaianPembelajaran), origin: 'user-input' as const, subject: mataPelajaran || '', phase: '' }
      : await getDynamicCPWithSource(c.env.DB, mataPelajaran, jenjangKelas);
    const baseCP = cpSource.text;
    const curriculum = await recordCurriculumSnapshot({ db: c.env.DB, subject: mataPelajaran || cpSource.subject, phase: cpSource.phase || getFaseFromKelas(jenjangKelas) || '', components: { cp: { text: baseCP || '', origin: cpSource.origin } }, regulationLabel: cpSource.origin === 'd1' ? cpSource.regulationLabel : undefined });
    const prompt = buildRppPrompt(body, baseCP, timeDist, totalMinutes, cpSource);

    const slugMap: Record<string, string> = {
      vertex: 'vertex-proxy',
      gemini: 'gemini-flash',
      bedrock: 'bedrock-claude',
      mistral: 'mistral-large',
      z_ai: 'glm4-flash'
    };
    const preferredSlug = slugMap[aiProvider] || aiProvider;
    const result = await ai.generateJSON(prompt, preferredSlug);

    if (lampirkanLKPD !== 'Ya' && result?.pertemuan) {
      result.pertemuan.forEach((p: any) => delete p.lkpd);
    } else if (lampirkanLKPD === 'Ya') {
      enrichRppLkpdVisuals(result, mataPelajaran, topik);
    }

    try {
      const sessionId = getCookie(c.req.header('Cookie'), 'session');
      const user = await getCurrentUser(c.env.DB, sessionId);
      await recordAIGeneration(c.env.DB, {
        user_id: user?.id,
        user_nama: user?.nama || (namaGuru || 'Guru'),
        sekolah: user?.sekolah || (namaSekolah || 'SD Negeri Binaan'),
        feature_type: 'RPP',
        mata_pelajaran: mataPelajaran,
        topik: topik,
        jenjang_kelas: jenjangKelas,
        ai_provider: preferredSlug,
        duration_ms: Date.now() - genStartedAt,
        ...extractAiMetaTelemetry(result),
      });
    } catch (_) {}

    return successResponse(c, attachCurriculumProvenance(sanitizeMuridTerminology(replacePesertaDidik(result)), curriculum));
  } catch (e: any) {
    console.error('RPP Gen Error:', e);
    return Errors.internal(c, e.message);
  }
});

// Generate RPP Stream (SSE - Live Monitor)
rpp.use('/generate-stream', requireSession, requireAIAdmission);
rpp.post('/generate-stream', async (c) => {
  try {
    const body = await c.req.json();
    const {
      namaSekolah, namaGuru, mataPelajaran, topik, jenjangKelas,
      capaianPembelajaran, lampirkanLKPD, aiProvider
    } = body;

    if (!topik || !String(topik).trim()) {
      return Errors.badRequest(c, 'Topik/Materi wajib diisi');
    }

    const genStartedAt = Date.now();
    const ai = new AIService(c.env);
    ai.setAbortSignal(c.req.raw.signal);
    try { ai.setExecutionContext(c.executionCtx); } catch {}
    await ai.loadProviders(c.env.DB);

    const { totalMinutes, timeDist } = calculateTimeDistribution(body.alokasiWaktu);

    const cpSource = capaianPembelajaran && String(capaianPembelajaran).trim()
      ? { text: String(capaianPembelajaran), origin: 'user-input' as const, subject: mataPelajaran || '', phase: '' }
      : await getDynamicCPWithSource(c.env.DB, mataPelajaran, jenjangKelas);
    const baseCP = cpSource.text;
    const curriculum = await recordCurriculumSnapshot({ db: c.env.DB, subject: mataPelajaran || cpSource.subject, phase: cpSource.phase || getFaseFromKelas(jenjangKelas) || '', components: { cp: { text: baseCP || '', origin: cpSource.origin } }, regulationLabel: cpSource.origin === 'd1' ? cpSource.regulationLabel : undefined });
    const prompt = buildRppPrompt(body, baseCP, timeDist, totalMinutes, cpSource);

    const slugMap: Record<string, string> = {
      vertex: 'vertex-proxy',
      gemini: 'gemini-flash',
      bedrock: 'bedrock-claude',
      mistral: 'mistral-large',
      z_ai: 'glm4-flash'
    };
    const preferredSlug = slugMap[aiProvider] || aiProvider;

    const job = await createStreamJob(c, 'rpp', body);
    if ('response' in job) return job.response;
    c.header('X-Accel-Buffering', 'no');
    return streamSSE(c, async (rawStream) => {
      const stream = job.attach(rawStream, ai);
      try {
        const cpAttribution = cpSource.origin === 'user-input'
          ? 'masukan guru yang belum ditinjau'
          : cpSource.origin === 'd1'
            ? `entri katalog D1 yang belum ditinjau${cpSource.regulationLabel ? ` (label tersimpan: ${cpSource.regulationLabel})` : ''}`
            : 'fallback katalog statis aplikasi yang belum ditinjau';
        await stream.writeSSE({
          event: 'step',
          data: JSON.stringify({
            step: 1,
            totalSteps: 4,
            title: 'Menelaah sumber CP',
            message: `Menelaah kesiapan murid menggunakan ${cpAttribution} untuk topik "${topik}"; teks belum diverifikasi.`,
            percent: 20
          })
        });

        await stream.writeSSE({
          event: 'step',
          data: JSON.stringify({
            step: 2,
            totalSteps: 4,
            title: 'Skenario Mindful, Meaningful, Joyful',
            message: `Menghubungkan Engine AI [${preferredSlug}] & merancang langkah bermakna...`,
            percent: 45
          })
        });

        const onToken = async (token: string) => {
          try {
            await stream.writeSSE({
              event: 'token',
              data: JSON.stringify({ text: token })
            });
          } catch (_) {}
        };

        const result = await ai.generateJSONStream(prompt, preferredSlug, onToken);

        await stream.writeSSE({
          event: 'step',
          data: JSON.stringify({
            step: 3,
            totalSteps: 4,
            title: 'Memeriksa struktur RPP',
            message: 'Merapikan struktur draf dan pengaturan lampiran...',
            percent: 80
          })
        });

        if (lampirkanLKPD !== 'Ya' && result?.pertemuan) {
          result.pertemuan.forEach((p: any) => delete p.lkpd);
        } else if (lampirkanLKPD === 'Ya') {
          enrichRppLkpdVisuals(result, mataPelajaran, topik);
        }

        try {
          const sessionId = getCookie(c.req.header('Cookie'), 'session');
          const user = await getCurrentUser(c.env.DB, sessionId);
          await recordAIGeneration(c.env.DB, {
            user_id: user?.id,
            user_nama: user?.nama || (namaGuru || 'Guru'),
            sekolah: user?.sekolah || (namaSekolah || 'SD Negeri Binaan'),
            feature_type: 'RPP',
            mata_pelajaran: mataPelajaran,
            topik: topik,
            jenjang_kelas: jenjangKelas,
            ai_provider: preferredSlug,
          });
        } catch (_) {}

        await stream.writeSSE({
          event: 'step',
          data: JSON.stringify({
            step: 4,
            totalSteps: 4,
            title: 'Finalisasi Dokumen RPP',
            message: 'Draf RPP siap ditinjau sesuai kebutuhan kelas.',
            percent: 100
          })
        });

        await stream.writeSSE({
          event: 'done',
          data: JSON.stringify({
            success: true,
            data: attachCurriculumProvenance(sanitizeMuridTerminology(replacePesertaDidik(result)), curriculum)
          })
        });
      } catch (err: any) {
        if (job.signal.aborted) return;
        console.error('RPP Stream Error:', err);
        await stream.writeSSE({
          event: 'error',
          data: JSON.stringify({
            message: err.message || 'Gagal menghasilkan RPP secara streaming'
          })
        });
      } finally { await job.dispose(); }
    });
  } catch (e: any) {
    console.error('RPP Route Stream Error:', e);
    return Errors.internal(c, e.message);
  }
});

// Download RPP as DOCX (server-side generation)
rpp.post('/docx', requireSession, async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    let inputData = body.inputData;
    let content = body.content;
    const kopSuratUrl = body.kopSuratUrl;
    const lampiran = body.lampiran;

    if (typeof inputData === 'string') {
      try { inputData = JSON.parse(inputData); } catch (_) {}
    }
    if (typeof content === 'string') {
      try { content = JSON.parse(content); } catch (_) {}
    }

    if (!inputData || !content) {
      return Errors.badRequest(c, 'inputData dan content wajib diisi');
    }

    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (user && !inputData.jabatanGuru) {
      inputData.jabatanGuru = user.mata_pelajaran || user.role;
    }

    // Get KKG settings
    const kkg: any = await getOrganizationSettings(c.env.DB);

    const buffer = await generateRppBuffer(
      sanitizeMuridTerminology(replacePesertaDidik(inputData)) as RppInputData,
      sanitizeMuridTerminology(replacePesertaDidik(content)) as RppContentData,
      {
        ...kkg,
        nama_ketua: kkg.nama_ketua,
        nip_ketua: kkg.nip_ketua,
        alamat_sekretariat: kkg.alamat_sekretariat,
        tahun_ajaran: kkg.tahun_ajaran,
        nama_organisasi: kkg.nama_organisasi,
        // Gunakan kop_surat_url dari sekolah user (divalidasi aman terhadap SSRF)
        kop_surat_url: (typeof kopSuratUrl === 'string' && isSafeLogoOrKopUrl(kopSuratUrl)) ? kopSuratUrl : null,
      },
      lampiran ? sanitizeMuridTerminology(lampiran) : null  // Lampiran rubrik & penilaian (jika sudah digenerate)
    );

    const mata = String(inputData.mataPelajaran || 'RPP').replace(/[/\\?%*:|"<>]/g, '').replace(/\s+/g, '_');
    const topikStr = String(inputData.topik || 'Topik').replace(/[/\\?%*:|"<>]/g, '').replace(/\s+/g, '_');
    const filename = `RPP_${mata}_${topikStr}.docx`;

    return new Response(copyBytesToArrayBuffer(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
        'Content-Length': buffer.length.toString(),
      },
    });
  } catch (e: any) {
    console.error('RPP DOCX Error:', e);
    return Errors.internal(c, e.message);
  }
});

// Generate Lampiran Rubrik & Penilaian
rpp.post('/lampiran', requireSession, requireAIAdmission, async (c) => {
  try {
    const body = await c.req.json();
    const { mataPelajaran, topik, jenjangKelas, aiProvider } = body;

    if (!mataPelajaran || !topik) {
      return Errors.badRequest(c, 'mataPelajaran dan topik wajib diisi');
    }

    const genStartedAt = Date.now();
    const ai = new AIService(c.env);
    ai.setAbortSignal(c.req.raw.signal);
    try { ai.setExecutionContext(c.executionCtx); } catch {}
    await ai.loadProviders(c.env.DB);

    const prompt = `Bertindaklah sebagai Ahli Asesmen Pendidikan Kurikulum Merdeka.
Berdasarkan RPP tentang mapel ${mataPelajaran}, topik ${topik} untuk kelas ${jenjangKelas || ''}, buatkan LAMPIRAN RUBRIK PENILAIAN yang lengkap.

OUTPUT YANG DIBUTUHKAN (Format JSON):
{
  "kognitif": {
    "deskripsi": "Rubrik penilaian pengetahuan...",
    "tabel": [
       { "kriteria": "...", "skor_4": "...", "skor_3": "...", "skor_2": "...", "skor_1": "..." }
    ]
  },
  "keterampilan": {
    "deskripsi": "Rubrik penilaian keterampilan/praktik...",
    "tabel": [
       { "aspek": "...", "skor_4": "...", "skor_3": "...", "skor_2": "...", "skor_1": "..." }
    ]
  },
  "sikap": {
     "deskripsi": "Rubrik observasi sikap 8 Dimensi Profil Lulusan berdasarkan SK Kepala BSKAP No. 058/H/KR/2025...",
     "indikator": [
       "Keimanan dan Ketakwaan terhadap Tuhan YME",
       "Kewargaan",
       "Penalaran Kritis",
       "Kreativitas",
       "Kolaborasi",
       "Kemandirian",
       "Kesehatan",
       "Komunikasi"
     ],
     "catatan": "Panduan pengisian jurnal sikap berdasarkan 3 tahapan perkembangan: Berkembang (menuju standar), Cakap (standar kelulusan/SKL), dan Mahir (melampaui standar)."
  }
}

Pastikan rubrik RELEVAN dengan kegiatan pembelajaran di RPP yang sudah dibuat untuk topik ${topik} kelas ${jenjangKelas || ''}.
Wajib mengisi minimal 4-5 baris tabel untuk kognitif dan keterampilan.`;

    const slugMap: Record<string, string> = {
      vertex: 'vertex-proxy',
      gemini: 'gemini-flash',
      bedrock: 'bedrock-claude',
      mistral: 'mistral-large',
      z_ai: 'glm4-flash'
    };
    const preferredSlug = slugMap[aiProvider] || aiProvider;
    const result = sanitizeMuridTerminology(await ai.generateJSON(prompt, preferredSlug));
    return successResponse(c, result);
  } catch (e: any) {
    console.error('Lampiran Gen Error:', e);
    return Errors.internal(c, e.message);
  }
});

// Save RPP
rpp.post('/save', requireSession, async (c) => {
  try {
    const body = await c.req.json();
    const user: any = c.get('user' as any);
    if (!user?.id) return Errors.unauthorized(c);
    const {
      mataPelajaran, topik, jenjangKelas, semester, alokasiWaktu, strategi,
      content, inputData
    } = body;

    const result: any = await c.env.DB.prepare(`
      INSERT INTO rpp_history (
        user_id, mata_pelajaran, topik, jenjang_kelas, semester, alokasi_waktu, strategi,
        content_json, input_data_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id
    `).bind(
      user.id,
      mataPelajaran, topik, jenjangKelas, semester, alokasiWaktu, strategi,
      JSON.stringify(content), JSON.stringify(inputData)
    ).first();

    return successResponse(c, { id: result.id }, 'RPP saved successfully');
  } catch (e: any) {
    return Errors.internal(c, e.message);
  }
});

// Get History
rpp.get('/history', requireSession, async (c) => {
  try {
    const user: any = c.get('user' as any);
    if (!user?.id) return Errors.unauthorized(c);
    const result = await c.env.DB.prepare(`
      SELECT id, mata_pelajaran, topik, jenjang_kelas, created_at 
      FROM rpp_history 
      WHERE user_id = ? 
      ORDER BY created_at DESC
    `).bind(user.id).all();
    return successResponse(c, result.results);
  } catch (e: any) {
    return Errors.internal(c, e.message);
  }
});

// Get Detail
rpp.get('/:id', requireSession, async (c) => {
  try {
    const id = c.req.param('id');
    const user: any = c.get('user' as any);
    if (!user?.id) return Errors.unauthorized(c);
    const result = await c.env.DB.prepare(`SELECT * FROM rpp_history WHERE id = ? AND user_id = ?`).bind(id, user.id).first();
    if (!result) return Errors.notFound(c, 'RPP not found');
    result.content_json = JSON.parse(result.content_json as string);
    result.input_data_json = JSON.parse(result.input_data_json as string);
    return successResponse(c, result);
  } catch (e: any) {
    return Errors.internal(c, e.message);
  }
});

export default rpp;
