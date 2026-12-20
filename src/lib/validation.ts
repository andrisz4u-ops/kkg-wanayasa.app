/**
 * Validation Schemas using Zod
 * Centralized input validation for all API endpoints
 */

import { z } from 'zod';

// ============================================
// Common Validators
// ============================================

export const emailSchema = z
    .string()
    .email('Format email tidak valid')
    .max(255, 'Email terlalu panjang');

export const passwordSchema = z
    .string()
    .min(8, 'Password minimal 8 karakter')
    .max(128, 'Password terlalu panjang')
    .regex(/[a-zA-Z]/, 'Password harus mengandung huruf')
    .regex(/[0-9]/, 'Password harus mengandung angka');

export const namaSchema = z
    .string()
    .min(2, 'Nama minimal 2 karakter')
    .max(100, 'Nama terlalu panjang');

export const nipSchema = z
    .string()
    .regex(/^\d{18}$/, 'NIP harus 18 digit angka')
    .optional()
    .nullable();

export const phoneSchema = z
    .string()
    .regex(/^0\d{9,12}$/, 'Nomor HP tidak valid (contoh: 081234567890)')
    .optional()
    .nullable();

export const dateSchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid (gunakan YYYY-MM-DD)');

export const timeSchema = z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Format waktu tidak valid (gunakan HH:MM)')
    .optional()
    .nullable();

export const idSchema = z.coerce
    .number()
    .int('ID harus berupa bilangan bulat')
    .positive('ID harus positif');

// ============================================
// Auth Schemas
// ============================================

export const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, 'Password harus diisi'),
});

export const registerSchema = z.object({
    nama: namaSchema,
    email: emailSchema,
    password: passwordSchema,
    nip: z.string().max(18).optional().nullable(),
    no_hp: phoneSchema.or(z.literal('')).optional(),
    sekolah: z.string().max(100).optional().nullable(),
});

export const changePasswordSchema = z.object({
    current_password: z.string().min(1, 'Password saat ini harus diisi'),
    new_password: passwordSchema,
});

// ============================================
// Surat Schemas
// ============================================

export const generateSuratSchema = z.object({
    jenis_kegiatan: z.string().min(1, 'Jenis kegiatan harus diisi').max(100),
    tanggal_kegiatan: dateSchema,
    waktu_kegiatan: z.string().min(1, 'Waktu kegiatan harus diisi').max(100),
    tempat_kegiatan: z.string().min(1, 'Tempat kegiatan harus diisi').max(200),
    agenda: z.string().min(1, 'Agenda harus diisi').max(3000),
    peserta: z.union([z.string(), z.array(z.string())]).optional().nullable(),
    penanggung_jawab: z.string().max(150).optional().nullable(),
    model: z.string().max(100).optional().default('vertex'),
    aiProvider: z.string().max(100).optional(),
    lampiran: z.string().max(200).optional().nullable(),
}).strict();

export const guruSppdItemSchema = z.object({
    nama: z.string().min(1, 'Nama guru harus diisi'),
    nip: z.string().optional().default('-'),
    pangkat_golongan: z.string().optional().default('-'),
    jabatan: z.string().optional().default('Guru Kelas'),
});

