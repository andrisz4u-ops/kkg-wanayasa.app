// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { cleanPromptDebris, pgRefillPrompt, refillMissingPG } from '../src/routes/kisi';
import { runAssessmentQualityGate } from '../src/lib/assessment-validator';

const makePg = (n: number) => ({
    no: n,
    soal: `Berapakah hasil perhitungan soal nomor ${n}?`,
    opsi: { A: 'Satu', B: 'Dua', C: 'Tiga', D: 'Empat' },
    kunci: 'A',
});

describe('Paket 2: PG refill delta audit, Verifier chunking & safe cleanPromptDebris', () => {
    it('pgRefillPrompt uses A-C for early grades and A-D for upper grades', () => {
        expect(pgRefillPrompt('BASE', [], 'Kelas 2')).toContain('opsi A-C lengkap');
        expect(pgRefillPrompt('BASE', [], 'Fase A')).toContain('opsi A-C lengkap');
        expect(pgRefillPrompt('BASE', [], 'Kelas 5')).toContain('opsi A-D lengkap');
    });

    it('refillMissingPG verifies only newly generated candidates instead of re-auditing accepted items', async () => {
        const data: any = { pg: Array.from({ length: 8 }, (_, i) => makePg(i + 1)) };
        const verify = vi.fn(async (draft: any) => {
            expect(draft.pg).toHaveLength(2);
            draft.pg.forEach((q: any) => {
                q.audit = { status: 'verified', quality_score: 95, repaired_fields: [] };
            });
        });

        await refillMissingPG(data, {
            requested: 10,
            generate: vi.fn(async () => ({ pg: [makePg(9), makePg(10)] })),
            normalize: async (items) => items,
            verify,
        });

        expect(verify).toHaveBeenCalledTimes(1);
        expect(data.pg).toHaveLength(10);
        expect(data.pg.map((q: any) => q.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    it('chunks Quality Gate Tier 2 AI Verifier into batches of 15 and avoids double-counting dropped items', async () => {
        const pg = Array.from({ length: 22 }, (_, i) => makePg(i + 1));
        // Make item #22 invalid (empty option A) so it gets dropped by hard gate
        pg[21].opsi.A = '';

        const ai = {
            generateJSON: vi.fn(async (prompt: string) => {
                const matches = [...prompt.matchAll(/"index":\s*(\d+)/g)].map(m => Number(m[1]));
                return {
                    verifications: matches.map(index => ({
                        index,
                        no: index + 1,
                        verdict: 'PASS',
                        quality_score: 95,
                        key_verified: true,
                        kaidah_puspendik: true,
                        hots_valid: true,
                        distraktor_homogen: true,
                        notes: 'OK',
                    })),
                    summary: { overall_quality_score: 95 },
                };
            }),
        };

        const { finalData, summary } = await runAssessmentQualityGate(
            ai as any,
            { pg },
            { mataPelajaran: 'Matematika', topik: 'Pecahan', jenjangKelas: 'Kelas 5' }
        );

        // 22 items -> 2 chunks (15 + 7)
        expect(ai.generateJSON).toHaveBeenCalledTimes(2);
        expect(finalData.pg).toHaveLength(21);
        expect(finalData._qualityGateDropped).toHaveLength(1);
        // Item #22 should be counted once (not twice!)
        expect(summary.flagged_count).toBe(1);
        expect(summary.passed_count + summary.repaired_count + summary.flagged_count).toBeLessThanOrEqual(summary.total_reviewed);
    });

    it('cleanPromptDebris strips Indonesian & English prompt/visual tags while preserving math intervals and English cloze brackets', () => {
        const input = '[gambar: diagram pecahan] [image: a soccer ball] [picture: cat] Complete: He [go] to school and find x in [0, 5] with [...] [catatan: jangan ubah]';
        const cleaned = cleanPromptDebris(input);
        expect(cleaned).not.toContain('gambar:');
        expect(cleaned).not.toContain('image:');
        expect(cleaned).not.toContain('picture:');
        expect(cleaned).not.toContain('catatan:');
        expect(cleaned).toContain('He [go] to school');
        expect(cleaned).toContain('[0, 5]');
        expect(cleaned).toContain('[...]');
    });
});
