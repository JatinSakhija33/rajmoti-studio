const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : (typeof process !== "undefined" ? process.env : {}) as any;
export const liveBackend = env.VITE_DATA_MODE === "supabase";
export const backendUrl = env.VITE_SUPABASE_URL || "";
export const backendKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
export const backendConfigured = !!backendUrl && !!backendKey && !backendUrl.includes("YOUR_");
export const studioConnected = backendConfigured;

