export type JsonRecord = Record<string, unknown>;

export declare function isRecord(value: unknown): value is JsonRecord;
export declare function asRecord(value: unknown): JsonRecord | null;
export declare function asString(value: unknown): string | undefined;
export declare function asStringArray(value: unknown): string[] | undefined;
export declare function asNumber(value: unknown): number | undefined;
export declare function asBoolean(value: unknown): boolean | undefined;
export declare function asArray(value: unknown): unknown[] | undefined;
export declare function childRecord(value: unknown, key: string): JsonRecord | null;
export declare function childString(value: unknown, key: string): string | undefined;
