// Page « Confirmer mon adresse e-mail » : le lien de l'e-mail d'inscription
// (ou de changement d'adresse) n'est utilisé qu'au clic sur le bouton.

import { element, messageOf, messages, show, start } from "./compte.ts";

const page = start(["email", "email_change"]);
const error = element<HTMLParagraphElement>("erreur");

if (page.kind === "ready") {
  const { client, link } = page;
  const button = element<HTMLButtonElement>("confirmer");
  show("pret");
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      const session = await client.verify(link);
      await client.signOut(session);
      show("confirme");
    } catch (failure) {
      error.textContent = messageOf(failure);
      show("erreur");
    }
  });
} else {
  error.textContent = page.kind === "no_link" ? messages.link_invalid : messages.unavailable;
  show("erreur");
}
