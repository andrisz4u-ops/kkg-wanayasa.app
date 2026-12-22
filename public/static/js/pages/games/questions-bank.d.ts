export interface GameQuestion {
  q: string;
  a: string;
  opts: string[];
  mapel: string;
  explanation?: string;
}

export type GamePhase = 'fase-a' | 'fase-b' | 'fase-c';
export type GameTier = 'mudah' | 'sedang' | 'hebat';
export type TieredQuestionBank = Record<GamePhase, Record<GameTier, GameQuestion[][]>>;

export interface QuestionFilterOptions {
  mapel?: string;
  excludeKeys?: Set<string> | string[];
}

export declare const TIERED_QUESTION_BANK: TieredQuestionBank;
export declare const QUESTION_BANK: Record<GamePhase, GameQuestion[]>;

export declare function getQuestionsByFilter(
  fase?: GamePhase | string,
  tingkat?: GameTier | 'all' | string,
  paket?: number | string,
  count?: number,
  opts?: QuestionFilterOptions
): GameQuestion[];

export declare function getRandomQuestions(fase?: GamePhase | string, count?: number): GameQuestion[];

export interface WordSearchSolution {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface WordSearchTeam {
  words: string[];
  grid: string[][];
  solutions: Record<string, WordSearchSolution>;
}

export interface WordSearchPackage {
  topic: string;
  themeIcon?: string;
  gridSize: number;
  clues?: Record<string, string>;
  red: WordSearchTeam;
  blue: WordSearchTeam;
  words: string[];
  grid: string[][];
  solutions: WordSearchTeam['solutions'];
}

export declare const WORD_SETS_BY_FASE: Record<GamePhase, WordSearchPackage[]>;
