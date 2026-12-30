# Site de minim

Site de [minim](https://github.com/useminim/project), publié sur GitHub Pages à l'adresse https://useminim.com.

- `/` : la vitrine ;
- `/compte/confirmation/` : confirmation de l'adresse e-mail (inscription, changement d'adresse) ;
- `/compte/mot-de-passe/` : choix d'un nouveau mot de passe ;
- `/confidentialite/` et `/mentions-legales/` : textes de travail, à compléter et à faire valider avant la sortie (passages surlignés « à compléter »).

Pages statiques construites avec Vite et TypeScript, sans bibliothèque d'interface. Charte de la vitrine dans `src/vitrine.css` (indigo minim, lavande, police Plus Jakarta Sans sous licence OFL, servie depuis le site) ; les autres pages la reprennent et n'ajoutent que `src/pages.css`.

## Développement

Prérequis : Node 24 et pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev       # http://127.0.0.1:3000
pnpm lint      # Biome et TypeScript
pnpm test
pnpm build     # dist/
```

## Pages de compte

Les e-mails de Supabase (modèles dans `supabase/templates/` du dépôt de l'application) mènent à ces pages avec un `token_hash` à usage unique. La page n'utilise le lien **qu'au clic** : un antivirus de messagerie qui ouvre le lien pour l'analyser ne le consomme pas. Elle parle directement à Supabase Auth depuis le navigateur, puis révoque la session obtenue. Rien n'est gardé (ni stockage local, ni cookie), le lien est retiré de la barre d'adresse et ne fuit pas par l'en-tête `Referer`.

Les pages construites ont une politique de sécurité du contenu stricte : aucun script en ligne, aucune ressource d'un tiers, requêtes limitées au projet Supabase.

Pour les essayer avec le Supabase local (`pnpm backend:start` dans le dépôt de l'application), créer `.env.local` (ignoré par git) :

```bash
MINIM_SITE_SUPABASE_URL=http://127.0.0.1:54321
MINIM_SITE_SUPABASE_ANON_KEY=<clé publique affichée par pnpm backend:start>
```

Le port 3000 est le `site_url` du Supabase local : les liens des e-mails reçus dans Mailpit (http://127.0.0.1:54324) ouvrent `pnpm dev`. Seules les variables `MINIM_SITE_*` vont dans les pages.

## Publication

Chaque merge sur `main` publie le site (`.github/workflows/deploy.yml`), construit avec les variables du dépôt `MINIM_SITE_SUPABASE_URL` et `MINIM_SITE_SUPABASE_ANON_KEY` : l'adresse et la clé **publique** du projet Supabase. Sans elles, rien n'est publié.

Mise en place (une fois) :

1. **DNS du domaine** :
   - `@` : enregistrements `A` vers `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` et `AAAA` vers `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153` ;
   - `www` : `CNAME` vers `useminim.github.io`.
2. **Vérifier le domaine** dans l'organisation GitHub (Settings → Pages → Add a domain, enregistrement `TXT` indiqué par GitHub) : personne d'autre ne peut alors publier une page GitHub sous ce domaine.
3. **Pages** (Settings du dépôt → Pages) : source « GitHub Actions », domaine personnalisé `useminim.com`, puis « Enforce HTTPS » une fois le certificat émis.
4. **Variables** (Settings → Secrets and variables → Actions → Variables) : `MINIM_SITE_SUPABASE_URL` et `MINIM_SITE_SUPABASE_ANON_KEY`, puis relancer le workflow « Deploy ».

La configuration de Supabase (URL du site, modèles d'e-mails, envoi par Brevo) est décrite dans `supabase/README.md` du dépôt de l'application.
