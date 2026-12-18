import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as utils from '../public/static/js/utils.js';
import { runCpQualityGate } from '../public/static/js/pages/analisis-cp/validator.js';
import { renderVerificationView } from '../public/static/js/pages/analisis-cp/verification-view.js';

describe('browser module contracts', () => {
  it('exports the runtime utilities, including loading helpers and forwarded modules', () => {
    expect(Object.keys(utils).sort()).toEqual([
      'avatar', 'badge', 'closeAiLiveMonitor', 'confirm', 'copyToClipboard', 'createSpinner',
      'debounce', 'detectUserDefaultKelas', 'detectUserDefaultMapel', 'emptyState', 'escapeHtml',
      'formatDate', 'formatDateTime', 'formatFileSize', 'formatRelativeTime', 'getActiveAiJobSignal',
      'getActiveAiProviders', 'getActiveTahunAjaran', 'getAvatarColor', 'getInitials',
      'getQueryParams', 'hasActiveAiJob', 'hideLoading', 'isAiJobRunning', 'moduleToast', 'nl2br',
      'openAiLiveMonitor', 'parseDate', 'populateAiModelSelect', 'promptDialog', 'renderTahunAjaranOptions',
      'sanitizeCsvCell', 'sanitizeSafeUrl', 'showLoading', 'showToast', 'skeletonCards', 'skeletonList', 'skeletonTable', 'streamPost',
      'truncate',
    ]);
    expect(utils.detectUserDefaultKelas(null)).toBeTypeOf('number');
    expect(utils.detectUserDefaultMapel(null)).toBeTypeOf('string');
  });

  it('returns quality-gate data and audit, and invokes the verification callback names used at runtime', () => {
    const gate = runCpQualityGate({
      metadata: { kelas: '5', mata_pelajaran: 'IPAS', fase: 'Fase C' },
      semesters: [{ semester: 1, babs: [{ no: 1, bab: 'Ekosistem', cp: '', items: [{ kode_tp: '5.1', materi_pokok: 'Ekosistem', tp: 'Murid mampu menjelaskan ekosistem.', atp: 'Mengamati ekosistem.', alokasi_waktu: '4 JP' }] }] }],
    });
    expect(Object.keys(gate).sort()).toEqual(['audit', 'data']);
    expect(gate.data).toHaveProperty('_audit', gate.audit);

    const container = document.createElement('div');
    const onChange = vi.fn();
    const onBack = vi.fn();
    const onValidate = vi.fn();
    renderVerificationView(container, gate.data, {}, { onChange, onBack, onValidate });
    const textarea = container.querySelector<HTMLTextAreaElement>('.tp-textarea');
    if (!textarea) throw new Error('The rendered verification view omitted the TP editor');
    textarea.value = 'Murid mampu menganalisis ekosistem.';
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
    container.querySelector<HTMLButtonElement>('#btn-back-to-input-form')?.click();
    container.querySelector<HTMLButtonElement>('#btn-commit-to-canvas')?.click();

    expect(onChange).toHaveBeenCalledOnce();
    expect(onBack).toHaveBeenCalledOnce();
    expect(onValidate).toHaveBeenCalledWith(expect.objectContaining({ _audit: expect.any(Object) }));
  });

  it('ensures every page module calling escapeHtml imports or defines it locally and rpp.js has no undefined renderRppPreview', () => {
    const pagesDir = join(__dirname, '..', 'public', 'static', 'js', 'pages');
    const scanFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) return scanFiles(full);
      return ent.name.endsWith('.js') ? [full] : [];
    });

    for (const file of scanFiles(pagesDir)) {
      const src = readFileSync(file, 'utf8');
      if (/\bescapeHtml\s*\(/.test(src)) {
        const hasDef = /(function\s+escapeHtml|import\s+\{[^}]*\bescapeHtml\b|const\s+escapeHtml\s*=)/.test(src);
        expect(hasDef, `${file} calls escapeHtml() without importing or defining it`).toBe(true);
      }
    }

    const rppSrc = readFileSync(join(pagesDir, 'rpp.js'), 'utf8');
    expect(rppSrc).not.toMatch(/\brenderRppPreview\s*\(/);
  });
});
