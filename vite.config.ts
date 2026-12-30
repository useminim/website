// Site de minim : pages statiques (vitrine, pages de compte), publiées sur
// GitHub Pages. Les pages de compte parlent directement à Supabase depuis le
// navigateur ; le site ne garde aucune donnée.

import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";

const page = (path: string) => resolve(import.meta.dirname, path);

/**
 * Politique de sécurité du contenu, ajoutée aux pages construites seulement
 * (le serveur de développement injecte des styles en ligne). Les pages ne
 * parlent qu'à elles-mêmes et à Supabase ; aucun script en ligne, aucune
 * ressource d'un tiers.
 */
function contentSecurityPolicy(supabaseUrl: string | undefined): Plugin {
  const connect = ["'self'", supabaseUrl ? new URL(supabaseUrl).origin : ""].join(" ").trim();
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  return {
    name: "minim-csp",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: policy },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    contentSecurityPolicy(
      loadEnv(mode, import.meta.dirname, "MINIM_SITE_").MINIM_SITE_SUPABASE_URL,
    ),
  ],
  // Port 3000 : c'est le `site_url` du Supabase local (supabase/config.toml du
  // dépôt de l'application), donc les liens des e-mails de Mailpit ouvrent
  // ce serveur.
  server: { port: 3000, strictPort: true },
  // Seules les variables `MINIM_SITE_*` vont dans les pages (adresse et clé
  // publique de Supabase) : rien d'autre de l'environnement n'y fuit.
  envPrefix: "MINIM_SITE_",
  build: {
    rollupOptions: {
      input: {
        accueil: page("index.html"),
        confirmation: page("compte/confirmation/index.html"),
        motDePasse: page("compte/mot-de-passe/index.html"),
        confidentialite: page("confidentialite/index.html"),
        mentions: page("mentions-legales/index.html"),
        introuvable: page("404.html"),
      },
    },
  },
}));
