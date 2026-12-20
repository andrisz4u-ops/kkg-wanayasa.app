import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { state } from '../public/static/js/state.js';
import { renderRpp, initRpp } from '../public/static/js/pages/rpp.js';
import { getThemeCss } from '../src/templates/layout';

const accentSheet = postcss.parse(readFileSync('src/styles/feature-accents.css', 'utf8'));

function declarationsFor(selector: string) {
  let declarations: Record<string, string> | undefined;
  accentSheet.walkRules(rule => {
    if (rule.selector === selector) {
      declarations = Object.fromEntries(rule.nodes
        .filter(node => node.type === 'decl')
        .map(node => [(node as postcss.Declaration).prop, (node as postcss.Declaration).value]));
    }
  });
  return declarations;
}

describe('RPP graduate profile dimension colors & default forest-green theme parity', () => {
  it('uses the shared light-green palette for all eight choices and dark green when selected', async () => {
    state.user = { id: 7, role: 'user', nama: 'Guru Uji', sekolah_nama: 'SD Uji', kelas: '5' };
    const root = document.createElement('div');
    root.innerHTML = await renderRpp();
    const tags = [...root.querySelectorAll<HTMLButtonElement>('#profil-tags .rpp-tag')];

    expect(tags).toHaveLength(8);
    expect(tags.every(tag => tag.type === 'button')).toBe(true);
    expect(tags.every(tag => tag.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect(tags.every(tag => Boolean(tag.querySelector('.rpp-tag-check')))).toBe(true);
    expect(tags.map(tag => tag.dataset.dim)).toEqual([
      'Keimanan & Ketakwaan', 'Kewargaan', 'Penalaran Kritis', 'Kreativitas',
      'Kolaborasi', 'Kemandirian', 'Kesehatan', 'Komunikasi',
    ]);

    const base = declarationsFor('.feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag');
    expect(base).toMatchObject({ background: '#dff0e4', 'border-color': '#166534', color: '#14532d' });
    const selected = declarationsFor('.feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag.active');
    expect(selected).toMatchObject({ background: '#166534', 'border-color': '#166534', color: '#fff' });
    expect(accentSheet.toString()).not.toMatch(/#profil-tags \.rpp-tag:nth-child/);
  });

  it('toggles .active and aria-pressed on click for 8 Dimensi Profil Lulusan buttons', async () => {
    state.user = { id: 7, role: 'user', nama: 'Guru Uji', sekolah_nama: 'SD Uji', kelas: '5' };
    document.body.innerHTML = await renderRpp();
    initRpp();

    const firstTag = document.querySelector<HTMLButtonElement>('#profil-tags .rpp-tag[data-dim="Keimanan & Ketakwaan"]')!;
    expect(firstTag.classList.contains('active')).toBe(false);
    expect(firstTag.getAttribute('aria-pressed')).toBe('false');

    firstTag.click();
    expect(firstTag.classList.contains('active')).toBe(true);
    expect(firstTag.getAttribute('aria-pressed')).toBe('true');

    firstTag.click();
    expect(firstTag.classList.contains('active')).toBe(false);
    expect(firstTag.getAttribute('aria-pressed')).toBe('false');

    // Select multiple dimensions, click Kembali (#btn-rpp-back), and verify full reset
    const secondTag = document.querySelector<HTMLButtonElement>('#profil-tags .rpp-tag[data-dim="Kewargaan"]')!;
    firstTag.click();
    secondTag.click();
    expect(firstTag.classList.contains('active')).toBe(true);
    expect(secondTag.classList.contains('active')).toBe(true);

    document.getElementById('btn-rpp-back')!.click();
    expect(firstTag.classList.contains('active')).toBe(false);
    expect(firstTag.getAttribute('aria-pressed')).toBe('false');
    expect(secondTag.classList.contains('active')).toBe(false);
    expect(secondTag.getAttribute('aria-pressed')).toBe('false');

    // Re-clicking after reset immediately selects again (proving selectedDimensions Set was cleared)
    firstTag.click();
    expect(firstTag.classList.contains('active')).toBe(true);
    expect(firstTag.getAttribute('aria-pressed')).toBe('true');
  });

  it('preserves base forest-green stylesheet for default teal theme (SSR/CSR parity) and prevents unselected .rpp-tag rules from overriding .active on alternate themes', async () => {
    const modPath = '../public/static/js/theme-color.js';
    const { applyThemeColor } = await import(/* @vite-ignore */ modPath);
    expect(getThemeCss('teal')).toBe('');

    applyThemeColor('blue', false);
    const blueStyle = document.getElementById('dynamic-theme-style');
    expect(blueStyle?.innerHTML).toContain('#profil-tags .rpp-tag:not(.active)');
    expect(blueStyle?.innerHTML).toContain('html #profil-tags .rpp-tag.active');
    expect(getThemeCss('blue')).toContain('#profil-tags .rpp-tag:not(.active)');
    expect(getThemeCss('blue')).toContain('html #profil-tags .rpp-tag.active');

    applyThemeColor('teal', false);
    expect(document.getElementById('dynamic-theme-style')?.innerHTML).toBe('');
  });
});
