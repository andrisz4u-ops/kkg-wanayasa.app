import { formatTopKVisualPromptBlock } from '../visual-engine';
import { isEarlyGradeAssessment } from '../assessment-validator';

// Helper: dapatkan deskripsi adaptasi kelas
export const getKelasAdaptation = (kelas: string): string => {
    const k = parseInt(kelas.replace(/\D/g, '')) || 5;
    if (k <= 2) return `ADAPTASI KELAS ${kelas}: Gunakan kalimat SANGAT PENDEK (max 10 kata per kalimat), konteks objek nyata & gambar konkret. HOTS cukup berupa perbandingan dua hal sederhana atau memilih yang terbaik dari dua pilihan nyata.`;
    if (k <= 4) return `ADAPTASI KELAS ${kelas}: Kalimat sedang (max 15 kata), gunakan konteks cerita pendek atau situasi sehari-hari sebagai stimulus. HOTS berupa hubungan sebab-akibat atau menyimpulkan dari cerita.`;
    return `ADAPTASI KELAS ${kelas}: Bisa menggunakan data sederhana, tabel, atau kasus nyata sebagai stimulus. HOTS berupa analisis data, argumentasi berdasar fakta, atau merancang solusi dari permasalahan kontekstual.`;
};

// Helper: bersihkan segala artefak sisa prompt, visual_stimulus, gambar_keyword dari naskah soal
export const cleanPromptDebris = (text: string): string => {
    if (!text) return '';
    let s = String(text);

    // 1. Hapus tag kurung siku prompt: [gambar: ...], [image: ...], [visual_stimulus: ...], [diagram: ...], dsb.
    // Pertahankan kurung siku konten sah seperti interval matematika [0, 5], rumpang [...], atau kata kerja [go].
    s = s.replace(/\[(?:visual_stimulus|stimulus|visual|gambar|foto|diagram|ilustrasi|deskripsi|keterangan|bagan|tabel|grafik|ikon|svg|catatan|instruksi|prompt|image|picture|photo|figure|illustration|chart|graph)[^\]]*\]\s*:?\s*/gi, '');

    // 1b. Hapus tag kurung biasa yang berisi deskripsi gambar buatan AI:
    // Contoh: "(Gambar dengan pola: Merah, Kuning, ...)" atau "(Gambar komputer dengan panah menunjuk CPU)"
    s = s.replace(/\((?:visual_stimulus|stimulus|visual|gambar|foto|diagram|ilustrasi|deskripsi|keterangan|bagan)[^)]*\)\s*:?\s*/gi, '');

    // 2. Hapus blok visual_stimulus { ... } (dengan balanced brace counting untuk mendukung nested object/array)
    let safetyCounter = 0;
    while (safetyCounter++ < 20) {
        const match = s.match(/visual_stimulus\s*:?\s*\{/i);
        if (!match || match.index === undefined) break;

        const startIdx = match.index;
        const braceStart = s.indexOf('{', startIdx);
        let depth = 0;
        let endIdx = -1;

        for (let i = braceStart; i < s.length; i++) {
            if (s[i] === '{') depth++;
            else if (s[i] === '}') {
                depth--;
                if (depth === 0) {
                    endIdx = i;
                    break;
                }
            }
        }

        if (endIdx !== -1) {
            const pre = s.substring(0, startIdx);
            let post = s.substring(endIdx + 1);
            if (pre.endsWith('\n') && post.startsWith('\n')) {
                post = post.substring(1);
            }
            s = pre + post;
        } else {
            const newlineIdx = s.indexOf('\n', startIdx);
            if (newlineIdx !== -1) {
                s = s.substring(0, startIdx) + s.substring(newlineIdx);
            } else {
                s = s.substring(0, startIdx);
            }
            break;
        }
    }

    // 3. Hapus objek JSON stimulus mandiri yang bocor di naskah soal (misal {"type": "sudut", "params": {...}})
    safetyCounter = 0;
    while (safetyCounter++ < 20) {
        const match = s.match(/\{\s*"type"\s*:\s*"[a-zA-Z0-9_-]+"/i);
        if (!match || match.index === undefined) break;

        const startIdx = match.index;
        let depth = 0;
        let endIdx = -1;

        for (let i = startIdx; i < s.length; i++) {
            if (s[i] === '{') depth++;
            else if (s[i] === '}') {
                depth--;
                if (depth === 0) {
                    endIdx = i;
                    break;
                }
            }
        }

        if (endIdx !== -1) {
            const pre = s.substring(0, startIdx);
            let post = s.substring(endIdx + 1);
            if (pre.endsWith('\n') && post.startsWith('\n')) {
                post = post.substring(1);
            }
            s = pre + post;
        } else {
            break;
        }
    }

    // 4. Bersihkan sisa-sisa keyword prompt baris tunggal
    s = s.replace(/^[ \t]*visual_stimulus\s*:?[^\n\r]*\r?\n?/gim, '');
    s = s.replace(/visual_stimulus\s*:[^\n\r]*/gi, '');
    s = s.replace(/^[ \t]*gambar_keyword\s*:?[^\n\r]*\r?\n?/gim, '');
    s = s.replace(/gambar_keyword\s*:[^\n\r]*/gi, '');
    s = s.replace(/^[ \t]*gambar_prompt_en\s*:?[^\n\r]*\r?\n?/gim, '');
    s = s.replace(/gambar_prompt_en\s*:[^\n\r]*/gi, '');

    // 5. Bersihkan titik dua yatim di awal baris akibat tag prompt yang terhapus (misal ": Karbon dioksida...")
    s = s.replace(/^[ \t]*:[ \t]*/gm, '');

    // 6. Bersihkan spasi horizontal berlebih dan baris kosong berlebih
    s = s.replace(/[ \t]+/g, ' ');
    s = s.replace(/\n\s*\n\s*\n+/g, '\n\n').trim();

    return s;
};

// Helper: deteksi tabel Markdown yang sudah menjadi stimulus soal
export const hasMarkdownTable = (text: unknown): boolean =>
    /(?:^|\n)[ \t]*\|[^\n]*\|/.test(String(text || ''));

// Helper: normalisasi Markdown table agar terpisah rapi dari teks pembuka & pertanyaan
const QUESTION_LEAD_IN_REGEX = /^(?:berdasarkan|dari tabel|dari data|kesimpulan|simpulan|pernyataan|manakah|tentukan|sesuai data|analisislah|prediksi|hubungan antara)/i;

export const normalizeSoalMarkdown = (text: string): string => {
    if (!text) return '';
    let clean = cleanPromptDebris(text);

    // Pisahkan kalimat pengantar/lead-in yang menyatu di akhir baris tabel
    clean = clean.replace(/(\|(?:\s*[^|\r\n]+\s*\|)+)\s*([A-Za-z0-9][^|\r\n]{10,}(?:berdasarkan|dari tabel|dari data|kesimpulan|simpulan|pernyataan|manakah|tentukan|sesuai data|adalah|berikut)[^|\r\n]*?)\|?\s*$/gmi, '$1\n$2');

    const lines = clean.split(/\r?\n/);
    const outLines: string[] = [];

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        // Jika baris berisi 1 sel yang sebenarnya adalah kalimat pertanyaan (bukan baris data)
        const singleCellMatch = line.match(/^\|\s*([^|\r\n]+?)\s*\|$/);
        if (singleCellMatch && (QUESTION_LEAD_IN_REGEX.test(singleCellMatch[1].trim()) || (singleCellMatch[1].trim().length > 30 && /[.?!…:]$/.test(singleCellMatch[1].trim())))) {
            outLines.push(singleCellMatch[1].trim());
            continue;
        }

        const firstPipe = line.indexOf('|');
        const lastPipe = line.lastIndexOf('|');

        if (firstPipe !== -1 && lastPipe > firstPipe) {
            const beforeText = line.substring(0, firstPipe).trim();
            const tableContent = line.substring(firstPipe, lastPipe + 1).trim();
            const afterText = line.substring(lastPipe + 1).trim();

            if (beforeText) outLines.push(beforeText);

            const splitRows = tableContent.split(/(?<=\|)\s*(?=\|)/);
            for (const row of splitRows) {
                const r = row.trim();
                if (!r) continue;
                const cells = r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
                if (cells.length >= 2) {
                    const lastCell = cells[cells.length - 1];
                    if (QUESTION_LEAD_IN_REGEX.test(lastCell) || (lastCell.length > 35 && /[.?!…:]$/.test(lastCell))) {
                        const tablePart = '| ' + cells.slice(0, cells.length - 1).join(' | ') + ' |';
                        outLines.push(tablePart);
                        outLines.push(lastCell);
                        continue;
                    }
                }
                outLines.push(r);
            }

            if (afterText) outLines.push(afterText);
        } else {
            outLines.push(line);
        }
    }

    return outLines.join('\n');
};

