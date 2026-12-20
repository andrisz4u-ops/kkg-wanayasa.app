const DIAGRAM_REFERENCE_PATTERN = /\b(?:perhatikan|amatilah|lihatlah|cermati|berdasarkan)\b[\s\S]{0,80}?\b(?:gambar|diagram|grafik|bagan|ilustrasi|jaring|skema|model)\b|\b(?:gambar|diagram|grafik|bagan|ilustrasi|jaring|skema|model)\s+(?:berikut|di\s+bawah|di\s+samping)\b/i;

export function questionNeedsDiagram(soal: unknown): boolean {
    return DIAGRAM_REFERENCE_PATTERN.test(String(soal || ''));
}

export const POINTER_ENTITY_NAMES: Record<string, string> = {
    // Pencernaan & Detail Organ
    lambung: 'organ lambung',
    rugae: 'dinding lambung (rugae)',
    kardia: 'bagian kardia lambung',
    fundus: 'bagian fundus lambung',
    pilorus: 'bagian pilorus lambung',
    mulut: 'organ mulut',
    kerongkongan: 'kerongkongan (esofagus)',
    'usus halus': 'usus halus',
    'usus besar': 'usus besar',
    hati: 'organ hati',
    pankreas: 'organ pankreas',
    empedu: 'kantong empedu',
    anus: 'anus',
    // Vili usus
    vili: 'vili (jonjot usus halus)',
    kapiler: 'pembuluh kapiler',
    lakteal: 'pembuluh lakteal',
    epitel: 'sel epitel usus',
    // Gigi
    seri: 'gigi seri',
    taring: 'gigi taring',
    geraham: 'gigi geraham',
    'geraham depan': 'gigi geraham depan',
    'geraham belakang': 'gigi geraham belakang',
    // Pernapasan
    trakea: 'trakea (tenggorokan)',
    hidung: 'rongga hidung',
    bronkus: 'bronkus',
    bronkiolus: 'bronkiolus',
    alveolus: 'alveolus',
    diafragma: 'otot diafragma',
    'paru-paru': 'paru-paru',
    laring: 'laring',
    faring: 'faring',
    // Siklus air
    evaporasi: 'proses evaporasi (penguapan)',
    transpirasi: 'proses transpirasi',
    kondensasi: 'proses kondensasi (pengembunan)',
    presipitasi: 'proses presipitasi (hujan)',
    infiltrasi: 'proses infiltrasi (penyerapan air)',
    // Metamorfosis
    telur: 'tahap telur',
    ulat: 'tahap larva (ulat)',
    kepompong: 'tahap pupa (kepompong)',
    'kupu-kupu': 'tahap kupu-kupu dewasa',
    // Bagian bunga
    putik: 'putik bunga',
    'benang sari': 'benang sari bunga',
    mahkota: 'mahkota bunga',
    kelopak: 'kelopak bunga',
    'bakal biji': 'bakal biji bunga',
    // Rantai makanan
    produsen: 'organisme produsen',
    konsumen1: 'konsumen tingkat I',
    konsumen2: 'konsumen tingkat II',
    konsumen3: 'konsumen tingkat III',
    pengurai: 'pengurai (dekomposer)',
    // Peta Indonesia
    sulawesi: 'Pulau Sulawesi',
    sumatra: 'Pulau Sumatra',
    kalimantan: 'Pulau Kalimantan',
    papua: 'Pulau Papua',
    maluku: 'Kepulauan Maluku',
    bali_nusra: 'Kepulauan Bali dan Nusa Tenggara',
    jawa: 'Pulau Jawa',
    // Tata surya
    bumi: 'Planet Bumi',
    merkurius: 'Planet Merkurius',
    venus: 'Planet Venus',
    mars: 'Planet Mars',
    yupiter: 'Planet Yupiter',
    saturnus: 'Planet Saturnus',
    uranus: 'Planet Uranus',
    neptunus: 'Planet Neptunus',
    // Perisai Pancasila
    '1': 'Simbol Bintang (Sila ke-1)',
    '2': 'Simbol Rantai (Sila ke-2)',
    '3': 'Simbol Pohon Beringin (Sila ke-3)',
    '4': 'Simbol Kepala Banteng (Sila ke-4)',
    '5': 'Simbol Padi dan Kapas (Sila ke-5)',
};

