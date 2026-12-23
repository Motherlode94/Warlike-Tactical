# Warlike Tactical

Jeu de stratégie temps réel 2D en vue de dessus, dans l'esprit de *Defilade* : des soldats qui pensent
par eux-mêmes, du couvert qui compte vraiment, des blessés à secourir et des lignes de ravitaillement.

Aucune dépendance, aucun build : HTML + Canvas 2D + JavaScript.

## Lancer

```bash
python3 -m http.server 8000     # puis http://localhost:8000
```

Publication : c'est un site statique. Sur Cloudflare Pages, pointer le projet sur la racine du dépôt
(pas de commande de build, dossier de sortie `/`).

Paramètres d'URL utiles : `?demo` (IA contre IA, sans brouillard), `?seed=7` (carte fixe), `?speed=3`.

## Ce qui est jouable

- **Couvert autonome** — l'infanterie se place seule derrière murets, sacs de sable, caisses, cratères et
  tranchées, du bon côté par rapport à la menace. Le couvert est directionnel : un contournement l'annule.
- **Suppression** — les tirs clouent les soldats au sol (plus lents, moins précis). Les grenades délogent
  l'ennemi retranché, qui tente de s'écarter.
- **Blessés** — un soldat touché tombe et saigne ; les infirmiers (ou l'hélicoptère sanitaire) vont le relever.
- **Ravitaillement** — munitions limitées ; les camions distribuent puis font la navette avec le QG.
- **Terrain destructible** — les obus rasent bâtiments et murets et creusent des cratères qui servent de couvert.
- **Génie** — sacs de sable, tranchées, mines, nids de mitrailleuse, postes antichar, sol-air, radar, QG avancé.
- **Armes combinées** — 6 infanteries, 8 véhicules, drones FPV kamikazes, drone de reconnaissance,
  hélicoptères, artillerie à tir indirect (sur cible repérée), frappe aérienne.
- **Économie** — cinq points de contrôle (A–E) financent l'armée ; on gagne en détruisant le QG adverse.
- **IA adverse** — produit, forme des escouades, capture, fortifie, envoie des drones et des frappes.

## Commandes

| Action | Commande |
| --- | --- |
| Sélection | clic / glisser · double-clic : tout le type · Maj : ajouter |
| Déplacer, attaquer, ralliement | clic droit |
| Attaque-déplacement | touche à gauche de Z/W (A en AZERTY, Q en QWERTY) puis clic |
| Halte · frappe aérienne | X · F |
| Construction | sélectionner un sapeur, choisir, cliquer · R pivote · Échap annule |
| Groupes | Ctrl+1-9 puis 1-9 |
| Caméra | ZQSD / flèches / bord d'écran / clic molette · molette = zoom · Espace = QG · P = pause |

## Structure

```
index.html            page + HUD
css/style.css
js/defs.js            unités, armes, bâtiments, économie   <- équilibrage ici
js/util.js            maths, tas binaire, sons synthétisés
js/world.js           grille, obstacles, couverts, A*, génération de carte, sol
js/entities.js        unités, combat, blessés, projectiles, bâtiments, vision
js/commander.js       initialisation, économie, boucle de simulation, IA adverse
js/render.js          rendu Canvas, brouillard de guerre, mini-carte
js/ui.js              souris / clavier, panneau de commandes
js/main.js            boucle principale
assets/atlas_original.png   planche d'origine
assets/rts/*.png            sprites découpés (équipe bleue)
assets/rts/red/*.png        variantes recolorées (équipe rouge)
tools/extract_sprites.py    régénère assets/rts depuis la planche
```

## Pistes pour la suite

Vue isométrique, animations de marche, transport de troupes (blindé, hélicoptère), tranchées tracées à la
souris, formations et « sécuriser la zone », campagne, multijoueur, commandes tactiles.
