export const SESSION_SETTING_KEY: string;
export function mergeSessionCatalogue<T extends { id: string }>(base: T[], overrides: unknown): T[];