export const ENTITY_CLUES: Record<string, string> = {
    lambung: 'Organ pencernaan yang memproduksi asam klorida (HCl) dan enzim pepsin untuk mencerna protein',
    'usus halus': 'Saluran pencernaan tempat terjadinya penyerapan sari-sari makanan ke dalam pembuluh darah',
    'usus besar': 'Saluran pencernaan yang berfungsi menyerap air dan membusukkan sisa makanan',
    hati: 'Organ tubuh yang menghasilkan cairan empedu untuk membantu pencernaan lemak',
    mulut: 'Bagian awal saluran pencernaan tempat terjadinya pencernaan mekanik dan kimiawi oleh enzim ptialin',
    kerongkongan: 'Saluran pencernaan yang melakukan gerakan peristaltik untuk mendorong makanan ke lambung',
    anus: 'Bagian akhir dari saluran pencernaan yang berfungsi mengeluarkan sisa makanan (feses)',
    seri: 'Gigi pada manusia yang berbentuk pahat dan berfungsi untuk memotong makanan',
    taring: 'Gigi pada manusia yang berbentuk runcing dan berfungsi untuk merobek makanan',
    geraham: 'Gigi pada manusia yang memiliki permukaan lebar dan bergelombang untuk mengunyah makanan',
    trakea: 'Saluran pernapasan berbentuk pipa yang tersusun dari cincin tulang rawan dan memiliki silia penyaring debu',
    bronkus: 'Percabangan saluran pernapasan yang menghubungkan trakea dengan paru-paru kanan dan kiri',
    alveolus: 'Gelembung-gelembung halus di dalam paru-paru tempat terjadinya pertukaran oksigen dan karbon dioksida',
    diafragma: 'Otot utama pernapasan yang membatasi rongga dada dan rongga perut',
    evaporasi: 'Peristiwa penguapan air dari permukaan bumi ke atmosfer karena panas matahari',
    kondensasi: 'Peristiwa pengembunan uap air menjadi titik-titik air pembentuk awan di atmosfer',
    presipitasi: 'Peristiwa jatuhnya titik-titik air dari atmosfer ke bumi dalam bentuk hujan',
    sulawesi: 'Pulau di Indonesia yang berbentuk menyerupai huruf K dan memiliki fauna endemik anoa serta babirusa',
    papua: 'Pulau di Indonesia yang memiliki puncak bersalju Jayawijaya dan fauna endemik burung cendrawasih',
    sumatra: 'Pulau di Indonesia yang memiliki fauna endemik harimau sumatra dan bunga Rafflesia arnoldii',
    kalimantan: 'Pulau di Indonesia yang terkenal dengan julukan Pulau Seribu Sungai dan habitat orangutan',
    jawa: 'Pulau di Indonesia yang memiliki kepadatan penduduk tertinggi dan habitat badak bercula satu',
};

