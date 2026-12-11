import { supabase } from "@/integrations/supabase/client";
export async function eventApi<T>(url: string, body?: object | FormData): Promise<T> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error("Sign in again as the studio owner.");
  const headers: Record<string, string> = { Authorization: "Bearer " + data.session.access_token };
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers,
    cache: "no-store",
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
  });
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    await response.body?.cancel();
    throw Error("Event service unavailable. Check server deployment and schema setup.");
  }
  const value = await response.json();
  if (!response.ok)
    throw Object.assign(Error(value.error || "Event operation unavailable."), {
      status: response.status,
    });
  return value;
}
