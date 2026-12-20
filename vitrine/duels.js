/* Jeune Artiste : les duels à l'aveugle.
   Deux extraits sans nom, joués sur une scène : deux faisceaux, un ruban au sol par son, un
   crossfader entre les deux. On écoute, on choisit, puis la lumière s'allume sur qui chante et la
   foule reprend le crossfader. Pour voter pour son artiste, un fan juge d'abord des inconnus
   (« Trois inconnus d'abord »).
   Les données passent par une « source » : le manifeste local aujourd'hui, le serveur ensuite. La
   page n'affiche jamais un chiffre qu'elle n'a pas. Le mode démo (?demo=1) n'est lié nulle part,
   joue des sons de synthèse et l'écrit à l'écran. */
(() => {
  "use strict";

  const $ = (sel, racine = document) => racine.querySelector(sel);
  const $$ = (sel, racine = document) => [...racine.querySelectorAll(sel)];
  const params = new URLSearchParams(location.search);
  const SLUG = /^[a-z0-9-]{1,80}$/;
  const NBSP = "\u00a0";

  const DEMO = params.get("demo") === "1";
  const POUR = SLUG.test(params.get("pour") || "") ? params.get("pour") : null;
  const PEAGE = params.get("variante") === "1" ? 1 : 3;   // l'essai compare trois duels à un seul
  const ECOUTE_MIN = 8;    // secondes de chaque son avant de pouvoir choisir
  const DUREE_MAX = 15;    // un extrait s'arrête là, même si le fichier est plus long
  const AUDIBLE = 0.85;    // gain au-dessus duquel le temps d'écoute compte : crossfader près du bord
  const VOTANTS_MIN = 30;  // sous ce nombre de votes sur un duel, la page ne donne pas l'avis de la foule
  const CLE = DEMO ? "ja-duels-demo" : "ja-duels";

  const page = $(".duels");
  if (!page) return;
  const calme = matchMedia("(prefers-reduced-motion: reduce)");
  const annonce = $("#annonce");
  const dire = (texte) => { annonce.textContent = ""; requestAnimationFrame(() => { annonce.textContent = texte; }); };
  const num = (cote) => (cote === "a" ? 1 : 2);
  const autre = (cote) => (cote === "a" ? "b" : "a");
  const pourcent = (n) => `${Math.round(n)}${NBSP}%`;
  const duels = (n) => (n > 1 ? `${n} duels` : "un duel");

  /* ---------- Mémoire de l'appareil (prototype : le serveur la remplacera) ---------- */
  const memoire = {
    lire() { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } },
    ecrire(etat) { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage plein ou bloqué : on continue sans */ } },
  };
  /* La date locale, pas celle de Greenwich : à Lagos, la journée de vote commence à minuit à Lagos. */
  const aujourdHui = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  /* Ce que l'essai mesure (prototype : gardé sur l'appareil, envoyé au serveur ensuite) */
  const noter = (type, details = {}) => {
    const etat = memoire.lire();
    const journal = (etat.journal || []).slice(-199);
    journal.push({ type, ...details, quand: new Date().toISOString(), pour: POUR, variante: PEAGE });
    etat.journal = journal;
    memoire.ecrire(etat);
  };

  /* ---------- Les sources de données ---------- */
  /* Manifeste : duels/manifeste.json, rempli à la main tant que le serveur n'existe pas. */
  const sourceManifeste = {
    ouverture: null,
    async extraits() {
      const reponse = await fetch("duels/manifeste.json", { cache: "no-cache" });
      if (!reponse.ok) throw new Error("manifeste introuvable");
      const donnees = await reponse.json();
      this.ouverture = /^\d{4}-\d{2}-\d{2}$/.test(donnees.ouverture || "") ? donnees.ouverture : null;
      return (donnees.extraits || []).filter((e) => SLUG.test(e.slug || "") && e.artiste && e.extrait);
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
    async extraits() { return ROSTER_DEMO.map((r) => ({ ...r, titre: "Extrait de démo", extrait: "synthese:" + r.slug })); },
    async foule(duel, choix) {
      const partA = 30 + (hacher(duel.a.slug + duel.b.slug) % 41);   // 30 à 70 % pour le son 1
      return { part: choix === "a" ? partA : 100 - partA, votants: 120 + (hacher(duel.b.slug) % 900) };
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

  /* ---------- Le son : un contexte audio, une piste par extrait, un gain et un analyseur chacune ---------- */
  let ctx = null;
  /* À appeler dans un geste : le navigateur n'ouvre le son qu'après un toucher ou un clic. */
  const ouvrirAudio = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state !== "running") ctx.resume().catch(() => { /* réessayé au prochain geste */ });
  };
  const memeOrigine = (url) => { try { return new URL(url, location.href).origin === location.origin; } catch { return false; } };
  const analyseur = (sortie) => {
    const a = ctx.createAnalyser();
    a.fftSize = 512;   // des cases d'environ 90 Hz : la grosse caisse tient dans les trois premières
    a.smoothingTimeConstant = 0.6;
    sortie.connect(a).connect(ctx.destination);
    return a;
  };

  /* Un fichier audio. Hors de notre domaine, le son reste en direct, sans analyse : brancher un son
     d'un autre domaine dans Web Audio sans en-têtes CORS le rendrait muet. */
  const pisteFichier = (extrait) => {
    const el = new Audio();
    el.preload = "none";
    el.src = extrait.extrait;
    const piste = {
      extrait, ecoute: 0, derniere: 0, joue: false, gain: null, analyse: null, donnees: null,
      prechauffer() { if (el.preload !== "auto") { el.preload = "auto"; el.load(); } },
      brancher() {
        if (piste.gain || !ctx || !memeOrigine(el.src)) return;
        piste.gain = ctx.createGain();
        ctx.createMediaElementSource(el).connect(piste.gain);
        piste.analyse = analyseur(piste.gain);
        piste.donnees = new Uint8Array(piste.analyse.frequencyBinCount);
      },
      volume(v) { if (piste.gain) piste.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.025); else el.volume = Math.min(1, Math.max(0, v)); },
      jouer() {
        piste.brancher();
        if (el.currentTime >= DUREE_MAX - 0.25) el.currentTime = 0;
        piste.derniere = el.currentTime;
        piste.joue = true;
        return el.play();
      },
      pause() { piste.joue = false; el.pause(); },
      rembobiner() { piste.joue = false; el.pause(); if (el.readyState) el.currentTime = 0; piste.derniere = 0; },
      position: () => el.currentTime,
    };
    ["ended", "waiting", "playing", "pause", "error"].forEach((type) => el.addEventListener(type, () => evenementPiste(piste, type)));
    return piste;
  };

  /* Démo seulement : une boucle d'accords différente pour chaque talent, passée par le même analyseur. */
  const pisteSynthese = (extrait) => {
    const graine = hacher(extrait.slug);
    const notes = [0, 3, 5, 7, 10, 12].map((n) => 196 * 2 ** ((n + (graine % 7)) / 12));
    const tempo = 0.3 + (graine % 20) / 100;
    let depart = 0, decalage = 0, noeuds = [];
    const couper = () => { noeuds.forEach((n) => { try { n.stop(); } catch { /* déjà arrêté */ } }); noeuds = []; };
    const piste = {
      extrait, ecoute: 0, derniere: 0, joue: false, gain: null, analyse: null, donnees: null,
      prechauffer() {},
      brancher() {
        if (piste.gain || !ctx) return;
        piste.gain = ctx.createGain();
        piste.analyse = analyseur(piste.gain);
        piste.donnees = new Uint8Array(piste.analyse.frequencyBinCount);
      },
      volume(v) { if (piste.gain) piste.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.025); },
      jouer() {
        piste.brancher();
        if (!ctx) return Promise.reject(new Error("son indisponible"));
        couper();
        if (decalage >= DUREE_MAX - 0.25) decalage = 0;
        const t0 = ctx.currentTime;
        depart = t0 - decalage;
        for (let pas = Math.ceil(decalage / tempo); pas * tempo < DUREE_MAX; pas++) {
          const quand = t0 + pas * tempo - decalage;
          const osc = ctx.createOscillator(), env = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = notes[pas % notes.length] * (pas % 8 === 0 ? 0.5 : 1);
          env.gain.setValueAtTime(0.0001, quand);
          env.gain.exponentialRampToValueAtTime(0.18, quand + 0.015);
          env.gain.exponentialRampToValueAtTime(0.0001, quand + tempo * 0.85);
          osc.connect(env).connect(piste.gain);
          osc.start(quand);
          osc.stop(quand + tempo);
          noeuds.push(osc);
        }
        piste.derniere = decalage;
        piste.joue = true;
        return ctx.resume();
      },
      pause() { if (piste.joue && ctx) decalage = Math.min(DUREE_MAX, ctx.currentTime - depart); piste.joue = false; couper(); },
      rembobiner() { piste.joue = false; couper(); decalage = 0; piste.derniere = 0; },
      position: () => (piste.joue && ctx ? ctx.currentTime - depart : decalage),
    };
    return piste;
  };

  /* Une piste par extrait, gardée : le duel suivant réutilise ce qui est déjà téléchargé. */
  const pistes = new Map();
  const piste = (extrait) => {
    if (!pistes.has(extrait.extrait)) pistes.set(extrait.extrait, extrait.extrait.startsWith("synthese:") ? pisteSynthese(extrait) : pisteFichier(extrait));
    return pistes.get(extrait.extrait);
  };

  /* Le « clac » d'un projecteur qu'on allume, joué au dévoilement : synthétisé, il ne pèse rien. */
  const clac = () => {
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), coup = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    coup.gain.setValueAtTime(0.0001, t);
    coup.gain.exponentialRampToValueAtTime(0.3, t + 0.008);
    coup.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(coup).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.34);
    const tampon = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.04), ctx.sampleRate);
    const d = tampon.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const bruit = ctx.createBufferSource(), niveauBruit = ctx.createGain();
    bruit.buffer = tampon;
    niveauBruit.gain.value = 0.22;
    bruit.connect(niveauBruit).connect(ctx.destination);
    bruit.start(t);
  };

  /* ---------- Le tirage des duels ---------- */
  const melanger = (liste) => {
    const copie = [...liste];
    for (let i = copie.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
  };
  const clePaire = (x, y) => [x.slug, y.slug].sort().join("|");
  /* Deux scènes face à face quand c'est possible, jamais l'artiste qu'on vient soutenir, jamais deux
     fois la même paire. Des artistes neufs d'abord ; s'il en manque, un artiste peut revenir. */
  const tirerDuels = (extraits, combien, exclues = new Set()) => {
    const candidats = melanger(extraits.filter((e) => e.slug !== POUR && !session.casses.has(e.extrait)));
    const tirage = [], vus = new Set(), paires = new Set(exclues);
    for (const reutiliser of [false, true]) {
      for (const a of candidats) {
        if (tirage.length >= combien) break;
        if (!reutiliser && vus.has(a.slug)) continue;
        const libres = candidats.filter((c) => c.slug !== a.slug && !paires.has(clePaire(a, c)) && (reutiliser || !vus.has(c.slug)));
        const b = libres.find((c) => c.scene !== a.scene) || libres[0];
        if (!b) continue;
        vus.add(a.slug); vus.add(b.slug); paires.add(clePaire(a, b));
        tirage.push(Math.random() < 0.5 ? { a, b } : { a: b, b: a });
      }
    }
    return tirage;
  };

  /* ---------- L'état de la session ---------- */
  const session = { extraits: [], duels: [], index: 0, resultats: [], artiste: null, carte: null, debut: 0, casses: new Set() };
  let courant = null;    // le duel à l'écran : { duel, a, b, choisi, pret, message }
  let fader = 0;         // 0 = son 1, 1 = son 2
  let enPause = true;
  let tween = 0;
  let lent = 0;

  const ecrans = $$(".ecran", page);
  const plateau = $("[data-plateau]", page);
  const poste = (cote) => $(`.poste[data-cote="${cote}"]`, plateau);
  const curseur = $("[data-fader]", page);
  const consigne = $("[data-consigne]", page);

  const montrer = (nom, { focus = true } = {}) => {
    page.dataset.etat = nom;
    ecrans.forEach((e) => { e.hidden = e.dataset.ecran !== nom; });
    if (nom !== "fin") $(".classements", page).hidden = true;
    const titre = $(`[data-ecran="${nom}"] [data-titre]`, page);
    if (titre && focus) { titre.setAttribute("tabindex", "-1"); titre.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: calme.matches ? "auto" : "smooth" });
  };

  /* ---------- L'accueil ---------- */
  const etape = (titre, detail) => {
    const li = document.createElement("li"), bloc = document.createElement("div");
    const b = document.createElement("b"), s = document.createElement("span");
    b.textContent = titre;
    s.textContent = detail;
    bloc.append(b, s);
    li.append(bloc);
    return li;
  };
  const preparerAccueil = () => {
    const n = session.duels.length;
    const titre = $("[data-accueil-titre]", page), texte = $("[data-accueil-texte]", page), etapes = $("[data-etapes]", page);
    const duree = n > 1 ? "Environ une minute." : "Une vingtaine de secondes.";
    if (session.artiste) {
      titre.textContent = `${session.artiste.artiste} compte sur ta voix.`;
      texte.textContent = `Ta voix s'ouvre après ${duels(n)} à l'aveugle entre d'autres artistes. ${duree}`;
      etapes.replaceChildren(etape(`${n > 1 ? `${n} duels` : "1 duel"} à l'aveugle`, "entre d'autres artistes"), etape("Ta voix", `pour ${session.artiste.artiste}`), etape("Ta carte", "pour ton statut"));
    } else {
      titre.textContent = "Deux sons. Pas de nom. Ton oreille décide.";
      texte.textContent = POUR
        ? `Cet artiste n'est pas encore sur la scène. En attendant, juge ${duels(n)} à l'aveugle : écoute, choisis, puis la lumière s'allume sur qui chante.`
        : `Écoute, choisis, puis la lumière s'allume sur qui chante. ${n > 1 ? `${n} duels, environ une minute.` : "Un duel, une vingtaine de secondes."}`;
      etapes.replaceChildren(etape("Écoute", "deux sons sans nom"), etape("Choisis", "celui qui te fait le plus d'effet"), etape("Découvre", "qui chante"));
    }
  };

  /* ---------- Un duel ---------- */
  const gainsFader = () => ({ a: Math.cos(fader * Math.PI / 2), b: Math.sin(fader * Math.PI / 2) });
  /* Le gain réel d'un côté : le crossfader avant le choix, la réécoute après. Sans Web Audio, le
     volume d'un fichier ne se règle pas partout (iPhone) : le crossfader bascule alors au milieu. */
  const gain = (cote) => {
    if (!courant) return 0;
    if (courant.choisi) return courant[cote].joue ? 1 : 0;
    const g = gainsFader()[cote];
    return courant[cote].gain ? g : (g >= Math.SQRT1_2 ? 1 : 0);
  };

  const majPostes = () => {
    if (!courant) return;
    for (const cote of ["a", "b"]) {
      const actif = courant[cote].joue && gain(cote) >= 0.5;
      poste(cote).classList.toggle("joue", actif);
      $(".poste-ecoute", poste(cote)).setAttribute("aria-pressed", String(actif));
    }
  };

  /* L'écran verrouillé et la notification du téléphone disent « Son 1 », jamais le nom, avant le choix. */
  const nommerLecture = (cote) => {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const extrait = courant.choisi ? courant.duel[cote] : null;
    navigator.mediaSession.metadata = new MediaMetadata({ title: extrait ? extrait.artiste : `Son ${num(cote)}`, artist: "Jeune Artiste", album: "Duels à l'aveugle" });
  };

  const lancer = (cote) => {
    const p = courant[cote];
    p.brancher();
    poste(cote).classList.toggle("sans-analyse", !p.analyse);
    /* Revenir sur un son déjà assez écouté : « Remets ! », une donnée à l'aveugle pour l'artiste. */
    if (p.ecoute >= ECOUTE_MIN && !courant.remis.has(cote)) { courant.remis.add(cote); noter("remets", { slug: p.extrait.slug, apres_choix: !!courant.choisi }); }
    nommerLecture(cote);
    Promise.resolve(p.jouer()).catch(() => {
      if (courant?.[cote] !== p) return;
      p.joue = false;
      majPostes();
      courant.message = `Touche la lumière du son ${num(cote)} pour l'écouter.`;
      majConsigne();
    });
    planifier();
  };

  const appliquerFader = () => {
    if (!courant || courant.choisi) return;
    for (const cote of ["a", "b"]) {
      const p = courant[cote], v = gain(cote);
      if (v > 0.02 && !enPause) {
        p.volume(v);
        if (!p.joue) lancer(cote);
      } else if (p.joue) {
        p.pause();
      }
    }
    curseur.value = String(Math.round(fader * 100));
    curseur.setAttribute("aria-valuetext", fader < 0.35 ? "Son 1" : fader > 0.65 ? "Son 2" : "Les deux sons");
    majPostes();
    planifier();
  };

  const glisser = (cible, duree = 280) => {
    cancelAnimationFrame(tween);
    tween = 0;
    const depart = fader, t0 = performance.now();
    if (calme.matches || Math.abs(cible - depart) < 0.01) { fader = cible; appliquerFader(); return; }
    const pas = (t) => {
      const k = Math.min(1, (t - t0) / duree);
      fader = depart + (cible - depart) * (1 - (1 - k) ** 3);
      appliquerFader();
      tween = k < 1 ? requestAnimationFrame(pas) : 0;
    };
    tween = requestAnimationFrame(pas);
  };

  /* Toucher une lumière : le crossfader glisse vers ce son. Le son de départ s'efface pendant que
     l'autre monte : un vrai fondu enchaîné, comme sur une table de mixage. */
  const basculer = (cote) => {
    enPause = false;
    courant.message = null;
    const p = courant[cote];
    if (!p.joue) { p.volume(gain(cote)); lancer(cote); }
    glisser(cote === "a" ? 0 : 1);
  };

  const arreterTout = () => {
    cancelAnimationFrame(tween);
    tween = 0;
    clearTimeout(lent);
    if (!courant) return;
    ["a", "b"].forEach((c) => courant[c].pause());
    majPostes();
  };

  const toucher = (cote) => {
    if (!courant) return;
    ouvrirAudio();
    if (courant.choisi) { reecouter(cote); return; }
    const p = courant[cote];
    const dominant = cote === "a" ? fader < 0.5 : fader >= 0.5;
    if (p.joue && dominant) { enPause = true; arreterTout(); return; }
    basculer(cote);
  };

  /* Après le choix, toucher une lumière réécoute l'artiste, sans bouger le crossfader de la foule. */
  const reecouter = (cote) => {
    const p = courant[cote], q = courant[autre(cote)];
    if (q.joue) q.pause();
    if (p.joue) { p.pause(); majPostes(); return; }
    p.volume(1);
    lancer(cote);
    majPostes();
  };

  /* Quand un son finit, l'autre enchaîne s'il n'a pas encore été assez écouté. */
  const finDeSon = (cote) => {
    const p = courant[cote];
    p.rembobiner();
    majPostes();
    if (courant.choisi) return;
    const o = autre(cote);
    if (courant[o].ecoute < ECOUTE_MIN) basculer(o);
    else if (!courant[o].joue) enPause = true;
  };

  const evenementPiste = (p, type) => {
    if (!courant) return;
    const cote = courant.a === p ? "a" : courant.b === p ? "b" : null;
    if (!cote) return;
    if (type === "ended") finDeSon(cote);
    else if (type === "pause" && p.joue) { p.joue = false; majPostes(); }   // coupé par le téléphone (appel, casque débranché)
    else if (courant.choisi) return;
    else if (type === "waiting") { clearTimeout(lent); lent = setTimeout(() => { courant.message = "Le son arrive… le réseau est lent."; majConsigne(); }, 1500); }
    else if (type === "playing") { clearTimeout(lent); courant.message = null; majConsigne(); }
    else if (type === "error") {
      clearTimeout(lent);
      p.joue = false;
      session.casses.add(p.extrait.extrait);
      majPostes();
      courant.message = `Le son ${num(cote)} ne charge pas.`;
      majConsigne();
      $("[data-passer]", page).hidden = false;
    }
  };

  const majConsigne = () => {
    if (!courant || courant.choisi) return;
    let texte = courant.message;
    if (!texte) {
      const reste = (cote) => Math.max(0, Math.ceil(ECOUTE_MIN - courant[cote].ecoute));
      const ra = reste("a"), rb = reste("b");
      if (!ra && !rb) texte = `Lequel te fait le plus d'effet${NBSP}?`;
      else if (!courant.a.ecoute && !courant.b.ecoute) texte = `Touche une lumière ou glisse le crossfader. Il faut ${ECOUTE_MIN}${NBSP}s de chaque son pour choisir.`;
      else if (ra && rb) texte = `Encore ${ra}${NBSP}s sur le 1 et ${rb}${NBSP}s sur le 2.`;
      else texte = `Encore ${ra || rb}${NBSP}s sur le son ${ra ? 1 : 2} pour pouvoir choisir.`;
    }
    if (consigne.textContent !== texte) consigne.textContent = texte;
  };

  const majEcoute = () => {
    for (const cote of ["a", "b"]) {
      const p = courant[cote], el = poste(cote);
      const progres = (p.ecoute / DUREE_MAX).toFixed(3);
      if (el.dataset.progres !== progres) { el.dataset.progres = progres; el.style.setProperty("--progres", progres); }
      const s = String(Math.floor(p.ecoute));
      if (el.dataset.s !== s) { el.dataset.s = s; $(".poste-temps", el).textContent = `0:${s.padStart(2, "0")}`; }
      el.classList.toggle("pret", p.ecoute >= ECOUTE_MIN);
    }
    const pret = courant.a.ecoute >= ECOUTE_MIN && courant.b.ecoute >= ECOUTE_MIN;
    if (pret !== courant.pret) {
      courant.pret = pret;
      $$(".son-choix", page).forEach((b) => { b.disabled = !pret; });
      if (pret) {
        dire("Tu as écouté les deux sons. Tu peux choisir.");
        $("[data-choix]", page).scrollIntoView({ block: "nearest", behavior: calme.matches ? "auto" : "smooth" });
      }
    }
    majConsigne();
  };

  /* ---------- La boucle : la lumière suit le vrai son, trente fois par seconde au plus ---------- */
  let boucle = 0, dernier = 0;
  const lisse = { a: 0, b: 0 };
  /* La lumière suit surtout la basse (le temps fort), un peu le médium (la voix). */
  const niveauBrut = (p) => {
    if (!p.joue) return 0;
    if (!p.analyse) return 0.55;
    p.analyse.getByteFrequencyData(p.donnees);
    let basse = 0, medium = 0;
    for (let i = 1; i <= 3; i++) basse += p.donnees[i];
    for (let i = 4; i <= 40; i++) medium += p.donnees[i];
    return Math.min(1, ((basse / (3 * 255)) * 0.65 + (medium / (37 * 255)) * 0.35) * 1.5);
  };
  const tic = (t) => {
    boucle = 0;
    if (!courant) return;
    if (dernier && t - dernier < 30) { planifier(); return; }
    dernier = t;
    let vivant = false;
    for (const cote of ["a", "b"]) {
      const p = courant[cote], v = gain(cote);
      if (p.joue) {
        vivant = true;
        const position = p.position();
        const avance = position - p.derniere;
        p.derniere = position;
        /* On compte le son réellement entendu : un réseau qui cale n'avance pas l'écoute. */
        if (!courant.choisi && v >= AUDIBLE && avance > 0 && avance < 0.3) p.ecoute = Math.min(DUREE_MAX, p.ecoute + avance);
        if (position >= DUREE_MAX) { finDeSon(cote); continue; }
      }
      /* Un son qui joue garde au moins 40 % de lumière : le faisceau bat sans clignoter. La montée
         et la descente sont amorties, pour rester sous trois variations franches par seconde. */
      const cible = !p.joue ? 0 : calme.matches ? 0.7 * v : (0.4 + 0.6 * niveauBrut(p)) * v;
      lisse[cote] += (cible - lisse[cote]) * (cible > lisse[cote] ? 0.35 : 0.08);
      if (lisse[cote] < 0.003) lisse[cote] = 0;
      poste(cote).style.setProperty("--niveau", lisse[cote].toFixed(3));
    }
    if (!courant.choisi) majEcoute();
    if (vivant || lisse.a || lisse.b) planifier(); else dernier = 0;
  };
  const planifier = () => { if (!boucle) boucle = requestAnimationFrame(tic); };

  const ouvrirDuel = () => {
    arreterTout();
    const duel = session.duels[session.index];
    courant = { duel, a: piste(duel.a), b: piste(duel.b), choisi: null, pret: false, message: null, remis: new Set() };
    for (const cote of ["a", "b"]) {
      const p = courant[cote], el = poste(cote);
      p.rembobiner();
      p.ecoute = 0;
      p.brancher();
      p.prechauffer();
      el.className = "poste";
      el.classList.toggle("sans-analyse", !!ctx && !p.analyse);
      ["--niveau", "--part", "--progres"].forEach((prop) => el.style.setProperty(prop, 0));
      el.dataset.s = "0";
      el.dataset.progres = "0";
      $(".poste-temps", el).textContent = "0:00";
      $(".poste-devoile", el).hidden = true;
      $(".poste-photo img", el).removeAttribute("src");
      $(".poste-nom", el).textContent = "";
      $(".poste-lieu", el).textContent = "";
      $(".poste-liens", el).replaceChildren();
      const bouton = $(".poste-ecoute", el);
      bouton.setAttribute("aria-label", `Écouter le son ${num(cote)}`);
      bouton.setAttribute("aria-pressed", "false");
    }
    lisse.a = lisse.b = 0;
    fader = 0;
    enPause = true;
    plateau.classList.remove("devoile", "nouveau");
    void plateau.offsetWidth;   // relance l'entrée du nouveau duel
    plateau.classList.add("nouveau");
    curseur.disabled = false;
    curseur.value = "0";
    curseur.setAttribute("aria-valuetext", "Son 1");
    $('[data-part="a"]', page).textContent = "1";
    $('[data-part="b"]', page).textContent = "2";
    $$(".son-choix", page).forEach((b) => { b.disabled = true; });
    $("[data-choix]", page).hidden = false;
    $("[data-suite]", page).hidden = true;
    $("[data-passer]", page).hidden = true;
    $(".duel-compteur", page).textContent = `Duel ${session.index + 1} sur ${session.duels.length}`;
    $(".duel-points", page).replaceChildren(...session.duels.map((_, i) => {
      const point = document.createElement("span");
      if (i < session.index) point.className = "fait";
      else if (i === session.index) point.className = "actuel";
      return point;
    }));
    annonce.textContent = "";
    majConsigne();
    montrer("duel");
    /* Le duel suivant se charge pendant qu'on écoute celui-ci. */
    const prochain = session.duels[session.index + 1];
    if (prochain) setTimeout(() => { if (courant?.duel === duel) { piste(prochain.a).prechauffer(); piste(prochain.b).prechauffer(); } }, 5000);
  };

  /* ---------- Le dévoilement ---------- */
  const SERVICES = { spotify: "Spotify", audiomack: "Audiomack", boomplay: "Boomplay", youtube: "YouTube", apple: "Apple Music", deezer: "Deezer" };
  /* Les visages et les noms ne sont chargés qu'ici : rien ne fuit avant le choix. */
  const remplirPoste = (cote, extrait) => {
    const el = poste(cote);
    $(".poste-nom", el).textContent = extrait.artiste;
    $(".poste-lieu", el).textContent = [extrait.ville, extrait.genre].filter(Boolean).join(" · ");
    $(".poste-liens", el).replaceChildren(...Object.entries(extrait.liens || {})
      .filter(([cle, url]) => SERVICES[cle] && /^https:\/\//.test(url))
      .slice(0, 3)
      .map(([cle, url]) => {
        const a = document.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = SERVICES[cle];
        a.addEventListener("click", () => noter("clic", { slug: extrait.slug, service: cle }));
        return a;
      }));
    $(".poste-ecoute", el).setAttribute("aria-label", `Réécouter ${extrait.artiste}`);
    $(".poste-devoile", el).hidden = false;
    const img = $(".poste-photo img", el);
    img.src = extrait.photo || "images/artiste-900.webp";
    return img.decode().catch(() => { /* l'image arrivera après le projecteur */ });
  };

  /* Après le choix, la foule reprend le crossfader : il glisse jusqu'à son verdict. */
  const glisserFoule = (partB) => {
    const depart = fader * 100, t0 = performance.now(), duree = calme.matches ? 0 : 900;
    const etiquetteA = $('[data-part="a"]', page), etiquetteB = $('[data-part="b"]', page);
    const pas = (t) => {
      const k = duree ? Math.min(1, (t - t0) / duree) : 1;
      const e = 1 - (1 - k) ** 3;
      curseur.value = String(Math.round(depart + (partB - depart) * e));
      etiquetteA.textContent = pourcent((100 - partB) * e);
      etiquetteB.textContent = pourcent(partB * e);
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
    curseur.setAttribute("aria-valuetext", `La foule : ${pourcent(100 - partB)} pour le son 1, ${pourcent(partB)} pour le son 2`);
  };

  const choisir = async (cote) => {
    if (!courant || courant.choisi || !courant.pret) return;
    const duel = courant.duel, o = autre(cote);
    courant.choisi = cote;
    cancelAnimationFrame(tween);
    tween = 0;
    clearTimeout(lent);
    for (const c of ["a", "b"]) {
      const p = courant[c];
      if (!p.joue) continue;
      p.volume(0);
      setTimeout(() => { if (courant?.duel === duel && courant[c] === p && p.joue) { p.pause(); majPostes(); } }, 180);
    }
    const choisi = poste(cote), ecarte = poste(o);
    choisi.classList.add("choisi");
    ecarte.classList.add("ecarte");
    choisi.style.setProperty("--part", 0.85);   // sans la foule, la lumière suit ton choix
    ecarte.style.setProperty("--part", 0.22);
    plateau.classList.add("devoile");
    $$(".son-choix", page).forEach((b) => { b.disabled = true; });
    $("[data-choix]", page).hidden = true;
    $("[data-passer]", page).hidden = true;
    curseur.disabled = true;
    consigne.textContent = "La lumière s'allume…";
    clac();
    navigator.vibrate?.(18);
    /* La place du son gagnant est notée : l'ordre est tiré au hasard, et l'essai vérifie que « le son 1 »
       ne gagne pas plus souvent que l'autre. */
    noter("choix", { gagnant: duel[cote].slug, perdant: duel[o].slug, place: num(cote), ecoute_1: +courant.a.ecoute.toFixed(1), ecoute_2: +courant.b.ecoute.toFixed(1) });

    /* Les deux visages se tournent en moins de 600 ms : pas de roulement de tambour sur un duel. */
    const visages = Promise.all([remplirPoste("a", duel.a), remplirPoste("b", duel.b)]);
    await Promise.race([visages, new Promise((ok) => setTimeout(ok, 600))]);
    if (courant?.duel !== duel) return;
    choisi.classList.add("montre");
    ecarte.classList.add("montre");

    let foule = null;
    try { foule = await source.foule(duel, cote); } catch { foule = null; }
    if (courant?.duel !== duel) return;
    /* Pas de pourcentage sur trop peu de votes : sous ce seuil, le chiffre ne dirait rien. */
    const assez = foule && foule.votants >= VOTANTS_MIN;
    session.resultats.push({ duel, choix: cote, foule: assez ? foule : null });
    if (assez) {
      const partB = cote === "b" ? foule.part : 100 - foule.part;
      poste("a").style.setProperty("--part", ((100 - partB) / 100).toFixed(2));
      poste("b").style.setProperty("--part", (partB / 100).toFixed(2));
      glisserFoule(partB);
      const chiffre = document.createElement("b");
      chiffre.textContent = pourcent(foule.part);
      const sur = ` des ${foule.votants.toLocaleString("fr-FR")}${NBSP}votants`;
      consigne.replaceChildren(...(foule.part >= 50
        ? [chiffre, `${sur} ont choisi comme toi.`]
        : ["Seulement ", chiffre, `${sur} ont choisi comme toi : ton oreille va contre la foule.`]));
    } else {
      consigne.textContent = foule
        ? "Ton choix est compté. Encore trop peu de votes sur ce duel pour donner l'avis de la foule."
        : "Ton choix est compté. L'avis de la foule s'affichera dès l'ouverture des duels.";
    }
    dire(`Le son ${num(cote)} était ${duel[cote].artiste}${duel[cote].ville ? `, de ${duel[cote].ville}` : ""}. L'autre son était ${duel[o].artiste}. ${consigne.textContent}`);

    const suite = $("[data-suite]", page);
    const fini = session.index + 1 >= session.duels.length;
    suite.textContent = !fini ? "Duel suivant" : session.artiste ? `Ouvrir ma voix pour ${session.artiste.artiste}` : "Voir mon résultat";
    suite.hidden = false;
    suite.focus({ preventScroll: true });
    /* Sur un petit écran, le bouton suivant peut tomber sous le bord : on le ramène sous le pouce. */
    suite.scrollIntoView({ block: "nearest", behavior: calme.matches ? "auto" : "smooth" });
  };

  const suite = () => {
    if (session.index + 1 < session.duels.length) { session.index += 1; ouvrirAudio(); ouvrirDuel(); basculer("a"); }
    else if (session.artiste) preparerVote();
    else terminer(false);
  };

  /* Un son qui ne charge pas : on remplace le duel au lieu de bloquer le péage. */
  const passer = () => {
    const duel = courant.duel;
    noter("passe", { a: duel.a.slug, b: duel.b.slug });
    arreterTout();
    session.duels.splice(session.index, 1);
    const prises = new Set(session.duels.map((d) => clePaire(d.a, d.b)).concat(clePaire(duel.a, duel.b)));
    const [remplacant] = tirerDuels(session.extraits, 1, prises);
    if (remplacant) session.duels.splice(session.index, 0, remplacant);
    if (session.index < session.duels.length) { ouvrirAudio(); ouvrirDuel(); basculer("a"); }
    else if (session.artiste && session.resultats.length) preparerVote();
    else terminer(false);
  };

  /* ---------- La voix du jour ---------- */
  const dejaVote = () => memoire.lire().votes?.[session.artiste.slug] === aujourdHui();
  const preparerVote = () => {
    arreterTout();
    const deja = dejaVote();
    $("[data-vote-nom]", page).textContent = session.artiste.artiste;
    $("[data-vote-photo]", page).src = session.artiste.photo || "images/artiste-900.webp";
    $("[data-vote-surtitre]", page).textContent = deja ? "Ta voix d'aujourd'hui est déjà comptée" : "Ta voix est ouverte";
    $("[data-voter]", page).textContent = deja ? "Voir ma carte" : `Voter pour ${session.artiste.artiste}`;
    $("[data-vote-note]", page).textContent = deja
      ? "Une voix par jour et par artiste. Reviens demain pour voter encore."
      : "Une voix gratuite par jour. Elle compte dans «\u00a0Le soutien\u00a0», jamais dans le classement à l'aveugle.";
    /* Le péage devient un don : avant sa voix, le fan a porté des inconnus, et la page les nomme. */
    const portes = [...new Set(session.resultats.map((r) => r.duel[r.choix].artiste))];
    const blocPortes = $("[data-portes]", page);
    blocPortes.textContent = portes.length
      ? `Avant ta voix, ton oreille a porté ${portes.length > 1 ? `${portes.slice(0, -1).join(", ")} et ${portes.at(-1)}` : portes[0]}, sans savoir qui chantait.`
      : "";
    blocPortes.hidden = !portes.length;
    montrer("vote");
  };

  const voter = () => {
    const etat = memoire.lire();
    etat.votes = { ...(etat.votes || {}), [session.artiste.slug]: aujourdHui() };
    memoire.ecrire(etat);
    noter("voix", { slug: session.artiste.slug });
    navigator.vibrate?.([12, 40, 12]);
    dire(`Ta voix pour ${session.artiste.artiste} est comptée.`);
    terminer(true);
  };

  /* ---------- Le résultat : la ligne du jour, la facture de données, la carte ---------- */
  /* Deux formes, pas deux couleurs : 🔥 avec la foule, ❄️ contre elle ; 🎧 tant que la foule n'a pas d'avis. */
  const foulesConnues = () => session.resultats.length > 0 && session.resultats.every((x) => x.foule);
  const signesDuJour = () => (foulesConnues()
    ? session.resultats.map((x) => (x.foule.part >= 50 ? "🔥" : "❄️")).join("")
    : "🎧".repeat(Math.max(1, session.resultats.length)));
  const ligneDuJour = () => {
    const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const r = session.resultats;
    if (!foulesConnues()) return `Jeune Artiste · ${date} · ${r.length > 1 ? `${r.length} duels` : "1 duel"} à l'aveugle · ${signesDuJour()}`;
    /* Le score dit le côté le plus fort : aller contre la foule est un goût, pas un échec. */
    const avec = r.filter((x) => x.foule.part >= 50).length, contre = r.length - avec;
    return `Jeune Artiste · ${date} · ${signesDuJour()} · ${avec >= contre ? `${avec}/${r.length} avec la foule` : `${contre}/${r.length} contre la foule`}`;
  };

  /* Ce que la page a vraiment coûté en données, compté par le navigateur (0 = tout venait du cache). */
  const poidsPage = () => {
    if (!performance.getEntriesByType) return null;
    const entrees = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")];
    if (!entrees.length || entrees.every((e) => typeof e.transferSize !== "number")) return null;
    return entrees.reduce((s, e) => s + (e.transferSize || 0), 0);
  };
  const formatPoids = (o) => (o < 950000 ? `${Math.max(1, Math.round(o / 1000))}${NBSP}Ko` : `${(o / 1e6).toFixed(1).replace(".", ",")}${NBSP}Mo`);
  const formatDuree = (s) => (s < 60 ? `${s}${NBSP}s` : `${Math.floor(s / 60)}${NBSP}min${NBSP}${String(s % 60).padStart(2, "0")}${NBSP}s`);

  const lienDePartage = () => {
    const lien = new URL(location.pathname, location.origin);
    if (session.artiste) lien.searchParams.set("pour", session.artiste.slug);
    return lien;
  };

  /* La carte : une image 9:16 dessinée sur le téléphone, prête pour un statut ou une story. */
  const chargerImage = (src) => new Promise((ok, ko) => { const img = new Image(); img.onload = () => ok(img); img.onerror = ko; img.src = src; });
  const police = (x, poids, taille, etroite) => {
    x.font = `${poids} ${taille}px Archivo, system-ui, sans-serif`;
    if ("fontStretch" in x) x.fontStretch = etroite ? "extra-condensed" : "normal";
  };
  const ecrire = (x, texte, cx, y, { poids = 900, taille, largeur, couleur, etroite = true }) => {
    let t = taille;
    police(x, poids, t, etroite);
    while (x.measureText(texte).width > largeur && t > 20) { t -= 4; police(x, poids, t, etroite); }
    x.fillStyle = couleur;
    x.fillText(texte, cx, y);
  };
  const dessinerCarte = async ({ ligne1, ligne2, sous, signes, photo, pied, facture }) => {
    const W = 1080, H = 1920;
    const toile = document.createElement("canvas");
    toile.width = W;
    toile.height = H;
    const x = toile.getContext("2d");
    try { await document.fonts.load("900 120px Archivo"); } catch { /* police du système */ }
    x.fillStyle = "#0d0b0a";
    x.fillRect(0, 0, W, H);
    const faisceau = x.createLinearGradient(0, 170, 0, 1520);
    faisceau.addColorStop(0, "rgba(255, 243, 232, .5)");
    faisceau.addColorStop(0.55, "rgba(255, 160, 100, .17)");
    faisceau.addColorStop(1, "rgba(255, 106, 43, 0)");
    x.fillStyle = faisceau;
    x.beginPath(); x.moveTo(478, 170); x.lineTo(602, 170); x.lineTo(1050, 1520); x.lineTo(30, 1520); x.closePath(); x.fill();
    x.fillStyle = "#2b231f";
    x.fillRect(505, 140, 70, 32);
    x.save();
    x.translate(80, 52);
    x.scale(2.6, 2.6);
    x.fillStyle = "#ff6a2b";
    x.fill(new Path2D("M2 9h4v6H2zM8 3h4v18H8zM14 7h4v10h-4zM20 10h3v4h-3z"));
    x.restore();
    x.textAlign = "left";
    ecrire(x, "JEUNE ARTISTE", 158, 108, { taille: 56, largeur: 420, couleur: "#fbf4ee" });
    x.textAlign = "right";
    ecrire(x, "DUELS À L'AVEUGLE", 1000, 102, { poids: 800, taille: 34, largeur: 400, couleur: "#ff6a2b", etroite: false });
    x.textAlign = "center";
    let y;
    if (photo) {
      const img = await chargerImage(photo);
      const pw = 680, ph = 850, px = (W - pw) / 2, py = 250;
      x.save();
      x.shadowColor = "rgba(0, 0, 0, .65)";
      x.shadowBlur = 70;
      x.shadowOffsetY = 34;
      x.fillStyle = "#000";
      x.fillRect(px, py, pw, ph);
      x.restore();
      const r = Math.max(pw / img.naturalWidth, ph / img.naturalHeight);
      const sw = pw / r, sh = ph / r;
      x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * 0.3, sw, sh, px, py, pw, ph);
      const fondu = x.createLinearGradient(0, py + ph * 0.55, 0, py + ph);
      fondu.addColorStop(0, "rgba(13, 11, 10, 0)");
      fondu.addColorStop(1, "rgba(13, 11, 10, .85)");
      x.fillStyle = fondu;
      x.fillRect(px, py, pw, ph);
      y = 1250;
      ecrire(x, ligne1, W / 2, y, { taille: 118, largeur: 940, couleur: "#fbf4ee" });
      y += 200;
      ecrire(x, ligne2, W / 2, y, { taille: 240, largeur: 960, couleur: "#ff6a2b" });
      y += 96;
    } else {
      y = 760;
      ecrire(x, ligne1, W / 2, y, { taille: 150, largeur: 940, couleur: "#fbf4ee" });
      y += 290;
      ecrire(x, ligne2, W / 2, y, { taille: 320, largeur: 960, couleur: "#ff6a2b" });
      y += 110;
    }
    ecrire(x, sous, W / 2, y, { poids: 500, taille: 44, largeur: 940, couleur: "#c2b5aa", etroite: false });
    y += photo ? 128 : 190;
    x.font = `${photo ? 92 : 130}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    x.fillStyle = "#fbf4ee";
    x.fillText(signes, W / 2, y);
    x.fillStyle = "#191513";
    x.fillRect(0, H - 220, W, 220);
    x.fillStyle = "#ff6a2b";
    x.fillRect(0, H - 220, W, 6);
    ecrire(x, pied, W / 2, H - 128, { poids: 700, taille: 40, largeur: 960, couleur: "#fbf4ee", etroite: false });
    if (facture) ecrire(x, facture, W / 2, H - 66, { poids: 500, taille: 32, largeur: 960, couleur: "#c2b5aa", etroite: false });
    return new Promise((ok, ko) => toile.toBlob((blob) => (blob ? ok(blob) : ko(new Error("carte"))), "image/jpeg", 0.9));
  };

  const partager = async (message, nomFichier) => {
    const blob = session.carte;
    if (blob && navigator.canShare && navigator.share) {
      const fichier = new File([blob], nomFichier, { type: "image/jpeg" });
      if (navigator.canShare({ files: [fichier] })) {
        try { await navigator.share({ files: [fichier], text: message }); noter("partage", { via: "carte" }); return; }
        catch (e) { if (e.name === "AbortError") return; }
      }
    }
    if (navigator.share) {
      try { await navigator.share({ text: message }); noter("partage", { via: "texte" }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    /* Ordinateur : la carte s'enregistre et le message se copie, prêt à coller. */
    if (blob) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = nomFichier;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    let copie = false;
    try { await navigator.clipboard.writeText(message); copie = true; } catch { /* presse-papiers refusé */ }
    dire(blob ? (copie ? "Carte enregistrée, message copié." : "Carte enregistrée.") : (copie ? "Message copié." : "Partage impossible sur ce navigateur."));
    noter("partage", { via: "enregistrement" });
  };

  const terminer = async (aVote) => {
    arreterTout();
    const voix = aVote && session.artiste;
    const n = session.resultats.length;
    const ligne = ligneDuJour();
    const lien = lienDePartage();
    const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    $("[data-fin-titre]", page).textContent = voix ? "Ta voix est comptée." : "Ton oreille a parlé.";
    $("[data-fin-texte]", page).textContent = voix
      ? `Envoie ta carte à ${session.artiste.artiste} et à tes amis : chacun juge ${duels(n)} à l'aveugle avant de voter.`
      : "Partage ta ligne du jour. De nouveaux duels t'attendent demain.";
    $("[data-ligne]", page).textContent = ligne;
    const message = voix
      ? `J'ai voté pour ${session.artiste.artiste} après ${duels(n)} à l'aveugle. À ton tour${NBSP}: ${lien}`
      : `${ligne}. Ton oreille fait mieux${NBSP}? ${lien}`;
    const nomFichier = `jeune-artiste-${voix ? `voix-${session.artiste.slug}` : "duels"}-${aujourdHui()}.jpg`;
    $("[data-whatsapp]", page).href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    const bouton = $("[data-partager]", page);
    bouton.textContent = navigator.share ? "Partager ma carte" : "Enregistrer ma carte";
    bouton.onclick = () => partager(message, nomFichier);

    const octets = poidsPage();
    const secondes = session.debut ? Math.round((performance.now() - session.debut) / 1000) : 0;
    const facture = $("[data-facture]", page);
    facture.replaceChildren();
    if (octets !== null) {
      const b = document.createElement("b");
      b.textContent = octets ? formatPoids(octets) : "presque rien";
      facture.append("Depuis l'ouverture de la page : ", b, octets ? " de données, mesurés par ton navigateur." : ", tout était déjà sur ton téléphone.");
    }
    facture.hidden = octets === null;
    montrer("fin");
    afficherClassements();

    const carte = $("[data-carte]", page);
    carte.hidden = true;
    try {
      session.carte = await dessinerCarte({
        ligne1: voix ? "J'AI VOTÉ POUR" : "J'AI JUGÉ",
        ligne2: voix ? session.artiste.artiste.toUpperCase() : (n > 1 ? `${n} DUELS` : "UN DUEL"),
        sous: voix ? `après ${duels(n)} à l'aveugle · ${date}` : `à l'aveugle, sans nom ni visage · ${date}`,
        signes: signesDuJour(),
        photo: voix ? session.artiste.photo || "images/artiste-900.webp" : null,
        pied: `À ton tour : ${lien.host}${lien.pathname}${lien.search}`,
        facture: secondes ? `Partie jouée en ${formatDuree(secondes)}${octets ? `, avec ${formatPoids(octets)} de données` : ""}` : "",
      });
      const img = $("[data-carte-image]", page);
      if (img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(session.carte);
      img.alt = voix ? `Ta carte : j'ai voté pour ${session.artiste.artiste} après ${duels(n)} à l'aveugle.` : `Ta carte : ${ligne}.`;
      carte.hidden = false;
    } catch {
      session.carte = null;
    }
  };

  /* ---------- Les deux classements, côte à côte, jamais mélangés ---------- */
  const afficherClassements = async () => {
    const bloc = $(".classements", page);
    let donnees = null;
    try { donnees = await source.classements(); } catch { donnees = null; }
    const note = $("[data-classements-vide]", bloc);
    if (!donnees) {
      note.textContent = "Les classements s'affichent dès l'ouverture des duels.";
      note.hidden = false;
      $$(".tableau", bloc).forEach((t) => { t.hidden = true; });
      bloc.hidden = false;
      return;
    }
    note.textContent = "Démo : chiffres simulés, pour voir la page remplie.";
    note.hidden = !DEMO;
    const remplir = (cle, liste, mesure) => {
      const ol = $(`[data-classement="${cle}"]`, bloc);
      ol.replaceChildren(...liste.slice(0, 5).map((r, i) => {
        const li = document.createElement("li");
        const rang = document.createElement("span"), img = document.createElement("img"), nom = document.createElement("b"), valeur = document.createElement("span");
        rang.className = "rang nb";
        rang.textContent = i + 1;
        img.alt = "";
        img.width = 40;
        img.height = 40;
        img.loading = "lazy";
        img.src = r.photo;
        nom.textContent = r.artiste;
        valeur.className = "mesure nb";
        valeur.textContent = mesure(r);
        li.append(rang, img, nom, valeur);
        if (r.slug === session.artiste?.slug) li.classList.add("toi");
        return li;
      }));
      ol.closest(".tableau").hidden = false;
    };
    remplir("aveugle", donnees.aveugle, (r) => `${pourcent(r.victoires)} de duels gagnés`);
    remplir("soutien", donnees.soutien, (r) => `${r.voix}${NBSP}voix`);
    bloc.hidden = false;
  };

  /* ---------- Démarrage, vide, panne ---------- */
  const montrerVide = () => {
    const date = sourceManifeste.ouverture
      ? new Date(`${sourceManifeste.ouverture}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })
      : null;
    $("[data-vide-titre]", page).textContent = date ? `La scène ouvre le ${date}.` : "La scène ouvre bientôt.";
    $("[data-vide-texte]", page).textContent = "Les artistes envoient leurs extraits en ce moment. Inscris-toi pour être prévenu à l'ouverture.";
    $("[data-vide-liens]", page).hidden = false;
    $("[data-reessayer]", page).hidden = true;
    montrer("vide", { focus: false });
  };
  const montrerPanne = (horsLigne) => {
    $("[data-vide-titre]", page).textContent = horsLigne ? "Pas de réseau pour l'instant." : "Les sons ne chargent pas.";
    $("[data-vide-texte]", page).textContent = horsLigne
      ? "Les duels reviennent dès que la connexion revient. Rien n'est perdu."
      : "Réessaie dans un instant. Si ça continue, la scène est en réglage.";
    $("[data-vide-liens]", page).hidden = true;
    $("[data-reessayer]", page).hidden = false;
    montrer("vide", { focus: false });
  };

  const demarrer = async () => {
    if (DEMO) { page.classList.add("demo"); $(".badge-demo", page).hidden = false; }
    let extraits;
    try { extraits = await source.extraits(); }
    catch { montrerPanne(navigator.onLine === false); return; }
    session.extraits = extraits;
    session.artiste = POUR ? extraits.find((e) => e.slug === POUR) || null : null;
    session.duels = tirerDuels(extraits, PEAGE);
    if (!session.duels.length) { montrerVide(); return; }
    noter("arrivee", { lien: document.referrer ? "externe" : "direct" });
    preparerAccueil();
    montrer("accueil", { focus: false });
  };

  const commencer = () => {
    if (!session.duels.length) { montrerVide(); return; }
    ouvrirAudio();
    session.index = 0;
    session.resultats = [];
    session.debut = performance.now();
    ouvrirDuel();
    basculer("a");
  };

  /* ---------- Les gestes ---------- */
  page.addEventListener("click", (evt) => {
    const cible = evt.target.closest("button");
    if (!cible || !page.contains(cible)) return;
    if (cible.matches("[data-commencer]")) commencer();
    else if (cible.matches(".poste-ecoute")) toucher(cible.closest(".poste").dataset.cote);
    else if (cible.matches("[data-choisir]")) choisir(cible.dataset.choisir);
    else if (cible.matches("[data-suite]")) suite();
    else if (cible.matches("[data-passer]")) passer();
    else if (cible.matches("[data-voter]")) { if (dejaVote()) terminer(true); else voter(); }
    else if (cible.matches("[data-rejouer]")) { session.duels = tirerDuels(session.extraits, PEAGE); commencer(); }
    else if (cible.matches("[data-reessayer]")) { montrer("chargement", { focus: false }); demarrer(); }
  });

  /* Glisser le crossfader : les deux sons se mélangent, le plus fort compte comme écouté. */
  curseur.addEventListener("input", () => {
    if (!courant || courant.choisi) return;
    ouvrirAudio();
    cancelAnimationFrame(tween);
    tween = 0;
    enPause = false;
    courant.message = null;
    fader = Number(curseur.value) / 100;
    appliquerFader();
  });

  /* Clavier : 1 et 2 écoutent ou mettent en pause, les flèches règlent le crossfader, la tabulation
     mène aux boutons « Je choisis ». */
  document.addEventListener("keydown", (evt) => {
    if (page.dataset.etat !== "duel" || evt.altKey || evt.ctrlKey || evt.metaKey || evt.target.matches("input[type=text], textarea")) return;
    if (evt.key === "1" || evt.key === "2") { evt.preventDefault(); toucher(evt.key === "1" ? "a" : "b"); }
  });

  /* Quitter la page arrête le son ; le réseau qui revient relance une page en panne. */
  document.addEventListener("visibilitychange", () => { if (document.hidden) { enPause = true; arreterTout(); } });
  addEventListener("online", () => { if (page.dataset.etat === "vide" && !$("[data-reessayer]", page).hidden) demarrer(); });

  demarrer();
})();