export const generateSppdSchema = z.object({
    sekolah_asal_id: z.union([z.number(), z.string()]).optional().nullable(),
    sekolah_asal_nama: z.string().min(1, 'Nama sekolah asal harus diisi'),
    kepala_sekolah_asal: z.string().min(1, 'Nama kepala sekolah asal harus diisi'),
    nip_kepala_sekolah_asal: z.string().optional().default('-'),
    alamat_sekolah_asal: z.string().optional().default(''),
    nomor_surat_tugas: z.string().optional().default(''),
    nomor_sppd: z.string().optional().default(''),
    kop_surat_url: z.string().max(1000).refine(
        (val) => !val || val.trim() === '' || (/^\/(?!\/)/.test(val.trim()) || /^https?:\/\//i.test(val.trim())),
        { message: 'URL kop surat harus menggunakan path internal (/) atau protokol http(s)://' }
    ).optional().nullable(),
    sekolah_tujuan_nama: z.string().min(1, 'Lokasi/sekolah tujuan harus diisi'),
    kepala_sekolah_tujuan: z.string().optional().default(''),
    nip_kepala_sekolah_tujuan: z.string().optional().default(''),
    daftar_guru: z.array(guruSppdItemSchema).min(1, 'Minimal satu guru harus diisi'),
    tanggal_kegiatan: z.string().min(1, 'Tanggal kegiatan harus diisi'),
    waktu_kegiatan: z.string().optional().default('08.00 s.d Selesai'),
    tempat_kegiatan: z.string().min(1, 'Tempat kegiatan harus diisi'),
    agenda: z.string().min(1, 'Maksud tugas / agenda harus diisi'),
    alat_angkut: z.string().optional().default('Sepeda Motor'),
    tingkat_biaya: z.string().optional().default('Biaya Transport Lokal'),
    biaya_transport: z.string().optional().default('Rp 20.000'),
    mata_anggaran: z.string().optional().default('Dana BOS'),
    lama_hari: z.string().optional().default('1 (satu) hari'),
    tanggal_lhp: z.string().optional(),
    dasar_surat: z.string().optional().default('Surat Undangan dari Pengurus KKG'),
    isi_lhp: z.string().optional(),
    model: z.string().max(100).optional().default('vertex'),
    aiProvider: z.string().max(100).optional(),
}).strict();

// ============================================
// Proker Schemas
// ============================================

export const kegiatanProkerSchema = z.object({
    nama_kegiatan: z.string().min(1, 'Nama kegiatan harus diisi').max(200),
    waktu_pelaksanaan: z.string().max(100).optional().nullable(),
    penanggung_jawab: z.string().max(100).optional().nullable(),
    anggaran: z.string().max(50).optional().nullable(),
    indikator: z.string().max(500).optional().nullable(),
});

export const generateProkerSchema = z.object({
    tahun_ajaran: z.string().regex(/^\d{4}\/\d{4}$/, 'Format tahun ajaran tidak valid (contoh: 2025/2026)'),
    visi: z.string().min(10, 'Visi harus diisi minimal 10 karakter').max(1000),
    misi: z.string().min(10, 'Misi harus diisi minimal 10 karakter').max(2000),
    kegiatan: z.array(kegiatanProkerSchema).min(1, 'Minimal satu kegiatan harus diisi'),
    analisis_kebutuhan: z.string().max(3000).optional().nullable(),
});

// ============================================
// Kegiatan & Absensi Schemas
// ============================================

export const createKegiatanSchema = z.object({
    nama_kegiatan: z.string().min(1, 'Nama kegiatan harus diisi').max(200),
    tanggal: dateSchema,
    waktu_mulai: timeSchema,
    waktu_selesai: timeSchema,
    tempat: z.string().max(200).optional().nullable(),
    deskripsi: z.string().max(2000).optional().nullable(),
});

export const checkinSchema = z.object({
    kegiatan_id: idSchema,
    keterangan: z.string().max(500).optional().nullable(),
});

// ============================================
// Materi Schemas
// ============================================

export const createMateriSchema = z.object({
    judul: z.string().min(1, 'Judul harus diisi').max(200),
    deskripsi: z.string().max(2000).optional().nullable(),
    kategori: z.string().max(50).optional().nullable(),
    jenjang: z.enum(['SD', 'SMP', 'SMA']).optional().nullable(),
    jenis: z.enum(['RPP', 'Modul', 'Silabus', 'Media Ajar', 'Soal', 'Lainnya']).optional().nullable(),
    file_url: z.string().url('URL file tidak valid').optional().nullable(),
});

// ============================================
// Presentation Schemas
// ============================================

export const presentationOutlineItemSchema = z.object({
    index: z.coerce.number().int().optional().default(1),
    title: z.string().max(200).optional().default('Judul Slide'),
    layout: z.string().optional().default('content'),
    focus: z.string().max(500).optional().default('Fokus materi utama'),
    visualConcept: z.string().max(200).optional(),
});

export const presentationOutlineSchema = z.object({
    tujuanPembelajaran: z.string().max(1000).optional().default(''),
    extraInstructions: z.string().max(2000).optional().default(''),
    mataPelajaran: z.string().max(120).optional().default('IPAS'),
    topik: z.string().min(1, 'Topik harus diisi').max(2000),
    jenjangKelas: z.string().max(80).optional().default('Kelas 5'),
    semester: z.string().max(20).optional().default('1'),
    alokasiWaktu: z.string().max(100).optional().default('2 x 35 menit'),
    strategi: z.string().max(120).optional().default('Problem Based Learning'),
    profilSosial: z.string().max(160).optional().nullable(),
    capaianPembelajaran: z.string().max(1000).optional().nullable(),
    slideCount: z.coerce.number().int().min(3).max(30).default(8),
    aiProvider: z.string().optional(),
});

export const presentationOutlineResponseSchema = z.object({
    title: z.string().max(200).optional().default('Presentasi Pembelajaran'),
    subtitle: z.string().max(220).optional(),
    outline: z.array(presentationOutlineItemSchema).min(1).max(30),
});

export const presentationGenerateSchema = z.object({
    tujuanPembelajaran: z.string().max(1000).optional().default(''),
    extraInstructions: z.string().max(2000).optional().default(''),
    aspectRatio: z.enum(['16:9', '4:3']).optional().default('16:9'),
    usePhotos: z.boolean().optional().default(true),
    mataPelajaran: z.string().max(120).optional().default('IPAS'),
    topik: z.string().min(1, 'Topik harus diisi').max(2000),
    jenjangKelas: z.string().max(80).optional().default('Kelas 5'),
    semester: z.string().max(20).optional().default('1'),
    alokasiWaktu: z.string().max(100).optional().default('2 x 35 menit'),
    strategi: z.string().max(120).optional().default('Problem Based Learning'),
    profilSosial: z.string().max(160).optional().nullable(),
    capaianPembelajaran: z.string().max(1000).optional().nullable(),
    slideCount: z.coerce.number().int().min(3).max(30).default(8),
    aiProvider: z.string().optional(),
    template: z.string().max(80).optional(),
    customOutline: z.array(presentationOutlineItemSchema.strip()).optional(),
});

const speakerNotesSchema = z
    .string()
    .max(2500, 'Speaker notes terlalu panjang')
    .optional()
    .nullable();

export const presentationImageSchema = z.object({
    source: z.enum(['unsplash', 'wikimedia', 'vultr-ai', 'modelscope-ai']).default('unsplash'),
    provider: z.enum(['scope', 'vultr', 'wiki', 'svg', 'manual']).optional(),
    url: z.string().refine(val => /^https?:\/\//i.test(val) || /^data:image\/[a-zA-Z+]+;base64,/i.test(val), 'URL gambar tidak valid'),
    alt: z.string().max(300).optional().default('Visual materi pembelajaran'),
    query: z.string().max(300).optional().default('materi'),
    creditName: z.string().max(100).optional().default('RuangKKG Visual'),
    creditUrl: z.string().optional().default(''),
    unsplashId: z.string().max(80).optional().default('visual'),
});

const visualLabel = z.string().max(300).optional();
const visualNodes = z.array(z.object({ label: z.string().min(1).max(120), detail: z.string().max(500).optional() })).min(2).max(4);
// Keep the same diagram contract used by slides/lesson-model.js and its editor.
// Strip unrelated normalized fields (including NaN -> null from JSON) per variant.
export const presentationVisualSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('fraction'), numerator: z.number().int().min(0), denominator: z.number().int().min(2).max(12), label: visualLabel })
        .refine(v => v.numerator <= v.denominator, 'Pembilang tidak boleh melebihi penyebut'),
    z.object({ type: z.literal('numberLine'), min: z.number(), max: z.number(), value: z.number(), label: visualLabel })
        .refine(v => v.max > v.min && v.value >= v.min && v.value <= v.max, 'Posisi garis bilangan tidak valid'),
    ...(['process', 'cycle', 'concept'] as const).map(type => z.object({ type: z.literal(type), nodes: visualNodes, label: visualLabel })),
]);

