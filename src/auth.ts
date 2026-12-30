// Appels à Supabase Auth depuis les pages de compte : confirmer une adresse
// e-mail, choisir un nouveau mot de passe. Les liens des e-mails portent un
// `token_hash` (modèles de supabase/templates) que la page échange contre
// une session, seulement quand l'utilisateur clique : un antivirus qui ouvre
// le lien pour l'analyser ne le consomme donc pas.
//
// Aucun jeton n'est gardé (ni stockage local, ni cookie) : la session ne vit
// que le temps de l'opération, puis elle est révoquée.

/** Adresse du projet Supabase et clé publique, fixées au build. */
export interface AuthConfig {
  url: string;
  anonKey: string;
}

/** Lien reçu par e-mail : un jeton à usage unique et son type. */
export interface EmailLink {
  tokenHash: string;
  type: LinkType;
}

/** Types de liens acceptés par chaque page. */
export type LinkType = "email" | "email_change" | "recovery";

/** Ce qui peut mal tourner, traduit en messages par les pages. */
export type AuthFailure =
  | "link_invalid"
  | "link_expired"
  | "weak_password"
  | "same_password"
  | "rate_limited"
  | "offline"
  | "unavailable";

export class AuthError extends Error {
  constructor(readonly failure: AuthFailure) {
    super(failure);
    this.name = "AuthError";
  }
}

/** Configuration lue au build ; `null` si le site a été construit sans. */
export function configFrom(env: Record<string, string | undefined>): AuthConfig | null {
  const url = env.MINIM_SITE_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const anonKey = env.MINIM_SITE_SUPABASE_ANON_KEY?.trim();
  return url && anonKey ? { url, anonKey } : null;
}

/** Lit le lien dans l'adresse de la page, ou `null` s'il manque ou n'est pas attendu ici. */
export function linkFrom(search: string, accepted: readonly LinkType[]): EmailLink | null {
  const params = new URLSearchParams(search);
  const tokenHash = params.get("token_hash")?.trim();
  const type = params.get("type") as LinkType | null;
  if (!tokenHash || type === null || !accepted.includes(type)) {
    return null;
  }
  return { tokenHash, type };
}

/**
 * Règles du projet Supabase (supabase/config.toml) : 8 caractères au moins,
 * dont au moins une lettre et un chiffre. Vérifiées avant d'utiliser le lien,
 * qui ne sert qu'une fois.
 */
export function passwordProblem(password: string): "too_short" | "letters_digits" | null {
  if (password.length < 8) {
    return "too_short";
  }
  if (!/\p{L}/u.test(password) || !/\p{N}/u.test(password)) {
    return "letters_digits";
  }
  return null;
}

interface Session {
  accessToken: string;
}

type Fetch = typeof fetch;

/** Client minimal de Supabase Auth (API REST `/auth/v1`). */
export class AuthClient {
  constructor(
    private readonly config: AuthConfig,
    private readonly send: Fetch = (input, init) => fetch(input, init),
  ) {}

  /** Échange le lien contre une session : le lien ne peut plus resservir. */
  async verify(link: EmailLink): Promise<Session> {
    const body = await this.request("verify", {
      method: "POST",
      body: JSON.stringify({ type: link.type, token_hash: link.tokenHash }),
    });
    const accessToken = (body as { access_token?: unknown } | null)?.access_token;
    if (typeof accessToken !== "string" || accessToken === "") {
      throw new AuthError("unavailable");
    }
    return { accessToken };
  }

  /** Remplace le mot de passe du compte de la session. */
  async updatePassword(session: Session, password: string): Promise<void> {
    await this.request("user", {
      method: "PUT",
      body: JSON.stringify({ password }),
      token: session.accessToken,
    });
  }

  /** Révoque la session sur ce navigateur ; un échec n'empêche rien. */
  async signOut(session: Session): Promise<void> {
    await this.request("logout?scope=local", {
      method: "POST",
      token: session.accessToken,
    }).catch(() => undefined);
  }

  private async request(
    path: string,
    { method, body, token }: { method: string; body?: string; token?: string },
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      apikey: this.config.anonKey,
      "Content-Type": "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    let response: Response;
    try {
      response = await this.send(`${this.config.url}/auth/v1/${path}`, {
        method,
        headers,
        body,
        // Le lien ne doit pas fuir vers Supabase par l'en-tête Referer.
        referrerPolicy: "no-referrer",
        credentials: "omit",
      });
    } catch {
      throw new AuthError("offline");
    }
    const content: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new AuthError(failureOf(response.status, content));
    }
    return content;
  }
}

/** Traduit une erreur de Supabase Auth (champ `error_code`, ou `code` ancien). */
export function failureOf(status: number, content: unknown): AuthFailure {
  const body = (content ?? {}) as { error_code?: unknown; code?: unknown };
  const code = typeof body.error_code === "string" ? body.error_code : String(body.code ?? "");
  switch (code) {
    case "otp_expired":
      return "link_expired";
    case "weak_password":
      return "weak_password";
    case "same_password":
      return "same_password";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rate_limited";
    case "bad_jwt":
    case "session_not_found":
    case "user_not_found":
    case "validation_failed":
      return "link_invalid";
  }
  if (status === 429) {
    return "rate_limited";
  }
  if (status === 401 || status === 403 || status === 404 || status === 400 || status === 422) {
    return "link_invalid";
  }
  return "unavailable";
}
