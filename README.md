# Webcut — studio de montage vidéo dans le navigateur

Webcut est un logiciel de montage vidéo non linéaire complet qui fonctionne **entièrement dans le navigateur**, sans rien installer. Les médias ne quittent jamais l'ordinateur : tout le traitement (lecture, compositing, effets, export) est fait localement.

## Lancer

- Ouvrir `webcut.html` (un seul fichier, tout compris) ou `index.html` directement dans Chrome, Edge ou Firefox : aucune compilation, aucune dépendance, aucune connexion.
- Ou servir le dossier (`python3 -m http.server`) / activer GitHub Pages.
- Après une modification du code, régénérer le fichier autonome : `python3 tools/build-single.py webcut.html`.

## Fonctionnalités

**Interface**
- Panneaux Source, Programme, Projet, Effets, Options d'effet, Séquence, Couleur Lumetri, Scopes, Graphiques essentiels, Mixeur audio, Historique, Infos, Marqueurs.
- Espaces de travail : Montage, Assemblage, Couleur, Effets, Audio, Titres. Cadres redimensionnables, agrandissement d'un cadre (`` ` `` ou `²`).

**Montage**
- Multipiste vidéo / audio illimité, ciblage de piste et ciblage de la source, verrouillage, verrouillage de synchro, muet, solo, masquage.
- Outils : Sélection (V), Sélection de piste en aval (A), Propagation (B), Compensée (N), Rapport de vitesse (R), Cutter (C), Déplacer le contenu (Y), Faire glisser (U), Plume (P), Main (H), Zoom (Z), Texte (T).
- Montage à 3 points depuis le moniteur Source : Insérer `,` / Écraser `.`, Élever `;`, Extraire `'`.
- Glisser-déposer depuis le projet, depuis l'explorateur de fichiers, Ctrl+glisser = insertion, Alt+glisser = duplication.
- Magnétisme, clips liés audio/vidéo, suppression ondulée, sélection et suppression des vides, copier/coller, coller les attributs, décalage image par image.
- Vitesse/durée, lecture inversée, image fixe, gain audio et normalisation, marqueurs avec couleurs et commentaires.
- Annuler/rétablir illimité (panneau Historique).

**Effets et animation**
- Mouvement (position, échelle, rotation, point d'ancrage), opacité et 17 modes de fusion, avec images clés (linéaire, lissage, accélération, décélération, maintien) et manipulation directe dans le Programme.
- Effets vidéo : Lumetri Couleur (balance des blancs, ton, saturation, vibrance, looks créatifs, vignette), luminosité/contraste, teinte/saturation, noir et blanc, sépia, négatif, flou gaussien, netteté, recadrage, retournement, mosaïque, lueur, décalage RVB, postérisation, grain, teinte bicolore, incrustation chroma, ombre portée.
- Calques d'effets, caches couleur, mire, titres (modèles, contour, ombre, arrière-plan).
- Transitions vidéo (fondus, volets, iris, poussées, zoom, flou) et audio (puissance constante, gain constant).
- Effets audio : gain, égaliseur 3 bandes, passe-haut, passe-bas, compresseur, écho. Paramètres prédéfinis (Ken Burns, fondus, VHS, voix radio…).
- Scopes : forme d'onde, parade RVB, vectorscope, histogramme.

**Audio, texte et analyse**
- Amélioration essentielle de l'audio : balises Dialogue / Musique / Effets sonores / Ambiance, intensité sonore automatique, réparation (bruit, grondement, bourdonnement, sifflantes), optimisation de la parole, atténuation automatique de la musique sous les dialogues, volume de l'élément, paramètres prédéfinis.
- Mixage des pistes audio avec potentiomètres de panoramique, curseurs gradués en dB et VU-mètres.
- Panneau Texte : piste de sous-titres (création, import SRT/WebVTT, export SRT, style), liste des graphiques.
- Propriétés du texte : sélecteur de polices avec aperçu et favoris (polices Google chargées à la demande), capitales, petites capitales, exposant, indice, souligné, décalage de ligne de base.
- Détection de montage de scène (coupe automatique aux changements de plan), masques d'opacité (ellipse / rectangle, contour progressif, inversion), recadrage automatique.
- Moniteur du programme : règles, grille des tiers, marges de sécurité, activation/désactivation globale des effets.

**Projet et export**
- Sauvegarde automatique dans le navigateur (IndexedDB, médias compris), export/import de projet `.webcut.json` avec reliaison des médias.
- Page Exporter : destinations (fichier média, image PNG, sous-titres, projet), préconfigurations, sections Vidéo / Audio / Effets / Légendes, prévisualisation et estimation de taille. Export MP4 (H.264) ou WebM, audio seul possible.

## Raccourcis principaux

| Touche | Action | Touche | Action |
|---|---|---|---|
| Espace | Lecture / arrêt | J / K / L | Navette arrière / arrêt / avant |
| ← / → | Image précédente / suivante | ↑ / ↓ | Point de montage précédent / suivant |
| I / O | Entrée / sortie | X | Marquer le clip |
| , / . | Insérer / Écraser | ; / ' | Élever / Extraire |
| Ctrl+K | Ajouter un montage | Q / W | Raccourcir jusqu'à la tête de lecture |
| Suppr / Maj+Suppr | Effacer / supprimer en propageant | Ctrl+L | Lier / dissocier |
| Ctrl+D | Transition vidéo par défaut | Ctrl+Maj+D | Transition audio par défaut |
| Ctrl+R | Vitesse/Durée | M | Marqueur |
| = / - / \ | Zoom avant / arrière / ajuster | S | Magnétisme |
| Ctrl+Z / Ctrl+Maj+Z | Annuler / rétablir | Ctrl+M | Exporter |

Tous les raccourcis sont personnalisables : **Édition › Raccourcis clavier…** (Ctrl+Alt+K). Les claviers AZERTY sont pris en charge.

## Architecture

JavaScript sans dépendance, chargé en scripts classiques (fonctionne en `file://`) :

- `js/core.js` modèle de projet, paramètres animables, historique
- `js/engine.js` moteur de lecture (synchronisation des médias, compositing canvas, transitions, Web Audio, export MediaRecorder)
- `js/ops.js` opérations de montage
- `js/timeline.js`, `js/monitors.js`, `js/panels.js`, `js/color.js` interface
- `js/effects.js` définitions des effets et traitements pixel
- `js/media.js` import, vignettes, formes d'onde, stockage IndexedDB
- `js/shortcuts.js` raccourcis, `js/export.js` export et boîtes de dialogue, `js/app.js` démarrage
