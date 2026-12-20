/**
 * =========================================================================
 * LEGAL & COMPLIANCE MODULE: PRIVACY POLICY & TERMS OF SERVICE
 * Portal KKG Digital - Selaras dengan UU No. 27/2022 (UU PDP)
 * =========================================================================
 */

import { escapeHtml, sanitizeSafeUrl } from '../utils.js';
import { state } from '../state.js';
import { organizationIdentity, renderOrganizationContact } from '../organization.js';

const LEGAL_EFFECTIVE_DATE = 'April 2026';
const LEGAL_DOC_VERSION = '2.2 (Selaras UU PDP No. 27/2022)';

export async function renderPrivacyPolicy() {
  window.scrollTo(0, 0);
  const organization = organizationIdentity(state.settings);
  const safeWebsite = sanitizeSafeUrl(organization.website);
  return `
    <div class="min-h-screen bg-slate-50 py-12 md:py-16 px-4 sm:px-6 lg:px-8 text-slate-800">
      <div class="max-w-4xl mx-auto">
        <!-- Top Back Nav -->
        <div class="mb-8 flex items-center justify-between">
          <button
            onclick="navigate('home')"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-teal-700 hover:border-teal-400 font-bold text-xs transition-all shadow-2xs cursor-pointer"
          >
            <i class="fas fa-arrow-left"></i>
            <span>Kembali ke Beranda</span>
          </button>

          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
            <i class="fas fa-shield-halved text-emerald-600"></i>
            <span>Kepatuhan UU PDP No. 27/2022</span>
          </div>
        </div>

        <!-- Main Card -->
        <div class="bg-white rounded-3xl border border-slate-200/90 shadow-xl p-8 sm:p-12 md:p-16">
          <div class="border-b border-slate-100 pb-8 mb-8">
            <div class="w-14 h-14 rounded-2xl bg-teal-500/10 text-teal-700 flex items-center justify-center text-2xl mb-4">
              <i class="fas fa-user-shield"></i>
            </div>
            <h1 class="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-display mb-3">
              Kebijakan Privasi (Privacy Policy)
            </h1>
            <p class="text-sm text-slate-500">
              Terakhir diperbarui: <strong>${LEGAL_EFFECTIVE_DATE}</strong> &bull; Versi Dokumen: ${LEGAL_DOC_VERSION}
            </p>
          </div>

          <div class="space-y-8 text-sm sm:text-base leading-relaxed text-slate-600">
            <!-- 1. Pendahuluan -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">1.</span> Pendahuluan &amp; Komitmen Kami
              </h2>
              <p>
                Selamat datang di <strong>${escapeHtml(organization.appName)}</strong>, dikelola oleh <strong>${escapeHtml(organization.name)}</strong>${safeWebsite ? ` melalui portal <a href="${escapeHtml(safeWebsite)}" class="text-teal-600 underline font-semibold">${escapeHtml(safeWebsite)}</a>` : ''}. Kami berkomitmen untuk melindungi data pribadi pengguna layanan ini.
              </p>
              <p class="mt-2">
                Kebijakan Privasi ini disusun berdasarkan ketentuan <strong>Undang-Undang Republik Indonesia Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)</strong> serta praktik keamanan komputasi awan yang transparan dan akuntabel.
              </p>
            </section>

            <!-- 2. Data yang Dikumpulkan -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">2.</span> Informasi &amp; Data yang Kami Kumpulkan
              </h2>
              <p>Kami hanya mengumpulkan data yang diperlukan untuk penyelenggaraan layanan portal KKG dan perangkat ajar digital:</p>
              <ul class="list-disc pl-6 mt-3 space-y-2 text-slate-700">
                <li><strong>Data Identitas &amp; Kedinasan:</strong> Nama lengkap, gelar, NIP/NUPTK, NIK (opsional, khusus kebutuhan administrasi kedinasan, SPPD, dan penerbitan sertifikat), pangkat/golongan, alamat domisili (opsional), dan unit kerja (satuan pendidikan).</li>
                <li><strong>Data Kontak &amp; Akun:</strong> Alamat email aktif, nomor WhatsApp/telepon (untuk keperluan verifikasi dan notifikasi kedinasan), dan kata sandi yang disimpan sebagai hash PBKDF2 dengan salt.</li>
                <li><strong>Data Masukan Pembelajaran:</strong> Topik materi ajar, pilihan capaian pembelajaran (CP), tujuan pembelajaran (TP), dan parameter modul ajar yang dimasukkan ke dalam AI Generator.</li>
                <li><strong>Data Teknis Log:</strong> Alamat protokol internet (IP Address), jenis peramban (browser), dan cap waktu akses untuk keperluan keamanan, audit, dan pencegahan serangan siber.</li>
              </ul>
            </section>

            <!-- 3. Kebijakan Khusus AI & Pemrosesan Pihak Ketiga -->
            <section class="p-6 rounded-2xl bg-teal-50/70 border border-teal-200">
              <h2 class="text-lg font-bold text-teal-950 mb-2 flex items-center gap-2">
                <i class="fas fa-brain text-teal-600"></i>
                <span>3. Kebijakan AI &amp; Sub-Pemroses API Pihak Ketiga</span>
              </h2>
              <p class="text-slate-800 text-sm leading-relaxed mb-3">
                Kami memprioritaskan kerahasiaan materi ajar dan data instansi Anda dalam pemanfaatan Asisten AI:
              </p>
              <ul class="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 font-medium">
                <li>Masukan prompt silabus, modul ajar, dan asesmen dikirimkan hanya untuk menghasilkan dokumen yang Anda minta; hindari memasukkan data pribadi sensitif murid ke dalam prompt AI.</li>
                <li>Pemrosesan AI dilakukan melalui saluran API berenkripsi HTTPS ke penyedia layanan AI yang dikonfigurasi oleh pengurus KKG (seperti Google Gemini/Vertex AI, AWS Bedrock, Mistral, DeepSeek, ModelScope, dan/atau Vultr Inference).</li>
                <li>Hasil dokumen perangkat ajar yang dibuat sepenuhnya menjadi hak milik pengguna dan satuan pendidikan Anda.</li>
              </ul>
            </section>

            <!-- 4. Penggunaan Data Pribadi -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">4.</span> Tujuan Penggunaan Informasi
              </h2>
              <p>Informasi yang kami himpun digunakan secara eksklusif untuk:</p>
              <ol class="list-decimal pl-6 mt-2 space-y-1.5 text-slate-700">
                <li>Menyediakan layanan generator perangkat ajar berbasis AI (RPP, Kisi-kisi &amp; Asesmen HOTS, LKM, Slide Studio, Program Sekolah).</li>
                <li>Mengotentikasi hak akses pengguna ke ruang kerja pendidik dan data sekolah masing-masing.</li>
                <li>Menghasilkan dokumen resmi berformat Microsoft Word (.docx), Excel (.xlsx), dan sertifikat digital dengan kop surat yang akurat.</li>
                <li>Memfasilitasi absensi digital kegiatan KKG, forum diskusi, dan berbagi materi ajar antar sekolah anggota.</li>
                <li>Memastikan keandalan, pemantauan sistem, pencadangan berkala, serta keamanan infrastruktur cloud kami.</li>
              </ol>
            </section>

            <!-- 5. Keamanan, Infrastruktur Cloud & Transfer Lintas Batas -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">5.</span> Keamanan, Infrastruktur Cloud &amp; Sub-Pemroses Lintas Batas
              </h2>
              <p>
                <strong>${escapeHtml(organization.appName)}</strong> menerapkan standar proteksi siber berlapis dan memanfaatkan sub-pemroses infrastruktur cloud lintas batas (sesuai Pasal 56 UU PDP No. 27 Tahun 2022):
              </p>
              <div class="grid sm:grid-cols-2 gap-4 mt-4 text-xs sm:text-sm">
                <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <h4 class="font-bold text-slate-900 mb-1"><i class="fas fa-lock text-teal-600 mr-2"></i>Enkripsi SSL/TLS &amp; Cloudflare Edge</h4>
                  <p class="text-slate-600">Seluruh lalu lintas transmisi data dienkripsi HTTPS. Aplikasi, basis data, dan berkas berjalan pada Cloudflare Workers, Cloudflare D1, dan Cloudflare R2 dengan pencadangan terjadwal mingguan.</p>
                </div>
                <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <h4 class="font-bold text-slate-900 mb-1"><i class="fas fa-shield-virus text-indigo-600 mr-2"></i>Proteksi CSRF, RBAC &amp; Sub-Pemroses AI</h4>
                  <p class="text-slate-600">Dilengkapi kontrol akses berbasis peran (RBAC), perlindungan CSRF, pembatas laju request, dan komunikasi API terenkripsi dengan penyedia AI pihak ketiga yang dikonfigurasi pengelola.</p>
                </div>
              </div>
            </section>

            <!-- 6. Hak Pengguna Sesuai UU PDP -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">6.</span> Hak Pengguna (Subjek Data)
              </h2>
              <p>
                Sesuai dengan UU PDP Bab VI, Anda sebagai pemilik data pribadi memiliki hak untuk:
              </p>
              <ul class="list-disc pl-6 mt-2 space-y-1.5 text-slate-700">
                <li>Mengakses, meninjau, dan memperoleh salinan data profil yang tersimpan di portal kami.</li>
                <li>Memperbaiki atau memperbarui data akun dan informasi kedinasan yang tidak akurat.</li>
                <li>Mengajukan penghapusan akun (<em>Right to be Forgotten</em>) dan pembersihan riwayat dokumen terkait melalui Pengelola Data / Admin KKG pada kontak resmi di bawah ini.</li>
                <li>Menarik kembali persetujuan pemrosesan data pribadi sewaktu-waktu melalui Pengelola Data.</li>
              </ul>
            </section>

            <!-- 7. Kontak Petugas Pelindungan Data -->
            <section class="border-t border-slate-200 pt-8 mt-8">
              <h2 class="text-xl font-bold text-slate-900 mb-2">
                7. Kontak Pengelola Data
              </h2>
              <p class="text-sm text-slate-600 mb-4">
                Apabila Anda memiliki pertanyaan, keberatan, atau ingin menggunakan hak Anda terkait pelindungan data pribadi (termasuk permohonan penghapusan akun), silakan hubungi Pengelola Data resmi berikut:
              </p>
              <div class="p-5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h4 class="font-bold text-white text-base">${escapeHtml(organization.name)} &bull; Pengelola Data</h4>
                  <p class="text-slate-400 text-xs mt-0.5">${escapeHtml(organization.location || 'Lokasi belum diisi')}</p>
                </div>
                ${renderOrganizationContact(organization, 'px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-md transition-all inline-flex items-center gap-2')}
              </div>
            </section>
          </div>
        </div>

        <!-- Footer Bottom Links -->
        <div class="mt-8 text-center text-xs text-slate-500">
          <p>&copy; ${new Date().getFullYear()} ${escapeHtml(organization.appName)} · ${escapeHtml(organization.name)}</p>
          <div class="mt-2 flex items-center justify-center gap-4">
            <button onclick="navigate('terms')" class="text-teal-700 hover:underline font-semibold cursor-pointer">Syarat &amp; Ketentuan Layanan</button>
            <span>&bull;</span>
            <button onclick="navigate('home')" class="text-teal-700 hover:underline font-semibold cursor-pointer">Beranda Portal</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function renderTermsOfService() {
  window.scrollTo(0, 0);
  const organization = organizationIdentity(state.settings);
  return `
    <div class="min-h-screen bg-slate-50 py-12 md:py-16 px-4 sm:px-6 lg:px-8 text-slate-800">
      <div class="max-w-4xl mx-auto">
        <!-- Top Back Nav -->
        <div class="mb-8 flex items-center justify-between">
          <button
            onclick="navigate('home')"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-teal-700 hover:border-teal-400 font-bold text-xs transition-all shadow-2xs cursor-pointer"
          >
            <i class="fas fa-arrow-left"></i>
            <span>Kembali ke Beranda</span>
          </button>

          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-bold border border-teal-200">
            <i class="fas fa-scale-balanced text-teal-600"></i>
            <span>Ketentuan Layanan Portal</span>
          </div>
        </div>

        <!-- Main Card -->
        <div class="bg-white rounded-3xl border border-slate-200/90 shadow-xl p-8 sm:p-12 md:p-16">
          <div class="border-b border-slate-100 pb-8 mb-8">
            <div class="w-14 h-14 rounded-2xl bg-teal-500/10 text-teal-700 flex items-center justify-center text-2xl mb-4">
              <i class="fas fa-file-contract"></i>
            </div>
            <h1 class="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-display mb-3">
              Syarat &amp; Ketentuan Layanan (Terms of Service)
            </h1>
            <p class="text-sm text-slate-500">
              Terakhir diperbarui: <strong>${LEGAL_EFFECTIVE_DATE}</strong> &bull; Versi Dokumen: ${LEGAL_DOC_VERSION}
            </p>
          </div>

          <div class="space-y-8 text-sm sm:text-base leading-relaxed text-slate-600">
            <!-- 1. Penerimaan Ketentuan -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">1.</span> Penerimaan &amp; Ruang Lingkup
              </h2>
              <p>
                Dengan mengakses, mendaftar akun, atau menggunakan perangkat lunak berbasis web <strong>${escapeHtml(organization.appName)}</strong> ("Layanan" atau "Platform") yang dikelola oleh <strong>${escapeHtml(organization.name)}</strong>, Anda menyatakan bahwa Anda telah membaca, memahami, dan menyetujui untuk terikat oleh Syarat dan Ketentuan ini.
              </p>
              <p class="mt-2">
                Layanan ini ditujukan bagi para guru, kepala sekolah, pengawas, tenaga kependidikan, serta instansi pendidikan yang menyelenggarakan Kurikulum Merdeka atau kurikulum nasional resmi lainnya di Indonesia.
              </p>
            </section>

            <!-- 2. Akun & Keamanan Akses -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">2.</span> Pendaftaran Akun &amp; Kewajiban Pengguna
              </h2>
              <p>Dalam memanfaatkan layanan kami, Anda sepakat untuk:</p>
              <ul class="list-disc pl-6 mt-2 space-y-1.5 text-slate-700">
                <li>Memberikan informasi yang akurat, terkini, dan dapat dipertanggungjawabkan mengenai identitas dan satuan pendidikan Anda.</li>
                <li>Menjaga kerahasiaan kata sandi dan hak akses akun Anda dari pihak yang tidak berwenang.</li>
                <li>Bertanggung jawab penuh atas segala aktivitas yang terjadi di bawah akun Anda.</li>
              </ul>
            </section>

            <!-- 3. Hak Cipta & Kepemilikan Dokumen -->
            <section class="p-6 rounded-2xl bg-indigo-50/70 border border-indigo-200">
              <h2 class="text-lg font-bold text-indigo-950 mb-2 flex items-center gap-2">
                <i class="fas fa-copyright text-indigo-600"></i>
                <span>3. Hak Kekayaan Intelektual &amp; Kepemilikan Dokumen</span>
              </h2>
              <p class="text-slate-800 text-sm leading-relaxed mb-2">
                <strong>Kepemilikan Luaran Pengguna:</strong> Seluruh modul ajar, kisi-kisi asesmen, bahan presentasi, dan materi ajar yang dihasilkan melalui akun Anda merupakan hak milik Anda dan/atau satuan pendidikan Anda seutuhnya. Anda bebas mengunduh, mencetak, menggandakan, dan menggunakannya untuk kegiatan belajar mengajar resmi.
              </p>
              <p class="text-slate-800 text-sm leading-relaxed">
                <strong>Hak Milik Platform:</strong> Kode sumber perangkat lunak, antarmuka grafis, algoritma integrasi kurikulum, dan identitas layanan <em>${escapeHtml(organization.appName)}</em> adalah milik pengelola dan pengembang portal terkait.
              </p>
            </section>

            <!-- 4. Peran Asisten AI & Kebijakan Verifikasi -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">4.</span> Pemanfaatan Asisten AI &amp; Tanggung Jawab Pedagogik
              </h2>
              <p>
                Platform kami menggunakan model kecerdasan buatan yang dirancang khusus untuk memandu penyusunan administrasi sesuai panduan BSKAP Kemendikdasmen. Namun demikian:
              </p>
              <ul class="list-disc pl-6 mt-2 space-y-1.5 text-slate-700">
                <li>Asisten AI bertindak sebagai <strong>rekan kerja bantu (co-pilot)</strong> bagi pendidik dalam merancang pembelajaran.</li>
                <li>Pengguna tetap berkewajiban melakukan penelaahan, penyesuaian konteks lokal kelas, serta validasi profesional sebelum mengimplementasikan perangkat ajar kepada murid.</li>
              </ul>
            </section>

            <!-- 5. Kebijakan Penggunaan Wajar (Fair Usage) -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">5.</span> Kebijakan Penggunaan Wajar (Fair Usage Policy)
              </h2>
              <p>Demi menjaga stabilitas dan ketersediaan layanan bagi seluruh guru, pengguna dilarang:</p>
              <ul class="list-disc pl-6 mt-2 space-y-1.5 text-slate-700">
                <li>Melakukan reverse-engineering, crawling otomatis, atau serangan DDoS terhadap API portal.</li>
                <li>Memasukkan materi yang mengandung unsur kebencian, pornografi, SARA, atau konten yang melanggar hukum RI.</li>
                <li>Menyalahgunakan kuota inferensi AI untuk keperluan non-pendidikan atau komersialisasi pihak ketiga tanpa izin.</li>
              </ul>
            </section>

            <!-- 6. Ketersediaan Layanan & Pencadangan -->
            <section>
              <h2 class="text-xl font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span class="text-teal-600">6.</span> Ketersediaan Layanan &amp; Pencadangan Berkala
              </h2>
              <p>
                <strong>${escapeHtml(organization.appName)}</strong> berjalan di atas infrastruktur komputasi edge Cloudflare dengan pencadangan basis data terjadwal secara mingguan. Layanan disediakan dengan upaya ketersediaan terbaik (<em>best-effort availability</em>), dan pemeliharaan terjadwal akan diinformasikan melalui papan pengumuman portal.
              </p>
            </section>

            <!-- 7. Penutup & Hukum yang Berlaku -->
            <section class="border-t border-slate-200 pt-8 mt-8">
              <h2 class="text-xl font-bold text-slate-900 mb-2">
                7. Hukum yang Berlaku &amp; Kontak Bantuan
              </h2>
              <p class="text-sm text-slate-600 mb-4">
                Syarat dan Ketentuan ini diatur dan ditafsirkan sesuai dengan hukum Republik Indonesia. Apabila timbul perselisihan, para pihak sepakat untuk menyelesaikan melalui musyawarah mufakat terlebih dahulu.
              </p>
              <div class="p-5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h4 class="font-bold text-white text-base">Pertanyaan Hukum &amp; Pengelolaan Portal</h4>
                  <p class="text-slate-400 text-xs mt-0.5">${escapeHtml(organization.name)} &bull; ${escapeHtml(organization.location || 'Lokasi belum diisi')}</p>
                </div>
                ${renderOrganizationContact(organization, 'px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-md transition-all inline-flex items-center gap-2')}
              </div>
            </section>
          </div>
        </div>

        <!-- Footer Bottom Links -->
        <div class="mt-8 text-center text-xs text-slate-500">
          <p>&copy; ${new Date().getFullYear()} ${escapeHtml(organization.appName)} · ${escapeHtml(organization.name)}</p>
          <div class="mt-2 flex items-center justify-center gap-4">
            <button onclick="navigate('privacy-policy')" class="text-teal-700 hover:underline font-semibold cursor-pointer">Kebijakan Privasi</button>
            <span>&bull;</span>
            <button onclick="navigate('home')" class="text-teal-700 hover:underline font-semibold cursor-pointer">Beranda Portal</button>
          </div>
        </div>
      </div>
    </div>
  `;
}
