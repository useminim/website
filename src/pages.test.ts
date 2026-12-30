// @vitest-environment happy-dom
//
// Pages de compte avec leur vrai HTML : le script est chargé comme dans le
// navigateur, Supabase est simulé par `fetch`.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabase = "https://projet.supabase.co";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const scripts = {
  confirmation: () => import("./confirmation.ts"),
  "mot-de-passe": () => import("./mot-de-passe.ts"),
};

/** Charge le corps de la page et son script, à l'adresse `search`. */
async function open(page: "confirmation" | "mot-de-passe", search: string): Promise<void> {
  const html = readFileSync(resolve(import.meta.dirname, `../compte/${page}/index.html`), "utf8");
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  window.history.replaceState(null, "", `/compte/${page}/${search}`);
  vi.resetModules();
  await scripts[page]();
}

const visible = () =>
  [...document.querySelectorAll<HTMLElement>("[data-state]")].filter((s) => !s.hidden);

/** Attend que l'état visible de la page soit `state`. */
async function waitForState(state: string): Promise<void> {
  await vi.waitFor(() => {
    expect(visible().map((s) => s.dataset.state)).toEqual([state]);
  });
}

const text = (id: string) => document.getElementById(id)?.textContent ?? "";

function type(id: string, value: string): void {
  const input = document.getElementById(id) as HTMLInputElement;
  input.value = value;
}

function submit(): void {
  const form = document.getElementById("formulaire") as HTMLFormElement;
  form.dispatchEvent(new Event("submit", { cancelable: true }));
}

let send: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  vi.stubEnv("MINIM_SITE_SUPABASE_URL", supabase);
  vi.stubEnv("MINIM_SITE_SUPABASE_ANON_KEY", "cle-publique");
  send = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", send);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const calls = () => send.mock.calls.map(([url, init]) => `${init?.method} ${url}`);

describe("email confirmation page", () => {
  it("uses the link only when the button is clicked, then signs out", async () => {
    send.mockImplementation(async (url) =>
      String(url).endsWith("/verify") ? json(200, { access_token: "jeton" }) : json(204, null),
    );
    await open("confirmation", "?token_hash=abc&type=email");

    await waitForState("pret");
    expect(window.location.search).toBe("");
    expect(send).not.toHaveBeenCalled();

    (document.getElementById("confirmer") as HTMLButtonElement).click();

    await waitForState("confirme");
    expect(calls()).toEqual([
      `POST ${supabase}/auth/v1/verify`,
      `POST ${supabase}/auth/v1/logout?scope=local`,
    ]);
  });

  it("explains an expired link", async () => {
    send.mockResolvedValue(json(403, { error_code: "otp_expired" }));
    await open("confirmation", "?token_hash=abc&type=email");

    (document.getElementById("confirmer") as HTMLButtonElement).click();

    await waitForState("erreur");
    expect(text("erreur")).toContain("a expiré");
  });

  it("rejects a page opened without a link", async () => {
    await open("confirmation", "");

    await waitForState("erreur");
    expect(text("erreur")).toContain("n'est pas valide");
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a password reset link", async () => {
    await open("confirmation", "?token_hash=abc&type=recovery");

    await waitForState("erreur");
  });
});

describe("new password page", () => {
  it("checks the password before using the link", async () => {
    await open("mot-de-passe", "?token_hash=abc&type=recovery");
    await waitForState("pret");

    type("mot-de-passe", "court1");
    submit();
    expect(text("probleme")).toContain("au moins 8 caractères");

    type("mot-de-passe", "sanschiffre");
    submit();
    expect(text("probleme")).toContain("une lettre et un chiffre");

    type("mot-de-passe", "nouveau2027");
    type("confirmation", "nouveau2028");
    submit();
    expect(text("probleme")).toContain("pas identiques");
    expect(document.getElementById("confirmation")?.getAttribute("aria-invalid")).toBe("true");

    expect(send).not.toHaveBeenCalled();
  });

  it("saves the new password, then signs out", async () => {
    send.mockImplementation(async (url) =>
      String(url).endsWith("/verify") ? json(200, { access_token: "jeton" }) : json(200, {}),
    );
    await open("mot-de-passe", "?token_hash=abc&type=recovery");
    await waitForState("pret");

    type("mot-de-passe", "nouveau2027");
    type("confirmation", "nouveau2027");
    submit();

    await waitForState("enregistre");
    expect(calls()).toEqual([
      `POST ${supabase}/auth/v1/verify`,
      `PUT ${supabase}/auth/v1/user`,
      `POST ${supabase}/auth/v1/logout?scope=local`,
    ]);
    expect((document.getElementById("mot-de-passe") as HTMLInputElement).value).toBe("");
  });

  it("lets the user try another password when Supabase refuses one", async () => {
    let attempts = 0;
    send.mockImplementation(async (url) => {
      if (String(url).endsWith("/verify")) {
        return json(200, { access_token: "jeton" });
      }
      if (String(url).endsWith("/user")) {
        attempts += 1;
        return attempts === 1 ? json(422, { error_code: "weak_password" }) : json(200, {});
      }
      return json(204, null);
    });
    await open("mot-de-passe", "?token_hash=abc&type=recovery");
    await waitForState("pret");

    type("mot-de-passe", "motdepasse1");
    type("confirmation", "motdepasse1");
    submit();
    await vi.waitFor(() => expect(text("probleme")).toContain("trop faible"));
    expect(visible().map((s) => s.dataset.state)).toEqual(["pret"]);

    type("mot-de-passe", "Autre-Phrase-2027");
    type("confirmation", "Autre-Phrase-2027");
    submit();

    await waitForState("enregistre");
    // Le lien n'a servi qu'une fois.
    expect(calls().filter((call) => call.endsWith("/verify"))).toHaveLength(1);
  });

  it("explains an invalid link", async () => {
    send.mockResolvedValue(json(403, { error_code: "otp_expired" }));
    await open("mot-de-passe", "?token_hash=abc&type=recovery");
    await waitForState("pret");

    type("mot-de-passe", "nouveau2027");
    type("confirmation", "nouveau2027");
    submit();

    await waitForState("erreur");
    expect(text("erreur")).toContain("a expiré");
  });
});
