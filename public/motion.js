// Active la scène animée avant le premier affichage, sauf si le système
// demande de réduire les animations. Script classique (pas un module) chargé
// dans <head> : la politique de sécurité interdit les scripts en ligne.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.documentElement.dataset.motion = "full";
}