export const baseSlideSchema = z.object({
    layout: z.string().optional().default('content'),
    title: z.any().transform(v => String(v || 'Judul Slide')).optional().default('Judul Slide'),
    subtitle: z.any().transform(v => v ? String(v) : undefined).optional(),
    content: z.any().transform(v => {
        if (!v) return [];
        if (Array.isArray(v)) return v.map(i => typeof i === 'string' ? i : (i.point || i.text || i.desc ? `${i.title ? i.title + ': ' : ''}${i.text || i.point || i.desc || ''}` : JSON.stringify(i)));
        return [String(v)];
    }).optional().default([]),
    leftTitle: z.any().transform(v => v ? String(v) : 'Ciri-ciri').optional().default('Ciri-ciri'),
    leftContent: z.any().transform(v => {
        if (!v) return [];
        if (Array.isArray(v)) return v.map(i => typeof i === 'string' ? i : (i.point || i.text || JSON.stringify(i)));
        return [String(v)];
    }).optional().default([]),
    rightTitle: z.any().transform(v => v ? String(v) : 'Contoh').optional().default('Contoh'),
    rightContent: z.any().transform(v => {
        if (!v) return [];
        if (Array.isArray(v)) return v.map(i => typeof i === 'string' ? i : (i.point || i.text || JSON.stringify(i)));
        return [String(v)];
    }).optional().default([]),
    instruction: z.any().transform(v => v ? String(v) : undefined).optional(),
    time: z.any().transform(v => v ? String(v) : undefined).optional(),
    groupSize: z.any().transform(v => v ? String(v) : undefined).optional(),
    materials: z.any().transform(v => v ? String(v) : undefined).optional(),
    quote: z.any().transform(v => v ? String(v) : undefined).optional(),
    author: z.any().transform(v => v ? String(v) : undefined).optional(),
    question: z.any().optional(),
    message: z.any().transform(v => v ? String(v) : undefined).optional(),
    teacher: z.any().transform(v => v ? String(v) : undefined).optional(),
    school: z.any().transform(v => v ? String(v) : undefined).optional(),
    icon: z.any().transform(v => v ? String(v) : undefined).optional(),
    timeline: z.array(z.any()).optional(),
    stats: z.array(z.any()).optional(),
    quizOptions: z.any().optional(),
    quizAnswer: z.any().optional(),
    quizExplanation: z.any().optional(),
    flipcards: z.array(z.any()).optional(),
    cards: z.array(z.any()).optional(),
    imageQuery: z.any().transform(v => v ? String(v) : undefined).optional(),
    imageAlt: z.any().transform(v => v ? String(v) : undefined).optional(),
    image: z.any().optional(),
    visual: presentationVisualSchema.optional(),
    speakerNotes: z.any().transform(v => v ? String(v) : undefined).optional(),
}).strip().transform((slide: any) => {
    // If question is an array of objects (e.g. Mistral format)
    if (Array.isArray(slide.question) && slide.question.length > 0) {
        const q0 = slide.question[0];
        if (typeof q0 === 'object' && q0 !== null) {
            if (!slide.quizOptions && Array.isArray(q0.quizOptions)) {
                slide.quizOptions = q0.quizOptions.map((o: any) => typeof o === 'string' ? o : (o.text ? `${o.option || ''} ${o.text}`.trim() : JSON.stringify(o)));
            }
            if (!slide.quizAnswer && q0.quizAnswer) {
                slide.quizAnswer = String(q0.quizAnswer);
            }
            if (!slide.quizExplanation && q0.quizExplanation) {
                slide.quizExplanation = String(q0.quizExplanation);
            }
            slide.question = String(q0.text || q0.question || q0.prompt || slide.title || 'Pertanyaan Kuis');
        } else {
            slide.question = String(slide.question[0]);
        }
    } else if (slide.question && typeof slide.question === 'object') {
        const q = slide.question as any;
        if (!slide.quizOptions && Array.isArray(q.quizOptions)) {
            slide.quizOptions = q.quizOptions.map((o: any) => typeof o === 'string' ? o : (o.text ? `${o.option || ''} ${o.text}`.trim() : JSON.stringify(o)));
        }
        if (!slide.quizAnswer && q.quizAnswer) slide.quizAnswer = String(q.quizAnswer);
        if (!slide.quizExplanation && q.quizExplanation) slide.quizExplanation = String(q.quizExplanation);
        slide.question = String(q.text || q.question || slide.title || 'Pertanyaan Kuis');
    } else if (slide.question) {
        slide.question = String(slide.question);
    }

    if (Array.isArray(slide.quizOptions)) {
        slide.quizOptions = slide.quizOptions.map((o: any) => typeof o === 'string' ? o : (o.text ? `${o.option || ''} ${o.text}`.trim() : JSON.stringify(o)));
    } else if (slide.quizOptions) {
        slide.quizOptions = [String(slide.quizOptions)];
    }

    if (slide.quizAnswer) slide.quizAnswer = String(slide.quizAnswer);
    if (slide.quizExplanation) slide.quizExplanation = String(slide.quizExplanation);

    return slide;
});

