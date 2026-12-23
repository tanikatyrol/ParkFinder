/** Plain-language versions of Supabase Auth errors. */
export function authErrorMessage(error: { code?: string; message: string; name?: string; status?: number }): string {
  if (/service unavailable/i.test(error.message)) {
    return "Accounts are unavailable at the moment. Please try again later.";
  }
  // The library gives server errors the same type as a lost connection, so look
  // at these first: a failed email is nothing to do with the user's signal.
  if (/error sending .*mail/i.test(error.message)) {
    return "We couldn't send the email. Please try again later.";
  }
  if ((error.status ?? 0) >= 500) {
    return "The server had a problem. Please try again in a moment.";
  }
  if (error.name === "AuthRetryableFetchError" || /failed to fetch|load failed|networkerror/i.test(error.message)) {
    return "Couldn't reach the server. Check your internet connection and try again.";
  }
  switch (error.code) {
    case "invalid_credentials":
      return "That email or password doesn't match. Try again, or reset your password.";
    case "email_not_confirmed":
      return "Please confirm your email first — open the link we sent you.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Try signing in.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "email_address_not_authorized":
      return "The server can't email this address yet. The app owner needs to set up email (see the README) or turn off email confirmation.";
    case "signup_disabled":
      return "New sign-ups are turned off.";
    case "same_password":
      return "Choose a password you haven't used here before.";
    default:
      return error.message;
  }
}

/**
 * Errors from email links and Google sign-in arrive in the address bar,
 * e.g. #error_code=otp_expired.
 */
export function linkError(hash: string, fromGoogle = false): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (!["error", "error_code", "error_description"].some((name) => params.has(name))) return null;
  // Never show the address-bar text itself: anyone can write a link with any message.
  if (params.get("error_code") === "otp_expired") {
    return "That email link has expired or was already used. Request a new one below.";
  }
  // Email-link errors always carry a code. Pressing Cancel at Google doesn't.
  if (fromGoogle || !params.has("error_code")) return "Google sign-in didn't finish. Please try again.";
  return "That email link didn't work. Please request a new one below.";
}
