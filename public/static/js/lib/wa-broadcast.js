/**
 * Formatter & clipboard helper for official KKG WhatsApp group broadcasts.
 */

function formatIdDate(raw) {
  if (!raw) return '-';
  try {
    const d = new Date(String(raw).includes('T') ? raw : `${raw}T00:00:00`);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return String(raw);
  }
}

export function formatPengumumanWhatsApp(item = {}, { namaKkg = 'KKG', origin = '' } = {}) {
  const kkgTitle = String(namaKkg || 'KKG').trim().toUpperCase();
  const judul = String(item.judul || 'Pengumuman KKG').trim();
  const isi = String(item.isi || '').trim();
  const kategori = String(item.kategori || 'umum').trim().toUpperCase();
  const urgentPrefix = item.is_pinned ? '🚨 *[PENTING]* ' : '';
  const linkLine = origin ? `\n🔗 Portal Resmi: ${origin.replace(/\/$/, '')}/pengumuman` : '';

  return [
    `*📢 PENGUMUMAN ${kkgTitle}*`,
    `${urgentPrefix}*${judul}*`,
    '',
    isi,
    '',
    `🏷️ Kategori: ${kategori}${linkLine}`
  ].join('\n').trim();
}

export function formatAgendaWhatsApp(item = {}, { namaKkg = 'KKG', origin = '', pagePath = '/kalender' } = {}) {
  const kkgTitle = String(namaKkg || 'KKG').trim().toUpperCase();
  const title = String(item.title || item.nama_kegiatan || 'Kegiatan KKG').trim();
  const startDate = item.start_date || item.tanggal || '';
  const endDate = item.end_date && item.end_date !== startDate ? ` s.d. ${formatIdDate(item.end_date)}` : '';
  const tanggalStr = `${formatIdDate(startDate)}${endDate}`;

  const startTime = item.start_time || item.waktu_mulai || '';
  const endTime = item.end_time || item.waktu_selesai || '';
  const waktuStr = startTime ? `${startTime}${endTime ? ` - ${endTime}` : ' s.d. selesai'} WIB` : 'Menyesuaikan jadwal';
  const lokasiStr = String(item.location || item.tempat || 'Sekretariat KKG').trim();
  const narasumber = String(item.narasumber || '').trim();
  const alokasiJp = item.alokasi_jp ? `${item.alokasi_jp} Jam Pelajaran (JP)` : '';
  const deskripsi = String(item.description || item.deskripsi || '').trim();
  const linkLine = origin ? `\n🔗 Info & Presensi: ${origin.replace(/\/$/, '')}${pagePath}` : '';

  const lines = [
    `*📅 AGENDA KEGIATAN ${kkgTitle}*`,
    '',
    `📌 *Kegiatan:* ${title}`,
    `🗓️ *Hari/Tanggal:* ${tanggalStr}`,
    `⏰ *Waktu:* ${waktuStr}`,
    `📍 *Tempat:* ${lokasiStr}`,
  ];
  if (narasumber) lines.push(`🎙️ *Narasumber:* ${narasumber}`);
  if (alokasiJp) lines.push(`⏱️ *Beban Belajar:* ${alokasiJp}`);
  if (deskripsi) {
    lines.push('', `📝 *Keterangan:*`, deskripsi);
  }
  lines.push('', `Mohon kehadiran Bapak/Ibu Guru tepat waktu. Terima kasih 🙏${linkLine}`);
  return lines.join('\n').trim();
}

export async function copyBroadcastToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {}
    ta.remove();
    return ok;
  }
  return false;
}
