export type JeopardyFase = 'fase-a' | 'fase-b' | 'fase-c';

export type JeopardyDifficulty = 'standar' | 'hots';

export type JeopardyPointTier = 100 | 200 | 300 | 500;

export type JeopardySurpriseType = 'double' | 'steal' | 'bonus' | 'bomb';

export interface JeopardyQuestion {
  points: JeopardyPointTier;
  q: string;
  opts: [string, string, string, string];
  answer: string;
  explanation: string;
}

export interface JeopardyCategory {
  id: string;
  title: string;
  icon: string;
  questions: JeopardyQuestion[];
}

export interface JeopardyBoard {
  id: string;
  fase: JeopardyFase;
  title: string;
  subtitle: string;
  categories: JeopardyCategory[];
  isAI?: boolean;
  difficulty?: JeopardyDifficulty;
}

export interface JeopardyFallbackMeta {
  id?: string;
  fase?: JeopardyFase | string;
  title?: string;
  subtitle?: string;
  isAI?: boolean;
  difficulty?: JeopardyDifficulty | string;
}

export declare const JEOPARDY_POINT_TIERS: readonly [100, 200, 300, 500];

export declare const JEOPARDY_SURPRISE_TYPES: readonly ['double', 'steal', 'bonus', 'bomb'];

export declare const JEOPARDY_BOARDS: JeopardyBoard[];

export declare function getJeopardyBoardsByFase(
  fase?: JeopardyFase | 'all' | string
): JeopardyBoard[];

export declare function getJeopardyBoard(boardId?: string): JeopardyBoard;

export declare function normalizeJeopardyBoard(
  rawBoard: unknown,
  fallbackMeta?: JeopardyFallbackMeta
): JeopardyBoard | null;

export declare function assignMysterySurprises(
  board: JeopardyBoard | null | undefined,
  enabled?: boolean
): Record<string, JeopardySurpriseType>;