// Helper: panduan stimulus visual spesifik per rumpun mata pelajaran + Top-K routing SD (Fase A/B/C & Topik)
export const getSubjectImagePromptGuideline = (mapel: string, kelas?: string, topik?: string): string => {
    const m = (mapel || '').toLowerCase();
    const isRichSvgSubject = m.includes('matematika') || m.includes('ipas') || m.includes('ipa') || m.includes('sains');
    const topKLimit = isRichSvgSubject ? 16 : 14;
    const topKBlock = formatTopKVisualPromptBlock(mapel, kelas, topik, topKLimit);
    const withTopK = (base: string) => topKBlock ? `${base}${topKBlock}` : base;
    if (m.includes('pancasila') || m.includes('pkn') || m.includes('sejarah') || m.includes('ips')) {
        return withTopK(`PANDUAN VISUAL MAPEL ${mapel.toUpperCase()}:
          * ATURAN KRITIS MAPEL PENDIDIKAN PANCASILA / PKn:
            - MAYORITAS materi Pancasila bersifat KONSEPTUAL-NORMATIF (nilai, sikap, aturan, hak & kewajiban, musyawarah, gotong royong, toleransi). Soal-soal bertema ini TIDAK MEMERLUKAN stimulus gambar visual — cukup gunakan stimulus TEKS/WACANA/KASUS.
            - HANYA gunakan stimulus visual SVG ("visual_stimulus") dari daftar REKOMENDASI TOP-K di bawah jika soal SECARA EKSPLISIT menanyakan simbol/lambang Garuda Pancasila, struktur organisasi kelas/desa/pemerintahan daerah, koperasi sekolah, peta wilayah NKRI, rumah adat Nusantara, atau norma masyarakat.
            - Untuk soal tentang NILAI Pancasila, SIKAP, PERILAKU, HAK & KEWAJIBAN, ATURAN, MUSYAWARAH, GOTONG ROYONG, TOLERANSI, KEBERAGAMAN: DILARANG KERAS menggunakan visual_stimulus! Kosongkan (null).
          * Untuk stimulus Peta Kepulauan Indonesia ("peta_indonesia"), VARIASIKAN pulau sasaran ("sumatra", "kalimantan", "sulawesi", "papua", "maluku", "bali_nusra", "jawa") — jangan hanya Pulau Jawa!
          * Prioritas Foto/Arsip (hanya untuk topik kesejarahan): Tokoh pahlawan nasional, gedung bersejarah, peninggalan candi.
          * "gambar_keyword": Nama tokoh/tempat resmi Bahasa Indonesia (contoh: "Ir. Soekarno", "Candi Borobudur").
          * "gambar_prompt_en": "historic photograph or official emblem of [topic], clean background, high resolution, authentic national archive style"`);
    }
    if (m.includes('sunda') || m.includes('seni') || m.includes('budaya')) {
        return withTopK(`PANDUAN VISUAL MAPEL ${mapel.toUpperCase()}:
          * Gunakan template SVG SD dari daftar REKOMENDASI TOP-K di bawah untuk tangga nada, lingkaran warna, ragam batik, alat musik, rumah adat, senjata, atau tarian daerah.
          * Prioritas Foto: Alat musik tradisional (angklung, gamelan, suling), pakaian adat (pangsi, kebaya), rumah adat (Julang Ngapak, Joglo), wayang golek, motif batik Nusantara, karya seni rupa.
          * "gambar_keyword": Nama alat/benda budaya spesifik (contoh: "Angklung", "Wayang Golek", "Pakaian Adat Sunda", "Batik Megamendung").
          * "gambar_prompt_en": "traditional Indonesian cultural artifact of [topic], museum photography, clean background, authentic detail"`);
    }
    if (m.includes('agama') || m.includes('budi pekerti')) {
        return `PANDUAN VISUAL MAPEL ${mapel.toUpperCase()}:
          * Prioritas: Tempat ibadah resmi 6 agama (Masjid Istiqlal, Gereja Katedral, Pura Besakih, Vihara, Klenteng), kitab suci, atau simbol keagamaan.
          * "gambar_keyword": Nama tempat ibadah/objek keagamaan resmi (contoh: "Masjid Istiqlal", "Pura Besakih Bali", "Candi Mendut").
          * "gambar_prompt_en": "architecture photograph of [religious place/symbol], respectful and peaceful lighting, clean background"`;
    }
    if (m.includes('matematika')) {
        return withTopK(`PANDUAN VISUAL MAPEL MATEMATIKA (100% SVG DINAMIK PARAMETRIK WAJIB):
          * SANGAT PENTING: DILARANG KERAS menggunakan foto generator AI (Z-Image-Turbo / Unsplash) untuk Matematika! Model generator gambar AI tidak memahami sudut, skala, dan label geometri sehingga menghasilkan gambar yang menyesatkan.
          * Seluruh stimulus visual Matematika WAJIB 100% menggunakan parameter "visual_stimulus" dari daftar REKOMENDASI TOP-K SD di bawah agar sistem merender SVG presisi matematis! Field "gambar_prompt_en" dan "gambar_keyword" WAJIB dikosongkan ("").
          * WAJIB VARIASI PARAMETER (ANTI-COPAS CONTOH): Angka pada daftar REKOMENDASI TOP-K hanyalah CONTOH FORMAT FIELD! DILARANG menyalin mentah nilai contoh (misal jangan selalu busur_derajat 60°, sudut 60°, jam_analog 7:30, balok 12×8×6, kubus 10, mistar 3–8.5 cm, atau pecahan 3/4) — pilih nilai angka yang bervariasi dan segar setiap generasi (contoh busur_derajat: 30, 35, 45, 50, 75, 110, 120, 135, atau 150)!
          * ATURAN SINKRON & ANTI-SPOILER ALAT UKUR:
            - Jika soal menyebutkan angka dimensi/pecahan/data di naskah soal, angka di "params" WAJIB PERSIS SAMA dengan naskah soal.
            - Jika soal meminta murid MEMBACA alat ukur (busur_derajat, jam_analog, mistar, termometer, stopwatch_analog, timbangan_digital, gelas_ukur), JANGAN bocorkan angka jawabannya di naskah soal, tetapi WAJIB pastikan angka pada "params" PERSIS SAMA dengan opsi kunci jawaban ("kunci")!
          * DILARANG KERAS menggunakan tipe diagram/bangun yang sama pada lebih dari 1 butir soal dalam satu paket ujian — pilih tipe yang berbeda-beda dari daftar REKOMENDASI TOP-K agar stimulus beragam dan tidak monoton!
          * Khusus topik Pecahan: jangan memakai "pecahan_lingkaran" berulang; kombinasikan dengan "perbandingan_pecahan", "operasi_pecahan_visual", "pecahan_persegi", "garis_bilangan_pecahan", "pita_pecahan", atau "grid_matriks_100".
          * "gambar_keyword": ""`);
    }
    if (m.includes('pjok') || m.includes('jasmani') || m.includes('olahraga')) {
        return withTopK(`PANDUAN VISUAL MAPEL PJOK:
          * Gunakan template SVG SD dari daftar REKOMENDASI TOP-K di bawah untuk gizi seimbang, piramida aktivitas fisik, denah lapangan olahraga/atletik, atau rambu keselamatan sekolah.
          * Prioritas Foto: Peragaan teknik gerak olahraga (passing bawah bola voli, servis bulutangkis, posisi kaki menendang bola, start lari, sikap lilin senam lantai, gerakan renang).
          * "gambar_keyword": Istilah olahraga/gerakan (contoh: "Volleyball underhand pass", "Football kicking technique", "Floor gymnastics posture", "Badminton grip").
          * "gambar_prompt_en": "2D clean vector illustration demonstrating the physical movement posture of [sport technique], side view, sports education diagram, white background, athletic anatomy"`);
    }
    if (m.includes('inggris') || m.includes('english')) {
        return withTopK(`PANDUAN VISUAL MAPEL BAHASA INGGRIS (ENGLISH FOR YOUNG LEARNERS):
          * SANGAT PENTING: Pembelajaran Bahasa Inggris di SD berorientasi komunikatif dan visual konkret (Flashcards & Situasi Nyata)!
          * Untuk telling time, prepositions of place, atau rooms in a house, gunakan template SVG dari daftar REKOMENDASI TOP-K di bawah.
          * Prioritas Topik Bergambar Foto/Ilustrasi (Wajib menggunakan Z-Image Turbo):
            1. Makanan, Minuman, & Rasa (Foods, Drinks & Tastes):
               - Sweet (manis): es krim (ice cream cone), madu (honey), cokelat (chocolate), kue (cake).
               - Sour (asam): irisan lemon segar (fresh sliced yellow lemon with juice splash), jeruk nipis (lime).
               - Spicy / Hot (pedas): semangkuk sup/mie cabai merah beruap (steaming bowl of spicy red chili soup/ramen), cabai merah (red chili).
               - Salty (asin): keripik kentang gurih (crispy salted potato chips), garam (salt shaker).
               - Bitter (pahit): secangkir kopi hitam tanpa gula (cup of hot black coffee), pare (bitter melon).
            2. Hewan (Animals & Pets), Pakaian (Clothes), Aktivitas & Hobi (Daily Activities), Profesi (Jobs), dan Benda Kelas/Rumah.
          * PANDUAN PROMPT Z-IMAGE TURBO (gambar_prompt_en):
            - WAJIB menuliskan deskripsi visual bahasa Inggris yang cerah, jelas, gaya ilustrasi buku ajar 2D berlatar putih bersih (2D educational textbook vector art, clean white background, vibrant colors).
          * "gambar_keyword": Nama objek/makanan bahasa Inggris yang spesifik (contoh: "lemon sour", "ice cream cone", "spicy chili", "black coffee bitter")`);
    }
    if (m.includes('bahasa indonesia')) {
        return withTopK(`PANDUAN VISUAL MAPEL BAHASA INDONESIA:
          * Gunakan template SVG SD dari daftar REKOMENDASI TOP-K di bawah sesuai topik (mindmap ide pokok paragraf, struktur alur fabel, paragraf deduktif/induktif, unsur iklan/poster, denah kelas/rute, jadwal piket, silsilah keluarga, atau rambu lalu lintas/keselamatan sekolah).
          * Prioritas Foto: Rambu lalu lintas, denah/peta arah, iklan layanan masyarakat, poster, atau fasilitas umum.
          * "gambar_keyword": Nama objek/rambu/iklan (contoh: "Rambu Lalu Lintas", "Denah Lokasi", "Iklan Layanan Masyarakat").
          * "gambar_prompt_en": "clear photograph of [object/sign/poster], isolated on clean white background, educational textbook style"`);
    }
    if (m.includes('koding') || m.includes('kecerdasan') || m.includes('ai') || m.includes('informatika')) {
        return withTopK(`PANDUAN VISUAL MAPEL KODING & AI:
          * Gunakan template SVG Koding SD dari daftar REKOMENDASI TOP-K di bawah sesuai fase kelas (koding unplugged peta panah, dekomposisi langkah, labirin grid maze, flowchart, atau blok Scratch percabangan/perulangan/variabel).
          * Prioritas Foto/Ikon: Perangkat keras komputer (CPU processor, Motherboard, Mouse, Keyboard, RAM memory, Monitor), robotika, ikon Scratch visual blocks.
          * "gambar_keyword": Nama perangkat/konsep IT (contoh: "Computer CPU processor", "Computer RAM memory", "Educational robot", "Scratch visual blocks").
          * "gambar_prompt_en": "clean 2D tech icon vector illustration of [hardware component/robot], modern flat design, white background"`);
    }
    if (m.includes('tatanen') || m.includes('tdba') || m.includes('akpk')) {
        return withTopK(`PANDUAN VISUAL MAPEL TDBA / LINGKUNGAN HIDUP:
          * Prioritas: Tanaman pangan (padi, jagung, bayam), sistem hidroponik pipa, pembuatan pupuk kompos, bibit tanaman, kebun sekolah organik, atau pemilahan sampah (SVG dari daftar TOP-K di bawah).
          * "gambar_keyword": Nama tanaman/metode pertanian (contoh: "Tanaman Bayam", "Hidroponik pipa", "Pupuk Kompos organik", "Kebun Sekolah").
          * "gambar_prompt_en": "clean botanical photograph of [plant/organic farming method], isolated on white background, sharp agricultural education photo"`);
    }
    return withTopK(`PANDUAN VISUAL MAPEL SAINS / IPAS:
      * SANGAT PENTING: DILARANG KERAS menggunakan jenis gambar/diagram yang sama pada lebih dari 1 butir soal dalam satu paket ujian! Gunakan visual_stimulus diagram berlabel huruf X HANYA pada butir soal yang memang dialokasikan untuk diagram SVG. Butir-butir soal lainnya WAJIB menggunakan "visual_stimulus": null dan DILARANG menyebutkan "huruf X"!
      * Pilih tipe "visual_stimulus" dan struktur "params" yang paling relevan dari daftar REKOMENDASI TOP-K TEMPLATE SVG SD di bawah. WAJIB variasikan nilai "pointer"/"target" maupun angka alat ukur (mistar, termometer, gelas_ukur, timbangan) agar tidak menyalin nilai contoh default terus-menerus, dan pastikan selalu selaras dengan kunci jawaban soal!
      * Khusus stimulus Peta Kepulauan Indonesia ("peta_indonesia"), JANGAN selalu menanyakan Pulau Jawa! VARIASIKAN pulau sasaran ("sumatra", "kalimantan", "sulawesi", "papua", "maluku", "bali_nusra", "jawa") dan sudut soal (letak pulau, fauna endemik, flora khas, rumah adat, bentang alam, atau zona waktu WIB/WITA/WIT).
      * Untuk flora, fauna, atau objek nyata: kosongkan "visual_stimulus" (set null), dan isi "gambar_keyword" dengan nama entitas Indonesia resmi (contoh: "Kelinci", "Bunga Rafflesia", "Kucing Anggora").`);
};

