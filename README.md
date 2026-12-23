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
- **Escouades** — un clic sélectionne toute l'escouade (fanion au-dessus du premier membre). On en forme avec G,
  on en recrute de toutes faites au QG (groupe de combat, équipe d'appui).
- **Formations** — ligne, colonne, coin, dispersé. L'escouade avance au pas du plus lent, soutien à l'arrière,
  et ne rompt les rangs pour se mettre à couvert qu'au contact.
- **Sécuriser la zone** — défense tous azimuts : armes lourdes face à l'ennemi, flancs et arrières couverts,
  chacun regagne son poste après l'accrochage. L'IA tient ses points de contrôle de la même façon.
- **Tranchées tracées** — le sapeur trace à la souris, 6 de ravitaillement par case, creusées segment par segment.
  Infranchissables pour les véhicules, qui les contournent ; un obus lourd ou une bombe les comble.
- **Suppression** — les tirs clouent les soldats au sol (plus lents, moins précis). Les grenades délogent
  l'ennemi retranché, qui tente de s'écarter.
- **Chaîne de secours** — un soldat touché tombe et saigne. Un camarade le rejoint, le tire à couvert et stoppe
  le saignement ; l'infirmier le remet debout sur place ; les brancardiers de la tente médicale vont chercher
  les blessés et les ramènent, ils en ressortent rétablis et rejoignent leur escouade. L'hélicoptère sanitaire
  relève aussi ceux qu'il survole.
- **Équipes de tir** — toute escouade d'au moins quatre combattants se divise en équipe 1 (appui : mitrailleur,
  antichar, éclaireur) et équipe 2 (assaut). Tab passe de l'une à l'autre ; B active la progression par bonds :
  une équipe avance pendant que l'autre couvre.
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
| Escouade | G : former · Alt+clic : un seul membre · bouton Dissoudre |
| Formation · sécuriser la zone | C (ou boutons) · V puis clic |
| Équipes de tir · bonds | Tab · B |
| Tranchée | sapeur sélectionné, bouton Tranchée, tracer en maintenant le clic (Maj : enchaîner) |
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

Vue isométrique, animations de marche, tourelles indépendantes, transport de troupes (blindé, hélicoptère),
ambulance motorisée, routes de ravitaillement coupables, campagne, multijoueur,
commandes tactiles.
