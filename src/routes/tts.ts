import { Hono } from 'hono';
import { AIService } from '../services/ai';
import { generateCrossword } from '../lib/crossword';
import { successResponse, Errors } from '../lib/response';
import { recordAIGeneration } from '../lib/telemetry';
import { requireSession } from '../lib/session-middleware';
import type { AppBindings, AppVariables } from '../types/env';
import { requireAIAdmission } from '../lib/ai-admission';

const ttsRoutes = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();
ttsRoutes.use('*', requireSession);

/**
 * AI Crossword Generator
 * POST /api/tts/generate
 */
ttsRoutes.post('/generate', requireAIAdmission, async (c) => {
    try {
        const body = await c.req.json();
        const {
            mataPelajaran = 'Umum',
            topik = '',
            jenjangKelas = 'Kelas 5',
            wordCount = 8,
            aiProvider,
            instructions = ''
        } = body;

        if (!topik || !topik.trim()) {
            return Errors.badRequest(c, 'Topik / materi teka-teki silang wajib diisi.');
        }

        const count = Math.min(15, Math.max(5, parseInt(String(wordCount)) || 8));

        const prompt = `
            Bertindaklah sebagai Guru Ahli dan Pembuat Game Edukasi Kurikulum Merdeka.
            Buatkan daftar TEPAT ${count} kata kunci dan pertanyaan petunjuk Teka-Teki Silang (TTS) untuk:
            - Mata Pelajaran: ${mataPelajaran}
            - Jenjang Kelas: ${jenjangKelas}
            - Topik / Materi: ${topik}
            ${instructions ? `- Instruksi Tambahan: ${instructions}` : ''}

            ATURAN SANGAT PENTING:
            1. Setiap "word" HARUS berupa SATU KATA TUNGGAL dalam Bahasa Indonesia (HANYA huruf A-Z, TANPA spasi, TANPA tanda hubung atau angka).
            2. Panjang setiap kata antara 3 sampai 12 huruf.
            3. Pastikan kata-kata memiliki variasi huruf vokal dan konsonan agar mudah saling bersilangan (interlocking).
            4. Setiap "clue" adalah kalimat pertanyaan/definisi/petunjuk yang mendidik, jelas, dan sesuai tingkat pemahaman ${jenjangKelas}.
            5. Buat kata-kata yang saling terkait erat dengan materi topik "${topik}".

            OUTPUT WAJIB FORMAT JSON:
            {
                "words": [
                    { "word": "FOTOSINTESIS", "clue": "Proses pembuatan makanan pada tumbuhan hijau dengan bantuan cahaya matahari" },
                    { "word": "KLOROFIL", "clue": "Zat hijau daun yang berfungsi menyerap energi cahaya" }
                ]
            }
        `;

        const ai = new AIService(c.env);
        ai.setAbortSignal(c.req.raw.signal);
        try { ai.setExecutionContext(c.executionCtx); } catch {}
        await ai.loadProviders(c.env.DB);

        const slugMap: Record<string, string> = {
            vertex: 'vertex-proxy',
            gemini: 'gemini-flash',
            bedrock: 'bedrock-claude',
            mistral: 'mistral-large',
        };
        const preferredSlug = aiProvider ? (slugMap[aiProvider] || aiProvider) : undefined;

        const parsedData = await ai.generateJSON(prompt, preferredSlug);

        const rawWords = Array.isArray(parsedData?.words) ? parsedData.words : [];
        if (rawWords.length === 0) {
            return Errors.internal(c, 'AI tidak menghasilkan daftar kata yang valid.');
        }

        // Clean, deduplicate, and bound words (A-Z only, 3-20 chars, max 20 words)
        const seenAi = new Set<string>();
        const cleanedWords: Array<{ word: string; clue: string }> = [];
        for (const item of rawWords) {
            const word = String(item?.word || '').toUpperCase().replace(/[^A-Z]/g, '');
            const clue = String(item?.clue || '').trim();
            if (word.length < 3 || word.length > 20 || !clue || seenAi.has(word)) continue;
            seenAi.add(word);
            cleanedWords.push({ word, clue });
            if (cleanedWords.length >= 20) break;
        }

        if (cleanedWords.length < 3) {
            return Errors.internal(c, 'Kata kunci yang valid dari AI kurang dari batas minimal (3 kata).');
        }

        // Generate Crossword Grid
        const wordStrings = cleanedWords.map((w: { word: string; clue: string }) => w.word);
        const crossword = generateCrossword(wordStrings, 1);

        // Record telemetry (silent)
        try {
            const user = c.get('user');
            await recordAIGeneration(c.env.DB, {
                user_id: user.id,
                user_nama: user.nama,
                sekolah: user.sekolah || user.sekolah_nama || '',
                feature_type: 'TTS',
                mata_pelajaran: mataPelajaran,
                topik: topik,
                jenjang_kelas: jenjangKelas,
                ai_provider: preferredSlug
            });
        } catch (_) {}

        return successResponse(c, {
            mataPelajaran,
            topik,
            jenjangKelas,
            words: cleanedWords,
            crossword,
            _meta: parsedData?._ai_meta || {
                wordCount: cleanedWords.length
            }
        });
    } catch (err: any) {
        console.error('TTS Generation error:', err);
        return Errors.internal(c, err.message || 'Terjadi kesalahan saat membuat Teka-Teki Silang.');
    }
});

/**
 * Custom / Manual Crossword Grid Assembler
 * POST /api/tts/custom
 */
ttsRoutes.post('/custom', async (c) => {
    try {
        const body = await c.req.json();
        const {
            mataPelajaran = 'Umum',
            topik = 'Teka-Teki Silang Kustom',
            jenjangKelas = 'Semua Jenjang',
            startNumber = 1,
            words = []
        } = body;

        if (!Array.isArray(words) || words.length < 3) {
            return Errors.badRequest(c, 'Minimal masukkan 3 pasang kata dan petunjuk.');
        }

        if (words.length > 20) {
            return Errors.badRequest(c, 'Maksimal 20 pasang kata dan petunjuk agar kotak TTS tetap muat di halaman cetak.');
        }

        const seenCustom = new Set<string>();
        const cleanedWords: Array<{ word: string; clue: string }> = [];
        for (const item of words) {
            const word = String(item?.word || '').toUpperCase().replace(/[^A-Z]/g, '');
            const clue = String(item?.clue || '').trim();
            if (word.length < 3 || word.length > 20 || !clue) continue;
            if (seenCustom.has(word)) continue;
            seenCustom.add(word);
            cleanedWords.push({ word, clue });
        }

        if (cleanedWords.length < 3) {
            return Errors.badRequest(c, 'Minimal 3 kata unik (panjang 3–20 huruf A-Z) dengan petunjuk yang tidak kosong.');
        }

        const safeStartNumber = Math.max(1, Math.min(200, parseInt(String(startNumber), 10) || 1));
        const wordStrings = cleanedWords.map(w => w.word);
        const crossword = generateCrossword(wordStrings, safeStartNumber);

        return successResponse(c, {
            mataPelajaran,
            topik,
            jenjangKelas,
            words: cleanedWords,
            crossword
        });
    } catch (err: any) {
        console.error('Custom TTS error:', err);
        return Errors.internal(c, err.message || 'Gagal merakit kotak teka-teki silang.');
    }
});

export default ttsRoutes;
