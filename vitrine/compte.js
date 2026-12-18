/* Jeune Artiste : connexion avec Google.
   1. Coller l'identifiant client ci-dessous (voir CONNEXION-GOOGLE.md). Il est public.
      Ne jamais mettre ici le « code secret du client ».
   2. Sans base de données, ce fichier sert seulement à afficher la personne.
      Il ne protège rien : la vraie vérification se fera côté serveur. */
const ID_CLIENT_GOOGLE = "771772516160-rsqqtn8a4a7mpeq52mnopmpifm3poja1.apps.googleusercontent.com";

const memoire = {
  lire(cle) { try { return JSON.parse(sessionStorage.getItem(cle)); } catch { return null; } },
  ecrire(cle, valeur) { sessionStorage.setItem(cle, JSON.stringify(valeur)); },
  vider() { ["personne", "roles", "nomScene"].forEach((cle) => sessionStorage.removeItem(cle)); },
};

/* Google refuse les pages ouvertes par un double-clic sur le fichier (file://) */
const ADRESSE_LOCALE = "http://localhost:4173/";

const MESSAGES = {
  fichier: ["Google ne marche pas sur un fichier ouvert directement.", "Lance « ouvrir-le-site.cmd », puis passe par cette adresse :"],
  config: ["Connexion pas encore activée.", "Il manque l'identifiant Google dans le fichier compte.js."],
  chargement: ["Google n'a pas répondu.", "Vérifie ta connexion, recharge la page, puis réessaie."],
  popup_failed_to_open: ["La fenêtre Google est bloquée.", "Autorise les fenêtres pour ce site, ou ouvre la page dans Chrome ou Safari."],
  popup_closed: ["Tu as fermé la fenêtre Google.", "Rien n'a été créé. Réessaie quand tu veux."],
  access_denied: ["Tu n'as pas donné l'accès.", "Rien n'a été créé. Réessaie si tu changes d'avis."],
  role: ["Choisis au moins un rôle.", "Tu pourras le changer plus tard."],
};

const form = document.querySelector("[data-google]");
const personne = memoire.lire("personne");

/* L'achat commencé sur une page beat (achat.js) arrive dans l'adresse : beat, licence, moyen.
   On le garde dans l'onglet pour le reprendre après Google, et on le dit à la personne.
   Le prix n'est jamais lu ici : côté serveur, il viendra de la base. */
const LICENCES = { basique: "Basique", premium: "Premium", exclusive: "Exclusive" };
const MOYENS = { mobile: "Mobile Money", carte: "Carte" };
const SLUG = /^[a-z0-9-]{1,80}$/;
const recu = new URLSearchParams(location.search);
if (SLUG.test(recu.get("beat") || "") && LICENCES[recu.get("licence")]) {
  const avant = memoire.lire("achat");
  try { /* un onglet sans stockage ne doit jamais empêcher la connexion Google, plus bas */
    memoire.ecrire("achat", {
      beat: recu.get("beat"),
      titre: avant?.beat === recu.get("beat") ? avant.titre : "",
      licence: recu.get("licence"),
      moyen: MOYENS[recu.get("moyen")] ? recu.get("moyen") : "mobile",
    });
  } catch { /* l'achat ne sera pas rappelé, la connexion reste possible */ }
}
const achat = memoire.lire("achat");
const achatValide = Boolean(achat && SLUG.test(achat.beat) && LICENCES[achat.licence] && MOYENS[achat.moyen]);
const lienAchat = achatValide ? `${achat.beat}.html?licence=${achat.licence}&moyen=${achat.moyen}#acheter` : null;
const resumeAchat = achatValide
  ? [achat.titre || achat.beat.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), "licence " + LICENCES[achat.licence], MOYENS[achat.moyen]].join(" · ")
  : "";

