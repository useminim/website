// Site vitrine minim : barre de navigation et scène « du désordre au rangement ».
// La scène suit le défilement : la pile de fichiers s'aligne, les noms changent,
// puis chaque fichier rejoint son dossier.

const nav = document.querySelector("[data-nav]");
const scene = document.querySelector("[data-scene]");

function updateNav() {
  if (window.scrollY > 8) {
    nav.dataset.scrolled = "";
  } else {
    delete nav.dataset.scrolled;
  }
}

// Section affichée : son lien du menu est mis en avant (aria-current).
// Une section compte comme affichée quand elle passe sous le tiers haut de l'écran.
const navLinks = [...document.querySelectorAll(".nav__links a")];
const spied = [...document.querySelectorAll("[data-spy]")];

function updateCurrentLink() {
  const line = nav.offsetHeight + window.innerHeight * 0.33;
  const current = spied.find((section) => {
    const rect = section.getBoundingClientRect();
    return rect.top <= line && rect.bottom > line;
  });
  const id = current?.dataset.spy;
  for (const link of navLinks) {
    if (link.hash === `#${id}`) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

// Menu sur petit écran : ouverture par le bouton, fermeture au choix d'un lien ou avec Échap.
const menuToggle = document.querySelector("[data-menu-toggle]");

function setMenu(open) {
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  nav.toggleAttribute("data-open", open);
}

menuToggle?.addEventListener("click", () => {
  setMenu(menuToggle.getAttribute("aria-expanded") !== "true");
});

for (const link of navLinks) {
  link.addEventListener("click", () => setMenu(false));
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && nav.hasAttribute("data-open")) {
    setMenu(false);
    menuToggle.focus();
  }
});

function onScroll() {
  updateNav();
  updateCurrentLink();
}

onScroll();
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", updateCurrentLink);

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (from, to, t) => from + (to - from) * t;
const ease = (t) => 1 - (1 - t) ** 3;
// Avancement d'une étape entre deux bornes de la progression globale.
const span = (p, start, end) => ease(clamp((p - start) / (end - start)));

// Positions de départ de la pile, en fraction de l'espace libre, et rotation en degrés.
const SCATTER = [
  [0.04, 0.12, -12],
  [0.66, 0.04, 9],
  [0.32, 0.3, -4],
  [0.78, 0.4, 13],
  [0.02, 0.56, 7],
  [0.5, 0.66, -9],
];

// Bornes des étapes, sur une progression de 0 à 1.
const ALIGN = [0.18, 0.42];
const RENAME = 0.46;
const FOLDERS_IN = 0.56;
const SORT = [0.62, 0.8];
const SORT_STAGGER = 0.03;
const STEP_BOUNDS = [ALIGN[0], RENAME, SORT[0]];

if (scene && document.documentElement.dataset.motion === "full") {
  const stage = scene.querySelector("[data-stage]");
  const sticky = scene.querySelector(".scene__sticky");
  const rule = scene.querySelector("[data-rule]");
  const files = [...scene.querySelectorAll("[data-file]")];
  const folders = [...scene.querySelectorAll("[data-folder]")];
  const steps = [...scene.querySelectorAll("[data-step]")];

  let layout = null;
  let frame = 0;

  // Mesure les positions cibles une fois, puis à chaque redimensionnement.
  function measure() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const fileWidth = files[0].offsetWidth;
    const fileHeight = files[0].offsetHeight;
    const top = rule.offsetHeight + 16;
    const room = height - top - files.length * fileHeight;
    const gap = clamp(room / (files.length - 1), -fileHeight * 0.35, 12);

    layout = files.map((file, index) => {
      const [fx, fy, rotation] = SCATTER[index];
      const folder = folders[Number(file.dataset.to)];
      return {
        scatter: {
          x: fx * (width - fileWidth),
          y: fy * (height - fileHeight),
          r: rotation,
        },
        column: {
          x: (width - fileWidth) / 2,
          y: top + index * (fileHeight + gap),
        },
        folder: {
          x: folder.offsetLeft + folder.offsetWidth / 2 - fileWidth / 2,
          y: folder.offsetTop + folder.offsetHeight / 2 - fileHeight / 2,
        },
      };
    });
  }

  function progress() {
    const rect = scene.getBoundingClientRect();
    const distance = scene.offsetHeight - sticky.offsetHeight;
    return clamp(-rect.top / distance);
  }

  function render() {
    frame = 0;
    const p = progress();
    const align = span(p, ALIGN[0], ALIGN[1]);

    const counts = folders.map(() => 0);

    files.forEach((file, index) => {
      const { scatter, column, folder } = layout[index];
      const start = SORT[0] + index * SORT_STAGGER;
      const sort = span(p, start, start + (SORT[1] - SORT[0]));
      // Petite dérive de la pile avant l'alignement, pour qu'elle vive au défilement.
      const drift = (1 - align) * p * 60 * (index % 2 ? -1 : 1);

      const x = lerp(lerp(scatter.x, column.x, align), folder.x, sort);
      const y = lerp(lerp(scatter.y + drift, column.y, align), folder.y, sort);
      const rotation = lerp(scatter.r, 0, align);
      const scale = lerp(1, 0.35, sort);

      file.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg) scale(${scale})`;
      file.style.opacity = String(1 - span(p, start + 0.08, start + 0.16));
      file.toggleAttribute("data-renamed", p > RENAME + index * 0.015);
      if (sort > 0.85) {
        counts[Number(file.dataset.to)] += 1;
      }
    });

    folders.forEach((folder, index) => {
      const count = counts[index];
      folder.querySelector("[data-count]").textContent = `${count} document${count > 1 ? "s" : ""}`;
    });

    rule.toggleAttribute("data-visible", p > ALIGN[0] + 0.06 && p < SORT[1] + 0.1);
    for (const folder of folders) {
      folder.toggleAttribute("data-visible", p > FOLDERS_IN);
    }

    const active = STEP_BOUNDS.filter((bound) => p >= bound).length;
    steps.forEach((step, index) => {
      step.toggleAttribute("data-active", index === active);
    });
  }

  function schedule() {
    if (!frame) {
      frame = requestAnimationFrame(render);
    }
  }

  measure();
  render();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", () => {
    measure();
    schedule();
  });
  // Les mesures dépendent de la police : on recalcule quand elle est chargée.
  document.fonts?.ready.then(() => {
    measure();
    schedule();
  });
}
