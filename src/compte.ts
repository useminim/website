// Éléments communs aux pages de compte : configuration, lien, messages.

import {
  AuthClient,
  AuthError,
  type AuthFailure,
  configFrom,
  type EmailLink,
  type LinkType,
  linkFrom,
} from "./auth.ts";

export const messages: Record<AuthFailure, string> = {
  link_invalid:
    "Ce lien n'est pas valide ou a déjà servi. Demandez-en un nouveau depuis l'application minim.",
  link_expired:
    "Ce lien a expiré : il n'est valable qu'une heure. Demandez-en un nouveau depuis l'application minim.",
  weak_password:
    "Ce mot de passe est trop faible ou figure dans une liste de mots de passe divulgués. Choisissez-en un autre.",
  same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
  rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
  offline: "Impossible de joindre le serveur. Vérifiez votre connexion à Internet, puis réessayez.",
  unavailable: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
};

/** Message d'une erreur quelconque. */
export function messageOf(error: unknown): string {
  return error instanceof AuthError ? messages[error.failure] : messages.unavailable;
}

/** Élément obligatoire de la page. */
export function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`Élément #${id} absent de la page.`);
  }
  return found as T;
}

/** Affiche un seul des états de la page (`data-state`), masque les autres. */
export function show(state: string): void {
  for (const section of document.querySelectorAll<HTMLElement>("[data-state]")) {
    section.hidden = section.dataset.state !== state;
  }
  const visible = document.querySelector<HTMLElement>(`[data-state="${state}"]`);
  visible?.querySelector<HTMLElement>("h1, h2, [tabindex='-1']")?.focus();
}

/** État de départ d'une page de compte. */
export type Start =
  | { kind: "ready"; client: AuthClient; link: EmailLink }
  | { kind: "no_link" }
  | { kind: "not_configured" };

/**
 * Client et lien de la page. Le lien est retiré de la barre d'adresse : il ne
 * reste ni dans l'historique ni dans une capture d'écran.
 */
export function start(accepted: readonly LinkType[]): Start {
  const link = linkFrom(window.location.search, accepted);
  window.history.replaceState(null, "", window.location.pathname);
  const config = configFrom(import.meta.env);
  if (config === null) {
    return { kind: "not_configured" };
  }
  if (link === null) {
    return { kind: "no_link" };
  }
  return { kind: "ready", client: new AuthClient(config), link };
}
