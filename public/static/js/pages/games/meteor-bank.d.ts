export type MeteorFase = 'fase-a' | 'fase-b' | 'fase-c';

export type MeteorSubject =
  | 'Matematika'
  | 'IPAS'
  | 'Bahasa Indonesia'
  | 'Bahasa Inggris'
  | 'Pendidikan Pancasila';

export type MeteorVisualDefault = 'balloon' | 'meteor';

export type MeteorDifficulty = 'mudah' | 'sedang' | 'hots';

export interface MeteorCategoryPack {
  id: string;
  fase: MeteorFase;
  subject: MeteorSubject | (string & {});
  title: string;
  prompt: string;
  ruleHint: string;
  visualDefault: MeteorVisualDefault;
  targets: string[];
  decoys: string[];
  procedural?: boolean;
  isAI?: boolean;
}

export interface MeteorPackFallbackMeta {
  id?: string;
  fase?: MeteorFase | string;
  subject?: string;
  mataPelajaran?: string;
  title?: string;
  topik?: string;
  visualDefault?: MeteorVisualDefault | string;
}

export interface MeteorSampledItem {
  label: string;
  isTarget: boolean;
  packId: string;
}

export declare const METEOR_CATEGORY_BANK: MeteorCategoryPack[];

export declare function getMeteorPacksByFase(
  fase?: MeteorFase | 'all' | string
): MeteorCategoryPack[];

export declare function getMeteorPack(packId?: string): MeteorCategoryPack;

export declare function normalizeMeteorPack(
  rawPack: unknown,
  fallbackMeta?: MeteorPackFallbackMeta
): MeteorCategoryPack | null;

export declare function sampleMeteorItem(
  pack: MeteorCategoryPack | string,
  wantTarget?: boolean,
  difficulty?: MeteorDifficulty
): MeteorSampledItem;