// Helper: evaluasi apakah mata pelajaran dan topik relevan menggunakan stimulus gambar
export const shouldEnableVisualStimulusForTopic = (mataPelajaran: string, topik: string, useGambarFlag: boolean): boolean => {
    if (!useGambarFlag) return false;
    const m = String(mataPelajaran || '').toLowerCase();
    const t = String(topik || '').toLowerCase();

    const isEnglish = /inggris|english/i.test(m);
    if (isEnglish) {
        const isPureAbstractGrammar = /tenses|passive voice|reported speech|conditional sentence|relative clause|gerund/i.test(t);
        return !isPureAbstractGrammar;
    }

    const isLanguageSubject = /bahasa|indonesia|sunda|jawa/i.test(m);
    if (!isLanguageSubject) return true;

    const isExplicitVisual = /rambu|denah|peta|iklan|poster|slogan|komik|cerita\s*bergambar|grafik|tabel|simbol|lambang|gambar|ide\s*pokok|gagasan\s*pokok|gagasan\s*utama|paragraf|deduktif|induktif|fabel|alur\s*cerita|jadwal\s*piket|silsilah|pohon\s*keluarga|pengumuman|keselamatan/i.test(t);
    return isExplicitVisual;
};

export interface AdaptiveVisualQuota {
    exactImages: number;
    ratio: number;
    category: 'high' | 'medium' | 'low';
    categoryLabel: string;
}

