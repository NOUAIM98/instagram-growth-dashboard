// Maps Supabase auth errors to user-facing French messages (never shows raw error text).
export function loginErrorMessage(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === "invalid_credentials" || e?.message === "Invalid login credentials") {
    return "Email ou mot de passe incorrect.";
  }
  return "Connexion impossible. Réessayez.";
}
