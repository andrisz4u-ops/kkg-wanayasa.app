export type ConveyorFase = 'fase-a' | 'fase-b' | 'fase-c';

export type ConveyorSubject =
  | 'Matematika'
  | 'IPAS'
  | 'Bahasa Indonesia'
  | 'Bahasa Inggris'
  | 'Pendidikan Pancasila';

export type ConveyorBinColor =
  | 'emerald'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'teal';

export interface ConveyorBin {
  id: string;
  label: string;
  icon: string;
  color: ConveyorBinColor;
  hint: string;
}

export interface ConveyorItem {
  label: string;
  binId: string;
  icon?: string;
  note: string;
}

export interface ConveyorSortPack {
  id: string;
  fase: ConveyorFase;
  subject: ConveyorSubject | (string & {});
  title: string;
  prompt: string;
  ruleHint: string;
  bins: ConveyorBin[];
  items: ConveyorItem[];
  procedural?: boolean;
  isAI?: boolean;
}

export interface ConveyorPackFallbackMeta {
  id?: string;
  fase?: ConveyorFase | string;
  subject?: string;
  mataPelajaran?: string;
  title?: string;
  topik?: string;
  prompt?: string;
  ruleHint?: string;
  isAI?: boolean;
}

export interface ConveyorSampledItem {
  label: string;
  binId: string;
  icon: string;
  note: string;
  packId: string;
}

export declare const CONVEYOR_SORT_BANK: ConveyorSortPack[];

export declare function getConveyorPacksByFase(
  fase?: ConveyorFase | 'all' | string
): ConveyorSortPack[];

export declare function getConveyorPack(packId?: string): ConveyorSortPack;

export declare function sampleConveyorItem(
  pack: ConveyorSortPack | string,
  preferredBinId?: string
): ConveyorSampledItem;

export declare function normalizeConveyorPack(
  rawPack: unknown,
  fallbackMeta?: ConveyorPackFallbackMeta
): ConveyorSortPack | null;