export function healUnselectedVisualQuestion(question: any): void {
    if (!question || typeof question.soal !== 'string') return;

    const rawPointer = String(question.visual_stimulus?.params?.pointer || '').toLowerCase().trim();
    let targetEntity = '';
    if (rawPointer && POINTER_ENTITY_NAMES[rawPointer]) {
        targetEntity = POINTER_ENTITY_NAMES[rawPointer];
    } else if (rawPointer) {
        targetEntity = rawPointer;
    } else if (question.gambar_keyword && typeof question.gambar_keyword === 'string') {
        targetEntity = question.gambar_keyword.trim();
    }

    if (!targetEntity && typeof question.soal === 'string') {
        const topicMatch = question.soal.match(/(?:gambar|diagram|foto|skema|ilustrasi)\s+(?:penampang|struktur|bagian|organ|sistem)?\s*([a-zA-Z\s]{3,30}?)\s+(?:berikut|di\s+bawah|di\s+samping)[!.,]/i);
        if (topicMatch && topicMatch[1]) {
            targetEntity = topicMatch[1].trim();
        }
    }

    let text = question.soal
        .replace(/^(?:Perhatikan|Amatilah|Lihatlah|Cermati|Berdasarkan)\s+(?:gambar|diagram|foto|bagan|skema|ilustrasi|grafik)[^!.,\n]*[!.,]?\s*/i, '')
        .replace(/^(?:Gambar|Diagram|Foto|Bagan|Skema|Ilustrasi|Grafik)\s+(?:berikut|di\s+bawah|di\s+samping)[^!.,\n]*[!.,]?\s*/i, '')
        .trim();

    const pointerRegex = /(?:bagian|organ|struktur|gigi|proses|tahap|komponen|lapisan|wilayah|pulau|planet|hewan|tumbuhan)?\s*(?:yang\s+ditunjuk(?:\s+oleh)?\s+(?:tanda\s+panah|huruf\s+[a-dx]|tanda\s+x)|bertanda\s+[a-dx]|bernomor\s+\d+)/gi;

    let inOptions = false;
    if (question.opsi && typeof question.opsi === 'object') {
        const candidates = [rawPointer, targetEntity].filter(Boolean).map(s => s.toLowerCase());
        for (const key of ['A', 'B', 'C', 'D']) {
            const opt = String(question.opsi[key] || '').toLowerCase().trim();
            for (const cand of candidates) {
                if (opt && (opt === cand || opt.includes(cand) || cand.includes(opt))) {
                    inOptions = true;
                    break;
                }
            }
            if (inOptions) break;
        }
    }

    if (inOptions && rawPointer && ENTITY_CLUES[rawPointer]) {
        text = text.replace(pointerRegex, ENTITY_CLUES[rawPointer]);
    } else if (targetEntity) {
        text = text.replace(pointerRegex, (match: string) => {
            const m = match.toLowerCase();
            if (m.startsWith('gigi') && !targetEntity.toLowerCase().startsWith('gigi')) {
                return `Gigi ${targetEntity}`;
            }
            if (m.startsWith('organ') && !targetEntity.toLowerCase().startsWith('organ')) {
                return `Organ ${targetEntity}`;
            }
            if (m.startsWith('proses') && !targetEntity.toLowerCase().startsWith('proses')) {
                return `Proses ${targetEntity}`;
            }
            if (m.startsWith('bagian') && !targetEntity.toLowerCase().startsWith('bagian')) {
                return `Bagian ${targetEntity}`;
            }
            return targetEntity;
        });
        text = text.replace(/\b(?:organ|bagian|tahap|proses|lapisan)\s+[a-dx]\b/gi, targetEntity);
    } else {
        text = text.replace(pointerRegex, 'bagian/organ tersebut');
        text = text.replace(/\b(?:organ|bagian|tahap|proses|lapisan)\s+[a-dx]\b/gi, 'bagian/organ tersebut');
    }

    text = text
        .replace(/\b(?:pada\s+gambar|pada\s+diagram|pada\s+grafik|pada\s+skema|di\s+bawah|di\s+samping)\b/gi, '')
        .replace(/\s*\([a-dxX]\)/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

    if (text.length > 5) {
        question.soal = text.charAt(0).toUpperCase() + text.slice(1);
    }
}

export function markQuestionImageUnavailable(question: any, reason = 'image_unavailable') {
    const current = question?.gambar && typeof question.gambar === 'object' ? question.gambar : {};
    const image: Record<string, any> = {};
    for (const field of ['alt', 'credit', 'title', 'description', 'caption']) {
        if (typeof current[field] === 'string') image[field] = current[field];
    }
    image.imageUnavailable = true;
    image.imageUnavailableReason = reason;
    question.gambar = image;
}

export function skipGeneratedQuestionImage(question: any, reason: string) {
    const explicitlyRequired = question.imageRequired === true || question.visual_required === true;
    if (reason === 'image_not_selected' || (reason === 'image_generation_disabled' && !explicitlyRequired)) {
        healUnselectedVisualQuestion(question);
        delete question.visual_stimulus;
        delete question.gambar_keyword;
        delete question.gambar_prompt_en;
        delete question.svg;
        delete question.imageUnavailable;
        delete question.imageUnavailableReason;
        delete question.gambar;
        question.imageRequired = false;
        question.visual_required = false;
        return;
    }

    const required = explicitlyRequired || questionNeedsDiagram(question.soal);
    delete question.visual_stimulus;
    delete question.gambar_keyword;
    delete question.gambar_prompt_en;
    delete question.svg;
    delete question.imageUnavailable;
    if (required) markQuestionImageUnavailable(question, reason);
    else delete question.gambar;
}

/**
 * The audit runs before durability. If storage or asset normalization then loses a
 * required image, the stored certificate must say so instead of claiming "verified".
 */
export function reconcileAuditWithImages(data: any) {
    const items = [...(data?.pg || []), ...(data?.isian?.data || []), ...(data?.uraian || [])];
    let passed = 0, repaired = 0, flagged = 0;
    for (const question of items) {
        if (!question?.audit) continue;
        const unavailable = question.imageUnavailable === true || question.gambar?.imageUnavailable === true;
        const required = question.imageRequired === true || question.visual_required === true
            || questionNeedsDiagram(question.soal);
        if (unavailable && required) {
            question.audit = {
                ...question.audit,
                status: 'flagged',
                quality_score: 0,
                key_verified: false,
                kaidah_puspendik: false,
                hots_valid: false,
                distraktor_homogen: false,
                notes: 'Gambar wajib tidak tersedia setelah penyimpanan; unggah ulang atau ganti butir.'
            };
        }
        if (question.audit.status === 'flagged') flagged++;
        else if (question.audit.status === 'repaired') repaired++;
        else if (question.audit.status === 'verified') passed++;
    }
    if (data?._audit) {
        const reviewed = items.filter(question => question?.audit).length;
        data._audit = {
            ...data._audit,
            total_reviewed: reviewed,
            passed_count: passed,
            repaired_count: repaired,
            flagged_count: flagged,
            overall_quality_score: reviewed
                ? Math.round(items.reduce((sum, question) => sum + (question?.audit?.quality_score || 0), 0) / reviewed)
                : 0
        };
    }
}
