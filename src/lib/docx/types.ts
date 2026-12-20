export interface SuratData {
    nomor_surat: string;
    lampiran?: string;
    jenis_kegiatan: string;
    tanggal_kegiatan: string;
    waktu_kegiatan: string;
    tempat_kegiatan: string;
    agenda: string;
    peserta?: string[];
    penanggung_jawab: string;
    isi_surat: string;
    created_at: string;
}

export interface ProkerData {
    tahun_ajaran: string;
    visi: string;
    misi: string;
    kegiatan: any[];
    analisis_kebutuhan?: string;
    isi_dokumen: string;
    created_at: string;
}

export interface LaporanPhotoItem {
    url: string;
    caption?: string;
}

export interface LaporanData {
    judul_laporan: string;
    periode: string;
    waktu?: string;
    tempat?: string;
    narasumber?: string;
    tema?: string;
    pendahuluan_latar_belakang: string;
    pendahuluan_tujuan: string;
    pendahuluan_manfaat: string;
    pelaksanaan_waktu_tempat: string;
    pelaksanaan_materi: string;
    pelaksanaan_peserta: string;
    hasil_uraian: string;
    hasil_tindak_lanjut: string;
    hasil_dampak: string;
    penutup_simpulan: string;
    penutup_saran: string;
    lampiran_foto?: Array<string | LaporanPhotoItem>;
    created_at?: string;
}

export interface KKGSettings {
    nama_ketua?: string;
    nip_ketua?: string;
    alamat_sekretariat?: string;
    tahun_ajaran?: string;
    nama_organisasi?: string;
    nama_kkg?: string;
    kabupaten?: string;
    kecamatan?: string;
    gugus?: string;
    pengawas_nama?: string;
    pengawas_instansi?: string;
    kop_surat_url?: string;
    logo_url?: string;
    [key: string]: any;
}

// Assuming Kegiatan type is defined elsewhere or implicitly 'any'
export interface Kegiatan {
    nama_kegiatan: string;
    waktu_pelaksanaan: string;
    penanggung_jawab: string;
    anggaran: string;
    indikator: string;
}

// ============================================
// Document Styles
// ============================================

export const FONT_FAMILY = 'Times New Roman';
export const FONT_SIZE_NORMAL = 24; // 12pt
export const FONT_SIZE_SMALL = 22; // 11pt
export const FONT_SIZE_HEADER = 28; // 14pt
export const FONT_SIZE_TITLE = 32; // 16pt

// ============================================
// Helper Functions
// ============================================

// Clean markdown symbols and convert to plain text
// Helper to clean markdown and sanitize text for DOCX

export interface RppInputData {
    namaSekolah: string;
    namaKepalaSekolah?: string;
    nipKepalaSekolah?: string;
    namaGuru: string;
    nipGuru?: string;
    mataPelajaran: string;
    topik: string;
    jenjangKelas: string;
    semester: string;
    alokasiWaktu: string;
    strategi?: string;
    modelPembelajaran?: string;
    jumlahPertemuan?: string;
    aspekPerkembangan?: string; 
    profilLulusan?: string[];
    tanggal?: string;
    tahunAjaran?: string;
    jabatanGuru?: string;
}

export interface RppContentData {
    identifikasi?: any;
    desain?: any;
    pertemuan?: Array<{
        nomor: number;
        tujuan_pertemuan?: string[];
        tujuan?: string[];
        kegiatan?: {
            pendahuluan?: { isi?: string; waktu?: string };
            mindful?: { isi?: string; waktu?: string };
            meaningful?: { isi?: string; waktu?: string };
            joyful?: { isi?: string; waktu?: string };
            penutup?: { isi?: string; waktu?: string };
        };
        lkpd?: {
            identitas_petunjuk?: string;
            tujuan_siswa?: string;
            masalah?: string;
            aktivitas?: string;
            hasil_kerja?: string;
            penilaian?: string;
            visual_stimulus?: {
                type?: string;
                params?: Record<string, any>;
                caption?: string;
            };
            gambar?: {
                type?: string;
                params?: Record<string, any>;
                svg?: string;
                dataUri?: string;
                pngBase64?: string;
                title?: string;
                width?: number;
                height?: number;
            };
        };
    }>;
    asesmen?: { formatif?: string; sumatif?: string };
}

export interface GuruSppd {
    nama: string;
    nip?: string;
    pangkat_golongan?: string;
    jabatan?: string;
}

export interface SppdData {
    sekolah_asal_id?: number | string | null;
    sekolah_asal_nama: string;
    kepala_sekolah_asal: string;
    nip_kepala_sekolah_asal?: string;
    alamat_sekolah_asal?: string;
    kop_surat_url?: string | null;
    nomor_surat_tugas?: string;
    nomor_sppd?: string;
    sekolah_tujuan_nama: string;
    kepala_sekolah_tujuan?: string;
    nip_kepala_sekolah_tujuan?: string;
    daftar_guru: GuruSppd[];
    tanggal_kegiatan: string;
    waktu_kegiatan?: string;
    tempat_kegiatan: string;
    agenda: string;
    alat_angkut?: string;
    tingkat_biaya?: string;
    biaya_transport?: string;
    mata_anggaran?: string;
    lama_hari?: string;
    tanggal_lhp?: string;
    dasar_surat?: string;
    isi_lhp?: string;
    created_at?: string;
}
