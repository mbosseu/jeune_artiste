/* Jeune Artiste : recherche, tempo, ambiance, tonalité et tri de la page Beats.
   Les filtres Genre et Prix restent en CSS. Ce script ajoute ce que le CSS ne sait pas faire :
   chercher un mot, filtrer par plage de BPM et trier les cartes.
   Lien direct possible : beats.html?q=drill */
(() => {
  const form = document.getElementById("filtres");
  const liste = document.querySelector(".catalogue .beats");
  if (!form || !liste) return;

  const catalogue = liste.closest(".catalogue");
  const cartes = [...liste.querySelectorAll(".beat")];
  const champ = form.querySelector("#q");
  const tempo = form.querySelector("#tempo");
  const humeur = form.querySelector("#humeur");
  const cle = form.querySelector("#cle");
  const tri = form.querySelector("#tri");

  // « Ré mineur » et « re mineur » doivent donner le même résultat
  const simple = (texte) => texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  const index = new Map(cartes.map((carte) => [carte, simple([carte.querySelector("h2").textContent, carte.querySelector(".beat-infos p").textContent, carte.className, carte.dataset.humeur].join(" ")).replace(/[^a-z0-9]+/g, " ")]));

  const tempoOk = (bpm) => {
    if (tempo.value === "lent") return bpm < 100;
    if (tempo.value === "moyen") return bpm >= 100 && bpm < 130;
    if (tempo.value === "rapide") return bpm >= 130;
    return true;
  };

  const cleOk = (valeur) => {
    if (!cle.value) return true;
    if (cle.value === "mineur" || cle.value === "majeur") return valeur.endsWith(cle.value);
    return valeur === cle.value;
  };

  const ordres = {
    "prix-bas": (a, b) => a.dataset.prix - b.dataset.prix,
    "prix-haut": (a, b) => b.dataset.prix - a.dataset.prix,
    "bpm-bas": (a, b) => a.dataset.bpm - b.dataset.bpm,
    "bpm-haut": (a, b) => b.dataset.bpm - a.dataset.bpm,
  };

  function appliquer() {
    const mots = simple(champ.value).replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter(Boolean);
    for (const carte of cartes) {
      const ok = mots.every((mot) => (" " + index.get(carte)).includes(" " + mot)) && tempoOk(+carte.dataset.bpm) && (!humeur.value || carte.dataset.humeur === humeur.value) && cleOk(carte.dataset.cle);
      carte.classList.toggle("hors-recherche", !ok);
    }

    const ordre = ordres[tri.value] || ((a, b) => a.dataset.ordre - b.dataset.ordre);
    liste.append(...[...cartes].sort(ordre));

    // Les filtres Genre et Prix cachent aussi des cartes : on compte ce qui reste vraiment à l'écran
    const visibles = cartes.filter((carte) => getComputedStyle(carte).display !== "none").length;
    catalogue.classList.toggle("aucun-beat", visibles === 0);
  }

  form.addEventListener("input", appliquer);
  form.addEventListener("change", appliquer);
  form.addEventListener("reset", () => setTimeout(appliquer));
  form.addEventListener("submit", (e) => e.preventDefault());

  const depart = new URLSearchParams(location.search).get("q");
  if (depart) champ.value = depart;
  appliquer();
})();
