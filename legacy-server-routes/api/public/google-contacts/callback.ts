import { createFileRoute } from "@tanstack/react-router";

/**
 * Google OAuth callback.
 * The callback host, not attacker-controlled OAuth state, determines the redirect target.
 * The state is atomically consumed by a single DELETE ... RETURNING operation.
 */
export const Route = createFileRoute("/api/public/google-contacts/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const rawState = url.searchParams.get("state") ?? "";
        // Legacy initiation encoded state|origin. Ignore origin entirely: it
        // must never control redirects, token exchange or callback destinations.
        const state = rawState.split("|", 1)[0];
        const back = url.origin;
        const fail = (reason: string) =>
          Response.redirect(`${back}/admin/contacts?google=error&reason=${encodeURIComponent(reason)}`, 302);

        if (url.searchParams.get("error")) return fail("cancelled");
        if (!code || !state || state.length > 200 || !/^[a-zA-Z0-9_-]+$/.test(state)) {
          return fail("missing_code_or_state");
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Atomic consumption: concurrent callback requests cannot both use
        // the same OAuth state. Never process a state on database errors.
        const { data: consumed, error: consumeError } = await supabaseAdmin
          .from("google_oauth_states")
          .delete()
          .eq("state", state)
          .select("state");
        if (consumeError || !consumed || consumed.length !== 1) return fail("invalid_state");

        try {
          const { exchangeCode, fetchGoogleProfile, redirectUriFor } = await import(
            "@/lib/google-contacts.server"
          );
          const tokens = await exchangeCode(code, redirectUriFor(back));
          const profile = await fetchGoogleProfile(tokens.access_token);
          if (!profile.accountId) return fail("invalid_profile");

          const { error: saveError } = await supabaseAdmin.from("google_contact_accounts").upsert(
            {
              google_account_id: profile.accountId,
              google_email: profile.email,
              access_token: tokens.access_token,
              refresh_token: tokens.refresh_token ?? null,
              token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
              sync_status: "connected",
              connected_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            } as any,
            { onConflict: "google_account_id" },
          );
          if (saveError) throw new Error("Could not persist Google Contacts connection");
        } catch {
          // Do not log Google OAuth codes, refresh tokens or provider error bodies.
          return fail("connect_failed");
        }

        return Response.redirect(`${back}/admin/contacts?google=connected`, 302);
      },
    },
  },
});
