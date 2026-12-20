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
    // Pencernaan & Detail Organ
    lambung: 'organ pencernaan yang memproduksi asam klorida (HCl) dan enzim pepsin untuk mencerna protein',
    rugae: 'lipatan pada dinding bagian dalam lambung yang membantu meremas makanan dan memperluas permukaan pencernaan',
    kardia: 'bagian paling atas lambung yang menjadi pintu masuk makanan dari kerongkongan',
    fundus: 'bagian lengkungan atas lambung tempat menyimpan makanan sementara sebelum dicerna lanjut',
    pilorus: 'bagian bawah lambung yang mengatur keluarnya bubur makanan (kimus) menuju usus dua belas jari',
    mulut: 'bagian awal saluran pencernaan tempat terjadinya pencernaan mekanik dan kimiawi oleh enzim ptialin',
    kerongkongan: 'saluran pencernaan yang melakukan gerakan peristaltik untuk mendorong makanan ke lambung',
    'usus halus': 'saluran pencernaan tempat terjadinya penyerapan sari-sari makanan ke dalam pembuluh darah',
    'usus besar': 'saluran pencernaan yang berfungsi menyerap air dan membusukkan sisa makanan',
    hati: 'organ tubuh yang menghasilkan cairan empedu untuk membantu pencernaan lemak',
    pankreas: 'kelenjar pencernaan yang menghasilkan enzim amilase, tripsin, dan lipase menuju usus halus',
    empedu: 'kantong kecil di bawah hati yang menampung cairan pengemulsi lemak',
    anus: 'bagian akhir dari saluran pencernaan yang berfungsi mengeluarkan sisa makanan (feses)',
    // Vili usus
    vili: 'tonjolan halus mirip jari pada dinding usus halus yang memperluas bidang penyerapan sari makanan',
    kapiler: 'pembuluh darah sangat halus tempat penyerapan glukosa dan asam amino di usus halus',
    lakteal: 'pembuluh getah bening di dalam jonjot usus halus yang menyerap asam lemak dan gliserol',
    epitel: 'lapisan sel terluar pada jonjot usus halus yang dilewati sari makanan saat diserap',
    // Gigi
    seri: 'gigi pada manusia yang berbentuk pahat dan berfungsi untuk memotong makanan',
    taring: 'gigi pada manusia yang berbentuk runcing dan berfungsi untuk merobek makanan',
    geraham: 'gigi pada manusia yang memiliki permukaan lebar dan bergelombang untuk mengunyah makanan',
    'geraham depan': 'gigi di belakang gigi taring yang berfungsi menghaluskan dan mengunyah makanan',
    'geraham belakang': 'gigi paling belakang berpermukaan lebar yang berfungsi menggiling makanan hingga lumat',
    // Pernapasan
    trakea: 'saluran pernapasan berbentuk pipa yang tersusun dari cincin tulang rawan dan memiliki silia penyaring debu',
    hidung: 'organ terluar pernapasan yang dilengkapi rambut halus dan selaput lendir penyaring udara',
    bronkus: 'percabangan saluran pernapasan yang menghubungkan trakea dengan paru-paru kanan dan kiri',
    bronkiolus: 'cabang-cabang halus dari bronkus yang mengalirkan udara langsung menuju alveolus',
    alveolus: 'gelembung-gelembung halus di dalam paru-paru tempat terjadinya pertukaran oksigen dan karbon dioksida',
    diafragma: 'otot utama pernapasan yang membatasi rongga dada dan rongga perut',
    'paru-paru': 'sepasang organ utama pernapasan di rongga dada tempat berlangsungnya pertukaran gas',
    laring: 'pangkal tenggorokan yang memiliki pita suara sebagai penghasil bunyi saat berbicara',
    faring: 'persimpangan antara saluran pernapasan dan saluran pencernaan di belakang rongga mulut',
    // Siklus air
    evaporasi: 'peristiwa penguapan air dari permukaan bumi ke atmosfer karena panas matahari',
    transpirasi: 'peristiwa penguapan air yang berasal dari permukaan daun tumbuhan ke atmosfer',
    kondensasi: 'peristiwa pengembunan uap air menjadi titik-titik air pembentuk awan di atmosfer',
    presipitasi: 'peristiwa jatuhnya titik-titik air dari atmosfer ke bumi dalam bentuk hujan',
    infiltrasi: 'peristiwa meresapnya air hujan ke dalam pori-pori tanah menjadi cadangan air tanah',
    // Metamorfosis
    telur: 'tahap awal daur hidup hewan yang menetas menjadi larva atau individu muda',
    ulat: 'tahap larva pada metamorfosis kupu-kupu yang aktif makan dedaunan',
    kepompong: 'tahap pupa atau masa istirahat terbungkus kokon sebelum berubah menjadi kupu-kupu',
    'kupu-kupu': 'tahap dewasa (imago) yang memiliki sayap dan membantu penyerbukan bunga',
    // Bagian bunga
    putik: 'alat kelamin betina pada bunga yang menjadi tempat jatuhnya serbuk sari saat penyerbukan',
    'benang sari': 'alat kelamin jantan pada bunga yang menghasilkan serbuk sari',
    mahkota: 'bagian bunga berwarna mencolok dan harum yang berfungsi menarik serangga penyerbuk',
    kelopak: 'bagian terluar bunga berwarna hijau yang melindungi bunga saat masih kuncup',
    'bakal biji': 'bagian di dasar putik yang setelah dibuahi akan berkembang menjadi biji tumbuhan baru',
    // Rantai makanan
    produsen: 'organisme berklorofil yang mampu membuat makanan sendiri melalui fotosintesis',
    konsumen1: 'hewan pemakan tumbuhan (herbivora) yang memakan langsung produsen',
    konsumen2: 'hewan karnivora atau omnivora yang memangsa konsumen tingkat pertama',
    konsumen3: 'predator puncak dalam suatu rantai makanan yang memangsa konsumen tingkat kedua',
    pengurai: 'mikroorganisme atau jamur yang menguraikan sisa makhluk hidup mati menjadi unsur hara tanah',
    // Peta Indonesia
    sulawesi: 'pulau di Indonesia yang berbentuk menyerupai huruf K dan memiliki fauna endemik anoa serta babirusa',
    papua: 'pulau di Indonesia yang memiliki puncak bersalju Jayawijaya dan fauna endemik burung cendrawasih',
    sumatra: 'pulau besar di bagian barat Indonesia yang dikenal dengan harimau loreng endemik dan bunga Rafflesia arnoldii',
    kalimantan: 'pulau di Indonesia yang terkenal dengan julukan Pulau Seribu Sungai dan habitat orangutan',
    jawa: 'pulau di Indonesia yang memiliki kepadatan penduduk tertinggi dan habitat badak bercula satu',
    maluku: 'gugusan kepulauan di Indonesia bagian timur yang dikenal sebagai penghasil rempah cengkih dan pala',
    bali_nusra: 'gugusan kepulauan di sebelah timur Pulau Jawa yang menjadi habitat asli satwa komodo',
    // Tata surya
    merkurius: 'planet terdekat dengan Matahari sekaligus planet terkecil dalam sistem Tata Surya',
    venus: 'planet kedua dari Matahari yang paling panas dan sering dijuluki Bintang Kejora',
    bumi: 'planet ketiga dari Matahari yang memiliki atmosfer kaya oksigen dan air cair penopang kehidupan',
    mars: 'planet keempat dari Matahari yang berwarna kemerahan karena kandungan oksida besi di permukaannya',
    yupiter: 'planet kelima dari Matahari sekaligus planet gas raksasa terbesar dalam Tata Surya',
    saturnus: 'planet keenam dari Matahari yang paling terkenal dengan sistem cincin es dan batuan yang mencolok',
    uranus: 'planet ketujuh dari Matahari berupa raksasa es biru kehijauan dengan sumbu rotasi sangat miring',
    neptunus: 'planet kedelapan dan terjauh dari Matahari yang memiliki angin berkecepatan sangat tinggi',
    // Perisai Garuda Pancasila
    '1': 'lambang di bagian tengah perisai Garuda Pancasila yang bermakna cahaya ketuhanan',
    '2': 'lambang di sudut kanan bawah perisai Garuda Pancasila yang bermakna persaudaraan kemanusiaan',
    '3': 'lambang di sudut kanan atas perisai Garuda Pancasila yang bermakna tempat berteduh persatuan bangsa',
    '4': 'lambang di sudut kiri atas perisai Garuda Pancasila yang bermakna musyawarah mufakat',
    '5': 'lambang di sudut kiri bawah perisai Garuda Pancasila yang bermakna pangan dan sandang untuk keadilan sosial',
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

    if (inOptions) {
        // JANGAN PERNAH menuliskan targetEntity ke pokok soal jika entitas tersebut ada di opsi jawaban (cegah spoiler!)
        const clue =
            (rawPointer && ENTITY_CLUES[rawPointer]) ||
            (targetEntity && ENTITY_CLUES[targetEntity.toLowerCase()]) ||
            '';
        const safeReplacement = clue || 'komponen atau bagian utama tersebut';
        text = text.replace(pointerRegex, safeReplacement);
        text = text.replace(/\b(?:organ|bagian|tahap|proses|lapisan)\s+[a-dx]\b/gi, safeReplacement);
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
