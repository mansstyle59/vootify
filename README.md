# O Music

Lecteur de musique pour téléphone et ordinateur, compatible avec les add-ons Stremio. O Music n'héberge et ne fournit aucune musique.

- En ligne : https://mansstyle59.github.io/vootify/
- Applis (Android, iPhone, Mac, Windows) : [dernière version](https://github.com/mansstyle59/vootify/releases/latest)

| Dossier | Rôle |
| --- | --- |
| `www/` | L'appli, un seul code pour toutes les surfaces (sans étape de compilation) |
| `mobile/` | Android et iPhone (Capacitor) |
| `desktop/` | Mac et Windows (Electron) |
| `demo-addon/` | Add-on de démonstration, musique sous licence libre (`LICENCES.md`) |
| `tests/` | `node tests/serveur.mjs`, puis `python tests/essai.py <chrome> <dossier de captures>` (l'appli) `tests/recherche.py` (add-ons de formats variés), `tests/base.py` (recherche dans la base musicale ouverte), `tests/bibliotheque.py` (playlists, file, minuterie, import) et `tests/comptes.py` (import Spotify, avec un faux compte) ; `tests/android.mjs` sur un émulateur, voir la branche `ci/android` |

Un push sur `Root` met le site en ligne et publie une version. L'ancienne appli Vootify est conservée dans la branche `vootify-archive`.

## Base musicale

La recherche affiche aussi les titres, artistes et albums de MusicBrainz, classés avec ListenBrainz, et les pochettes de Cover Art Archive (`www/js/catalogue.js`). Aucune clé. MusicBrainz demande une requête par seconde au plus et réserve la gratuité à l'usage non commercial. Aucun son ne vient de là : la lecture cherche le titre dans les add-ons installés.

Quand MusicBrainz est saturé (réponse 503), la recherche passe par celle de ListenBrainz (`labs.api.listenbrainz.org`) : dix titres au plus, et la page signale que la liste est incomplète. Les singles d'un artiste sont lus par pages de cent, quatre au plus.

L'accueil montre les tops de la semaine de ListenBrainz (un titre par artiste, gardés douze heures) et des playlists par genre, livrées dans `www/genres.json`. Pour les renouveler : `node outils/genres.mjs`. L'appli n'utilise que les adresses ouvertes sans compte ; « top-recordings-for-artist », réservée aux comptes, est remplacée par les singles de l'artiste classés par nombre d'auditeurs.
