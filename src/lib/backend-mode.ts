import project from "./backend-project.json";

const configuredUrl = import.meta.env.VITE_SUPABASE_URL || "";
const configuredKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
const customBackend = !!configuredUrl || !!configuredKey;

export const liveBackend =
  (import.meta.env.VITE_DATA_MODE || project.defaultDataMode) === "supabase";
export const backendUrl = customBackend ? configuredUrl : project.url;
export const backendKey = customBackend ? configuredKey : project.publishableKey;
export const backendConfigured =
  !!backendUrl && !!backendKey && !backendUrl.includes("YOUR_") && !backendKey.startsWith("YOUR_");

export const studioConnected = liveBackend && backendConfigured;