export const presentationResponseSchema = z.object({
    title: z.any().transform(v => String(v || 'Presentasi Pembelajaran')).optional().default('Presentasi Pembelajaran'),
    subtitle: z.any().transform(v => v ? String(v) : undefined).optional(),
    slides: z.array(baseSlideSchema).min(1).max(50),
}).strip();

export const presentationPatchSlideSchema = z.object({
    currentSlide: baseSlideSchema,
    instruction: z.string().min(1, 'Instruksi revisi harus diisi').max(2000),
    mataPelajaran: z.string().max(120).optional(),
    topik: z.string().max(200).optional(),
    jenjangKelas: z.string().max(80).optional(),
    aiProvider: z.string().optional(),
});

export type PresentationOutlineInput = z.infer<typeof presentationOutlineSchema>;
export type PresentationOutlineItem = z.infer<typeof presentationOutlineItemSchema>;
export type PresentationOutlineOutput = z.infer<typeof presentationOutlineResponseSchema>;
export type PresentationGenerateInput = z.infer<typeof presentationGenerateSchema>;
export type PresentationSlide = z.infer<typeof baseSlideSchema>;
export type PresentationOutput = z.infer<typeof presentationResponseSchema>;
export type PresentationPatchSlideInput = z.infer<typeof presentationPatchSlideSchema>;

