export type RobotFase = 'fase-a' | 'fase-b' | 'fase-c';

export type RobotDirection = 'N' | 'E' | 'S' | 'W';

export type RobotPrimitiveCommand = 'FWD' | 'LEFT' | 'RIGHT' | 'JUMP';

export type RobotLoopCommand = 'LOOP2' | 'LOOP3';

export type RobotCommand = RobotPrimitiveCommand | RobotLoopCommand;

export type RobotCommandCategory = 'move' | 'turn' | 'action' | 'loop';

export type RobotCommandColor = 'emerald' | 'sky' | 'indigo' | 'amber' | 'violet';

export interface RobotCommandMeta {
  id: RobotCommand;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
  category: RobotCommandCategory;
  color: RobotCommandColor;
  isLoop: boolean;
  repeatCount: 1 | 2 | 3;
}

export interface RobotPosition {
  r: number;
  c: number;
  dir: RobotDirection;
}

export interface RobotLevel {
  id: string;
  fase: RobotFase;
  number: number;
  title: string;
  story: string;
  conceptTag: string;
  conceptHint: string;
  rows: number;
  cols: number;
  grid: string[];
  start: RobotPosition;
  allowedCommands: RobotCommand[];
  maxBlocks: number;
  optimalBlocks: number;
  sampleSolution: RobotCommand[];
  isRandom?: boolean;
}

export interface ExpandedRobotCommand {
  cmd: RobotPrimitiveCommand;
  sourceIndex: number;
  repeatIndex: number;
  repeatTotal: number;
}

export interface RobotSimulationStep {
  stepIndex: number;
  sourceIndex: number;
  cmd: RobotPrimitiveCommand;
  r: number;
  c: number;
  dir: RobotDirection;
  collectedStarKey: string | null;
  crashed: boolean;
  crashReason: string | null;
  reachedGoal: boolean;
}

export type RobotStarRating = 0 | 1 | 2 | 3;

export interface RobotSimulationResult {
  won: boolean;
  crashed: boolean;
  crashReason: string | null;
  collectedStars: number;
  totalStars: number;
  collectedAllStars: boolean;
  reachedGoal: boolean;
  starRating: RobotStarRating;
  steps: RobotSimulationStep[];
  finalPos: RobotPosition;
}

export declare const ROBOT_COMMANDS: Record<RobotCommand, RobotCommandMeta>;

export declare const ROBOT_LEVELS: RobotLevel[];

export declare function getRobotLevelsByFase(
  fase?: RobotFase | 'all' | string
): RobotLevel[];

export declare function getRobotLevel(levelId?: string): RobotLevel;

export declare function expandRobotCommands(
  commands: readonly RobotCommand[] | readonly string[]
): ExpandedRobotCommand[];

export declare function simulateRobotProgram(
  level: RobotLevel | string,
  commands: readonly RobotCommand[] | readonly string[]
): RobotSimulationResult;

export declare function generateRandomRobotLevel(
  fase?: RobotFase | string
): RobotLevel;
