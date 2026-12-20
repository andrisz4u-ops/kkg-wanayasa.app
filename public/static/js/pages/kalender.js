import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHtml, showToast, confirm } from '../utils.js';
import { openUiDialog, closeUiDialog } from '../ui-dialog.js';
import { renderLoadFailure, renderLoadingLines } from '../ui-load-state.js';
import { formatAgendaWhatsApp, copyBroadcastToClipboard } from '../lib/wa-broadcast.js';

let currentDate = new Date();
let currentView = 'month';
let events = [];
let loadFailed = false;
let currentModalEvent = null;

function safeCalendarColor(color) {
    const raw = String(color || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#3B82F6';
}

/** Local (WIB/browser) YYYY-MM-DD without UTC toISOString() off-by-one shift. */
function formatLocalDateYmd(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseLocalDateYmd(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return new Date(NaN);
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function eventCoversDate(ev, dateStr) {
    if (!ev || !ev.start_date) return false;
    const start = String(ev.start_date).slice(0, 10);
    const end = String(ev.end_date || ev.start_date).slice(0, 10);
    return start <= dateStr && dateStr <= (end >= start ? end : start);
}

function getCalendarRole() {
    return String(state.user?.role_extended || state.user?.role_label || state.user?.role || '').toLowerCase();
}

function canManageCalendar() {
    if (!state.user) return false;
    const role = getCalendarRole();
    const baseRole = String(state.user?.role || '').toLowerCase();
    return ['super_admin', 'admin', 'operator', 'ketua_kkg'].includes(role)
        || ['super_admin', 'admin', 'operator', 'ketua_kkg'].includes(baseRole);
}

function canEditOrDeleteEvent(ev) {
    if (!state.user || !ev) return false;
    if (canManageCalendar()) return true;
    return ev.created_by != null && Number(ev.created_by) === Number(state.user.id);
}

function setEventModalEditable(editable, showDeleteBtn) {
    const fieldIds = [
        'event-title', 'event-start-date', 'event-end-date',
        'event-start-time', 'event-end-time', 'event-type',
        'event-location', 'event-description',
    ];
    fieldIds.forEach(fid => {
        const el = document.getElementById(fid);
        if (el) el.disabled = !editable;
    });
    document.querySelectorAll('#color-picker button').forEach(btn => {
        btn.disabled = !editable;
        btn.classList.toggle('opacity-50', !editable);
        btn.classList.toggle('cursor-not-allowed', !editable);
    });
    document.getElementById('btn-save-event')?.classList.toggle('hidden', !editable);
    document.getElementById('btn-delete-event')?.classList.toggle('hidden', !showDeleteBtn);
    const cancelBtn = document.getElementById('btn-cancel-event');
    if (cancelBtn) cancelBtn.textContent = editable ? 'Batal' : 'Tutup';
}

export async function renderKalender() {
    const canManage = canManageCalendar();
    return `
  <div class="fade-in max-w-6xl mx-auto py-8 px-4">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100"><i class="fas fa-calendar-alt text-blue-500 mr-2"></i>Kalender Kegiatan</h1>
        <p class="text-gray-500 dark:text-gray-400 text-sm mt-1">Jadwal kegiatan dan event KKG</p>
      </div>
      <div class="flex flex-wrap gap-2">
        ${canManage ? `
          <button type="button" onclick="syncKegiatanToCalendar()" class="px-3 py-2 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-lg text-sm font-medium hover:bg-purple-200 dark:hover:bg-purple-900/50 cursor-pointer">
            <i class="fas fa-sync-alt mr-1"></i>Sync Kegiatan
          </button>
          <button type="button" onclick="showAddEvent()" class="px-4 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 cursor-pointer">
            <i class="fas fa-plus mr-1"></i>Tambah Event
          </button>
        ` : ''}
      </div>
    </div>

    <!-- Calendar Header -->
    <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border dark:border-gray-700 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 p-4 border-b dark:border-gray-700">
        <div class="flex items-center gap-2">
          <button type="button" aria-label="Periode sebelumnya" onclick="navigateMonth(-1)" class="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer">
            <i class="fas fa-chevron-left text-gray-600 dark:text-gray-300"></i>
          </button>
          <h2 id="calendar-title" class="text-lg sm:text-xl font-bold text-gray-800 dark:text-gray-100 min-w-[180px] sm:min-w-[220px] text-center"></h2>
          <button type="button" aria-label="Periode berikutnya" onclick="navigateMonth(1)" class="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer">
            <i class="fas fa-chevron-right text-gray-600 dark:text-gray-300"></i>
          </button>
          <button type="button" onclick="goToToday()" class="ml-1 sm:ml-2 px-3 py-1 text-sm bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg hover:bg-blue-200 dark:hover:bg-blue-900/50 cursor-pointer">
            Hari Ini
          </button>
        </div>
        <div class="flex gap-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
          <button type="button" onclick="switchView('month')" id="view-month" class="px-3 py-1 text-sm rounded-md bg-white dark:bg-gray-600 text-gray-800 dark:text-gray-100 shadow-sm font-medium cursor-pointer">
            Bulan
          </button>
          <button type="button" onclick="switchView('week')" id="view-week" class="px-3 py-1 text-sm rounded-md text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-600/50 cursor-pointer">
            Minggu
          </button>
          <button type="button" onclick="switchView('list')" id="view-list" class="px-3 py-1 text-sm rounded-md text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-600/50 cursor-pointer">
            Daftar
          </button>
        </div>
      </div>

      <!-- Calendar Body -->
      <div id="calendar-body" class="p-4 overflow-x-auto"></div>
    </div>

    <!-- Add / Detail Event Modal -->
    <div id="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title" class="hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div class="flex justify-between items-center mb-4">
          <h3 class="font-bold text-xl text-gray-800 dark:text-gray-100" id="event-modal-title"><i class="fas fa-calendar-plus text-blue-500 mr-2"></i>Tambah Event</h3>
          <button type="button" aria-label="Tutup dialog kegiatan" onclick="closeEventModal()" class="text-gray-400 hover:text-gray-600 cursor-pointer"><i class="fas fa-times text-xl"></i></button>
        </div>
        <form id="event-form" onsubmit="saveEvent(event)">
          <input type="hidden" id="event-id" value="">
          <div class="space-y-4">
            <div>
              <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Judul Event <span class="text-red-500">*</span></label>
              <input type="text" id="event-title" required class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75" placeholder="Judul event...">
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Tanggal Mulai <span class="text-red-500">*</span></label>
                <input type="date" id="event-start-date" required class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75">
              </div>
              <div>
                <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Tanggal Selesai</label>
                <input type="date" id="event-end-date" class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75">
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Waktu Mulai</label>
                <input type="time" id="event-start-time" class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75">
              </div>
              <div>
                <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Waktu Selesai</label>
                <input type="time" id="event-end-time" class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75">
              </div>
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Tipe Event</label>
              <select id="event-type" class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75">
                <option value="meeting">Rapat</option>
                <option value="training">Pelatihan</option>
                <option value="deadline">Deadline</option>
                <option value="holiday">Libur</option>
                <option value="other">Lainnya</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Lokasi</label>
              <input type="text" id="event-location" class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75" placeholder="Tempat pelaksanaan...">
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Deskripsi</label>
              <textarea id="event-description" rows="3" class="w-full px-4 py-3 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl disabled:opacity-75" placeholder="Deskripsi event..."></textarea>
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Warna</label>
              <div class="flex gap-2" id="color-picker">
                ${['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'].map((c, i) => `
                  <button type="button" aria-label="Warna kegiatan ${['biru', 'hijau', 'kuning', 'merah', 'ungu', 'merah muda'][i]}" onclick="selectColor('${c}')" data-color="${c}" class="w-8 h-8 rounded-full border-2 ${i === 0 ? 'border-gray-800 dark:border-white ring-2 ring-offset-2 ring-blue-500' : 'border-transparent'} cursor-pointer" style="background: ${c}"></button>
                `).join('')}
              </div>
              <input type="hidden" id="event-color" value="#3B82F6">
            </div>
            <div class="flex flex-wrap gap-2 pt-4">
              <button type="button" onclick="copyCurrentModalEventWA()" class="px-4 py-3 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl font-semibold text-sm hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition flex items-center justify-center gap-1.5 cursor-pointer" title="Salin undangan ke Grup WhatsApp">
                <i class="fab fa-whatsapp"></i><span>Salin WA</span>
              </button>
              <button type="button" id="btn-delete-event" onclick="deleteCurrentEvent()" class="hidden px-4 py-3 bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl font-semibold text-sm hover:bg-rose-100 dark:hover:bg-rose-900/50 transition flex items-center justify-center gap-1.5 cursor-pointer" title="Hapus event">
                <i class="fas fa-trash-alt"></i><span>Hapus</span>
              </button>
              <button type="button" id="btn-cancel-event" onclick="closeEventModal()" class="flex-1 px-4 py-3 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-200 dark:hover:bg-gray-600 cursor-pointer">
                Batal
              </button>
              <button type="submit" id="btn-save-event" class="flex-1 px-4 py-3 bg-blue-500 text-white rounded-xl font-bold hover:bg-blue-600 cursor-pointer">
                <i class="fas fa-save mr-1"></i>Simpan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>`;
}

// Initialize calendar after render (invoked once by main.js router)
export async function initKalender() {
    currentView = window.matchMedia('(max-width: 767px)').matches ? 'list' : 'month';
    switchView(currentView, false);
    await loadEvents();
    renderCalendar();
}

async function loadEvents() {
    loadFailed = false;
    const body = document.getElementById('calendar-body');
    if (body) body.innerHTML = `<div class="text-center py-4"><p class="text-sm text-gray-500 dark:text-gray-400">Memuat agenda kegiatan…</p>${renderLoadingLines('Memuat agenda kegiatan')}</div>`;
    try {
        const monthsToFetch = new Set();
        const primaryMonth = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
        monthsToFetch.add(primaryMonth);
        if (currentView === 'week') {
            const startOfWeek = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - currentDate.getDay());
            const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 6);
            monthsToFetch.add(`${startOfWeek.getFullYear()}-${String(startOfWeek.getMonth() + 1).padStart(2, '0')}`);
            monthsToFetch.add(`${endOfWeek.getFullYear()}-${String(endOfWeek.getMonth() + 1).padStart(2, '0')}`);
        }
        const merged = new Map();
        for (const m of monthsToFetch) {
            const res = await api(`/calendar/events?month=${m}`);
            for (const item of (res.data || [])) {
                merged.set(item.id, item);
            }
        }
        events = Array.from(merged.values());
    } catch {
        loadFailed = true;
        events = [];
    }
}

function renderCalendar() {
    const titleElement = document.getElementById('calendar-title');
    if (!titleElement) return;

    if (currentView === 'week') {
        const startOfWeek = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - currentDate.getDay());
        const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 6);
        const startLabel = startOfWeek.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
        const endLabel = endOfWeek.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
        titleElement.textContent = `${startLabel} – ${endLabel}`;
    } else {
        titleElement.textContent = currentDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    }

    if (loadFailed) {
        document.getElementById('calendar-body').innerHTML = renderLoadFailure('Agenda belum dapat dimuat', 'kalender');
        return;
    }

    if (currentView === 'month') {
        renderMonthView();
    } else if (currentView === 'week') {
        renderWeekView();
    } else {
        renderListView();
    }
}

