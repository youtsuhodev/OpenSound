# OpenSound

Lecteur de musique de bureau **à usage personnel**, dans l'esprit de Spotify, qui s'appuie sur le catalogue de YouTube Music.

> ⚠️ **Usage strictement personnel.** Le son vient du lecteur officiel YouTube intégré et les informations (titres, pochettes, artistes) viennent de YouTube Music. Le code est sous licence MIT, mais ce contenu reste soumis aux conditions de YouTube : l'application ne doit être ni vendue ni distribuée.

## Fonctionnalités

- **Accueil** : rayons YouTube Music (mix, nouveautés, ambiances…), écoutés récemment, titres likés.
- **Recherche** : suggestions pendant la frappe (Ctrl+K), meilleur résultat, filtres Titres, Albums, Artistes, Playlists et Clips.
- **Pages** album, artiste (titres populaires, discographie, radio, abonnement) et playlist YouTube Music, avec un lien « Tout afficher » sur chaque rayon.
- **Lecteur** : lecture et pause, précédent et suivant, avance dans le titre, volume, muet, lecture aléatoire, répétition de la file ou du titre.
- **File d'attente** : lire ensuite, ajouter à la file, réordonner par glisser-déposer, retirer, vider. Quand la file se termine, une radio prend le relais (désactivable).
- **Paroles synchronisées** (LRCLIB) : défilement automatique et clic sur une ligne pour y aller.
- **Vue lecture** en plein écran.
- **Bibliothèque locale** : titres likés, playlists personnelles (créer, renommer, réordonner, supprimer), albums et playlists enregistrés, artistes suivis, historique.
- **Reprise automatique** : file d'attente et position restaurées au redémarrage.
- **Raccourcis** : Espace, Ctrl+←/→ (titre précédent/suivant), Ctrl+↑/↓ (volume), ←/→ (±10 s). Les touches multimédia du clavier fonctionnent aussi.
- **Export et import** de la bibliothèque dans un fichier JSON.
- **Discord Rich Presence**, optionnel.
- **Titres non intégrables** : quand l'auteur bloque la lecture hors de YouTube, une autre version du même titre est cherchée automatiquement.

## Lancer l'application

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm start          # compile puis lance l'application
npm run dev        # mode développement (rechargement à chaud de l'interface)
npm run pack       # produit release/win-unpacked/OpenSound.exe
```

Les données (bibliothèque, réglages, position de lecture) sont dans `%APPDATA%/opensound/library.json`. Une copie de secours `.bak` est faite à chaque écriture. Le bouton « Ouvrir le dossier des données » des Réglages y mène directement.

## Fonctionnement

| Partie | Rôle |
|---|---|
| `electron/ytmusic.ts`, `electron/ytm-parse.ts` | Client de l'API web de YouTube Music (recherche, accueil, albums, artistes, playlists, radio) et lecture de ses réponses |
| `electron/lyrics.ts` | Paroles via LRCLIB |
| `electron/library.ts` | Bibliothèque locale (écriture atomique avec copie de secours) |
| `electron/main.ts` | Fenêtre, petit serveur local de l'interface, échanges avec l'interface (IPC), touches multimédia, Discord |
| `src/` | Interface React 19, Tailwind 4 et Zustand |
| `src/lib/ytplayer.ts` | Pilotage du lecteur officiel YouTube intégré (IFrame Player API) |
| `src/store/player.ts` | File d'attente, lecture, radio automatique, relance quand la lecture se bloque |

**Pourquoi l'interface passe par `http://localhost`** : YouTube refuse de lire la plupart des titres musicaux dans un lecteur intégré quand la page n'a pas d'origine web reconnue. C'est pourquoi l'application sert son interface en local sur `localhost:47821` (ou un autre port libre), ou sur `localhost:5173` en développement.

**Limites connues** :
- Des publicités YouTube peuvent apparaître : ce sont celles du lecteur officiel.
- La vidéo reste visible dans le panneau de droite, comme l'exigent les règles du lecteur intégré.
- Il faut une connexion Internet.

## Tests

```bash
npm test               # tests unitaires (lecture des réponses, file d'attente, paroles, bibliothèque)
npm run test:live      # tests réseau contre YouTube Music
npm run test:e2e       # 19 scénarios dans l'application réelle (Playwright)
npm run test:playback  # banc de lecture sans automatisation (lecture longue, sauts, enchaînements, radio)
npm run test:all       # tout, dans l'ordre
```

Sous Playwright, YouTube coupe le flux au bout d'environ 45 s, car le navigateur se signale comme automatisé. Les scénarios de bout en bout restent donc sous cette durée. La lecture longue est vérifiée à part par `test:playback`, qui lance l'application normalement.

## Licence

Code sous licence MIT (voir `LICENSE`). Le contenu musical et les métadonnées appartiennent à leurs ayants droit et restent soumis aux conditions de YouTube.
