import emails from "../../shared/rajmoti-admin-emails.json";

type Identity = {
  email?: string;
  email_confirmed_at?: string;
  is_anonymous?: boolean;
};

export function verifiedAdminIdentity(user: Identity | null | undefined) {
  return !!user && user.is_anonymous !== true &&
    typeof user.email === "string" && emails.includes(user.email.trim().toLowerCase()) &&
    typeof user.email_confirmed_at === "string" &&
    Number.isFinite(Date.parse(user.email_confirmed_at));
}