if (form) {
  const bouton = form.querySelector(".btn-google");
  const texte = bouton.querySelector("span");
  const libelle = texte.textContent;
  const erreur = document.getElementById("erreur");
  let client;

  const attendre = (oui) => {
    bouton.disabled = oui;
    texte.textContent = oui ? "En attente de Google…" : libelle;
  };
  const echouer = (type) => {
    const [titre, suite] = MESSAGES[type] || MESSAGES.chargement;
    const gras = document.createElement("b");
    gras.textContent = titre;
    erreur.replaceChildren(gras, " " + suite);
    if (type === "fichier") {
      const lien = document.createElement("a");
      lien.href = ADRESSE_LOCALE + location.pathname.split("/").pop();
      lien.textContent = "localhost:4173";
      erreur.append(" ", lien);
    }
    erreur.classList.add("visible");
    attendre(false);
  };

  const recevoir = async (reponse) => {
    if (reponse.error) return echouer(reponse.error);
    try {
      const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: "Bearer " + reponse.access_token },
      });
      if (!r.ok) throw new Error(r.status);
      const { name, given_name, email, picture } = await r.json();
      memoire.vider();
      memoire.ecrire("personne", { nom: name || given_name || "", email, photo: picture });
      memoire.ecrire("roles", new FormData(form).getAll("role"));
      /* À la connexion, un achat en cours passe avant tout le reste */
      location.href = (form.hasAttribute("data-reprendre-achat") && lienAchat) || form.dataset.google;
    } catch {
      echouer("chargement");
    }
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    erreur.classList.remove("visible");
    if (location.protocol === "file:") return echouer("fichier");
    if (form.querySelector("[name=role]") && !form.querySelector("[name=role]:checked")) return echouer("role");
    if (!ID_CLIENT_GOOGLE) return echouer("config");
    if (!window.google?.accounts?.oauth2) return echouer("chargement");
    client ??= google.accounts.oauth2.initTokenClient({
      client_id: ID_CLIENT_GOOGLE,
      scope: "openid email profile",
      prompt: "select_account",
      callback: recevoir,
      error_callback: (err) => echouer(err.type),
    });
    attendre(true);
    client.requestAccessToken();
  });
}

/* Bandeau « connecté avec… », présent sur les pages qui suivent Google */
const bandeau = document.getElementById("personne");
if (bandeau && personne) {
  bandeau.querySelector("b").textContent = personne.nom;
  bandeau.querySelector("small").textContent = personne.email;
  const photo = bandeau.querySelector("img");
  if (personne.photo) photo.src = personne.photo; else photo.remove();
  bandeau.hidden = false;
  bandeau.querySelector("button").addEventListener("click", () => {
    memoire.vider();
    location.href = "connexion.html";
  });
}

/* « Monte ta page » : nom proposé d'après Google, puis gardé pour la page de fin */
const nom = document.getElementById("nom");
if (nom) {
  if (personne && !nom.value) nom.value = personne.nom;
  nom.form.addEventListener("submit", () => memoire.ecrire("nomScene", nom.value.trim()));
}
const accueil = document.querySelector("[data-accueil]");
const nomScene = memoire.lire("nomScene");
if (accueil && (nomScene || personne)) {
  accueil.textContent = `Bienvenue, ${nomScene || personne.nom}. Par quoi tu commences\u00a0?`;
}

/* L'achat en attente : rappelé sur l'inscription et la connexion, puis proposé en premier
   à la fin de l'inscription */
const rappelAchat = document.getElementById("achat");
if (rappelAchat && achatValide) {
  rappelAchat.querySelector("span").textContent = resumeAchat;
  rappelAchat.hidden = false;
}
const reprendre = document.getElementById("reprendre");
if (reprendre && achatValide) {
  reprendre.querySelector("a").href = lienAchat;
  reprendre.querySelector("small").textContent = resumeAchat;
  reprendre.hidden = false;
  if (accueil) accueil.textContent = accueil.textContent.replace(/Par quoi tu commences\s*\?$/, "Ton achat t'attend.");
}
