/** Thrown by the account actions with a friendly message; `code` lets the UI offer the right next step. */
export class AuthActionError extends Error {
  code: string | null;
  constructor(message: string, code: string | null) {
    super(message);
    this.name = "AuthActionError";
    this.code = code;
  }
}

/** Turns Supabase Auth errors into short, human messages. */
export function friendlyAuthError(err: unknown): { message: string; code: string | null } {
  const e = (err ?? {}) as { code?: string; message?: string; status?: number; name?: string };
  const code = e.code ?? null;
  const msg = (e.message ?? String(err)).toLowerCase();

  if (e.name === "TypeError" || msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("load failed"))
    return { code: "network", message: "Can't reach the sign-in service. Check your connection and try again." };
  switch (code) {
    case "invalid_credentials":
      return { code, message: "That email and password don't match. Try again, or reset your password." };
    case "email_not_confirmed":
      return { code, message: "Please confirm your email first. Check your inbox (and spam) for the link." };
    case "user_already_exists":
    case "email_exists":
      return { code, message: "There's already an account with that email. Sign in instead." };
    case "weak_password":
      return { code, message: "Choose a stronger password: at least 8 characters." };
    case "same_password":
      return { code, message: "That's your current password. Choose a new one." };
    case "over_email_send_rate_limit":
      return { code, message: "Too many emails sent just now. Wait a few minutes, then try again." };
    case "over_request_rate_limit":
      return { code, message: "Too many tries. Wait a minute, then try again." };
    case "email_address_invalid":
    case "validation_failed":
      return { code, message: "That email address doesn't look right." };
    case "signup_disabled":
      return { code, message: "New accounts are switched off right now." };
    case "provider_disabled":
      return { code, message: "Google sign-in isn't switched on yet. Use email for now." };
    case "flow_state_not_found":
    case "flow_state_expired":
    case "bad_code_verifier":
    case "pkce_code_verifier_not_found":
      return { code, message: "This sign-in link was opened in a different browser or has expired. If you were confirming your email, it's confirmed: just sign in here." };
    case "otp_expired":
      return { code, message: "That email link has expired. Ask for a new one." };
  }
  if (msg.includes("provider is not enabled")) return { code: "provider_disabled", message: "Google sign-in isn't switched on yet. Use email for now." };
  return { code, message: e.message || "Something went wrong with sign-in. Please try again." };
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
export const errorCode = (err: unknown) => (err && typeof err === "object" && "code" in err ? (err as { code: string | null }).code : null);
