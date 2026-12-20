export declare const DEFAULT_BACKUP_RETENTION_COUNT: number;
export declare const MIN_BACKUP_RETENTION_COUNT: number;
export declare const MAX_BACKUP_RETENTION_COUNT: number;
export declare function parseKeepCount(rawValue: unknown, fallback?: number): number;
export declare function isSafeScheduledBackupKey(key: unknown): boolean;
export declare function buildPruneCandidatesSql(keepCount: number): string;
export declare function buildMarkPrunedSql(rowId: number): string;
export declare function parseWranglerD1Json(stdout: string): Array<Record<string, unknown>>;