// ============================================
// Forum Schemas
// ============================================

export const createThreadSchema = z.object({
    judul: z.string().min(5, 'Judul minimal 5 karakter').max(200),
    isi: z.string().min(10, 'Isi minimal 10 karakter').max(10000),
    kategori: z.enum(['umum', 'best-practice', 'kurikulum', 'teknologi', 'tanya-jawab']).optional(),
});

export const createReplySchema = z.object({
    isi: z.string().min(2, 'Balasan minimal 2 karakter').max(5000),
});

// ============================================
// Pengumuman Schemas
// ============================================

export const createPengumumanSchema = z.object({
    judul: z.string().min(5, 'Judul minimal 5 karakter').max(200),
    isi: z.string().min(10, 'Isi minimal 10 karakter').max(10000),
    kategori: z.enum(['umum', 'jadwal', 'kegiatan', 'penting']).optional(),
    is_pinned: z.boolean().optional(),
});

// ============================================
// Profile Schemas
// ============================================

export const updateProfileSchema = z.object({
    nama: namaSchema,
    nip: z.string().max(18).optional().nullable(),
    sekolah: z.string().max(100).optional().nullable(),
    mata_pelajaran: z.string().max(100).optional().nullable(),
    no_hp: phoneSchema.or(z.literal('')).optional().nullable(),
    alamat: z.string().max(500).optional().nullable(),
});

