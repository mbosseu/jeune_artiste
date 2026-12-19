/* Jeune Artiste : les duels à l'aveugle.
   Deux extraits sans nom, on choisit, puis on dévoile qui chante. Pour voter pour son artiste,
   un fan juge d'abord des inconnus (« Trois inconnus d'abord »).
   Toutes les données passent par une « source » : le manifeste local aujourd'hui, le serveur
   ensuite. La page ne montre jamais un chiffre qu'elle n'a pas : sans données de la foule,
   elle le dit. Le mode démo (?demo=1) n'est lié nulle part et s'affiche comme tel. */
(() => {
  "use strict";

  const $ = (sel, racine = document) => racine.querySelector(sel);
  const $$ = (sel, racine = document) => [...racine.querySelectorAll(sel)];
  const params = new URLSearchParams(location.search);
  const SLUG = /^[a-z0-9-]{1,80}$/;

  const DEMO = params.get("demo") === "1";
  const POUR = SLUG.test(params.get("pour") || "") ? params.get("pour") : null;
  /* L'essai compare trois duels à un seul : ?variante=1 donne la version courte. */
  const PEAGE = params.get("variante") === "1" ? 1 : 3;
  const ECOUTE_MIN = 8;   // secondes de chaque son avant de pouvoir choisir
  const DUREE_MAX = 15;   // un extrait s'arrête là, même si le fichier est plus long
  const CLE = DEMO ? "ja-duels-demo" : "ja-duels";

  const page = $(".duels");
  if (!page) return;
  const annonce = $("#annonce");
  const dire = (texte) => { annonce.textContent = ""; requestAnimationFrame(() => { annonce.textContent = texte; }); };

  /* ---------- Mémoire de l'appareil (prototype : le serveur la remplacera) ---------- */
  const memoire = {
    lire() { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } },
    ecrire(etat) { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage plein ou bloqué : on continue sans */ } },
  };
  const aujourdHui = () => new Date().toISOString().slice(0, 10);

  /* ---------- Les sources de données ---------- */
  /* Manifeste : duels/manifeste.json, rempli à la main tant que le serveur n'existe pas. */
  const sourceManifeste = {
    nom: "manifeste",
    async extraits() {
      const reponse = await fetch("duels/manifeste.json", { cache: "no-cache" });
      if (!reponse.ok) throw new Error("manifeste introuvable");
      const donnees = await reponse.json();
      this.ouverture = donnees.ouverture || null;
      return (donnees.extraits || []).filter((e) => SLUG.test(e.slug || "") && e.extrait);
    },
    /* Sans serveur, la page n'invente pas la foule. */
    async foule() { return null; },
    async classements() { return null; },
  };

  /* Démo : les talents fictifs de la vitrine, un son de synthèse, une foule simulée. */
  /* Les mêmes talents fictifs que talents.html : mêmes noms, mêmes villes, mêmes photos. */
  const ROSTER_DEMO = [
    { slug: "lyna-blu", artiste: "Lyna Blu", ville: "Dakar", scene: "senegal", genre: "Chant", photo: "images/talent-lyna.webp" },
    { slug: "dex-akwa", artiste: "Dex Akwa", ville: "Douala", scene: "cameroun", genre: "Rap", photo: "images/talent-dex.webp" },
    { slug: "ryko-225", artiste: "Ryko 225", ville: "Abidjan", scene: "cote-ivoire", genre: "Rap", photo: "images/talent-ryko.webp" },
    { slug: "mira-sol", artiste: "Mira Sol", ville: "Kinshasa", scene: "rdc", genre: "Chant", photo: "images/talent-mira.webp" },
    { slug: "ezra-nuit", artiste: "Ezra Nuit", ville: "Johannesburg", scene: "afrique-du-sud", genre: "Chant", photo: "images/talent-ezra.webp" },
    { slug: "kairo", artiste: "Kaïro", ville: "Casablanca", scene: "maroc", genre: "Rap", photo: "images/talent-kairo.webp" },
    { slug: "awa-grave", artiste: "Awa Grave", ville: "Dakar", scene: "senegal", genre: "Chant", photo: "images/talent-awa.webp" },
  ];
  const hacher = (texte) => [...texte].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
  const sourceDemo = {
    nom: "demo",
    async extraits() { return ROSTER_DEMO.map((r) => ({ ...r, titre: "Extrait de démo", extrait: "synthese:" + r.slug })); },
    async foule(duel, choix) {
      const base = 30 + (hacher(duel.a.slug + duel.b.slug) % 41);   // 30 à 70 % pour A
      const partA = choix === "a" ? base : 100 - base;
      return { part: partA, votants: 120 + (hacher(duel.b.slug) % 900) };
    },
    async classements() {
      const lignes = ROSTER_DEMO.map((r) => ({ ...r, victoires: 40 + (hacher(r.slug) % 45), voix: 50 + (hacher(r.slug + "v") % 400) }));
      return {
        aveugle: [...lignes].sort((x, y) => y.victoires - x.victoires),
        soutien: [...lignes].sort((x, y) => y.voix - x.voix),
      };
    },
  };
  const source = DEMO ? sourceDemo : sourceManifeste;

  /* ---------- Les lecteurs : un fichier audio, ou un son de synthèse en démo ---------- */
  let contexteAudio = null;
  const lecteurFichier = (src) => {
    const audio = new Audio();
    audio.preload = "none";
    audio.src = src;
    return {
      prechauffer() { audio.preload = "auto"; audio.load(); },
      jouer() { audio.currentTime = Math.min(audio.currentTime, DUREE_MAX - 0.5); return audio.play(); },
      pause() { audio.pause(); },
      position: () => audio.currentTime,
      duree: () => Math.min(DUREE_MAX, audio.duration || DUREE_MAX),
      arreter() { audio.pause(); audio.currentTime = 0; },
      ecouter(type, fn) { audio.addEventListener(type, fn); },
      element: audio,
    };
  };
  /* Démo seulement : une petite boucle d'accords, différente pour chaque talent. */
  const lecteurSynthese = (graine) => {
    let debut = 0, ecoule = 0, noeuds = [], minuteur = 0;
    const ecouteurs = { timeupdate: [], ended: [], playing: [], pause: [] };
    const emettre = (type) => ecouteurs[type].forEach((fn) => fn());
    const notes = [0, 3, 5, 7, 10, 12].map((n) => 220 * 2 ** ((n + (hacher(graine) % 7)) / 12));
    const tempo = 0.32 + (hacher(graine + "t") % 20) / 100;
    const planifier = () => {
      const t0 = contexteAudio.currentTime;
      const reste = DUREE_MAX - ecoule;
      for (let t = 0; t < reste; t += tempo) {
        const osc = contexteAudio.createOscillator(), gain = contexteAudio.createGain();
        osc.type = "triangle";
        osc.frequency.value = notes[Math.floor((t + ecoule) / tempo) % notes.length];
        gain.gain.setValueAtTime(0.0001, t0 + t);
        gain.gain.exponentialRampToValueAtTime(0.12, t0 + t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + t + tempo * 0.9);
        osc.connect(gain).connect(contexteAudio.destination);
        osc.start(t0 + t); osc.stop(t0 + t + tempo);
        noeuds.push(osc);
      }
    };
    const couper = () => { noeuds.forEach((n) => { try { n.stop(); } catch { /* déjà arrêté */ } }); noeuds = []; clearInterval(minuteur); };
    return {
      prechauffer() {},
      jouer() {
        contexteAudio ||= new (window.AudioContext || window.webkitAudioContext)();
        if (ecoule >= DUREE_MAX) ecoule = 0;
        debut = contexteAudio.currentTime - ecoule;
        planifier();
        emettre("playing");
        minuteur = setInterval(() => {
          ecoule = contexteAudio.currentTime - debut;
          emettre("timeupdate");
          if (ecoule >= DUREE_MAX) { couper(); ecoule = DUREE_MAX; emettre("ended"); }
        }, 200);
        return contexteAudio.resume();
      },
      pause() { if (contexteAudio) ecoule = contexteAudio.currentTime - debut; couper(); emettre("pause"); },
      position: () => ecoule,
      duree: () => DUREE_MAX,
      arreter() { couper(); ecoule = 0; },
      ecouter(type, fn) { ecouteurs[type]?.push(fn); },
    };
  };
  const creerLecteur = (extrait) => (extrait.extrait.startsWith("synthese:") ? lecteurSynthese(extrait.slug) : lecteurFichier(extrait.extrait));

  /* ---------- Le tirage des duels ---------- */
  const melanger = (liste) => {
    const copie = [...liste];
    for (let i = copie.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
  };
  /* Deux scènes face à face quand c'est possible, jamais l'artiste qu'on vient soutenir. */
  const tirerDuels = (extraits, combien) => {
    const candidats = melanger(extraits.filter((e) => e.slug !== POUR));
    const duels = [];
    const pris = new Set();
    for (const a of candidats) {
      if (duels.length >= combien) break;
      if (pris.has(a.slug)) continue;
      const b = candidats.find((c) => !pris.has(c.slug) && c.slug !== a.slug && c.scene !== a.scene)
        || candidats.find((c) => !pris.has(c.slug) && c.slug !== a.slug);
      if (!b) break;
      pris.add(a.slug); pris.add(b.slug);
      duels.push(Math.random() < 0.5 ? { a, b } : { a: b, b: a });
    }
    return duels;
  };

  /* ---------- L'état de la session ---------- */
  const session = {
    extraits: [],
    duels: [],
    index: 0,
    resultats: [],          // { duel, choix, foule }
    artiste: null,          // l'artiste que le fan vient soutenir
  };

  const ecrans = $$(".ecran", page);
  const montrer = (nom) => {
    page.dataset.etat = nom;
    ecrans.forEach((e) => { e.hidden = e.dataset.ecran !== nom; });
    const titre = $(`[data-ecran="${nom}"] [data-titre]`, page);
    if (titre) { titre.setAttribute("tabindex", "-1"); titre.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  /* ---------- L'accueil ---------- */
  const preparerAccueil = () => {
    const titre = $("[data-accueil-titre]", page);
    const texte = $("[data-accueil-texte]", page);
    const bouton = $("[data-commencer]", page);
    const n = Math.min(PEAGE, session.duels.length);
    const mots = n > 1 ? `${n} duels` : "un duel";
    const duree = n > 1 ? "une minute" : "vingt secondes";
    if (session.artiste) {
      titre.textContent = `${session.artiste.artiste} compte sur ta voix.`;
      texte.textContent = `Avant de voter, juge ${mots} à l'aveugle entre d'autres artistes : ${duree}, presque pas de données.`;
      bouton.textContent = "Écouter le premier duel";
    } else {
      titre.textContent = "Deux sons. Pas de nom. Ton oreille décide.";
      texte.textContent = `Écoute ${mots} sans savoir qui chante, choisis, puis découvre qui c'était.`;
      bouton.textContent = "Commencer";
    }
    $("[data-regle-peage]", page).textContent = n > 1
      ? `Pour voter pour un artiste, on juge d'abord ${n} duels entre d'autres artistes.`
      : "Pour voter pour un artiste, on juge d'abord un duel entre deux autres artistes.";
  };

  /* ---------- Un duel ---------- */
  let lecteurs = { a: null, b: null };
  let ecoute = { a: 0, b: 0 };

  const carte = (cote) => $(`.son[data-cote="${cote}"]`, page);
  const formatTemps = (s) => `0:${String(Math.max(0, Math.floor(s))).padStart(2, "0")}`;

  const majCarte = (cote) => {
    const c = carte(cote), lecteur = lecteurs[cote];
    const position = Math.min(lecteur.position(), DUREE_MAX);
    ecoute[cote] = Math.max(ecoute[cote], position);
    c.style.setProperty("--progres", (position / lecteur.duree()).toFixed(3));
    $(".son-temps", c).textContent = formatTemps(position);
    const pret = ecoute.a >= ECOUTE_MIN && ecoute.b >= ECOUTE_MIN;
    $$(".son-choix", page).forEach((b) => { b.disabled = !pret; });
    $("[data-consigne]", page).textContent = pret
      ? "Choisis celui qui te fait le plus d'effet."
      : `Écoute les deux sons au moins ${ECOUTE_MIN} secondes pour pouvoir choisir.`;
  };

  const arreterTout = () => ["a", "b"].forEach((cote) => {
    lecteurs[cote]?.pause();
    carte(cote).classList.remove("joue");
    $(".son-ecoute", carte(cote)).setAttribute("aria-pressed", "false");
  });

  const jouer = (cote) => {
    const lecteur = lecteurs[cote];
    const autre = cote === "a" ? "b" : "a";
    lecteurs[autre]?.pause();
    carte(autre).classList.remove("joue");
    $(".son-ecoute", carte(autre)).setAttribute("aria-pressed", "false");
    if (lecteur.position() >= DUREE_MAX - 0.3) lecteur.arreter();
    Promise.resolve(lecteur.jouer()).catch(() => dire("Le son ne démarre pas. Touche encore le bouton."));
    carte(cote).classList.add("joue");
    $(".son-ecoute", carte(cote)).setAttribute("aria-pressed", "true");
    dire(`Son ${cote === "a" ? 1 : 2} en lecture.`);
  };

  const brancherLecteur = (cote) => {
    const lecteur = lecteurs[cote];
    lecteur.ecouter("timeupdate", () => {
      majCarte(cote);
      if (lecteur.position() >= DUREE_MAX) { lecteur.pause(); finEcoute(cote); }
    });
    lecteur.ecouter("ended", () => finEcoute(cote));
  };

  /* Quand le son 1 finit, le son 2 enchaîne s'il n'a pas encore été écouté. */
  const finEcoute = (cote) => {
    carte(cote).classList.remove("joue");
    $(".son-ecoute", carte(cote)).setAttribute("aria-pressed", "false");
    majCarte(cote);
    const autre = cote === "a" ? "b" : "a";
    if (ecoute[autre] < ECOUTE_MIN) jouer(autre);
  };

  const ouvrirDuel = () => {
    const duel = session.duels[session.index];
    arreterTout();
    ["a", "b"].forEach((cote) => { lecteurs[cote]?.arreter(); });
    lecteurs = { a: creerLecteur(duel.a), b: creerLecteur(duel.b) };
    ecoute = { a: 0, b: 0 };
    ["a", "b"].forEach((cote) => {
      const c = carte(cote);
      c.classList.remove("joue", "gagne", "perd", "devoile");
      c.style.setProperty("--progres", 0);
      $(".son-temps", c).textContent = "0:00";
      $(".son-identite", c).hidden = true;
      lecteurs[cote].prechauffer();
      brancherLecteur(cote);
    });
    $(".duel-compteur", page).textContent = `Duel ${session.index + 1} sur ${session.duels.length}`;
    $(".duel-points", page).replaceChildren(...session.duels.map((_, i) => {
      const point = document.createElement("span");
      if (i < session.index) point.className = "fait";
      else if (i === session.index) point.className = "actuel";
      return point;
    }));
    $("[data-suite]", page).hidden = true;
    $(".foule", page).hidden = true;
    majCarte("a"); majCarte("b");
    montrer("duel");
    /* Le duel suivant se charge pendant qu'on écoute celui-ci. */
    const prochain = session.duels[session.index + 1];
    if (prochain) setTimeout(() => { creerLecteur(prochain.a).prechauffer(); creerLecteur(prochain.b).prechauffer(); }, 4000);
  };

  const remplirIdentite = (cote, extrait) => {
    const bloc = $(".son-identite", carte(cote));
    $("img", bloc).src = extrait.photo || "images/artiste-900.webp";
    $("img", bloc).alt = extrait.artiste;
    $(".son-nom", bloc).textContent = extrait.artiste;
    $(".son-lieu", bloc).textContent = [extrait.ville, extrait.genre].filter(Boolean).join(" · ");
    const liens = $(".son-liens", bloc);
    liens.replaceChildren();
    const services = { spotify: "Spotify", audiomack: "Audiomack", boomplay: "Boomplay", youtube: "YouTube", apple: "Apple Music", deezer: "Deezer" };
    Object.entries(extrait.liens || {}).forEach(([cle, url]) => {
      if (!services[cle] || !/^https:\/\//.test(url)) return;
      const a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener";
      a.textContent = services[cle];
      a.dataset.service = cle;
      a.addEventListener("click", () => noter("clic", { slug: extrait.slug, service: cle }));
      liens.append(a);
    });
    bloc.hidden = false;
  };

  const choisir = async (cote) => {
    const duel = session.duels[session.index];
    arreterTout();
    $$(".son-choix", page).forEach((b) => { b.disabled = true; });
    const choix = cote;
    const gagnant = duel[choix], perdant = duel[choix === "a" ? "b" : "a"];
    carte(choix).classList.add("gagne");
    carte(choix === "a" ? "b" : "a").classList.add("perd");
    remplirIdentite("a", duel.a);
    remplirIdentite("b", duel.b);
    ["a", "b"].forEach((c) => carte(c).classList.add("devoile"));
    noter("choix", { gagnant: gagnant.slug, perdant: perdant.slug });

    let foule = null;
    try { foule = await source.foule(duel, choix); } catch { foule = null; }
    session.resultats.push({ duel, choix, foule });
    const bloc = $(".foule", page);
    if (foule) {
      $(".foule-part", bloc).textContent = `${foule.part} %`;
      $(".foule-texte", bloc).textContent = foule.part >= 50 ? "ont choisi comme toi." : "seulement ont choisi comme toi : ton oreille va contre la foule.";
      bloc.style.setProperty("--part", foule.part / 100);
    } else {
      $(".foule-part", bloc).textContent = "";
      $(".foule-texte", bloc).textContent = "Ton choix est compté. L'avis de la foule s'affichera dès l'ouverture des duels.";
      bloc.style.setProperty("--part", 0);
    }
    bloc.hidden = false;
    dire(`Choix enregistré. Le son ${cote === "a" ? 1 : 2} était ${gagnant.artiste}, de ${gagnant.ville}.`);

    const suite = $("[data-suite]", page);
    const dernier = session.index + 1 >= session.duels.length;
    suite.textContent = dernier ? (session.artiste ? `Débloquer ma voix pour ${session.artiste.artiste}` : "Voir mon résultat") : "Duel suivant";
    suite.hidden = false;
    suite.focus({ preventScroll: true });
  };

  /* ---------- La voix du jour ---------- */
  const preparerVote = () => {
    const etat = memoire.lire();
    const deja = etat.votes?.[session.artiste.slug] === aujourdHui();
    $("[data-vote-nom]", page).textContent = session.artiste.artiste;
    $("[data-vote-photo]", page).src = session.artiste.photo || "images/artiste-900.webp";
    $("[data-vote-photo]", page).alt = session.artiste.artiste;
    const bouton = $("[data-voter]", page);
    bouton.disabled = deja;
    bouton.textContent = deja ? "Ta voix d'aujourd'hui est déjà comptée" : `Voter pour ${session.artiste.artiste}`;
    $("[data-vote-note]", page).textContent = deja
      ? "Une voix par jour et par artiste. Reviens demain, ou juge d'autres duels."
      : "Une voix gratuite par jour. Elle compte dans « Le soutien », jamais dans le classement à l'aveugle.";
    montrer("vote");
  };

  const voter = () => {
    const etat = memoire.lire();
    etat.votes = { ...(etat.votes || {}), [session.artiste.slug]: aujourdHui() };
    memoire.ecrire(etat);
    noter("voix", { slug: session.artiste.slug });
    dire(`Ta voix pour ${session.artiste.artiste} est comptée.`);
    terminer(true);
  };

  /* ---------- Le résultat du jour, à partager ---------- */
  const ligneDuJour = () => {
    const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const connue = session.resultats.every((r) => r.foule);
    const signes = session.resultats.map((r) => (r.foule ? (r.foule.part >= 50 ? "🔥" : "❄️") : "●")).join("");
    const avec = session.resultats.filter((r) => r.foule && r.foule.part >= 50).length;
    const fin = connue ? `${avec}/${session.resultats.length} avec la foule` : `${session.resultats.length} duels à l'aveugle`;
    return `Jeune Artiste · ${date} · ${signes} · ${fin}`;
  };

  const terminer = (aVote) => {
    const ligne = ligneDuJour();
    $("[data-ligne]", page).textContent = ligne;
    const lien = new URL(location.pathname, location.origin);
    if (session.artiste) lien.searchParams.set("pour", session.artiste.slug);
    const texte = aVote && session.artiste
      ? `J'ai voté pour ${session.artiste.artiste} après ${session.resultats.length} duels à l'aveugle. À ton tour :`
      : `${ligne}. Ton oreille fait mieux ?`;
    $("[data-fin-titre]", page).textContent = aVote && session.artiste ? "Ta voix est comptée." : "Ton oreille a parlé.";
    $("[data-fin-texte]", page).textContent = aVote && session.artiste
      ? `${session.artiste.artiste} te remercie. Montre-lui que tu as voté, et fais juger tes amis.`
      : "Partage ta ligne du jour, et reviens demain pour de nouveaux duels.";
    const partager = $("[data-partager]", page);
    partager.onclick = async () => {
      const message = `${texte} ${lien}`;
      if (navigator.share) {
        try { await navigator.share({ text: message }); noter("partage", { via: "natif" }); return; } catch { /* fenêtre fermée : on propose la copie */ }
      }
      try { await navigator.clipboard.writeText(message); dire("Message copié. Colle-le dans ton statut."); partager.textContent = "Copié"; } catch { dire("Copie impossible : sélectionne le texte à la main."); }
    };
    $("[data-whatsapp]", page).href = `https://wa.me/?text=${encodeURIComponent(`${texte} ${lien}`)}`;
    montrer("fin");
    afficherClassements();
  };

  /* ---------- Les deux classements, côte à côte, jamais mélangés ---------- */
  const afficherClassements = async () => {
    const bloc = $(".classements", page);
    let donnees = null;
    try { donnees = await source.classements(); } catch { donnees = null; }
    if (!donnees) {
      $("[data-classements-vide]", bloc).hidden = false;
      $$(".tableau", bloc).forEach((t) => { t.hidden = true; });
      bloc.hidden = false;
      return;
    }
    $("[data-classements-vide]", bloc).hidden = true;
    const remplir = (cle, liste, mesure) => {
      const ol = $(`[data-classement="${cle}"]`, bloc);
      ol.replaceChildren(...liste.slice(0, 5).map((r, i) => {
        const li = document.createElement("li");
        li.innerHTML = `<span class="rang nb">${i + 1}</span><img alt="" src="${r.photo}"><b></b><span class="mesure nb"></span>`;
        $("b", li).textContent = r.artiste;
        $(".mesure", li).textContent = mesure(r);
        if (r.slug === session.artiste?.slug) li.classList.add("toi");
        return li;
      }));
      ol.closest(".tableau").hidden = false;
    };
    remplir("aveugle", donnees.aveugle, (r) => `${r.victoires} % de duels gagnés`);
    remplir("soutien", donnees.soutien, (r) => `${r.voix} voix`);
    bloc.hidden = false;
  };

  /* ---------- Ce que l'essai mesure (prototype : gardé sur l'appareil) ---------- */
  const noter = (type, details) => {
    const etat = memoire.lire();
    const journal = (etat.journal || []).slice(-199);
    journal.push({ type, ...details, quand: new Date().toISOString(), pour: POUR, variante: PEAGE });
    etat.journal = journal;
    memoire.ecrire(etat);
  };

  /* ---------- Démarrage ---------- */
  const demarrer = async () => {
    if (DEMO) page.classList.add("demo");
    let extraits = [];
    try { extraits = await source.extraits(); } catch { extraits = []; }
    session.extraits = extraits;
    session.artiste = POUR ? extraits.find((e) => e.slug === POUR) || null : null;
    session.duels = tirerDuels(extraits, PEAGE);

    if (session.duels.length < 1) {
      const date = sourceManifeste.ouverture
        ? new Date(sourceManifeste.ouverture).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })
        : null;
      $("[data-vide-texte]", page).textContent = date
        ? `Les premiers duels ouvrent le ${date}. Les artistes envoient leurs extraits en ce moment.`
        : "Les premiers duels arrivent. Les artistes envoient leurs extraits en ce moment.";
      montrer("vide");
      return;
    }
    noter("arrivee", { lien: document.referrer ? "externe" : "direct" });
    preparerAccueil();
    montrer("accueil");
  };

  /* ---------- Les gestes ---------- */
  page.addEventListener("click", (evt) => {
    const cible = evt.target.closest("button, [data-commencer]");
    if (!cible) return;
    if (cible.matches("[data-commencer]")) { session.index = 0; session.resultats = []; ouvrirDuel(); }
    else if (cible.matches(".son-ecoute")) {
      const cote = cible.closest(".son").dataset.cote;
      if (carte(cote).classList.contains("joue")) { lecteurs[cote].pause(); carte(cote).classList.remove("joue"); cible.setAttribute("aria-pressed", "false"); }
      else jouer(cote);
    }
    else if (cible.matches(".son-choix")) choisir(cible.closest(".son").dataset.cote);
    else if (cible.matches("[data-suite]")) {
      if (session.index + 1 < session.duels.length) { session.index += 1; ouvrirDuel(); }
      else if (session.artiste) preparerVote();
      else terminer(false);
    }
    else if (cible.matches("[data-voter]")) voter();
    else if (cible.matches("[data-rejouer]")) {
      session.duels = tirerDuels(session.extraits, PEAGE);
      session.index = 0; session.resultats = [];
      if (session.duels.length) ouvrirDuel(); else montrer("vide");
    }
  });

  /* Clavier : 1 et 2 écoutent, Entrée choisit le son en cours une fois l'écoute faite. */
  document.addEventListener("keydown", (evt) => {
    if (page.dataset.etat !== "duel" || evt.target.matches("input, textarea")) return;
    if (evt.key === "1" || evt.key === "2") { evt.preventDefault(); jouer(evt.key === "1" ? "a" : "b"); }
  });

  /* Quitter la page arrête le son. */
  document.addEventListener("visibilitychange", () => { if (document.hidden) arreterTout(); });

  demarrer();
})();
