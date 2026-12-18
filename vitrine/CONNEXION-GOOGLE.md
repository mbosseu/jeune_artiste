# Activer la connexion avec Google

Le code est prêt dans `compte.js`. Il manque seulement l'identifiant client, à créer une fois pour toute l'équipe. C'est gratuit.

## 1. Créer le projet

1. Ouvrir https://console.cloud.google.com et se connecter avec le compte Google du projet.
2. En haut, ouvrir le sélecteur de projet, puis **Nouveau projet**. Nom : `Jeune Artiste`.
3. Vérifier que ce projet est bien sélectionné en haut de la page.

## 2. Présenter l'application

1. Ouvrir https://console.cloud.google.com/auth/overview puis **Commencer**.
2. Nom de l'application : `Jeune Artiste`. Choisir l'e-mail d'assistance.
3. Audience : **Externe**.
4. Indiquer un e-mail de contact, puis terminer.
5. Dans **Audience**, ajouter comme **utilisateurs de test** les adresses Gmail de l'équipe. Tant que l'application est en test, seules ces adresses sont sûres de pouvoir se connecter.

## 3. Créer l'identifiant

1. Ouvrir https://console.cloud.google.com/auth/clients puis **Créer un client**.
2. Type d'application : **Application Web**. Nom : `Vitrine`.
3. Dans **Origines JavaScript autorisées**, ajouter ces deux adresses, sans barre oblique à la fin :
   - `http://localhost`
   - `http://localhost:4173`
4. Laisser vide **URI de redirection autorisés**.
5. Créer, puis copier l'**ID client**. Il finit par `.apps.googleusercontent.com`.

## 4. Le coller dans le site

Dans `compte.js`, entre les guillemets :

```js
const ID_CLIENT_GOOGLE = "xxxx.apps.googleusercontent.com";
```

L'ID client est public. Le **code secret du client** ne sert pas ici : ne jamais le mettre dans le code, sur GitHub ou dans un message.

## 5. Tester

Double-cliquer sur `ouvrir-le-site.cmd` (Python doit être installé), ouvrir http://localhost:4173/inscription.html, choisir un rôle, puis cliquer sur « Continuer avec Google ». Ouvrir la page HTML par un double-clic ne marche pas : il faut passer par `localhost`.

Si Google affiche une erreur d'origine, vérifier l'étape 3 et patienter quelques minutes : les changements ne sont pas toujours immédiats.

## Avant la mise en ligne

- Ajouter la vraie adresse du site (en `https://`) dans les origines autorisées.
- Publier l'application dans **Audience**, avec une page d'accueil et une page de confidentialité.
- Vérifier l'identité côté serveur. Aujourd'hui, la personne est seulement affichée dans son navigateur : rien n'est enregistré ni protégé.