// Helper: perhitungan kuota stimulus visual adaptif berdasarkan karakteristik mata pelajaran, topik materi, & jenjang kelas
export const calculateAdaptiveVisualQuota = (
    mataPelajaran: string,
    topik: string,
    count: number,
    jenjangKelas?: string
): AdaptiveVisualQuota => {
    if (count <= 0) {
        return { exactImages: 0, ratio: 0, category: 'low', categoryLabel: 'Tanpa Gambar' };
    }

    const m = String(mataPelajaran || '').toLowerCase();
    const t = String(topik || '').toLowerCase();
    const k = String(jenjangKelas || '').toLowerCase();
    const combined = `${m} ${t}`;

    const strictMaxCap = Math.max(1, Math.floor(count * 0.20));

    const isSains = /ipas|ipa|sains|science|fisika|biologi|kimia/i.test(m);
    const isEnglish = /inggris|english/i.test(m);
    const isMathVisual = /matematika/i.test(m) && /geometri|bangun|ruang|datar|sudut|busur|pecahan|koordinat|kartesius|diagram|grafik|batang|lingkaran|trapesium|jajar|belah|layang|kubus|balok|tabung|kerucut|bola|prisma|limas|jaring|simetri|jam|waktu|pengukuran/i.test(combined);
    const isScienceVisualTopic = /organ|anatomi|pencernaan|pernapasan|darah|tata surya|planet|siklus air|metamorfosis|rantai makanan|ekosistem|bunga|tumbuhan|rangkaian listrik|listrik|magnet|cahaya|optik|bunyi|energi|wujud zat|kalor|suhu|termometer|pesawat sederhana|katrol/i.test(combined);
    const isTechAgri = /koding|coding|informatika|robot|scratch|komputer|tdba|hidroponik|pertanian/i.test(combined);
    const isEarlyGradeConcrete = /kelas\s*[12]\b|fase\s*a\b/i.test(k) && !/bahasa/i.test(m);

    if (isSains || isEnglish || isMathVisual || isScienceVisualTopic || isTechAgri || isEarlyGradeConcrete) {
        const ratio = 0.20;
        const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
        return {
            exactImages,
            ratio,
            category: 'high',
            categoryLabel: isEnglish ? 'Bahasa Inggris - Komunikatif Konkret (Visual Flashcard Maks 20%)' : 'Sains & Spasial Geometris (Visual Esensial Maks 20%)'
        };
    }

    const isPancasilaPkn = /pancasila|pkn|kewarganegaraan/i.test(m);
    if (isPancasilaPkn) {
        const hasVisualTopic = /lambang|simbol|perisai|garuda|peta|wilayah|provinsi|kabupaten|pemerintah|organisasi|pengurus\s*kelas|desa|koperasi|norma|lembaga/i.test(t);
        const ratio = hasVisualTopic ? 0.15 : 0.10;
        const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
        return {
            exactImages,
            ratio,
            category: 'low',
            categoryLabel: hasVisualTopic
                ? 'Pancasila & PKn - Topik Visual (Lambang/Peta/Struktur 15%)'
                : 'Pancasila & PKn - Konseptual Normatif (Visual Minimal 10%)'
        };
    }

    const isSocialCulture = /ips|sejarah|geografi|pjok|jasmani|olahraga|seni|budaya|sbdp|musik|rupa|tari|batik/i.test(combined);
    if (isSocialCulture) {
        const ratio = 0.15;
        const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
        return {
            exactImages,
            ratio,
            category: 'medium',
            categoryLabel: 'Sosial, Budaya & Praktik (Visual Proporsional 15%)'
        };
    }

    const ratio = 0.10;
    const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
    return {
        exactImages,
        ratio,
        category: 'low',
        categoryLabel: 'Konseptual & Aritmatika (Visual Minimal 10%)'
    };
};

