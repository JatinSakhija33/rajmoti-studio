import emails from "../../shared/rajmoti-admin-emails.json";

export function adminEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function allowedAdminEmail(value) {
  return emails.includes(adminEmail(value));
}

export function verifiedAdminIdentity(user) {
  return !!user && user.is_anonymous !== true && allowedAdminEmail(user.email) &&
    typeof user.email_confirmed_at === "string" &&
    Number.isFinite(Date.parse(user.email_confirmed_at));
}
