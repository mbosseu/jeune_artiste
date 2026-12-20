/* Jeune Artiste : l'achat ne se perd jamais.
   Sur une page beat, « Payer » envoie le beat, la licence et le moyen dans l'adresse
   (?beat=bloc-9&licence=premium&moyen=mobile), le format prévu pour le panier.
   - À l'envoi : on garde aussi le titre du beat dans l'onglet, pour l'afficher pendant
     l'inscription (compte.js). Rien d'autre : le prix sera relu dans la base, jamais ici.
   - Au retour : on recoche la licence et le moyen reçus dans l'adresse. */
(() => {
  const formulaire = document.getElementById("acheter");
  if (!formulaire) return;

  const recu = new URLSearchParams(location.search);
  for (const nom of ["licence", "moyen"]) {
    const valeur = recu.get(nom);
    const choix = valeur && [...formulaire.elements[nom]].find((c) => c.value === valeur);
    if (choix) choix.checked = true;
  }

  formulaire.addEventListener("submit", () => {
    const donnees = new FormData(formulaire);
    const achat = {
      beat: donnees.get("beat"),
      titre: document.querySelector("h1")?.textContent.trim() || "",
      licence: donnees.get("licence"),
      moyen: donnees.get("moyen"),
    };
    try { sessionStorage.setItem("achat", JSON.stringify(achat)); } catch { /* onglet privé : l'adresse suffit */ }
  });
})();
