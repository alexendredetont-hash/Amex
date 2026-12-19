# J.A.R.V.I.S. pour Ray-Ban Meta (Android)

Un assistant vocal façon Iron Man qui tourne sur ton téléphone Android et passe par tes lunettes Ray-Ban Meta :
**tu parles dans le micro des lunettes, Jarvis voit par leur caméra et te répond dans les haut-parleurs des branches.**

Le cerveau est **Claude** (Anthropic). La caméra des lunettes passe par le **SDK officiel de Meta**
(*Wearables Device Access Toolkit* 1.2.0, encore en « developer preview »).

```
 Lunettes ──Bluetooth──► Téléphone (appli Jarvis) ──Internet──► Claude
   micro  ─────────────►  reconnaissance vocale
   caméra ─SDK Meta────►  photo ──────────────────────────────► vision
   HP     ◄─────────────  synthèse vocale ◄─────────────────── réponse
```

---

## Ce que Jarvis sait faire

| Tu dis… | Jarvis… |
|---|---|
| « C'est quoi ça ? », « Lis-moi ce panneau », « Traduis ce menu » | prend une photo avec **la caméra des lunettes** et l'analyse |
| « Combien de calories dans mon assiette ? », « C'est quelle plante ? » | idem, avec la vision de Claude |
| « Quelle météo demain à Lyon ? », « Le score du PSG ? » | fait une **recherche web** |
| « Minuteur 10 minutes pour les pâtes », « Réveille-moi à 7 h » | règle un **minuteur / une alarme** |
| « Envoie à Maman : j'arrive dans 10 minutes » | envoie un **SMS** (après ta confirmation) |
| « Appelle Karim » | lance un **appel** (après ta confirmation), le son sort dans les lunettes |
| « Emmène-moi à la gare à pied » | lance la **navigation Google Maps** (instructions dans les lunettes) |
| « Mets du Daft Punk » | lance la **musique** (Spotify, YouTube Music…) |
| « Où suis-je ? » | donne ta **position** et l'adresse |
| « Souviens-toi que je suis allergique aux noix » | **mémoire à long terme** (gardée d'une conversation à l'autre) |
| « Ajoute du lait à ma liste », « Lis mes notes » | **notes / liste de courses** |
| « Merci Jarvis » | termine la conversation |

**Mode conversation** : après chaque réponse, Jarvis réécoute tout seul (bip), jusqu'à ce que tu dises « merci » ou que tu te taises.

### Comment l'appeler
1. **« Hey Meta, ouvre Jarvis »** (ou « Hey Meta, lance Jarvis ») : le SDK Meta réveille l'appli (fonction *voice invocations*, toute récente : si ta version de Meta AI ne la gère pas encore, utilise les autres moyens).
2. Le bouton **Parler** de la notification (téléphone verrouillé ou en poche, un geste).
3. La **tuile des réglages rapides** « Jarvis » (glisse du haut de l'écran → touche Jarvis).
4. Le gros bouton **PARLER** dans l'appli.

---

## Installation (≈ 15 minutes)

### Ce qu'il te faut
- Un téléphone **Android 10 ou plus récent**.
- Tes **Ray-Ban Meta** appairées dans l'appli **Meta AI** (à jour).
- Une **clé API Claude** : sur <https://console.anthropic.com> → *API Keys* → *Create Key* (il faut ajouter un moyen de paiement ; c'est facturé à l'usage, quelques centimes par question, un peu plus avec une photo).

### Étape 1 — Activer le mode développeur dans Meta AI
1. Ouvre l'appli **Meta AI** → **Paramètres** → **Infos sur l'appli** (*App Info*).
2. Touche **5 fois** le **numéro de version**.
3. Active **Developer Mode** et confirme.

> ⚠️ Depuis le **9 décembre 2026**, Meta exige un **compte développeur vérifié** et un **compte de test désigné** pour utiliser le mode développeur.
> Crée ton compte sur le *Wearables Developer Center* (<https://wearables.developer.meta.com>) et fais la vérification d'identité avant.

### Étape 2 — Installer l'appli Jarvis
- Récupère le fichier **`Jarvis.apk`** sur ton téléphone, ouvre-le et accepte « Installer des applis inconnues ».
- Ou compile-la toi-même (voir plus bas).

### Étape 3 — Configurer Jarvis (dans l'appli)
1. Colle ta **clé API Claude** → *Enregistrer la clé*.
2. **1. Connecter mes lunettes** → l'appli Meta AI s'ouvre → accepte. (Jarvis apparaît ensuite dans Meta AI → *App connections* → *Developer mode apps*.)
3. **2. Autoriser la caméra des lunettes** → accepte dans Meta AI.
4. **3. Autoriser micro, contacts, SMS, position** → accepte tout ce que tu veux utiliser.
5. Touche **PARLER**, attends le bip, et dis : « Jarvis, qu'est-ce que je regarde ? »

Astuce : désactive l'optimisation de batterie pour Jarvis (Paramètres Android → Applis → Jarvis → Batterie → *Sans restriction*) pour qu'il reste disponible en poche.

---

## Compiler soi-même

```bash
cd jarvis-android
./gradlew assembleRelease        # → app/build/outputs/apk/release/app-release.apk
```
Il faut le SDK Android (Android Studio, ou `sdk.dir=...` dans `local.properties`) et Java 17+.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `JarvisService.kt` | service en arrière-plan : boucle écouter → réfléchir → parler, réveil par « Hey Meta » |
| `JarvisBrain.kt` | Claude (`claude-opus-5-5`) + les outils + la recherche web |
| `GlassesCamera.kt` | photo par la caméra des lunettes (SDK Meta `mwdat-camera`) |
| `Voice.kt` | micro des lunettes (Bluetooth), reconnaissance vocale, synthèse vocale |
| `PhoneTools.kt` | minuteurs, alarmes, SMS, appels, GPS, Maps, musique, mémoire, notes |
| `MainActivity.kt` | écran de réglage |

Pour changer la personnalité de Jarvis, modifie `systemPrompt()` dans `JarvisBrain.kt`.
Pour ajouter un pouvoir : ajoute un `tool(...)` dans `TOOLS` et sa ligne dans `runTool()`.

## Limites à connaître
- Le SDK Meta est en **developer preview** : l'appli ne peut pas être publiée sur le Play Store, seulement installée par toi (ou partagée avec jusqu'à 100 testeurs via le Developer Center).
- Pas de mot de réveil « Jarvis » permanent (ça viderait la batterie) : on passe par « Hey Meta, ouvre Jarvis », la notification ou la tuile.
- La reconnaissance vocale utilise le service Google du téléphone ; la voix est celle de la synthèse vocale Android (réglable dans Paramètres → Synthèse vocale).
- Ta clé API est stockée dans l'appli, sur ton téléphone uniquement : ne partage pas l'APK configuré.
