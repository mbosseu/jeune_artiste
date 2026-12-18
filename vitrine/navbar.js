/* Jeune Artiste : barre de navigation commune (en-tête et dock mobile).
   Une seule source pour toutes les pages : on modifie les liens ici, pas dans chaque page.
   Utilisation : <script src="navbar.js"></script> à l'endroit où doit apparaître l'en-tête. */
(() => {
  const page = location.pathname.split("/").pop() || "index.html";
  const accueil = page === "index.html";
  /* Sur l'accueil, les liens restent sur la page ; ailleurs, ils y renvoient. */
  const section = (id) => (accueil ? "#" : "index.html#") + id;
  const actif = (fichier) => (page === fichier ? ' aria-current="page"' : "");

  const icones = {
    talents: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
    beats: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    defis: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    studio: '<path d="M6 4v16M12 4v16M18 4v16M4 9h4M10 15h4M16 8h4"/>',
    compte: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/>',
  };
  const icone = (nom) => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">${icones[nom]}</svg>`;

  const liens = [
    { nom: "Talents", href: accueil ? "#talents" : "talents.html", fichier: "talents.html", icone: "talents" },
    { nom: "Beats", href: accueil ? "#beats" : "beats.html", fichier: "beats.html", icone: "beats" },
    { nom: "Beatmakers", href: section("vendre") },
    { nom: "Défis", href: section("defis"), icone: "defis" },
    { nom: "Studio", href: section("studio"), icone: "studio" },
  ];

  const entete = `
<header class="nav verre">
  <a class="logo affiche" href="${accueil ? "#contenu" : "index.html"}" aria-label="Jeune Artiste, accueil"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 9h4v6H2zM8 3h4v18H8zM14 7h4v10h-4zM20 10h3v4h-3z"/></svg>Jeune Artiste</a>
  <nav class="nav-liens" aria-label="Menu principal">
    ${liens.map((l) => `<a href="${l.href}"${l.fichier ? actif(l.fichier) : ""}>${l.nom}</a>`).join("\n    ")}
  </nav>
  <div class="nav-fin">
    <a class="lien" href="connexion.html">Se connecter</a>
    <a class="btn btn-ligne btn-petit" href="inscription.html">S'inscrire</a>
  </div>
</header>

<nav class="dock verre" aria-label="Menu mobile">
  ${liens.filter((l) => l.icone).map((l) => `<a href="${l.href}"${l.fichier ? actif(l.fichier) : ""}>${icone(l.icone)}${l.nom}</a>`).join("\n  ")}
  <a href="connexion.html">${icone("compte")}Compte</a>
</nav>`; /* « Compte » : sur téléphone, l'en-tête cache « Se connecter » ; le dock le garde à portée de pouce */

  document.currentScript.insertAdjacentHTML("beforebegin", entete);
})();