// ============================================
// Admin Schemas
// ============================================

export const updateRoleSchema = z.object({
    role: z.enum(['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas', 'kepala_sekolah', 'user'], {
        message: 'Role harus super_admin, admin, operator, ketua_kkg, pengawas, kepala_sekolah, atau user'
    }),
});

export const resetPasswordSchema = z.object({
    new_password: passwordSchema,
});

export const updateSettingsSchema = z.object({
    app_name: z.string().trim().min(1).max(100).optional(),
    app_url: z.string().url().max(255).refine(value => /^https?:\/\//.test(value)).or(z.literal('')).optional(),
    jenjang: z.string().max(30).optional(),
    region_profile: z.enum(['purwakarta', 'custom']).optional(),
    muatan_lokal_list: z.string().max(500).optional(),
    mistral_api_key: z.string().max(200).optional(),
    z_ai_api_key: z.string().max(200).optional(),
    gemini_api_key: z.string().max(200).optional(),
    bedrock_api_key: z.string().max(500).optional(),
    vertex_api_key: z.string().max(200).optional(),
    vertex_project_id: z.string().max(100).optional(),
    vultr_api_key: z.string().max(300).optional(),
    nama_kkg: z.string().trim().min(1).max(200).optional(),
    nama_organisasi: z.string().max(200).optional(),
    gugus: z.string().max(100).optional(),
    kode_surat_kkg: z.string().max(40).optional(),
    nama_ketua: z.string().max(100).optional(),
    nip_ketua: z.string().max(30).optional(),
    nama_sekretaris: z.string().max(100).optional(),
    nama_bendahara: z.string().max(100).optional(),
    tahun_ajaran: z.string().max(20).optional(),
    alamat_sekretariat: z.string().max(500).optional(),
    kecamatan: z.string().max(100).optional(),
    kabupaten: z.string().max(100).optional(),
    provinsi: z.string().max(100).optional(),
    kode_pos: z.string().max(20).optional(),
    email_kkg: z.string().max(100).optional(),
    telepon_kkg: z.string().max(50).optional(),
    website_kkg: z.string().max(200).optional(),
    logo_url: z.string().max(500).optional(),
    kop_surat_url: z.string().max(500).optional(),
    npsn_sekolah_induk: z.string().max(20).optional(),
    nama_sekolah_induk: z.string().max(100).optional(),
    struktur_organisasi: z.string().max(5000).optional(),
    visi_misi: z.string().max(5000).optional(),
    // Landing page customization
    hero_title: z.string().max(200).optional(),
    hero_deskripsi: z.string().max(2000).optional(),
    visi: z.string().max(2000).optional(),
    misi: z.string().max(5000).optional(),
    pengawas_nama: z.string().max(150).optional(),
    pengawas_nip: z.string().max(50).optional(),
    pengawas_instansi: z.string().max(150).optional(),
    kutipan_pengawas: z.string().max(2000).optional(),
    kutipan_ketua: z.string().max(2000).optional(),
    theme_color: z.string().max(50).optional(),
}).strict();

// Extended admin schemas for better validation
export const createUserAdminSchema = z.object({
    nama: namaSchema,
    email: emailSchema,
    password: passwordSchema,
    role: z.enum(['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas', 'kepala_sekolah', 'user']).default('user'),
    sekolah: z.string().max(100).optional().nullable(),
    nip: z.string().max(20).optional().nullable(),
});

export const updateUserAdminSchema = z.object({
    nama: namaSchema.optional(),
    email: emailSchema.optional(),
    sekolah: z.string().max(100).optional().nullable(),
    role: z.enum(['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas', 'kepala_sekolah', 'user']).optional(),
    nip: z.string().max(30).optional().nullable(),
});

export const listUsersQuerySchema = z.object({
    search: z.string().max(100).optional(),
    role: z.enum(['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas', 'kepala_sekolah', 'user']).optional(),
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
});

export const auditLogsQuerySchema = z.object({
    user_id: z.coerce.number().positive().optional(),
    action: z.string().max(50).optional(),
    entity_type: z.string().max(50).optional(),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    search: z.string().max(100).optional(),
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(50),
});

export const bulkApproveSchema = z.object({
    user_ids: z.array(z.number().positive()).min(1).max(100),
});

export const cleanupLogsSchema = z.object({
    days_to_keep: z.number().int().min(7).max(365).default(90),
});

// ============================================
// Validation Helper
// ============================================

export type ValidationResult<T> =
    | { success: true; data: T }
    | { success: false; errors: { field: string; message: string }[] };

/**
 * Validate data against a Zod schema
 * Returns structured errors for API responses
 */
export function validate<T>(schema: z.ZodSchema<T>, data: unknown): ValidationResult<T> {
    const result = schema.safeParse(data);

    if (result.success) {
        return { success: true, data: result.data };
    }

    // Zod v4 uses .issues instead of .errors
    const issues = result.error.issues || (result.error as any).errors || [];
    const errors = issues.map((err: any) => ({
        field: (err.path || []).join('.') || 'root',
        message: err.message,
    }));

    return { success: false, errors };
}

/**
 * Create validation middleware for Hono
 */
export function validateBody<T>(schema: z.ZodSchema<T>) {
    return async (c: any, next: () => Promise<void>) => {
        try {
            const body = await c.req.json();
            const result = validate(schema, body);

            if (!result.success) {
                return c.json({
                    success: false,
                    error: {
                        code: 'VALIDATION_ERROR',
                        message: 'Data tidak valid',
                        details: result.errors,
                    }
                }, 400);
            }

            // Store validated data in context
            c.set('validatedBody', result.data);
            await next();
        } catch (e) {
            return c.json({
                success: false,
                error: {
                    code: 'INVALID_JSON',
                    message: 'Format JSON tidak valid',
                }
            }, 400);
        }
    };
}

/**
 * Validate URL parameter ID
 */
export function validateId(idParam: string): { valid: true; id: number } | { valid: false; message: string } {
    const result = idSchema.safeParse(idParam);
    if (result.success) {
        return { valid: true, id: result.data };
    }
    return { valid: false, message: 'ID tidak valid' };
}

// ============================================
// AI Provider Schemas
// ============================================

export const aiProviderApiTypes = ['openai_compat', 'anthropic', 'gemini_sdk', 'bedrock', 'custom_proxy'] as const;

function sanitizeJsonString(val: any): string | undefined {
    if (val === undefined) return undefined;
    if (val === null) return '{}';
    if (typeof val === 'object') return JSON.stringify(val);
    if (typeof val === 'string') {
        let curr = val.trim();
        if (!curr || curr === '{}') return '{}';
        let attempts = 0;
        while (typeof curr === 'string' && attempts < 5) {
            try {
                const parsed = JSON.parse(curr);
                curr = parsed;
                attempts++;
            } catch {
                break;
            }
        }
        if (typeof curr === 'object' && curr !== null && !Array.isArray(curr)) {
            return JSON.stringify(curr);
        }
        return '{}';
    }
    return '{}';
}

export const createAiProviderSchema = z.object({
    name: z.string().min(1, 'Nama provider wajib diisi').max(100, 'Nama terlalu panjang'),
    slug: z.string().min(1, 'Slug wajib diisi').max(50, 'Slug terlalu panjang')
        .regex(/^[a-z0-9][a-z0-9_-]*$/, 'Slug hanya boleh berisi huruf kecil, angka, tanda hubung, atau garis bawah'),
    api_type: z.enum(aiProviderApiTypes, { message: 'Tipe API tidak valid' }),
    base_url: z.string().min(1, 'Base URL wajib diisi').max(500, 'URL terlalu panjang'),
    model: z.string().min(1, 'Model wajib diisi').max(200, 'Nama model terlalu panjang'),
    api_key: z.string().max(10000, 'API key terlalu panjang').optional().default(''),
    priority: z.coerce.number().int().min(1, 'Prioritas minimal 1').max(999, 'Prioritas maksimal 999').optional().default(100),
    is_active: z.coerce.number().int().min(0).max(1).optional().default(1),
    max_tokens: z.coerce.number().int().min(1, 'Max tokens minimal 1').max(131072, 'Max tokens maksimal 131072').optional().default(8192),
    temperature: z.preprocess((val) => {
        if (typeof val === 'string') {
            const num = parseFloat(val.replace(',', '.'));
            return isNaN(num) ? val : num;
        }
        return val;
    }, z.coerce.number().min(0, 'Temperature minimal 0').max(2, 'Temperature maksimal 2')).optional().default(0.7),
    extra_headers: z.preprocess(sanitizeJsonString, z.string().max(2000).optional()).default('{}'),
    extra_body: z.preprocess(sanitizeJsonString, z.string().max(2000).optional()).default('{}'),
    capability: z.enum(['text', 'image', 'both'], { message: 'Tipe kapabilitas tidak valid' }).optional().default('text'),
});

export const updateAiProviderSchema = createAiProviderSchema.partial();

// ============================================
// Asesmen / Kisi-Kisi Schemas
// ============================================

export const createAssessmentSchema = z.object({
    topik: z.string().min(2, 'Topik/Materi minimal 2 karakter').max(255, 'Topik/Materi terlalu panjang'),
    mataPelajaran: z.string().min(1, 'Mata Pelajaran wajib diisi').max(100, 'Mata Pelajaran terlalu panjang').optional().default('Tematik'),
    namaSekolah: z.string().max(150, 'Nama sekolah terlalu panjang').optional().nullable(),
    namaGuru: z.string().max(100, 'Nama guru terlalu panjang').optional().nullable(),
    nipGuru: z.string().max(50, 'NIP guru terlalu panjang').optional().nullable(),
    jenjangKelas: z.string().max(50, 'Jenjang kelas terlalu panjang').optional().default('Kelas 5'),
    semester: z.string().max(50, 'Semester terlalu panjang').optional().default('Semester 1'),
    jenisUjian: z.string().max(100, 'Jenis ujian terlalu panjang').optional().default('Sumatif Akhir Materi'),
    capaianPembelajaran: z.string().max(2500, 'Capaian pembelajaran terlalu panjang').optional().nullable(),
    jumlahPG: z.coerce.number().int('Jumlah PG harus bilangan bulat').min(0, 'Jumlah PG minimal 0').max(50, 'Maksimal 50 soal pilihan ganda').optional().default(10),
    jumlahIsian: z.coerce.number().int('Jumlah Isian harus bilangan bulat').min(0, 'Jumlah Isian minimal 0').max(30, 'Maksimal 30 soal isian').optional().default(0),
    jumlahUraian: z.coerce.number().int('Jumlah Uraian harus bilangan bulat').min(0, 'Jumlah Uraian minimal 0').max(20, 'Maksimal 20 soal uraian').optional().default(0),
    hotsRatio: z.string().max(50).optional().default('30:40:30'),
    isianType: z.string().max(50).optional().default('Standard'),
    aiProvider: z.string().max(50).optional(),
    useGambar: z.union([z.boolean(), z.string(), z.number()]).optional().default(true),
    isPublic: z.union([z.boolean(), z.string(), z.number()]).optional().default(true)
});

export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;