function renderMonthView() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDayOfWeek = firstDay.getDay();
    const daysInMonth = lastDay.getDate();
    const todayStr = formatLocalDateYmd(new Date());
    const canManage = canManageCalendar();

    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    let html = `
        <div class="grid grid-cols-7 min-w-[600px] gap-px bg-gray-200 dark:bg-gray-600 rounded-xl overflow-hidden">
            ${days.map(d => `
                <div class="bg-gray-50 dark:bg-gray-700 py-2 text-center text-sm font-semibold text-gray-600 dark:text-gray-300">${d}</div>
            `).join('')}
    `;

    for (let i = 0; i < startDayOfWeek; i++) {
        html += `<div class="bg-gray-50 dark:bg-gray-700/50 min-h-[100px] p-1"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const isToday = dateStr === todayStr;
        const dayEvents = events.filter(e => eventCoversDate(e, dateStr));

        html += `
            <div class="bg-white dark:bg-gray-800 min-h-[100px] p-1 ${canManage ? 'hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer' : ''} transition" ${canManage ? `onclick="showAddEvent('${dateStr}')"` : ''}>
                <div class="flex items-center justify-between p-1">
                    <span class="${isToday ? 'w-7 h-7 flex items-center justify-center rounded-full bg-blue-500 text-white font-bold' : 'text-gray-700 dark:text-gray-200 font-medium'}">${day}</span>
                    ${dayEvents.length > 3 ? `<span class="text-xs text-gray-400">+${dayEvents.length - 3}</span>` : ''}
                </div>
                <div class="space-y-1 mt-1">
                    ${dayEvents.slice(0, 3).map(e => `
                        <div onclick="event.stopPropagation(); viewEvent(${Number(e.id)})" class="text-xs px-1.5 py-0.5 rounded truncate text-white cursor-pointer hover:opacity-90" style="background: ${safeCalendarColor(e.color)}">
                            ${escapeHtml(e.title)}
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    const remainingCells = (7 - ((startDayOfWeek + daysInMonth) % 7)) % 7;
    for (let i = 0; i < remainingCells; i++) {
        html += `<div class="bg-gray-50 dark:bg-gray-700/50 min-h-[100px] p-1"></div>`;
    }

    html += '</div>';
    document.getElementById('calendar-body').innerHTML = html;
}

function renderWeekView() {
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const startOfWeek = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - currentDate.getDay());
    const todayStr = formatLocalDateYmd(new Date());

    let html = '<div class="grid grid-cols-7 min-w-[640px] gap-2">';

    for (let i = 0; i < 7; i++) {
        const date = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + i);
        const dateStr = formatLocalDateYmd(date);
        const isToday = dateStr === todayStr;
        const dayEvents = events.filter(e => eventCoversDate(e, dateStr));

        html += `
            <div class="bg-white dark:bg-gray-800 rounded-xl p-3 border dark:border-gray-700 ${isToday ? 'ring-2 ring-blue-500' : ''}">
                <div class="text-center mb-3">
                    <div class="text-xs text-gray-500 dark:text-gray-400">${days[i]}</div>
                    <div class="${isToday ? 'w-8 h-8 mx-auto flex items-center justify-center rounded-full bg-blue-500 text-white' : ''} text-lg font-bold text-gray-800 dark:text-gray-100">${date.getDate()}</div>
                </div>
                <div class="space-y-2">
                    ${dayEvents.length === 0 ? '<p class="text-xs text-gray-400 text-center">-</p>' : ''}
                    ${dayEvents.map(e => `
                        <div onclick="viewEvent(${Number(e.id)})" class="p-2 rounded-lg text-white text-xs cursor-pointer hover:opacity-80 transition" style="background: ${safeCalendarColor(e.color)}">
                            <div class="font-medium truncate">${escapeHtml(e.title)}</div>
                            ${e.start_time ? `<div class="opacity-75"><i class="fas fa-clock mr-1"></i>${escapeHtml(e.start_time)}</div>` : ''}
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    html += '</div>';
    document.getElementById('calendar-body').innerHTML = html;
}

function renderListView() {
    const sortedEvents = [...events].sort((a, b) => String(a.start_date || '').localeCompare(String(b.start_date || '')));

    if (sortedEvents.length === 0) {
        document.getElementById('calendar-body').innerHTML = `
            <div class="text-center py-12 text-gray-400 dark:text-gray-500">
                <i class="fas fa-calendar-xmark text-4xl mb-4"></i>
                <p>Tidak ada event di bulan ini</p>
            </div>
        `;
        return;
    }

    let html = '<div class="space-y-3">';

    sortedEvents.forEach(e => {
        const eventDate = parseLocalDateYmd(e.start_date);
        const isMultiDay = e.end_date && e.end_date > e.start_date;
        html += `
            <div onclick="viewEvent(${Number(e.id)})" class="flex items-start gap-4 p-4 bg-white dark:bg-gray-700/50 rounded-xl border dark:border-gray-700 hover:shadow-md cursor-pointer transition">
                <div class="w-14 h-14 shrink-0 rounded-xl flex flex-col items-center justify-center text-white" style="background: ${safeCalendarColor(e.color)}">
                    <span class="text-xl font-bold">${isNaN(eventDate.getTime()) ? '-' : eventDate.getDate()}</span>
                    <span class="text-xs">${isNaN(eventDate.getTime()) ? '' : eventDate.toLocaleDateString('id-ID', { month: 'short' })}</span>
                </div>
                <div class="flex-1 min-w-0">
                    <h4 class="font-bold text-gray-800 dark:text-gray-100">${escapeHtml(e.title)}</h4>
                    <div class="flex flex-wrap gap-3 mt-1 text-sm text-gray-500 dark:text-gray-400">
                        ${isMultiDay ? `<span><i class="fas fa-calendar-days mr-1"></i>${escapeHtml(e.start_date)} s.d. ${escapeHtml(e.end_date)}</span>` : ''}
                        ${e.start_time ? `<span><i class="fas fa-clock mr-1"></i>${escapeHtml(e.start_time)}${e.end_time ? ' - ' + escapeHtml(e.end_time) : ''}</span>` : ''}
                        ${e.location ? `<span><i class="fas fa-map-marker-alt mr-1"></i>${escapeHtml(e.location)}</span>` : ''}
                    </div>
                    ${e.description ? `<p class="text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">${escapeHtml(e.description)}</p>` : ''}
                </div>
                <div class="flex flex-col items-end gap-2 shrink-0">
                  <span class="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-600 text-gray-600 dark:text-gray-300">
                      ${escapeHtml(getEventTypeLabel(e.event_type))}
                  </span>
                  <button type="button" onclick="event.stopPropagation(); copyAgendaWA(${Number(e.id)})" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-500 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-800 text-xs font-semibold transition cursor-pointer" title="Salin Undangan ke Grup WhatsApp">
                      <i class="fab fa-whatsapp"></i><span>Salin WA</span>
                  </button>
                </div>
            </div>
        `;
    });

    html += '</div>';
    document.getElementById('calendar-body').innerHTML = html;
}

function getEventTypeLabel(type) {
    const labels = { meeting: 'Rapat', training: 'Pelatihan', deadline: 'Deadline', holiday: 'Libur', other: 'Lainnya' };
    return labels[type] || type;
}

// Navigation (Week view shifts +/- 7 days; Month & List shift +/- 1 month)
window.navigateMonth = async function (delta) {
    if (currentView === 'week') {
        currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + delta * 7);
    } else {
        currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + delta, 1);
    }
    await loadEvents();
    renderCalendar();
};

window.goToToday = async function () {
    currentDate = new Date();
    await loadEvents();
    renderCalendar();
};

window.switchView = function (view, shouldRender = true) {
    currentView = view;

    ['month', 'week', 'list'].forEach(v => {
        const btn = document.getElementById(`view-${v}`);
        if (v === view) {
            btn?.classList.add('bg-white', 'dark:bg-gray-600', 'text-gray-800', 'dark:text-gray-100', 'shadow-sm', 'font-medium');
            btn?.classList.remove('text-gray-600', 'dark:text-gray-400');
        } else {
            btn?.classList.remove('bg-white', 'dark:bg-gray-600', 'text-gray-800', 'dark:text-gray-100', 'shadow-sm', 'font-medium');
            btn?.classList.add('text-gray-600', 'dark:text-gray-400');
        }
    });

    if (shouldRender) {
        if (view === 'week') {
            loadEvents().then(() => renderCalendar());
        } else {
            renderCalendar();
        }
    }
};

// Event Modal
window.showAddEvent = function (date = null) {
    if (!canManageCalendar()) {
        showToast('Hanya pengurus/admin yang dapat menambah agenda KKG.', 'info');
        return;
    }
    currentModalEvent = null;
    document.getElementById('event-modal').classList.remove('hidden');
    document.getElementById('event-modal-title').innerHTML = '<i class="fas fa-calendar-plus text-blue-500 mr-2"></i>Tambah Event';
    document.getElementById('event-form').reset();
    document.getElementById('event-id').value = '';
    document.getElementById('event-color').value = '#3B82F6';
    setEventModalEditable(true, false);

    document.getElementById('event-start-date').value = date || formatLocalDateYmd(new Date());

    openUiDialog(document.getElementById('event-modal'), { labelledBy: 'event-modal-title', initialFocus: '#event-title' });

    document.querySelectorAll('#color-picker button').forEach((btn, i) => {
        if (i === 0) {
            btn.classList.add('border-gray-800', 'dark:border-white', 'ring-2', 'ring-offset-2', 'ring-blue-500');
            btn.classList.remove('border-transparent');
        } else {
            btn.classList.remove('border-gray-800', 'dark:border-white', 'ring-2', 'ring-offset-2', 'ring-blue-500');
            btn.classList.add('border-transparent');
        }
    });
};

window.closeEventModal = function () {
    currentModalEvent = null;
    closeUiDialog(document.getElementById('event-modal'));
};

window.selectColor = function (color) {
    const safe = safeCalendarColor(color);
    document.getElementById('event-color').value = safe;
    document.querySelectorAll('#color-picker button').forEach(btn => {
        if (btn.dataset.color === safe) {
            btn.classList.add('border-gray-800', 'dark:border-white', 'ring-2', 'ring-offset-2', 'ring-blue-500');
            btn.classList.remove('border-transparent');
        } else {
            btn.classList.remove('border-gray-800', 'dark:border-white', 'ring-2', 'ring-offset-2', 'ring-blue-500');
            btn.classList.add('border-transparent');
        }
    });
};

window.saveEvent = async function (e) {
    e.preventDefault();

    const id = document.getElementById('event-id').value;
    if (id && !canEditOrDeleteEvent(currentModalEvent)) {
        showToast('Anda tidak memiliki izin mengubah agenda ini.', 'error');
        return;
    }
    if (!id && !canManageCalendar()) {
        showToast('Hanya pengurus/admin yang dapat menambah agenda KKG.', 'error');
        return;
    }

    const data = {
        title: document.getElementById('event-title').value,
        start_date: document.getElementById('event-start-date').value,
        end_date: document.getElementById('event-end-date').value || null,
        start_time: document.getElementById('event-start-time').value || null,
        end_time: document.getElementById('event-end-time').value || null,
        event_type: document.getElementById('event-type').value,
        location: document.getElementById('event-location').value || null,
        description: document.getElementById('event-description').value || null,
        color: safeCalendarColor(document.getElementById('event-color').value)
    };

    try {
        if (id) {
            await api(`/calendar/events/${id}`, { method: 'PUT', body: data });
            showToast('Event berhasil diperbarui!', 'success');
        } else {
            await api('/calendar/events', { method: 'POST', body: data });
            showToast('Event berhasil ditambahkan!', 'success');
        }
        closeEventModal();
        await loadEvents();
        renderCalendar();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

window.deleteCurrentEvent = async function () {
    const id = document.getElementById('event-id')?.value;
    if (!id || !canEditOrDeleteEvent(currentModalEvent)) {
        showToast('Anda tidak memiliki izin menghapus agenda ini.', 'error');
        return;
    }
    const title = document.getElementById('event-title')?.value || 'agenda ini';
    if (!await confirm(`Hapus agenda "${title}" dari kalender?`)) return;

    try {
        await api(`/calendar/events/${id}`, { method: 'DELETE' });
        showToast('Event berhasil dihapus!', 'success');
        closeEventModal();
        await loadEvents();
        renderCalendar();
    } catch (err) {
        showToast(err.message || 'Gagal menghapus event', 'error');
    }
};

window.viewEvent = async function (id) {
    try {
        const res = await api(`/calendar/events/${id}`);
        const e = res.data;
        currentModalEvent = e;
        const editable = canEditOrDeleteEvent(e);

        document.getElementById('event-modal').classList.remove('hidden');
        document.getElementById('event-modal-title').innerHTML = editable
            ? '<i class="fas fa-calendar-check text-green-500 mr-2"></i>Edit / Detail Event'
            : '<i class="fas fa-calendar-day text-blue-500 mr-2"></i>Detail Event';
        document.getElementById('event-id').value = e.id;
        document.getElementById('event-title').value = e.title || '';
        document.getElementById('event-start-date').value = e.start_date || '';
        document.getElementById('event-end-date').value = e.end_date || '';
        document.getElementById('event-start-time').value = e.start_time || '';
        document.getElementById('event-end-time').value = e.end_time || '';
        document.getElementById('event-type').value = e.event_type || 'other';
        document.getElementById('event-location').value = e.location || '';
        document.getElementById('event-description').value = e.description || '';
        document.getElementById('event-color').value = safeCalendarColor(e.color);

        selectColor(e.color || '#3B82F6');
        setEventModalEditable(editable, editable);
        openUiDialog(document.getElementById('event-modal'), {
            labelledBy: 'event-modal-title',
            initialFocus: editable ? '#event-title' : '#btn-cancel-event',
        });
    } catch (err) {
        showToast(err.message, 'error');
    }
};

window.syncKegiatanToCalendar = async function () {
    if (!canManageCalendar()) {
        showToast('Hanya pengurus/admin yang dapat menyinkronkan kegiatan.', 'error');
        return;
    }
    if (!await confirm('Sinkronkan semua kegiatan yang belum ada di kalender?')) return;

    try {
        const res = await api('/calendar/sync-kegiatan', { method: 'POST' });
        showToast(res.message || 'Sinkronisasi berhasil!', 'success');
        await loadEvents();
        renderCalendar();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

window.copyAgendaWA = async function (eventId) {
    const item = events.find(ev => Number(ev.id) === Number(eventId));
    if (!item) return showToast('Agenda tidak ditemukan.', 'error');
    const text = formatAgendaWhatsApp(item, {
        namaKkg: state.settings?.nama_kkg || 'KKG',
        origin: window.location.origin,
        pagePath: '/kalender'
    });
    const ok = await copyBroadcastToClipboard(text);
    showToast(ok ? 'Undangan WhatsApp berhasil disalin!' : 'Gagal menyalin undangan.', ok ? 'success' : 'error');
};

window.copyCurrentModalEventWA = async function () {
    const title = document.getElementById('event-title')?.value?.trim();
    if (!title) return showToast('Isi judul kegiatan terlebih dahulu.', 'info');
    const item = {
        title,
        start_date: document.getElementById('event-start-date')?.value || '',
        end_date: document.getElementById('event-end-date')?.value || '',
        start_time: document.getElementById('event-start-time')?.value || '',
        end_time: document.getElementById('event-end-time')?.value || '',
        location: document.getElementById('event-location')?.value || '',
        description: document.getElementById('event-description')?.value || ''
    };
    const text = formatAgendaWhatsApp(item, {
        namaKkg: state.settings?.nama_kkg || 'KKG',
        origin: window.location.origin,
        pagePath: '/kalender'
    });
    const ok = await copyBroadcastToClipboard(text);
    showToast(ok ? 'Undangan WhatsApp berhasil disalin!' : 'Gagal menyalin undangan.', ok ? 'success' : 'error');
};