// Helper: perumusan prompt asesmen & kisi-kisi terstandar Puspendik & BSKAP 046/2025
export const buildAssessmentPrompt = (params: {
    type: string;
    startNo: number;
    count: number;
    totalPrevPG?: number;
    totalIsian?: number;
    totalUraian?: number;
    mataPelajaran: string;
    topik: string;
    jenjangKelas: string;
    semester?: string;
    resolvedCP: string;
    resolvedElements?: string;
    curriculumAttribution?: string;
    elementsAttribution?: string;
    hotsRatio?: string;
    isianType?: string;
    isGambarEnabled?: boolean;
}): string => {
    const {
        type, startNo, count, totalPrevPG = 0, totalIsian = 0, totalUraian = 0,
        mataPelajaran, topik, jenjangKelas, semester, resolvedCP, resolvedElements, curriculumAttribution, elementsAttribution, hotsRatio,
        isianType, isGambarEnabled = true
    } = params;
    const isPG = type === 'pg';
    const isEarlyGrade = isEarlyGradeAssessment(jenjangKelas);
    const pgOptionKeys = isEarlyGrade ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    const pgOpsiJson = isEarlyGrade
        ? '{ "A": "...", "B": "...", "C": "..." }'
        : '{ "A": "...", "B": "...", "C": "...", "D": "..." }';

    let jsonStructure = '';
    if (isPG) {
        jsonStructure = `"pg": [ {
            "no": ${startNo},
            "elemen": "Nama Elemen CP yang sesuai dengan butir soal ini (contoh: Bilangan / Aljabar / Membaca dan Memirsa)",
            "cp": "Rumusan Capaian Pembelajaran terkait butir soal ini",
            "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik yang diturunkan dari CP untuk butir soal ini",
            "materi": "Materi / Sub-topik spesifik butir soal ini",
            "indikator": "Indikator Soal baku (contoh: Disajikan wacana/stimulus ..., murid dapat ...)",
            "level": "L1/L2/L3 (Pilih salah satu sesuai standar Puspendik)",
            "bentuk": "Pilihan Ganda",
            "soal": "Pertanyaan Pilihan Ganda (sajikan naskah soal bersih tanpa teks kurung siku [] dan JANGAN mencantumkan tag visual_stimulus di sini)",
            "opsi": ${pgOpsiJson},
            "kunci": "${pgOptionKeys.join('/')}",
            "visual_stimulus": { "type": "nama_tipe_diagram", "params": { "pointer": "bagian_yang_ditunjuk", "label": "X" } },
            "gambar_keyword": "kata kunci ringkas 1-3 kata jika mencari foto otentik (kosongkan jika pakai visual_stimulus)",
            "gambar_prompt_en": "detailed English visual description jika mencari foto, 15-25 kata (kosongkan jika pakai visual_stimulus)"
        } ]`;
    } else {
        const parts: string[] = [];
        if (totalIsian > 0) {
            const isianBentukLabel = isianType === 'Crossword' ? 'Teka-Teki Silang' : isianType === 'Menjodohkan' ? 'Menjodohkan' : 'Isian Singkat';
            parts.push(`"isian": {
            "type": "${isianType || 'Standard'}",
            "data": [ {
                "no": ${totalPrevPG + 1},
                "elemen": "Nama Elemen CP yang sesuai dengan butir soal ini",
                "cp": "Rumusan Capaian Pembelajaran terkait butir soal ini",
                "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik yang diturunkan dari CP untuk butir soal ini",
                "materi": "Materi / Sub-topik spesifik butir soal ini",
                "indikator": "Indikator Soal baku (Disajikan ..., murid dapat ...)",
                "level": "L1/L2/L3",
                "bentuk": "${isianBentukLabel}",
                "soal": "...",
                "kunci": "..."
            } ]
         }`);
        }
        if (totalUraian > 0) {
            const uraianStartNo = totalPrevPG + (totalIsian || 0) + 1;
            parts.push(`"uraian": [ {
                "no": ${uraianStartNo},
                "elemen": "Nama Elemen CP yang sesuai dengan butir soal ini",
                "cp": "Rumusan Capaian Pembelajaran terkait butir soal ini",
                "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik yang diturunkan dari CP untuk butir soal ini",
                "materi": "Materi / Sub-topik spesifik butir soal ini",
                "indikator": "Indikator Soal baku (Disajikan stimulus kasus/data ..., murid dapat menganalisis/merancang ...)",
                "level": "L3",
                "bentuk": "Uraian",
                "soal": "Soal uraian L3 (Penalaran): sertakan stimulus/data/kasus nyata, tuntut penalaran analitis atau evaluasi",
                "kunci": "Jawaban ideal lengkap dengan alasan/argumentasi",
                "rubrik_skor": { "Skor 4": "Analisis lengkap, argumen tepat & logis", "Skor 3": "Analisis cukup, argumen ada namun kurang lengkap", "Skor 2": "Menjawab namun tidak disertai analisis", "Skor 1": "Jawaban tidak relevan atau salah" }
            } ]`);
        }
        jsonStructure = parts.join(',\n                 ');
    }

    let isianRule = '';
    if (!isPG && totalIsian > 0) {
        if (isianType === 'Crossword') {
            isianRule = `\n                9. ATURAN ISIAN (TEKA-TEKI SILANG): Setiap "soal" isian HARUS diawali dengan kata "Mendatar:" atau "Menurun:". Kunci jawaban HARUS 1 kata tanpa spasi (huruf kapital).`;
        } else if (isianType === 'Menjodohkan') {
            isianRule = `\n                9. ATURAN ISIAN (MENJODOHKAN): Setiap "soal" isian berisi pernyataan logis. "kunci" berisi pasangan yang benar dan proporsional.`;
        }
    }

    let taskDesc = '';
    if (isPG) {
        taskDesc = `Generate TEPAT ${count} soal PG (No. ${startNo} s.d. ${startNo + count - 1}) berserta atribut kisi-kisinya secara lengkap.`;
    } else if (totalIsian > 0 && totalUraian > 0) {
        taskDesc = `Generate TEPAT ${totalIsian} soal ISIAN dan ${totalUraian} soal URAIAN beserta atribut kisi-kisinya secara lengkap.`;
    } else if (totalIsian > 0 && totalUraian === 0) {
        taskDesc = `Generate TEPAT ${totalIsian} soal ISIAN saja beserta atribut kisi-kisinya secara lengkap. JANGAN membuat soal uraian (uraian = 0)!`;
    } else if (totalIsian === 0 && totalUraian > 0) {
        taskDesc = `Generate TEPAT ${totalUraian} soal URAIAN saja beserta atribut kisi-kisinya secara lengkap. JANGAN membuat soal isian (isian = 0)!`;
    }

    let uraianRule = '';
    if (!isPG && totalUraian > 0) {
        uraianRule = `\n                6. ATURAN SOAL URAIAN: Minimal 1 soal uraian HARUS berjenis Level L3 (Penalaran) yang menuntut murid: (a) menganalisis situasi/data wacana, (b) memberikan penilaian/argumen berdasar fakta, atau (c) merancang solusi kreatif. Rubrik WAJIB menggunakan 4 level skor.`;
    } else if (!isPG && totalUraian === 0) {
        uraianRule = `\n                6. LARANGAN URAIAN: Pengguna TIDAK MEMBUTUHKAN soal uraian (jumlah = 0). DILARANG KERAS menyertakan field "uraian" dalam output JSON.`;
    }

    const effectiveGambarEnabled = shouldEnableVisualStimulusForTopic(mataPelajaran, topik, isGambarEnabled);
    const isLanguageSubject = /bahasa\s+(?:indonesia|sunda|jawa)|muatan\s+lokal/i.test(mataPelajaran);

    let gambarRule = '';
    if (isPG) {
        if (!effectiveGambarEnabled && isLanguageSubject) {
            gambarRule = `\n                7. ATURAN STIMULUS MAPEL BAHASA (STIMULUS TEKS / WACANA): Untuk materi kebahasaan/sastra "${topik}", stimulus soal WAJIB berupa teks wacana pendek, kalimat autentik, dialog, atau kutipan sastra yang kaya konteks (BUKAN stimulus gambar). DILARANG KERAS menyertakan stimulus gambar visual dan DILARANG menuliskan frasa "Perhatikan gambar berikut!" di naskah soal. Field "visual_stimulus", "gambar_keyword", dan "gambar_prompt_en" WAJIB diisi null/string kosong.`;
        } else if (effectiveGambarEnabled) {
            const adaptiveQuota = calculateAdaptiveVisualQuota(mataPelajaran, topik, count, jenjangKelas);
            const exactImages = adaptiveQuota.exactImages;
            const pct = Math.round(adaptiveQuota.ratio * 100);
            const isMath = /matematika/i.test(mataPelajaran);
            const svgSlots = isMath ? exactImages : Math.ceil(exactImages / 2);
            const photoSlots = isMath ? 0 : exactImages - svgSlots;

            if (isMath) {
                gambarRule = `\n                7. ATURAN GAMBAR MATEMATIKA (KUNCI TEPAT ${exactImages} BUTIR SOAL BERGAMBAR - 100% DIAGRAM SVG PARAMETRIK PRESISI): Fitur ilustrasi gambar AKTIF (${adaptiveQuota.categoryLabel}). Khusus mata pelajaran Matematika, seluruh ${exactImages} butir soal bergambar WAJIB 100% menggunakan DIAGRAM SVG PRESISI ("visual_stimulus").
            - DILARANG KERAS MENGGUNAKAN FOTO GENERATOR AI: Atribut JSON "gambar_keyword" dan "gambar_prompt_en" WAJIB diisi string kosong/null. Generator AI tidak memahami sudut dan skala geometri sehingga DILARANG.
            - VARIASI VISUAL WAJIB (TIDAK BOLEH MONOTON): Setiap butir soal bergambar dalam satu paket ujian WAJIB menggunakan TIPE SVG yang BERBEDA-BEDA agar tampilan soal kaya dan menarik!
              * DILARANG KERAS mengulang tipe dan gambar yang sama (misalnya memasang "pecahan_lingkaran" 3/4 pada lebih dari satu nomor!).
              * Contoh variasi untuk topik Pecahan (pilih tipe berbeda tiap nomor): gunakan "perbandingan_pecahan" (2 batang/lingkaran sejajar) untuk soal membandingkan 2 pecahan, "operasi_pecahan_visual" untuk penjumlahan/pengurangan, "pecahan_persegi" (grid kotak) untuk arsiran kotak, "garis_bilangan_pecahan" untuk letak pecahan, "pita_pecahan" untuk pecahan senilai, "grid_matriks_100" atau "pecahan_desimal_persen_senilai" untuk desimal/persen, dan "pecahan_lingkaran" hanya maksimal 1 nomor!
            - PADA ${exactImages} BUTIR SOAL BERGAMBAR TERSEBUT:
              * ${getSubjectImagePromptGuideline(mataPelajaran, jenjangKelas, topik)}
            - SISA ${count - exactImages} BUTIR SOAL LAINNYA WAJIB TEKS MURNI: atribut "visual_stimulus": null, "gambar_keyword": "", "gambar_prompt_en": "".
              * DILARANG KERAS menyertakan frasa "Perhatikan gambar...", "Perhatikan diagram...", atau sejenisnya di dalam teks naskah soal pada butir-butir teks murni tersebut!
              * DILARANG KERAS menanyakan tanda huruf seperti "huruf X", "bagian X", atau "panah X" pada butir-butir teks murni!
              * Pada ${count - exactImages} butir teks murni, rumuskan pertanyaan langsung secara konseptual atau hitungan matematis murni (contoh: "Sebuah lingkaran memiliki keliling...", BUKAN "Perhatikan gambar lingkaran berikut...").
              * DILARANG KERAS menuliskan teks "visual_stimulus {...}" di dalam teks naskah soal ("soal").`;
            } else {
                gambarRule = `\n                7. ATURAN GAMBAR (KUNCI TEPAT ${exactImages} BUTIR SOAL BERGAMBAR - PROPORSI ADAPTIF ${pct}%: ${svgSlots} DIAGRAM SVG + ${photoSlots} FOTO GENERATOR AI): Fitur ilustrasi gambar AKTIF (${adaptiveQuota.categoryLabel}). Dari ${count} butir soal PG ini, Anda WAJIB memilih TEPAT ${exactImages} butir soal (tidak boleh lebih dan tidak boleh kurang) yang menggunakan stimulus visual dengan rincian kuota:
            - TEPAT ${svgSlots} BUTIR DIAGRAM SVG PRESISI: Atribut JSON "visual_stimulus" terisi spesifikasi tipe diagram, atribut "gambar_keyword" dan "gambar_prompt_en" WAJIB string kosong/null.
            - TEPAT ${photoSlots} BUTIR GAMBAR FOTO OBJEK KONKRET / FENOMENA ALAM NYATA GENERATOR AI (Z-Image-Turbo / Unsplash): Atribut JSON "gambar_keyword" (1-3 kata ringkas) dan "gambar_prompt_en" (15-25 kata deskriptif) terisi, atribut "visual_stimulus" WAJIB diisi null.
            - PERENCANAAN VARIASI VISUAL:
              * Pertanyaan pada setiap butir WAJIB berbeda. Diagram SVG boleh sama apabila sesuai dengan masing-masing pertanyaan; tidak wajib membuat tipe diagram berbeda.
              * Contoh Pembagian BENAR (${exactImages} butir bergambar):
                - Butir Diagram SVG (${svgSlots} butir): atribut JSON "visual_stimulus": { "type": "siklus_air", "params": { "pointer": "kondensasi", "label": "X" } }
                - Butir Foto Generator AI (${photoSlots} butir): atribut JSON "gambar_keyword": "Embun di daun", "gambar_prompt_en": "close up of fresh water morning dew drops on green plant leaves, educational photo"
            - PADA ${exactImages} BUTIR SOAL BERGAMBAR TERSEBUT:
              * ${getSubjectImagePromptGuideline(mataPelajaran, jenjangKelas, topik)}
            - LARANGAN MUTLAK PADA SISA ${count - exactImages} BUTIR SOAL LAINNYA (WAJIB TEKS MURNI TANPA GAMBAR):
              * Sisa ${count - exactImages} butir soal lainnya WAJIB BERUPA TEKS MURNI: atribut "visual_stimulus": null, "gambar_keyword": "", "gambar_prompt_en": "".
              * DILARANG KERAS menyertakan frasa "Perhatikan gambar...", "Perhatikan diagram...", atau sejenisnya di dalam teks naskah soal pada butir-butir teks murni tersebut!
              * DILARANG KERAS menanyakan tanda huruf seperti "huruf X", "bagian X", atau "panah X" pada butir-butir teks murni! Huruf X HANYA boleh ada pada ${svgSlots} butir diagram SVG presisi.
              * Pada ${count - exactImages} butir teks murni, rumuskan pertanyaan langsung secara konseptual (contoh: "Organ lambung pada sistem pencernaan berfungsi untuk...", BUKAN "Bagian yang ditunjuk oleh huruf X berfungsi untuk...").
              * DILARANG KERAS menuliskan teks "visual_stimulus {...}" di dalam teks naskah soal ("soal").`;
            }
        } else {
            gambarRule = `\n                7. GAMBAR: Dilarang menyertakan gambar ("visual_stimulus": null, "gambar_keyword": "", "gambar_prompt_en": "" untuk semua soal).`;
        }
    }

    return `
        Bertindaklah sebagai Profesor dan Pakar Penilaian Pendidikan Berstandar Kurikulum Merdeka & Puspendik Kemendikbudristek.

        I. STANDAR RESMI LEVEL KOGNITIF (PUSPENDIK / BSKAP KEMENDIKBUDRISTEK):
        Setiap butir soal HARUS diberi label level kognitif resmi:
        ┌─ L1 (Level 1 - Pengetahuan dan Pemahaman) ──────────────────────────────
        │  C1 Mengingat   : sebutkan, tuliskan, definisikan, identifikasi, jodohkan
        │  C2 Memahami    : jelaskan, uraikan, klasifikasikan, ringkas, bedakan
        ├─ L2 (Level 2 - Aplikasi / Penerapan) ────────────────────────────────────
        │  C3 Menerapkan  : hitung, gunakan, tentukan, selesaikan, demonstrasikan
        ├─ L3 (Level 3 - Penalaran / Higher Order Thinking Skills - HOTS) ─────────
        │  C4 Menganalisis: analisis, bandingkan, simpulkan, periksa hubungan sebab-akibat
        │  C5 Mengevaluasi: nilai, justifikasi, kritisi, putuskan, rekomendasikan
        │  C6 Mencipta    : rancang, buat, susun, formulasikan solusi atas masalah kontekstual
        └──────────────────────────────────────────────────────────────────────────

        II. ATURAN WAJIB KISI-KISI & PENYUSUNAN SOAL:
        1. CP (Capaian Pembelajaran): ${resolvedCP ? `Gunakan teks dari ${curriculumAttribution || 'sumber belum ditentukan'} sebagai konteks, tanpa menganggapnya telah diverifikasi: "${resolvedCP}". Formulasikan rumusan CP yang spesifik dan relevan untuk butir-butir soal bertopik "${topik}".` : 'Tidak ada teks CP sumber yang tersedia; jangan mengklaim rumusan CP sebagai kutipan atau verifikasi resmi.'}
        1a. Elemen CP: ${resolvedElements ? `Gunakan elemen berikut dari ${elementsAttribution || 'sumber belum ditentukan'} sebagai konteks, tanpa menganggapnya telah diverifikasi: ${resolvedElements}` : 'Tidak ada teks elemen CP sumber yang tersedia.'}
        1b. WAJIB ELEMEN & TUJUAN PEMBELAJARAN (TP): Setiap butir soal (PG, Isian, maupun Uraian) WAJIB mengisi field "elemen" (nama elemen CP yang paling relevan, ringkas 1-4 kata) dan field "tp" (rumusan Tujuan Pembelajaran spesifik yang diturunkan dari CP dengan kata kerja operasional terukur, gunakan kata 'murid', dilarang 'peserta didik').
        2. LINGKUP MATERI: ${topik}
        3. PROPORSI TARGET LEVEL: ${hotsRatio || '30:40:30'} (L1 : L2 : L3). Terapkan secara presisi!
        4. TUGAS: ${taskDesc}
        5. ATURAN INDIKATOR SOAL: Setiap butir soal WAJIB memiliki indikator soal baku:
           "Disajikan [stimulus/konteks], murid dapat [kata kerja operasional] [materi]".
           DILARANG MENGGUNAKAN KATA 'Peserta Didik' / 'peserta didik'. Selalu gunakan kata 'Murid' / 'murid'.
        6. DISTRIBUSI KUNCI PG: Distribusikan kunci jawaban (${pgOptionKeys.join('/')}) secara ACAK dan MERATA.${isEarlyGrade ? ' CATATAN BAKU PUSPENDIK: Untuk Kelas 1–2 (Fase A) dan Kelas 3 (awal Fase B / kelas rendah SD), setiap butir PG HANYA memiliki 3 opsi jawaban (A, B, C).' : ' Untuk Kelas 4 (Fase B) serta Kelas 5–6 (Fase C), WAJIB menyertakan kunci jawaban D secara proporsional (~25% dari total soal PG), termasuk memvariasikan letak jawaban pada soal angka/urutan agar tidak selalu berada di tengah (B/C).'}
        7. ATURAN SOAL L3 / PENALARAN (WAJIB): Setiap soal yang diberi label "L3" WAJIB memiliki STIMULUS — berupa mini-wacana, penggalan cerita, data/angka sederhana, pernyataan kasus nyata — yang ditulis SEBELUM pertanyaan. Pertanyaan L3 tidak boleh bisa dijawab tanpa menelaah stimulusnya.${uraianRule}
        8. LARANGAN MERUJUK GAMBAR PADA ISIAN & URAIAN: Butir soal Isian dan Uraian disajikan dalam bentuk narasi atau teks mandiri. DILARANG KERAS menggunakan kata pembuka seperti "Perhatikan gambar", "Amatilah gambar", "Lihat gambar", atau "Look at the picture" jika tidak ada gambar yang disediakan! Sajikan konteks secara deskriptif/verbal.
        9. ATURAN KONSISTENSI FORMAT TABEL (SANGAT PENTING):
           - Jika butir soal (baik PG, Isian, maupun Uraian) menyajikan stimulus atau data dalam bentuk TABEL, WAJIB menggunakan format Tabel Markdown Standar yang LENGKAP:
             * Setiap baris tabel WAJIB diawali dan diakhiri dengan karakter pipa (|).
             * WAJIB menyertakan baris pemisah kolom/header dengan strip (| :--- | :---: | :---: |).
             * Contoh tabel vertikal:
               | Nama Barang | Harga Satuan | Jumlah |
               | :--- | :---: | :---: |
               | Buku Tulis | Rp 5.000 | 12 |
               | Pensil 2B | Rp 3.000 | 24 |
             * Contoh tabel horizontal (misal hari & penjualan):
               | Hari | Senin | Selasa | Rabu | Kamis | Jumat |
               | :--- | :---: | :---: | :---: | :---: | :---: |
               | Penjualan (kg) | 25 | 32 | 18 | 35 | 29 |
             * DILARANG KERAS menyajikan data tabel hanya dengan spasi/tab tanpa pipa (|), dan DILARANG menulis format semi-tabel seperti "Hari : Senin | Selasa | ...". Seluruh data tabel WAJIB di dalam tabel Markdown utuh!
             * Berikan jarak baris kosong (\\n\\n) sebelum tabel dan setelah tabel.
             * PERTANYAAN POKOK / KALIMAT TANYA (misalnya: "Berdasarkan tabel tersebut, kesimpulan yang paling tepat adalah ..."): WAJIB DITULIS SETELAH TABEL pada baris baru (\\n\\n), DILARANG KERAS dimasukkan ke dalam baris atau sel tabel!
             * Butir soal yang menyajikan TABEL Markdown TIDAK BOLEH dijadikan butir bergambar: isi "visual_stimulus": null, "gambar_keyword": "", dan "gambar_prompt_en": "". Tabel TIDAK dihitung sebagai bagian dari kuota butir bergambar.${gambarRule}
        ${isPG ? '9.' : '8.'} LARANGAN: JANGAN menulis teks label "L1", "L2", "L3" di dalam teks pertanyaan yang dibaca murid. Label disimpan pada field "level". JANGAN menambahkan field "gambar" ke soal isian maupun uraian.${isianRule}
        ${getKelasAdaptation(jenjangKelas)}

        ${isPG ? '10.' : '9.'} PEDOMAN EFISIENSI PENALARAN (REASONING EFFICIENCY):
        - Jika model AI menggunakan mode penalaran (Reasoning / Extended Thinking / Chain of Thought):
          * Buat telaah perancangan butir soal secara RINGKAS, PADAT, dan LANGSUNG (maksimal 1-2 kalimat pertimbangan per nomor).
          * DILARANG mengulang-ulang kutipan teks regulasi, menyalin teks prompt, atau membuat monolog analisis bertele-tele.
          * Segera formulasikan output struktur JSON yang diminta secara lengkap dan valid agar proses selesai tepat waktu.

        III. FORMAT OUTPUT JSON (berikan JSON valid saja, tanpa teks pengantar):
        {
           ${jsonStructure}
        }

        IV. KONTEKS DATA:
        - Mata Pelajaran : ${mataPelajaran}
        - Topik / Materi : ${topik}
        - Jenjang Kelas  : ${jenjangKelas}
        - Semester       : ${semester || '-'}
    `;
};

