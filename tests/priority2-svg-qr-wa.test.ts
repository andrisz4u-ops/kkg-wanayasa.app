import { describe, it, expect } from 'vitest';
import QRCode from 'qrcode';
import { presentationPrompt, hydrateSlideCatalogSvgs } from '../src/routes/presentation';
import { buildRppPrompt, enrichRppLkpdVisuals, calculateTimeDistribution } from '../src/routes/rpp';
import { generateRppBuffer } from '../src/lib/docx-generator';
import { normalizeSlide } from '../public/static/js/slides/lesson-model.js';
import { buildScene, sceneSvg } from '../public/static/js/slides/scene.js';
import { encodeQrMatrix, generateQrSvg, generateQrSvgDataUri } from '../public/static/js/lib/qrcode-svg.js';
import { buildSertifikatPaperHTML } from '../public/static/js/pages/sertifikat.js';
import { formatPengumumanWhatsApp, formatAgendaWhatsApp } from '../public/static/js/lib/wa-broadcast.js';

describe('Priority 2 (Points 3 & 4): 200 SD SVGs in Slide & LKPD, Offline ISO QR Code, and WhatsApp Broadcast', () => {
  describe('Point 3A — 200 SD SVGs in Slide Presentasi', () => {
    it('injects Top-K SD visual catalog suggestions into presentationPrompt', () => {
      const prompt = presentationPrompt({
        topik: 'Membandingkan pecahan 3/4 dan 5/8',
        mataPelajaran: 'Matematika',
        jenjangKelas: 'Kelas 4',
        slideCount: 8,
        template: 'matematika-visual',
        usePhotos: true
      });
      expect(prompt).toContain('REKOMENDASI TOP-8 TEMPLATE SVG SD PALING RELEVAN');
      expect(prompt).toContain('svgStimulus');
      expect(prompt).toMatch(/pecahan/);
    });

    it('hydrates svgStimulus onto slide.image and renders with aspect-preserving contain fit', () => {
      const deck = {
        title: 'Belajar Pecahan',
        slides: [
          normalizeSlide({
            layout: 'imageText',
            title: 'Perbandingan Dua Pecahan',
            content: ['Bandingkan bagian yang diarsir antara 3/4 dan 5/8.'],
            svgStimulus: {
              type: 'perbandingan_pecahan',
              params: { num1: 3, den1: 4, num2: 5, den2: 8 }
            }
          })
        ]
      };
      const count = hydrateSlideCatalogSvgs(deck, { mataPelajaran: 'Matematika', jenjangKelas: 'Kelas 4' });
      expect(count).toBe(1);
      const slide: any = deck.slides[0];
      expect(slide.image?.url).toMatch(/^data:image\/svg\+xml;utf8,/);
      expect(slide.image?.svgSpec?.type).toBe('perbandingan_pecahan');

      const scene = buildScene(slide, 'matematika-visual', { aspectRatio: '16:9', index: 0, total: 1 });
      const imgNode = scene.nodes.find((n): n is Extract<typeof n, { kind: 'image' }> => n.kind === 'image');
      expect(imgNode).toBeDefined();
      expect(imgNode?.fit).toBe('contain');
      const svgMarkup = sceneSvg(scene, slide.title);
      expect(svgMarkup).toContain('preserveAspectRatio="xMidYMid meet"');
    });
  });

  describe('Point 3B — 200 SD SVGs in RPP Lampiran LKPD & DOCX', () => {
    it('includes visual_stimulus & Top-K SD catalog in RPP prompt when lampirkanLKPD is Ya', () => {
      const { totalMinutes, timeDist } = calculateTimeDistribution('2 x 35 Menit');
      const promptWithLkpd = buildRppPrompt({
        namaSekolah: 'SDN 1 Purwakarta',
        namaGuru: 'Ibu Sari',
        mataPelajaran: 'IPAS',
        topik: 'Siklus Air dan Perubahan Wujud',
        jenjangKelas: 'Kelas 4',
        semester: '1',
        strategi: 'Problem Based Learning',
        alokasiWaktu: '2 x 35 Menit',
        jumlahPertemuan: 1,
        lampirkanLKPD: 'Ya'
      }, null, timeDist, totalMinutes);

      expect(promptWithLkpd).toContain('visual_stimulus');
      expect(promptWithLkpd).toContain('REKOMENDASI TOP-8 TEMPLATE SVG SD PALING RELEVAN');
      expect(promptWithLkpd).toContain('siklus_air');
    });

    it('enriches RPP LKPD with explicit or auto-detected SD SVG and exports valid DOCX buffer', async () => {
      const rppData: any = {
        identifikasi: { kesiapan: 'Siap', karakteristik: 'Visual', kebutuhan: 'Alat peraga' },
        desain: { capaian: 'CP Matematika', diferensiasi: { visual: 'Diagram', auditori: 'Diskusi', kinestetik: 'Lipat kertas' } },
        pertemuan: [
          {
            nomor: 1,
            tujuan_pertemuan: ['Murid mampu membandingkan pecahan'],
            kegiatan: {
              pendahuluan: { isi: '- Salam dan doa', waktu: '5 Menit' },
              mindful: { isi: '- Fokus napas', waktu: '15 Menit' },
              meaningful: { isi: '- Mengamati kue pecahan', waktu: '30 Menit' },
              joyful: { isi: '- Kuis kelompok', waktu: '15 Menit' },
              penutup: { isi: '- Refleksi', waktu: '5 Menit' }
            },
            lkpd: {
              identitas_petunjuk: '- Kerjakan berkelompok',
              tujuan_siswa: '- Memahami pecahan senilai',
              masalah: 'Ibu memotong kue menjadi 4 bagian sama besar dan 3 bagian dimakan. Kakak memotong kue lain menjadi 8 bagian dan 5 bagian dimakan. Bandingkan pecahan 3/4 dan 5/8!',
              aktivitas: '- Amati diagram perbandingan pecahan di atas',
              hasil_kerja: '- Tuliskan kesimpulanmu',
              penilaian: '1. Manakah yang lebih besar antara 3/4 dan 5/8?'
            }
          }
        ],
        asesmen: { formatif: 'Observasi', sumatif: 'Tes tertulis' }
      };

      const enriched = enrichRppLkpdVisuals(rppData, 'Matematika', 'Pecahan');
      expect(enriched).toBe(1);
      expect(rppData.pertemuan[0].lkpd.gambar).toBeDefined();
      expect(rppData.pertemuan[0].lkpd.gambar.dataUri).toMatch(/^data:image\/svg\+xml;utf8,/);

      // Tiny valid 1x1 PNG base64 to verify ImageRun embedding in DOCX without browser canvas
      rppData.pertemuan[0].lkpd.gambar.pngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const docxBytes = await generateRppBuffer(
        {
          namaSekolah: 'SDN 1 Wanayasa',
          namaGuru: 'Budi Santoso, S.Pd.',
          mataPelajaran: 'Matematika',
          topik: 'Pecahan',
          jenjangKelas: 'Kelas 4',
          semester: '1',
          alokasiWaktu: '2 x 35 Menit'
        },
        rppData,
        { nama_organisasi: 'KKG Gugus 1 Wanayasa' }
      );
      expect(docxBytes.byteLength).toBeGreaterThan(2000);
      // PK zip header check
      expect(docxBytes[0]).toBe(0x50);
      expect(docxBytes[1]).toBe(0x4b);
    });
  });

  describe('Point 4A — Self-Contained ISO/IEC 18004 QR Code SVG on Sertifikat KKG', () => {
    it('matches reference QRCode matrix bit-for-bit and eliminates external qrserver.com', () => {
      const verifyUrl = 'https://kkg-wanayasa.pages.dev/verifikasi?token=9f8e7d6c5b4a39281726354455667788';
      const ours = encodeQrMatrix(verifyUrl);
      const fmtBits = (ours.modules[8][2] << 2) | (ours.modules[8][3] << 1) | ours.modules[8][4];
      const selectedMask = (fmtBits ^ 0b101) as QRCode.QRCodeMaskPattern;
      const ref = QRCode.create([{ data: new TextEncoder().encode(verifyUrl), mode: 'byte' }], {
        errorCorrectionLevel: 'L',
        maskPattern: selectedMask
      });

      expect(ours.size).toBe(ref.modules.size);
      for (let r = 0; r < ours.size; r++) {
        for (let c = 0; c < ours.size; c++) {
          expect(ours.modules[r][c]).toBe(ref.modules.get(r, c));
        }
      }

      const svg = generateQrSvg(verifyUrl);
      expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(generateQrSvgDataUri(verifyUrl)).toMatch(/^data:image\/svg\+xml;utf8,/);

      const html = buildSertifikatPaperHTML({
        nomor_sertifikat: '421.2/012/KKG-WNY/2026',
        nama_guru: 'Siti Aminah, S.Pd.',
        nip_guru: '198801012019032005',
        sekolah_guru: 'SDN 2 Nangerang',
        nama_kegiatan: 'Workshop Pembelajaran Mendalam SD',
        tanggal: '2026-11-20',
        tempat: 'Aula SDN 2 Nangerang',
        alokasi_jp: 8,
        verify_url: verifyUrl,
        token_hash: '9f8e7d6c5b4a39281726354455667788',
        materi_list: [{ materi: 'Asesmen Diagnostik', jp: 8 }]
      });

      expect(html).not.toContain('api.qrserver.com');
      expect(html).toContain('data:image/svg+xml;utf8,');
      expect(html).toContain(verifyUrl);
    });
  });

  describe('Point 4B — WhatsApp Broadcast Copy Formatter for Pengumuman & Agenda', () => {
    it('formats official KKG announcements and agenda invitations cleanly for WhatsApp', () => {
      const waPengumuman = formatPengumumanWhatsApp(
        {
          id: 7,
          judul: 'Rapat Koordinasi Penyusunan Soal SAS',
          isi: 'Dimohon seluruh perwakilan guru kelas 1-6 membawa laptop.',
          kategori: 'penting',
          is_pinned: 1
        },
        { namaKkg: 'KKG Gugus 2 Bojong', origin: 'https://kkg-bojong.pages.dev' }
      );
      expect(waPengumuman).toContain('*📢 PENGUMUMAN KKG GUGUS 2 BOJONG*');
      expect(waPengumuman).toContain('🚨 *[PENTING]* *Rapat Koordinasi Penyusunan Soal SAS*');
      expect(waPengumuman).toContain('https://kkg-bojong.pages.dev/pengumuman');

      const waAgenda = formatAgendaWhatsApp(
        {
          id: 12,
          nama_kegiatan: 'In House Training (IHT) Kurikulum Merdeka',
          tanggal: '2026-12-10',
          waktu_mulai: '08:30',
          waktu_selesai: '12:00',
          tempat: 'SDN 1 Bojong',
          narasumber: 'Drs. H. Ahmad Fauzi, M.Pd.',
          alokasi_jp: 4,
          deskripsi: 'Membawa CP & buku teks kelas masing-masing.'
        },
        { namaKkg: 'KKG Gugus 2 Bojong', origin: 'https://kkg-bojong.pages.dev', pagePath: '/absensi' }
      );
      expect(waAgenda).toContain('*📅 AGENDA KEGIATAN KKG GUGUS 2 BOJONG*');
      expect(waAgenda).toContain('📌 *Kegiatan:* In House Training (IHT) Kurikulum Merdeka');
      expect(waAgenda).toContain('08:30 - 12:00 WIB');
      expect(waAgenda).toContain('4 Jam Pelajaran (JP)');
      expect(waAgenda).toContain('https://kkg-bojong.pages.dev/absensi');
    });
  });
});
