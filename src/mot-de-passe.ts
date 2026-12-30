// Page « Choisir un nouveau mot de passe » : le lien de l'e-mail de
// réinitialisation n'est utilisé qu'à l'envoi d'un mot de passe valable.

import { AuthError, passwordProblem } from "./auth.ts";
import { element, messageOf, messages, show, start } from "./compte.ts";

const page = start(["recovery"]);
const error = element<HTMLParagraphElement>("erreur");

const problems = {
  too_short: "Le mot de passe doit contenir au moins 8 caractères.",
  letters_digits: "Le mot de passe doit contenir au moins une lettre et un chiffre.",
  mismatch: "Les deux mots de passe ne sont pas identiques.",
};

if (page.kind === "ready") {
  const { client, link } = page;
  const form = element<HTMLFormElement>("formulaire");
  const password = element<HTMLInputElement>("mot-de-passe");
  const confirmation = element<HTMLInputElement>("confirmation");
  const submit = element<HTMLButtonElement>("enregistrer");
  const problem = element<HTMLParagraphElement>("probleme");
  // Session obtenue avec le lien : gardée en mémoire pour réessayer si
  // Supabase refuse le mot de passe, car le lien ne sert qu'une fois.
  let session: Awaited<ReturnType<typeof client.verify>> | null = null;

  const report = (text: string | null, field: HTMLInputElement = password) => {
    problem.textContent = text ?? "";
    problem.hidden = text === null;
    password.removeAttribute("aria-invalid");
    confirmation.removeAttribute("aria-invalid");
    if (text !== null) {
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  };

  show("pret");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const local = passwordProblem(password.value);
    if (local !== null) {
      report(problems[local]);
      return;
    }
    if (password.value !== confirmation.value) {
      report(problems.mismatch, confirmation);
      return;
    }
    report(null);
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    try {
      session ??= await client.verify(link);
      await client.updatePassword(session, password.value);
      await client.signOut(session);
      form.reset();
      show("enregistre");
    } catch (failure) {
      const text = messageOf(failure);
      // Mot de passe refusé : la session reste valable, on peut réessayer.
      const refused =
        failure instanceof AuthError &&
        (failure.failure === "weak_password" || failure.failure === "same_password");
      if (session !== null && refused) {
        report(text);
      } else {
        error.textContent = text;
        show("erreur");
      }
    } finally {
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
    }
  });
} else {
  error.textContent = page.kind === "no_link" ? messages.link_invalid : messages.unavailable;
  show("erreur");
}