// Helper: Prompt Builder untuk Surgical Batch Regeneration (Multi-Item)
export function buildBatchRegeneratePrompt(params: {
    mataPelajaran: string;
    topik: string;
    jenjangKelas: string;
    semester: string;
    capaianPembelajaran: string;
    customInstruction?: string;
    itemsToReplace: Array<{
        type: 'pg' | 'isian' | 'uraian';
        no: number;
        level?: string;
        materi?: string;
        cp?: string;
        currentSoal?: string;
    }>;
    existingQuestionsSummary?: string[];
}): string {
    const {
        mataPelajaran, topik, jenjangKelas, semester,
        capaianPembelajaran, customInstruction, itemsToReplace,
        existingQuestionsSummary
    } = params;

    const isEarlyGrade = isEarlyGradeAssessment(jenjangKelas);
    const pgKeyHint = isEarlyGrade ? 'A/B/C' : 'A/B/C/D';
    const sampleOpsi = isEarlyGrade ? '"A": "...", "B": "...", "C": "..."' : '"A": "...", "B": "...", "C": "...", "D": "..."';

    return `
Bertindaklah sebagai "Pakar Pengembang Instrumen Penilaian Puspendik Kemendikbudristek & BSKAP No. 046 Tahun 2025".
TUGAS ANDA: Membuat ${itemsToReplace.length} butir soal pengganti baru berkualitas tinggi untuk menggantikan nomor-nomor tertentu dalam naskah ujian "${mataPelajaran} - ${topik} (${jenjangKelas}, Semester ${semester})".

CAPAIAN PEMBELAJARAN (CP):
${capaianPembelajaran || topik}

${customInstruction ? `ARAHAN KHUSUS DARI GURU PENGAMPU (SANGAT KRUSIAL / PRIORITAS TINGGI):\n"${customInstruction}"\n` : ''}

${existingQuestionsSummary && existingQuestionsSummary.length > 0 ? `
RINGKASAN MATERI SOAL-SOAL LAIN YANG SUDAH ADA DALAM UJIAN (DILARANG MEMBUAT SOAL YANG SAMA/MIRIP DENGAN DAFTAR INI AGAR TIDAK OVERLAP):
${existingQuestionsSummary.slice(0, 15).map((s) => `- ${s}`).join('\n')}
` : ''}

DAFTAR BUTIR SOAL YANG WAJIB ANDA BUATKAN PENGGANTI BARU:
${itemsToReplace.map(it => `
- NOMOR URUT: ${it.no}
  Bentuk: ${it.type === 'pg' ? 'Pilihan Ganda' : it.type === 'isian' ? 'Isian Singkat' : 'Uraian'}
  Target Level Kognitif: ${it.level || 'L2'}
  Materi / Indikator: ${it.materi || topik}
  ${it.currentSoal ? `Wacana Soal Lama (DILARANG menggunakan teks/wacana ini lagi, buat kasus baru): "${it.currentSoal.substring(0, 160)}..."` : ''}
`).join('\n')}

STANDAR MUTU PUSPENDIK:
1. Pokok soal (stem) dirumuskan jelas, tegas, dan tidak memberikan bocoran jawaban.
2. Soal Pilihan Ganda WAJIB memiliki ${isEarlyGrade ? '3 opsi (A, B, C)' : '4 opsi (A, B, C, D)'}.
3. Kunci jawaban harus valid, bervariasi merata (${pgKeyHint}), dan dapat dipertanggungjawabkan secara kurikulum.
4. DILARANG menggunakan opsi "Semua jawaban benar", "Semua salah", atau sejenisnya.
5. Pengecoh (distraktor) harus logis, homogen, dan berfungsi dengan baik.

OUTPUT FORMAT WAJIB (JSON MURNI TANPA MARKDOWN):
{
  "items": [
    ${itemsToReplace.map(it => {
        if (it.type === 'pg') {
            return `{
      "no": ${it.no},
      "bentuk": "Pilihan Ganda",
      "level": "${it.level || 'L2'}",
      "elemen": "Nama Elemen CP yang relevan...",
      "cp": "${capaianPembelajaran || topik}",
      "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik...",
      "materi": "${it.materi || topik}",
      "indikator": "Rumusan indikator soal...",
      "soal": "Teks pertanyaan naskah soal...",
      "opsi": { ${sampleOpsi} },
      "kunci": "${pgKeyHint}",
      "pembahasan": "Penjelasan kunci jawaban..."
    }`;
        } else {
            return `{
      "no": ${it.no},
      "bentuk": "${it.type === 'isian' ? 'Isian Singkat' : 'Uraian'}",
      "level": "${it.level || 'L2'}",
      "elemen": "Nama Elemen CP yang relevan...",
      "cp": "${capaianPembelajaran || topik}",
      "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik...",
      "materi": "${it.materi || topik}",
      "indikator": "Rumusan indikator soal...",
      "soal": "Teks pertanyaan...",
      "kunci": "Jawaban benar / rubrik penilaian...",
      "pembahasan": "Penjelasan..."
    }`;
        }
    }).join(',\n    ')}
  ]
}
`;
}
