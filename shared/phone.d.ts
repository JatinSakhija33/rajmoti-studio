export type PhoneResult = { ok: boolean; digits: string; reason?: string };

export function normalizePhone(raw?: string | null, defaultCountry?: string): PhoneResult;
export function indianTenDigitPhone(raw?: string | null): string | null;
