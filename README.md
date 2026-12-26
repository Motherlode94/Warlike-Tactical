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
  les blessés et les ramènent, ils en ressortent rétablis et rejoignent leur escouade. L'ambulance fait de même,
  plus vite et trois blessés à la fois ; sans tente, elle les dépose au QG, qui sert d'infirmerie. L'hélicoptère sanitaire
  relève aussi ceux qu'il survole.
- **Équipes de tir** — toute escouade d'au moins quatre combattants se divise en équipe 1 (appui : mitrailleur,
  antichar, éclaireur) et équipe 2 (assaut). Tab passe de l'une à l'autre. La progression par bonds est
  automatique : calme, l'escouade marche en formation ; au contact, une équipe avance pendant que l'autre
  couvre, puis elles alternent. L'IA manœuvre de la même façon.
- **Ravitaillement** — munitions limitées ; les camions distribuent puis font la navette avec le QG.
- **Effets** — traçantes lumineuses, impacts différenciés (terre, pierre, métal), départs de coup des armes
  lourdes, explosions à éclair, onde de choc, éclats et panache de fumée, épaves en feu. Un bâtiment se
  fissure, perd un angle de toiture, fume, puis s'effondre dans un nuage de poussière en laissant des pans de mur.
- **Bâtiments occupés** — l'infanterie entre par la porte (clic droit sur le bâtiment), se poste aux fenêtres
  du côté de la menace et tire à l'abri. Invisible tant qu'elle ne tire pas. Capacité selon la taille (2 à 6
  pour une maison, 6 à 14 pour un immeuble). Si le bâtiment s'effondre, les occupants sont ensevelis.
  En sécurisant une zone, une partie des soldats s'installe d'elle-même dans les maisons libres.
- **Transport** — buggy (2), VCI (4), blindé léger (6) et hélicoptère (8) embarquent des fantassins (clic droit
  sur le véhicule) et les débarquent par l'arrière (U). Véhicule détruit : passagers éjectés et blessés.
  Les premiers montés tirent par les meurtrières ou les portières (4 dans le blindé léger, 2 dans le VCI, le buggy
  et l'hélicoptère), armes légères seulement et avec moins de précision. L'IA fait monter son infanterie pour les
  longs trajets et la fait descendre au contact, sous le feu ou à l'approche de l'objectif.
- **Deux doctrines** : la Coalition (bleu) a les missiles guidés (équipe missile antichar, buggy antichar), le drone armé,
  l'hélicoptère d'assaut et le transport blindé à roues ; la Fédération (rouge) a le lance-roquettes multiple, le
  thermobarique, le drone d'attaque longue portée et le brouilleur. Chacune n'a pas ce que l'autre possède.
- **Unités spécialisées** : tireur d'élite, commando, camion atelier (répare à l'arrêt autour de lui), brouilleur (fait
  tomber les drones FPV, munitions rôdeuses et drones longue portée, empêche les drones armés de tirer), hélicoptère d'assaut (12 places).
- **Deux frappes aériennes** : bombardement (F, 260) contre ouvrages et infanterie, appui rapproché (Maj+F, 180) contre
  une colonne de blindés. Délai commun.
- **Soldats autonomes, des deux camps** : sans ordre, l'infanterie s'écarte de ses voisins (espacement selon le rôle),
  gagne d'elle-même un poste de tir à portée de l'ennemi qu'elle voit sans s'éloigner de plus de 180 px, et court hors
  de la zone d'impact d'un obus ou d'une bombe en vol. La recherche de couvert pénalise l'entassement.
- **Moral** : un soldat cloué à découvert s'abrite et reprend l'ordre quand le feu faiblit. Après des pertes proches, il
  refuse d'avancer vers le tireur ; redonner l'ordre dans les 12 s l'impose (ordre impératif, 25 s).
- **Blindés contre antichars** : la tourelle suit sa cible pendant que la caisse roule, les véhicules visent d'abord
  les porteurs d'arme antichar, et un départ de roquette ou de missile dévoile son tireur.
- **Barre d'ordres** : groupes Ordres / Formation / Équipes de tir, pastille d'état de l'escouade, vignettes par soldat
  (vie, suppression, munitions, liseré de couvert), arc de couvert sous les soldats sélectionnés.
- **Recrutement par équipes** : le QG propose quatre onglets (Équipes, Soldats, Véhicules, Aériens) ; chaque carte
  affiche le coût et l'effectif. Onze équipes constituées, du groupe de combat de neuf aux forces spéciales.
- **Convois** : le ravitaillement ne tombe plus du ciel. Il s'accumule à l'arrière et arrive au QG par camion toutes les
  20 s ; les trois prochaines arrivées sont affichées au-dessus du QG. Un camion détruit en route, c'est son chargement perdu.
- **Choix de la doctrine** à l'écran d'accueil (Coalition ou Fédération) ; l'adversaire prend l'autre. La Coalition a un
  brouilleur portable à courte bulle, la Fédération le camion brouilleur.
- **Équipages** : un véhicule tombé sous 30 % peut être évacué par son équipage (drapeau blanc). Clic droit dessus avec
  deux fantassins — ou son équipage — pour le remettre en service, y compris un engin ennemi : il change de camp.
- **Franchissement** : le char poseur de pont rejoint la berge et jette une travée de trois cases (B). Un pont par char.
- **Déminage** : le démineur repère les mines dans son champ de vision et neutralise celles à sa portée.
- **Progression derrière les blindés** : les places sont comptées (buggy 2, VCI 4, blindé léger 6, hélicoptère 8) ;
  seul le camion de transport emporte 18 fantassins, soit deux escouades. Les soldats qui n'ont pas de place — ou
  toute l'infanterie d'une escouade qui marche avec un char, un VCI ou un blindé léger — avancent à pied dans le
  sillage du blindé, qui règle son allure sur eux. Ils se placent du côté de la caisse opposé à la menace, d'où qu'elle vienne : elle arrête les
  balles et atténue les explosions. Ils ripostent en marchant. Le feuillage devient translucide au-dessus de vos troupes. Clic droit sur un blindé allié : on remplit les places, le reste suit derrière.
- **Balles visibles** — chaque tir est un trait lumineux qui part du canon et file jusqu'à sa cible ; l'impact
  se produit à l'arrivée.
- **Carte** — campagne d'arrière-saison coupée par une rivière : trois ponts de bois et deux gués pour les
  véhicules (au ralenti dans l'eau), l'infanterie traverse partout, lentement et à découvert. Les bâtiments
  ont du volume : on voit leur façade sud, fenêtres, balcons et portes, que les dégâts noircissent et éventrent. Villes distinctes avec immeubles à toit plat, maisons,
  potagers clôturés, voitures, barils qui explosent, aire de jeux, puits, poteaux et fils ; champs clôturés
  (les blés dissimulent l'infanterie immobile, les prés ont leurs bottes de foin), ruines, bosquets,
  cratères et vieilles tranchées. Les véhicules laissent des traces.
- **Pelleteuse et passerelle** — la pelleteuse creuse cinq fois plus vite qu'un sapeur, bras articulé animé ; une passerelle de
  planches fait franchir une tranchée aux véhicules.
- **Terrain destructible** — les obus rasent bâtiments et murets et creusent des cratères qui servent de couvert.
- **Génie** — sacs de sable, tranchées, mines, nids de mitrailleuse, postes antichar, sol-air, radar, QG avancé.
- **Armes combinées** — infanterie (fusilier, mitrailleur, antichar, éclaireur, mortier, sol-air portable,
  opérateur drone, infirmier, sapeur), véhicules (buggy, buggy antichar, blindé léger, VCI, char, DCA,
  blindé sol-air, camions, ambulance, pelleteuse), artillerie (artillerie automotrice, lance-roquettes multiple, thermobarique), aérien
  (drone FPV, munition rôdeuse, drone de reconnaissance, drone armé, hélicoptères), frappe aérienne.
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
| Équipes de tir | Tab (les bonds au contact sont automatiques) |
| Tranchée | sapeur sélectionné, bouton Tranchée, tracer en maintenant le clic (Maj : enchaîner) |
| Occuper un bâtiment · embarquer | clic droit sur le bâtiment ou le véhicule · U pour sortir / débarquer |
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
                            (ambulance, excavator, mortar, manpads, droneop, droneop_armed, mlrs, atgm_buggy, sam_apc, ucav, loiter :
                            modèles composés à partir de la planche par tools/extract_sprites.py)
tools/extract_sprites.py    régénère assets/rts depuis la planche
```

## Pistes pour la suite

Vue isométrique, animations de marche, tourelles indépendantes,
routes de ravitaillement coupables, campagne, multijoueur,
commandes tactiles.

## Mode observateur

« Observer : IA contre IA » à l'écran d'accueil (ou `?demo`) : les deux camps sont joués par l'IA, toute la carte est
visible, un bouton fait passer la vitesse de ×1 à ×8 et un tableau de bord compare les deux camps en direct
(ravitaillement, points, effectifs, blessés, soldats sans ordre, cloués, refus, à sec, abandons, captures, frappes, coût perdu).

## Cohérence des engagements (WT.COMBAT.01)

- On ne voit pas à travers un bâtiment : même règle que pour le tir.
- Les dégâts sont appliqués à l'arrivée de la balle, pas au départ du coup.
- Lance-roquettes et missiles épaulés ne se tirent qu'à l'arrêt ; pas de grenade à travers un mur.
- Un abri d'où l'on ne voit plus sa cible, ou hors de portée, n'est pas retenu pour combattre.
- Celui qui vous touche se dévoile une seconde : on peut riposter.
- Un soldat à sec s'abrite au lieu de poursuivre l'assaut ; l'IA ne relance pas une escouade qui vient de refuser.

- Sous le feu à découvert : abri de combat, sinon cachette, sinon abri plus lointain derrière un fumigène, sinon à plat ventre.
- Fumigènes (fusiliers, sapeurs, éclaireurs, commandos) : l'écran coupe la vue et le tir direct pendant une quinzaine de secondes.
- Une escouade ne se rue pas au contact d'un ennemi qu'elle ne domine pas : elle le fixe depuis les abris, à portée de fusil.
- Ordre de déplacement simple vers le tireur : par bonds d'abri en abri ; en s'éloignant ou sous ordre impératif : au pas de course.

## Performance (WT.PERF.01)

Mesuré avant de modifier quoi que ce soit : la simulation coûte environ 0,2 ms par pas pour une quarantaine d'unités et
2,4 à 2,9 ms pour 250 à 300 unités au contact, pour un budget de 33 ms. Le temps part dans le dessin. D'où :

- les obstacles (murs, bâtiments, arbres) sont peints une fois dans un calque ; seule la zone d'un obstacle qui change est refaite ;
- le brouillard n'est copié que sur la partie visible ; la mini-carte se rafraîchit toutes les 10 s ;
- les modèles ont des versions réduites pour les vues éloignées ;
- la part d'effets dessinés baisse d'elle-même quand la cadence tombe sous 38 images par seconde, et remonte ensuite.

Le tableau du mode IA contre IA affiche en continu les images par seconde, le coût d'un pas de simulation et la qualité des effets.
Les fréquences distinctes par système de la feuille de route ne sont pas mises en place : au vu des mesures, elles n'apporteraient rien.

## Machine à états de l'infanterie (WT.AI.01)

Un soldat est dans un seul état à la fois ; un comportement ne démarre que s'il est au moins aussi prioritaire que l'état en cours.
Du plus au moins prioritaire : à terre · à bord ou en bâtiment · secours à un blessé · esquive d'un obus · décrochage ·
refus d'ordre · cloué au sol · gagne un abri · exécute un ordre · initiative · sans ordre.

- L'ordre impératif bloque le refus, l'arrêt à l'abri et le décrochage, pas l'esquive : la physique et les conséquences restent.
- Après un écart (esquive, bond à l'abri), le soldat reprend sa route.
- Véhicules : mêmes états. Sous 45 % ou sans arme, un engin touché se replie d'environ 260 px vers l'arrière (une fois toutes les
  35 s) ; sans ordre, un engin armé qui voit un ennemi hors de portée s'avance jusqu'à pouvoir tirer, sans s'éloigner de plus de 240 px.
- Après un décrochage, l'escouade repart de son effectif du moment, ne redécroche pas avant 45 s et l'IA ne la relance pas avant 40 s.
- À l'abri mais incapable de tirer (pas de cible, hors de portée, ligne de tir masquée) alors qu'un ennemi est en vue, un soldat
  gagne un poste d'où il voit et d'où il porte, sans s'éloigner de plus de 230 à 260 px de son escouade.
- L'IA achète interarmes : tant qu'il lui manque des blindés ou des drones par rapport à son infanterie, elle comble ce manque d'abord.
- Décrochage : une escouade prise à partie qui a perdu un tiers des siens face à un ennemi au moins aussi nombreux, ou qui est
  surclassée à 1,7 contre 1, rompt derrière un fumigène et se replie d'environ 230 px hors de vue. Elle ne décroche pas si elle
  tient un bâtiment, a un blindé avec elle ou est sous ordre impératif.

## Dégâts localisés des véhicules (WT.VEH.01)

- Le côté touché compte pour les engins blindés : ×0,75 de face, ×1 de flanc, ×1,45 par l'arrière, ×1,2 par le dessus (artillerie, aviation).
- Un coup d'au moins 7 % de la résistance peut casser un organe, selon le côté : train de roulement (immobilisé, il tire encore),
  moteur (demi-vitesse), armement principal (muet). Pastilles orange C, M, A au-dessus de l'engin.
- Un sapeur ou un camion atelier remet un organe en état en six secondes de travail.
- La tourelle des chars, VCI et blindés légers suit sa cible indépendamment de la caisse.
- Le côté touché est celui par où le projectile arrive réellement (missile qui contourne, souffle d'une explosion voisine), pas celui qui fait face au tireur.
- Un bon tiers des coups prend la tourelle, qui a son propre blindage (×0,65 de face, ×0,95 de flanc, ×1,3 par l'arrière) et sa propre orientation.
- Mine : par le dessous (×1,3), train de roulement cassé six fois sur dix.
- Les véhicules non blindés n'ont pas de côté plus solide, mais leurs organes cassent comme les autres.
- Un antichar à pied face à la plaque avant d'un char, tant qu'il n'est pas cloué, gagne le flanc avant de tirer. Un blindé armé d'un canon ou de missiles fait de même contre un autre blindé (hors ordre de déplacement simple ou impératif).

## Lisibilité tactique (WT.UI.01)

- **Aperçu de placement** : clic droit maintenu, une silhouette par unité montre où chacun ira ; l'anneau est vert, jaune ou rouge
  selon l'abri qu'il y trouverait face à l'ennemi le plus proche. Glisser oriente la formation, relâcher donne l'ordre.
  Le survol d'un bouton de formation montre la même chose autour de l'escouade.
- **Abris sous le curseur** : avec de l'infanterie sélectionnée, les cases protégées autour du curseur portent un arc du côté couvert.
- **Direction de tir** : trait pointillé et cercle sur la cible des unités sélectionnées ; le tube des blindés à tourelle est dessiné
  dans l'axe de tir quand il diffère de l'axe de la caisse.

## Non-régression (WT.CERT.01)

`tests/scenarios.js` rejoue vingt-sept situations à graines fixes (certification, cohérence des engagements, machine à états) : refus d'ordre et ordre impératif, autonomie des deux camps,
embuscade, riposte d'un char en mouvement, révélation du tireur antichar, pose et franchissement d'un pont, couvert
directionnel, indicateurs de l'interface. Chaque scénario est joué deux fois et doit donner exactement le même état.

- Dans un navigateur : ouvrir `index.html?test`.
- En ligne de commande : `python3 tools/run_tests.py` (Playwright et Chrome ; code de sortie 1 au moindre échec).

## Vérifier les modèles

`python3 tools/extract_sprites.py` régénère tous les modèles à partir de `assets/atlas_original.png`.
`python3 tools/check_sprites.py` compare ensuite chaque image à l'empreinte enregistrée dans `tools/sprites.sha1.json`
et liste celles qui ont changé, manquent ou sont nouvelles ; `--update` enregistre l'état courant comme référence.

## Téléphone et tablette

Le jeu se joue au doigt, sans clavier ni souris.

- **Barre d'escouades** en haut : QG, chaque escouade, isolés, blindés, aérien. Un toucher sélectionne, un second amène la caméra. La pastille passe au rouge sous le feu, au jaune quand l'escouade est clouée.
- **Toucher** : sélectionner une unité ; avec une sélection, toucher le sol, un ennemi ou un bâtiment donne l'ordre.
- **Glisser** déplace la carte, **pincer** zoome, **appui long puis glisser** oriente la formation, **double toucher** prend tout le type à l'écran.
- **Cadre** pour entourer des unités, **✕** pour désélectionner ou annuler.
- Construction et frappes : glisser pour viser, puis **Poser** ou **Tirer**.
- Sur téléphone, le panneau devient une bande d'ordres à faire défiler ; la partie se met en pause quand on quitte l'application.

## Modes, triche et ajouts du 24 décembre

- **Modes** (écran d'accueil) : Classique ; Escarmouche à quatre camps (QG jaune au nord, violet au sud, chacun pour soi) ; Combat rapide (huit minutes, armée fournie, le plus de points tenus l'emporte). Adresse directe : `?mode=skirmish`, `?mode=quick`.
- **Météo** : clair, brume (vue ×0,8), nuit (vue ×0,65).
- **Drones** : tout drone a un opérateur (trois appareils au plus chacun). Acheté sans opérateur libre, il arrive avec le sien. Opérateur tué : un autre reprend la liaison, sinon le drone est perdu au bout de cinq secondes.
- **Troupes** : grenadier, chef de section (ses hommes se remettent plus vite du feu), observateur avancé (permet les frappes sans radar).
- **Escouades** : peloton de treize, section mécanisée avec son blindé, équipe drone, appui feu, sapeurs d'assaut, chasseurs de chars, observation, reconnaissance motorisée, commandement, évacuation.
- **Ordres** : repli, feu retenu, tenir la position, compléter l'escouade depuis le QG. Grades au fil des victoires (chevrons, précision +7 % par grade).
- **Table de triche** (bouton Triche ou F2) : ravitaillement, production instantanée, carte révélée, invincibilité, munitions, frappes, gel de l'IA, apparition de n'importe quelle unité dans n'importe quel camp, changement de camp, victoire ou défaite. La partie est marquée comme trichée sur l'écran de fin.
- **Divers** : alerte sur la mini-carte quand on vous tire dessus (Retour arrière pour y aller), vitesse ×2, tableau de fin par camp.

## Sauvegarde et reprise

- **Sauver** (bouton en haut, ou F5) enregistre la partie dans le navigateur ; F9 recharge la dernière sauvegarde.
- **Sauvegarde automatique** toutes les 40 secondes de jeu, et quand on quitte l'onglet ou l'application. Elle est effacée quand la partie se termine.
- **Reprendre la partie** apparaît sur l'écran d'accueil dès qu'une sauvegarde existe (la plus récente des deux).
- **Exporter / Importer** (dans l'Aide) : la partie dans un fichier `.json`, pour la reprendre sur un autre appareil.
- Tout l'état est repris : unités, escouades, ordres, production, points, convois, projectiles en vol, brouillard, triche. Le sol est régénéré depuis la graine de la carte puis les traces (cratères, tranchées, épaves) sont rejouées.
- Une sauvegarde faite avec une autre version du jeu est refusée plutôt que chargée de travers (`Save.VERSION` dans `js/save.js`, à augmenter quand l'état change de forme).

## Carburant (WT.04a)

- Chaque véhicule terrestre a un réservoir, compté en distance : 5 200 pour un char, 8 000 pour un blindé léger, 7 400 pour un véhicule non blindé, 14 000 pour un camion de ravitaillement. Un moteur touché consomme 30 % de plus. Les camions du convoi et l'aérien ne sont pas concernés.
- Jauge sous le véhicule quand il est sélectionné ou sous 35 % ; alerte à 25 % ; à sec, « PANNE SÈCHE » : il ne bouge plus mais tire encore.
- Le plein se fait à l'arrêt près d'un camion de ravitaillement (qui y laisse de sa cargaison) ou du QG (payé sur le ravitaillement, pompe quatre fois plus rapide).
- Sous 20 %, un véhicule sans ordre impératif et hors du feu rentre de lui-même vers le point de plein le plus proche. Vaut pour le joueur comme pour l'IA.
- Triche : « Carburant infini ». Une sauvegarde d'avant le carburant se recharge avec les réservoirs pleins.

## Logistique : missions de ravitaillement (WT.04b) — version 0.10.0

- **Ravitailler** (groupe « Logistique » de la barre d'ordres) sur un véhicule ou une escouade : le camion libre le plus proche vient, avant ses missions automatiques. Le même bouton annule la demande.
- **Carburant et munitions ensemble** : le camion sert les deux, et rend aussi fumigènes et grenades.
- **Missions automatiques** : chaque camion repère les unités à servir jusqu'à 1 500 px et choisit par priorité — demande manuelle, panne sèche, carburant sous 25 %, munitions sous 25 %, munitions sous 50 % — puis au plus proche. Deux camions ne prennent pas la même unité.
- **Danger** : ennemi armé en vue à moins de 240 px, ou camion touché → mission suspendue, le camion s'écarte ; reprise six secondes après la dernière menace.
- **Cargaison épuisée** : retour au QG, rechargement, puis reprise de la mission.
- **Pilotage** (camion sélectionné, groupe « Missions ») : « Auto » coupe ou rétablit les missions automatiques, « Annuler » arrête la mission en cours.
- **Affichage** : barre du haut (camions, cargaison moyenne, missions, unités en attente, véhicules à sec), état du camion dans son panneau, pointillé vert du camion vers l'unité servie.
- Tout l'état des missions est conservé par la sauvegarde ; une sauvegarde plus ancienne se recharge sans mission en cours.

## Secours : diagnostic et correction (WT.03a) — version 0.10.1

Mesure sur 90 parties IA contre IA, graines 11 à 100, identiques avant et après (`tools/med_run.sh`).

| | 0.9 (avant WT.03a) | 0.10.0 | 0.10.1 |
|---|---|---|---|
| Soldats tombés | 5 530 | 5 408 | 5 232 |
| Relevés | 45,6 % | 43,0 % | 47,9 % |
| Morts à terre | 34,8 % | 36,1 % | 31,7 % |
| dont hémorragie sans secours | 697 | 698 | 671 |
| dont hémorragie, secours engagé | 723 | 690 | 597 |
| dont hémorragie après stabilisation | 292 | 296 | 220 |
| dont achevés par une explosion | 139 | 150 | 58 |
| retirés à la capitulation de leur camp (pas des morts) | 63 | 109 | 111 |
| Sauveteurs touchés | 571 | 554 | 542 |
| Évacuation, tombé → relevé (moyenne / médiane) | 29,2 s / 17,1 s | 28,0 s / 16,4 s | 25,2 s / 14,6 s |
| Calcul par pas de simulation | 0,097 ms | 0,103 ms | 0,103 ms |

Ce que le diagnostic a établi :

- **La hausse « 50 → 92 achevés par explosion » de la 0.10.0 était une erreur de comptage.** Le compteur mélangeait les blessés achevés et ceux retirés quand leur camp capitule. Séparés et mesurés sur 90 parties, les achevés par explosion ne bougent pas (139 puis 150).
- **Aucun dégât n'est appliqué deux fois** (0 cas sur 90 parties).
- **Vrai défaut n° 1 : l'IA visait les blessés.** Le choix de la cible d'une frappe aérienne comptait un blessé à terre comme un soldat valide. Un groupe de blessés stabilisés, immobile, devenait la meilleure cible : 85 blessés stabilisés achevés par frappe sur 90 parties. Corrigé : les blessés ne pèsent plus dans le choix. Une bombe qui tombe sur eux les tue toujours.
- **Vrai défaut n° 2 : un commentaire avalait du code.** Dans `goDown`, la remise à zéro du soldat qui tombe (ordre, cible, chemin, posture, soins) était derrière un `//` sur la même ligne, donc jamais exécutée. Corrigé : c'est le plus gros gain (environ 6 points de mortalité).
- Deux autres lignes avaient le même défaut (taille des escouades de l'IA qui ne grandissait plus, véhicule d'escouade sans place qui ne rejoignait pas le point de ralliement). Corrigées. `tools/check_comments.py` cherche ce défaut et fait échouer la suite de tests.
- Ravitaillement et secours : pas d'effet mesurable des missions de camions sur les morts à terre (31,7 % avec, 30,2 % sans, dans le bruit).
- Bruit de mesure : d'une partie à l'autre l'écart-type est de 6 à 8 morts à terre pour 20 en moyenne. Sur 90 parties, un écart inférieur à 2 points n'est pas interprétable ; sur 30 parties, il faut plus de 3 points.
- À la chute, aucun sauveteur disponible à 175 px dans 31 % des cas ; infirmier le plus proche à 117 px (médiane). C'est la première cause restante.

L'objectif de 25 % n'est pas atteint (31,7 %, ou 29,6 % sans compter les retirés à la capitulation). Aucun dégât n'a été réduit, aucun taux n'est imposé.

Interrupteurs de diagnostic (jamais actifs en jeu, à poser sur `G` dans un test) : `ablCrawl`, `ablWait`, `ablFails`, `ablGiveup`, `ablRelease`, `ablStrike`, `ablDown`, `ablSq`, `ablLog`. Chacun rétablit l'ancien comportement d'un seul changement.

## Missions — version 0.11.0

Quatre missions, en plus des quatre modes. Deux familles de jeu, jamais mélangées dans une même mission. Lieux et camps fictifs.

| Mission | Famille | Carte | Règles |
|---|---|---|---|
| 1 · Tête de pont | autonomie | classique | Soldats autonomes, base, production, ravitaillement. Prendre le pont central, puis tenir trois points trois minutes. 20 min. |
| 2 · Ligne de défense | autonomie | classique | Se retrancher et tenir le point A dix minutes sous les assauts ; le perdre plus d'une minute est un échec. |
| 3 · Prise de l'aérodrome | opération | aérodrome | Force aéroportée fixe, aucune production. Prendre la tour et les hangars, puis tenir tour, hangars et dépôt une minute. Renforts à l'horaire des deux côtés. 18 min. |
| 4 · Tenir la piste | opération | aérodrome | Force fixe, munitions comptées. Garder deux points sur trois jusqu'à la colonne de relève (7 min), puis tenir les trois après la 10ᵉ minute. |

- Famille « autonomie » : on donne l'intention, les soldats se débrouillent ; on bâtit, on produit, on ravitaille.
- Famille « opération » : pas de base ni de production, chaque perte est définitive, objectifs par phases, renforts scénarisés.
- Carte « aérodrome » (`genAirfield` dans `js/world.js`) : piste, voie de circulation, aire de stationnement, quatre hangars, tour, dépôt de carburant, village, bois d'approche. Pas de rivière.
- Objectifs affichés en haut à gauche (repliés sur téléphone, un toucher les déplie). L'état de la mission passe dans la sauvegarde.
- Définitions dans `js/missions.js` : ajouter une mission, c'est ajouter une entrée à `MISSIONS`.
- Difficulté sondée en laissant l'IA jouer le camp du joueur sur trois graines : missions 2, 3, 4 gagnées trois fois sur trois, mission 1 une fois sur trois. Aucune n'a été jouée à la main par un humain.

## Tableau de bord logistique (WT.04c) — version 0.12.0

Bouton « Logis. » dans la barre du haut, ou touche L. Une seule fenêtre : à droite sur PC, en bas sur téléphone en portrait, sur le côté en paysage. Elle ne s'ouvre que sur demande.

- **Résumé** : stock du QG, prochain convoi, dépôts, camions libres et en mission, demandes, unités immobilisées, unités en pénurie.
- **Besoins estimés** : cargaison nécessaire pour refaire tous les pleins, comparée à ce que portent les camions.
- **Unités** : munitions et carburant par escouade et par véhicule, les plus mal en point d'abord. « Voir » centre la carte, « Ravitailler » ou « Annuler » gère la demande.
- **Camions** : cargaison, carburant, mission et destination. « Auto », « Annuler », « Affecter à » l'escouade sélectionnée (le camion ne sert plus qu'elle et la suit), « Libérer ».
- **Modifier la destination** : toucher un camion, puis « Envoyer » sur une unité.
- **Priorités** : équilibré, carburant, munitions, véhicules ou infanterie d'abord. Les demandes manuelles restent en tête.
- **Automatique** : coupure générale en un bouton.
- **Livraisons** : les douze dernières, avec l'heure et le motif.
- **Filtre carte** : anneau rouge sur les unités en pénurie ou en panne, orange sur celles à surveiller, vert sur les camions, trajets de toutes les missions.
- **Alertes** : une unité qui passe en pénurie est signalée une fois, et la touche Retour arrière y amène la carte.
- **IA** : mêmes règles et mêmes camions. Elle règle sa priorité sur ce qui manque le plus et achète un camion de plus (trois au plus) quand des unités attendent sans camion libre.
- Tout l'état (priorité, affectations, demandes, historique) passe dans la sauvegarde.

La feuille de route complète est dans `ROADMAP.md`.

## Endurance, fatigue, moral, stress et cohésion (WT.05) — version 0.13.0

Quatre grandeurs par soldat, distinctes de la suppression qui existait déjà. Règles dans `js/condition.js`.

| Grandeur | Monte ou baisse avec | Effet |
|---|---|---|
| Souffle | Se vide en courant (sprint × 2,6, marche × 0,35 ; gué, blés, blessure, arme lourde, blessé porté). Revient en 40 s à l'arrêt. | Sous 25 % : plus de sprint, allure × 0,82. Sous 8 % : × 0,62. Précision × 0,88 sous 30 %. |
| Fatigue | S'accumule au combat et en déplacement, sur toute l'opération. Ne part qu'au repos, trois fois plus vite près du QG ou d'une tente. | Jusqu'à −18 % de précision et −15 % d'allure ; ralentit le retour du souffle. |
| Stress | Monte sous la suppression et à la vue des pertes. Redescend au calme, plus vite près du chef. | Pèse sur le moral et sur le refus d'avancer. |
| Moral | Glisse lentement vers une cible faite de causes nommées : pertes de l'escouade, blessure, isolement, alliés proches, munitions, chef, officier, stress, fatigue, combat prolongé, points tenus. | Bas : refus plus fréquents. Très bas sous le feu : panique. |
| Suppression | Tirs et explosions proches ; retombe en quelques secondes. | Précision, allure, mise à couvert (inchangé). |

- **États** : vigilant, engagé, fatigué, épuisé, sous pression, désorganisé, paniqué, en repli, en récupération. Chacun affiche sa cause.
- **Panique** : rare (moins d'une par partie en moyenne), jamais sous ordre impératif, sept secondes. L'ordre du joueur est repris ensuite.
- **Cohésion d'escouade** : dispersion, pertes, présence du chef. Le chef est le plus gradé ; s'il tombe, l'escouade reste huit secondes sans chef puis le suivant prend la suite. Un isolé sans ordre rejoint les siens.
- **Repos** : bouton « Repos » (le souffle et la fatigue reviennent plus vite ; un ordre ou un tir y met fin). L'IA met au repos une escouade épuisée au lieu de la relancer.
- **Interface** : cinq jauges et la cause dans le panneau de sélection, pour un soldat ou pour le groupe ; point de couleur sur les soldats en difficulté ; bouton « Filtre » pour un anneau par soldat ; une alerte par escouade et par minute au plus.
- Personne ne meurt d'une jauge, aucun bonus de protection. Une sauvegarde 0.12.0 se recharge : les jauges partent de leurs valeurs par défaut.

Comparaison sur 40 parties IA contre IA, mêmes graines (`tools/` : `stat2`) :

| | 0.12.0 | 0.13.0 |
|---|---|---|
| Durée moyenne | 586 s | 679 s |
| Victoires bleu / rouge | 18 / 22 | 17 / 23 |
| Pertes par partie, bleu / rouge | 31,9 / 32,6 | 36,7 / 37,4 |
| Relevés / morts à terre | 48,7 % / 29,0 % | 49,7 % / 29,6 % |
| Replis d'escouade par partie | 11,5 | 13,3 |
| Refus d'avancer par partie | 1,1 | 1,6 |
| Paniques / mises au repos par partie | — | 0,8 / 0,8 |
| Missions de ravitaillement par partie | 7,7 | 8,9 |
| Calcul par pas | 0,113 à 0,125 ms | 0,136 à 0,157 ms |

Part du temps passé dans chaque état (6 parties) : vigilant 56 %, engagé 16 %, en récupération 10 %, sous pression 7 %, fatigué 6 %, épuisé 2 %, désorganisé 2 %, en repli 1 %.

### Stocks des dépôts et comptes (compléments WT.04c)

- Chaque dépôt a son stock (le QG est aujourd'hui le seul dépôt) : 1 500 au départ, 3 000 au plus, +200 par convoi arrivé. Les camions y chargent, et pas plus qu'il n'y a.
- L'historique note les quantités réellement livrées (munitions, carburant).
- Comptabilité vérifiée par un scénario : entrées = stocks + chargé + perdu ; dotation + chargé = à bord + livré + perdu. Écart nul, camions détruits et capturés compris.
- Sur 40 parties, le stock n'a jamais manqué : les résultats sont identiques à ceux de la 0.12.0, au tir près.

## Commandement (WT.06) — version 0.14.0

Le joueur commande, les unités exécutent. Aucun contrôle direct, aucune conduite ni pilotage manuel.

- **File d'ordres** : Maj + clic au clavier, bouton « File » au toucher. Douze étapes au plus, numérotées sur la carte. « Annuler file » abandonne la suite, « Stop » arrête tout.
- **Patrouille** (touche T) : aller-retour en engageant ce qui se présente, jusqu'à nouvel ordre.
- **Déposer** : un transport roule jusqu'au point, puis tout le monde descend.
- **Escouades** : regrouper sur le chef (J), fusionner, scinder, nommer un chef, espacement serré, normal ou large.
- **Formations** : ligne, colonne, échelon, en V, dispersée, défensive (en cercle).
- **Panneau « Cmdt »** (K) : escouades avec composition, état, moral, cohésion, chef et ordre en cours ; équipages avec coque, carburant, munitions et passagers ; journal des vingt derniers ordres ; sélection par catégorie ; touches configurables.
- **Caméra** : H centre sur la sélection, Espace va au QG, Retour arrière va à l'alerte.
- Les files d'ordres, les chefs désignés et les groupes passent dans la sauvegarde.

### Bataille personnalisée

Bouton « Bataille personnalisée » à l'accueil. Présentation et vignettes propres au jeu.

- **Terrain** : carte (rivière et ponts, aérodrome), météo, heure, zone de déploiement, graine.
- **Armées** : deux panneaux, faction par camp, une carte par unité avec quantité et coût, sept catégories. Bilan en soldats, véhicules, hommes d'équipage et coût. Vider, copier l'autre armée. Les affrontements asymétriques sont permis.
- **Règles** : construction, production, renforts par convoi, brouillard de guerre, Observer, ressources de départ, niveau de l'IA, durée, victoire (QG détruit, force détruite, domination). Trois réglages tout faits : guerre classique, opération tactique, domination territoriale.
- **Compositions** : enregistrées dans le navigateur, export et import en fichier.
- Sur téléphone, quatre onglets : terrain, mon armée, adversaire, règles.

## Déploiement et couvert dynamique — version 0.15.0

Le jeu tourne uniquement dans le navigateur (PC, Android, tablette). Aucune application à installer.

### Phase de déploiement

Dans « Bataille personnalisée », règle « Déploiement » : automatique, manuel dans sa zone, ou sandbox (placement libre des deux armées).

- La carte est chargée et la simulation attend : le chronomètre reste à 00:00 jusqu'à « Lancer la bataille ».
- Bandeau sous la barre du haut : une carte par unité avec le nombre restant et le nombre posé. Toucher une carte puis la carte du jeu pose l'unité ; ×4 et ×8 posent un groupe dans la formation courante, qui devient une escouade.
- Une sélection se déplace d'un toucher sur la carte ; toucher un transport y fait monter les soldats sélectionnés. « Pivoter », « Dupliquer », « Retirer ».
- Refus expliqués : hors zone (zone interdite assombrie en manuel), obstacle, bâtiment, eau, place prise, plus d'unité de ce type.
- Ouvrages posés d'office et sans coût : sacs de sable, abri, tente médicale, tourelle, mines.
- « Ordres initiaux » : les ordres donnés sont exécutés au lancement. Escouades, chefs, formations et consignes se règlent avec les boutons habituels.
- « Placer le reste » déploie automatiquement ce qui n'est pas posé. « Enregistrer » et « Recharger » gardent un déploiement (positions, orientations, escouades, chefs, passagers, consignes) dans le navigateur.
- Sandbox : unités au-delà de la composition prévue, armée adverse placée à la main, bouton « Éditer le champ de bataille » pour suspendre la bataille et reprendre l'édition.
- Le format d'un déploiement est une liste simple, prévue pour l'éditeur de missions (WT.16).

### Couvert

- **Ce qui existait** : protection calculée par tracé du tir à travers les obstacles, couvert orienté (un muret ne protège que du bon côté), emplacements réservés un par soldat, tranchées, cratères, bâtiments occupés, blés qui dissimulent sans protéger, fumigènes qui coupent la vue.
- **Nouveau, véhicules et épaves** : une caisse entre le tireur et le fantassin protège selon son blindage (0,70 blindé, 0,45 non blindé, 0,60 épave blindée). Rien si l'on est sur le côté. Les soldats choisissent d'eux-mêmes une caisse amie à l'arrêt ou une épave comme abri.
- **Invalidation** : l'abri repart ou est détruit, le soldat le constate et en cherche un autre (sauf consigne « Tenir »).
- **Ordre « À couvert »** (touche E) : chacun gagne le meilleur abri proche face à la menace. Sans abri à portée : arrêt, à plat ventre, dispersion ; aucune protection n'est inventée. « Quitter » reprend l'ordre précédent.
- **Indicateur** : arc du côté de la menace sur les soldats sélectionnés, vert, orange ou rouge.
- Mesure du scénario, 40 s debout sous une mitrailleuse à 250 px : 288 de dégâts à découvert, 88 derrière un char, 184 à côté du char.

## Neige et ordre « Soutenir » — version 0.16.0

- **Météo « Neige »** (accueil et bataille personnalisée) : sol enneigé sur les deux cartes, flocons, vue × 0,85, déplacements 20 % plus coûteux en souffle. Les traces de combat marquent la neige. La météo est gardée par la sauvegarde.
- **Ordre « Soutenir »** (touche Y, ou bouton puis toucher une unité alliée) : la sélection reste près de l'unité appuyée, la suit, et prend pour cible ce qui l'attaque. L'unité soutenue y gagne un peu de moral. Un allié n'arrête jamais une balle : aucun couvert n'est accordé. « Fin soutien » ou tout autre ordre y met fin ; le soutien cesse si l'unité appuyée tombe.

## Environnement et soutien collectif — version 0.17.0

### Météo, nuit et cycle (`js/env.js`)

| Météo | Vue | Souffle dépensé | Allure de l'infanterie |
|---|---|---|---|
| Clair | × 1 | × 1 | × 1 |
| Brouillard | × 0,80 | × 1 | × 1 |
| Pluie | × 0,90 | × 1,10 | × 1 |
| Neige | × 0,85 | × 1,20 | × 1 |
| Tempête de neige | × 0,60 | × 1,35 | × 0,90 |

- **Intensité** légère, normale ou forte : l'écart à la normale est multiplié par 0,6, 1 ou 1,4.
- **Heure** : jour, nuit (vue × 0,65) ou cycle jour-nuit de huit minutes, qui part du plein jour.
- **Éclairage nocturne** : la nuit est un voile sombre percé de halos autour des véhicules, des soldats visibles, des bâtiments du camp et des incendies.
- **Neige** : toits, arbres, décor et véhicules à l'arrêt blanchis ; minimap aux couleurs de la saison.
- **Effets « réduits »** (configurateur) : plus d'animation ni de halos, voile de nuit simple. Pour les appareils modestes.
- Tout se règle dans « Bataille personnalisée » ; l'accueil propose clair, brouillard, nuit, pluie, neige et tempête. La sauvegarde garde météo, intensité et cycle.

### Soutien

Quatre notions distinctes : **soutien** (rester près d'un groupe et engager ce qui l'attaque), **escorte** (marcher derrière un blindé), **couvert** (protection physique), **dissimulation** (être moins visible sans être protégé).

- Soutien d'une escouade entière : les soutiens se répartissent en arc derrière elle, côté opposé à la menace, sans passer devant.
- Soutien d'un blindé : on se place juste derrière la caisse, qui couvre réellement (couvert mobile).
- Plusieurs unités peuvent soutenir le même groupe ; si le soldat désigné tombe, le soutien passe au reste de son escouade.
- Infirmier en soutien : il suit le groupe. Camion en soutien : il est affecté à l'escouade.
- « Fin soutien » fait reprendre l'ordre interrompu.
- L'IA envoie une escouade inoccupée soutenir une escouade amie prise à partie à moins de 650 px, et la libère vingt secondes après le retour au calme.
- Indicateurs : trait bleu vers le groupe appuyé de près, simple pastille de loin ; cercle pointillé violet et mention « dissimulé (non protégé) » dans les blés.

### Correction

Depuis la 0.14.0, l'armée d'une bataille personnalisée en déploiement automatique était éparpillée sur toute la carte au lieu d'être rangée devant son QG. Corrigé, et vérifié désormais par un scénario.

## Terrains et calendrier d'événements — version 0.18.0

Choix « Terrain » à l'accueil et dans « Bataille personnalisée ». Il se combine avec la météo, l'heure et les deux cartes.

| Terrain | Aspect | Souffle dépensé | Véhicules | Vue |
|---|---|---|---|---|
| Automne | Le terrain d'origine | × 1 | × 1 | × 1 |
| Été | Herbe verte, fleurs, feuillages pleins | × 1,05 | × 1 | × 1 |
| Printemps boueux | Terre détrempée, flaques, ornières | × 1,12 | × 0,85 | × 1 |
| Désert | Sable, rides de dunes, végétation sèche | × 1,15 | × 0,95 | × 1,08 |

L'hiver reste une météo (neige ou tempête), qui se pose par-dessus n'importe quel terrain. La minimap suit le terrain, la sauvegarde le garde.

**Calendrier** : à l'accueil, une ligne propose l'événement du moment d'après la date de l'appareil, avec un bouton « Appliquer ». Rien n'est imposé ni réservé à une période, et aucun serveur n'intervient.

| Événement | Période | Ce que propose Tactical |
|---|---|---|
| Noël | 15 au 30 décembre | Champs de bataille hivernaux (neige) |
| Nouvel An | 31 décembre au 7 janvier | Opération spéciale : mission 3, de nuit |
| Printemps | 20 mars au 20 avril | Terrain boueux sous la pluie |
| Été | 21 juin au 31 août | Désert |
| Halloween | 24 octobre au 2 novembre | Mission nocturne : mission 4, de nuit |
| Anniversaire WarLike | date à fixer | Missions commémoratives, à écrire |

## L'IA bâtit sa base, fantassins plus lisibles, profils mesurés — version 0.27.1

**L'IA construit.** Avec ses sapeurs, au prix normal, derrière son QG : caserne (après 150 s), atelier (330 s), héliport (560 s), piste (800 s). Faute de ravitaillement, elle met de côté 45 s sur 100. Elle commande ensuite ses unités au bâtiment spécialisé libre, sinon au QG, et pose parfois une casemate sur ses points. Relevé sur 12 parties IA contre IA (24 camps) : 10 casernes, 6 ateliers, 2 héliports, aucune piste ; l'IA bâtit donc, mais pas à chaque partie, et souvent tard.

Effet sur 120 parties, mêmes graines, construction active puis coupée (drapeau de diagnostic `ablAiBase`) : victoires bleu/rouge 55/64 contre 57/63, durée moyenne 680 s contre 625 s, 53 unités produites par partie dans les deux cas. L'équilibre entre camps ne bouge pas ; les parties durent un peu plus.

**Fantassins lisibles.** Chaque profil a maintenant un sac distinct et une tenue plus franche : sac sable et antenne (voltigeur), couverture roulée vert sombre (assaut), sac turquoise (ligne), musette et gilet jaunes (léger).

**Profils mesurés.** Duels à budget égal (960), terrain dégagé, côtés alternés. Première mesure, 40 duels par paire : les profils bon marché écrasaient les autres (voltigeur contre fusilier léger : 0 victoire sur 40). Cause : à budget égal le nombre l'emporte, et les écarts de coût étaient trop larges. Coûts et points de vie corrigés (tableau ci-dessous), puis 60 duels par paire :

| Duel | Victoires | Indécis |
|---|---|---|
| Fusilier / Voltigeur | 14 / 31 | 15 |
| Fusilier / Assaut | 24 / 34 | 2 |
| Fusilier / Ligne | 25 / 27 | 8 |
| Fusilier / Léger | 23 / 24 | 13 |
| Voltigeur / Assaut | 31 / 23 | 6 |
| Voltigeur / Ligne | 28 / 21 | 11 |
| Voltigeur / Léger | 22 / 9 | 29 |
| Assaut / Ligne | 23 / 34 | 3 |
| Assaut / Léger | 22 / 27 | 11 |
| Ligne / Léger | 13 / 33 | 14 |

Ces duels ont été joués avec le voltigeur à 44 ; il est publié à 45, ce qui donne le même effectif (21 hommes) à ce budget. Le voltigeur reste un peu au-dessus du fusilier en terrain dégagé. Le duel ne mesure ni la portée de vue, ni les grenades en combat urbain, ni l'endurance en munitions.

**Limites.** Aucun essai sur appareil physique. L'IA ne bâtit pas à chaque partie.

- 78 scénarios sur 78 (un nouveau : l'IA bâtit caserne et atelier puis y commande).

## Division d'escouade, bâtiments de production, escouades mixtes — version 0.27.0

**Division d'une escouade.** Le bouton « Diviser » ouvre les manières possibles, chacune avec les effectifs obtenus (par exemple « Trinômes 4+4+3 ») :

| Manière | Effet |
|---|---|
| Par équipes | La seconde équipe de tir forme une nouvelle escouade |
| En deux | Deux moitiés égales |
| Appui à part | Mitrailleuses, antichars, mortiers et tireurs d'un côté, fusiliers et infirmier de l'autre |
| Trinômes | Des cellules de trois, les armes d'appui réparties entre elles |
| Détacher | Les soldats sélectionnés seuls quittent leur escouade et forment la leur |

Le chef reste dans le noyau d'origine ; s'il est lui-même détaché, l'escouade en élit un autre. Une division est refusée si un groupe tombait sous deux soldats. Le groupe « Escouade » du bandeau est désormais déplié par défaut.

**Affichage des véhicules.** Un véhicule ou un aéronef sélectionné montre une fiche : jauges nommées (coque, carburant, munitions, chargement, batterie), état des organes (mobilité, moteur, armement), sièges d'équipage, passagers et blessés à bord. En vue éloignée, une étiquette de taille constante dit ce qu'est chaque véhicule (CHAR, VCI, VTT, ART, AA, RAV, SAN…).

**Bâtiments à construire** (par les sapeurs, touche R pour les poser en travers) :

| Bâtiment | Coût | Rôle |
|---|---|---|
| Caserne | 260 | Soldats et équipes à pied |
| Atelier de véhicules | 380 | Véhicules terrestres |
| Héliport | 320 | Hélicoptères et petits drones |
| Piste d'aviation | 420 | Drones à voilure fixe et appareils armés |
| Casemate | 240 | Abri de béton armé d'une mitrailleuse lourde (1 500 points, blindage 4) |

Chaque bâtiment de production a sa file et son point de ralliement, et produit un quart plus vite que le QG. Le QG produit toujours tout : missions, sauvegardes et IA sont inchangées. Le bâtiment nommé « QG » dans le menu de construction existait déjà.

**Quatre fantassins et cinq escouades, pour les deux camps.** Cadre fictif : ce sont quatre manières d'équiper et d'organiser l'infanterie, librement inspirées d'écoles réelles, sans drapeau ni insigne.

| Soldat | Points de vie | Vitesse | Coût | Particularité |
|---|---|---|---|---|
| Voltigeur | 125 | 60 | 45 | Voit plus loin, encaisse mieux |
| Fusilier d'assaut | 100 | 62 | 41 | 120 cartouches, trois grenades |
| Fusilier de ligne | 95 | 66 | 41 | Vite formé |
| Fusilier léger | 90 | 70 | 38 | Très mobile, fragile, une grenade |

Escouades : groupe mixte (onze hommes des quatre écoles), groupe à deux équipes de feu, groupe porté sur blindé, groupe en trois cellules, groupe d'infanterie légère. L'IA forme aussi des groupes mixtes.

**Modèles.** Dix-huit images nouvelles (quatre fantassins et cinq bâtiments, en bleu et en rouge), produites par `tools/make_models.py` : les fantassins dérivent du fusilier du pack, les bâtiments sont dessinés.

**Limites à la 0.27.0** (les trois premières sont traitées en 0.27.1). L'IA ne construit pas ces bâtiments. Les quatre fantassins se distinguent par la tenue et le casque, peu lisibles en vue éloignée. L'équilibre des nouveaux profils n'a pas été mesuré sur de longues séries. Tests émulés seulement (PC 1366 × 768, fenêtre 928 × 1090, téléphone debout et couché) ; aucun appareil physique.

- 77 scénarios sur 77 (un nouveau : division, bâtiments, casemate, escouades mixtes).

## Menu de recrutement sur grand écran — version 0.26.2

Défaut signalé par capture : le menu de recrutement couvrait près de la moitié de l'écran, tout le bandeau défilait d'un bloc (la colonne d'information et les onglets disparaissaient), avec une barre de défilement blanche.

- Le bandeau est plafonné : 290 px pour les ordres, 372 px au plus (42 % de la hauteur) quand le menu de recrutement est ouvert.
- La colonne d'information et les onglets restent en place ; seules les vignettes défilent, avec une barre sombre et fine.
- Le plafond vaut aussi pour un PC à écran tactile, qui gardait l'ancienne hauteur de 46 %.
- Le bandeau s'élargit avec la fenêtre : sept vignettes par ligne à 1 688 px, cinq à 1 422 px, trois à 928 px.
- Vérifié à cinq configurations (souris et PC tactile à 1 422 × 722 et 1 688 × 1 076, souris à 928 × 1 090) : défilement à la molette jusqu'en bas, titre et onglets toujours visibles, dernière vignette cliquable.
- Seule la feuille de style change ; la suite de scénarios n'a pas été relancée.

## Réglages de l'accueil cohérents, bandeau d'ordres allégé — version 0.26.1

### Accueil : ce qui est sélectionnable l'est vraiment

Défaut signalé : « je ne peux pas sélectionner correctement » dans la configuration. Chaque bouton répondait bien au clic, mais on pouvait choisir des réglages que le mode choisi ignorait ou remplaçait, sans que rien ne le dise.

- Une ligne que le mode fixe ou ignore est maintenant **verrouillée**, grisée, avec la raison écrite dessous ; la valeur réellement jouée est encadrée en pointillés.
- Mission d'événement : Terrain et Météo fixés par la mission. Mission ou campagne : Modificateurs sans effet. Campagne : relief plat. Défi du jour : difficulté, terrain, relief, météo et modificateurs fixés.
- Les choix du joueur sont gardés et reviennent dès qu'on repasse à un mode libre.
- Vérifié à 928 × 1090 et sur téléphone émulé : pour sept modes à la suite, ce qui est affiché correspond à ce qui est joué (« Dégel » lancée en Élite avec Collines : pluie, boue, relief, revenus ennemis × 0,91).

### En jeu, trouvé en vérifiant à la taille 928 × 1090

- **Bandeau d'ordres** : il occupait 654 × 501 px, près de la moitié de l'écran, et recouvrait l'escouade sélectionnée. Il est plafonné à 290 px, les boutons sont plus bas sur écran à souris, et les groupes secondaires (Posture, Secteur, Coordination, Escouade, Hommes, Logistique) sont repliés par défaut quand la fenêtre fait moins de 1 500 px de large ou 900 de haut. On les déplie en touchant leur nom.
- **Barre du haut** : Pause, Son, Sauver et Aide sortaient de l'écran sous 1 250 px de large. Elle tient maintenant de 928 à 1 920 px ; sous 1 100 px, « Son » et « Triche » passent dans le panneau « Cmdt », onglet Réglages.
- Sélection vérifiée avec une vraie souris et de vrais touchers, à quatre tailles : les dix unités visibles se sélectionnent une à une, le cadre les prend toutes, le clic droit donne l'ordre.

## Les options de l'accueil pèsent vraiment sur la partie — version 0.26.0

Audit demandé : chaque option de l'accueil change-t-elle le jeu ou seulement l'image ? Quatre faiblesses relevées, quatre corrections.

### 1. Difficulté dans toutes les missions

- Avant : plusieurs missions imposaient leurs réglages et ignoraient Recrue ou Élite (« Ligne de défense » donnait × 1,2 de revenus ennemis en Recrue comme en Vétéran).
- Maintenant, la mission règle l'ennemi comme en Vétéran, puis la difficulté s'applique partout : revenus ennemis × 0,75 / 1 / 1,3, première vague × 1,5 / 1 / 0,6.
- Pour les missions à force fixe : en Recrue, un fantassin ennemi de départ sur cinq manque ; en Élite, tous ont un grade.
- En Vétéran rien ne change par rapport à la 0.25. Vérifié sur les dix missions.

### 2. Météo

| Sur 400 px | Clair | Pluie | Neige | Tempête |
|---|---|---|---|---|
| Camion | 4,5 s | 4,9 s | 5,4 s | 6,2 s |
| Fantassin | 6,3 s | 6,3 s | 6,8 s | 7,5 s |

- Adhérence : sous la pluie et la neige les véhicules braquent moins vite et perdent de la vitesse en virage.
- Un vrai déport latéral a été essayé puis retiré : il coinçait des véhicules contre les obstacles (13 immobilisations sur 764 relevés, contre 1 sur 899 sans).

### 3. Terrains

- **Été** : chaleur. Fatigue de marche + 20 %, souffle regagné un quart moins vite.
- **Désert** : fatigue + 30 %, récupération − 30 %, et un véhicule qui roule soulève de la poussière : repéré à 500 px au lieu de 380.
- **Boue** : véhicules plus lents (5,3 s au lieu de 4,5) et adhérence réduite.
- L'automne reste la référence, sans effet.

### 4. « Dégel » et « Première ligne »

- **Dégel** : groupement mécanisé (24 fantassins, deux transports, un véhicule de combat, sapeurs, mortier) contre un poste ennemi à chaque pont et une réserve ; l'ennemi défend les trois ponts. Ravitaillement 300.
- **Première ligne** : compagnie de vétérans (grade 2) avec char, véhicule de combat et transport, contre un QG fortifié : deux tourelles, un char, garnison renforcée.
- Sondage, IA dans le camp du joueur, quatre graines : Dégel 4 sur 4 en 7 à 12 minutes (0 ou 1 sur 3 avant) ; Première ligne 2 sur 4 (3 sur 3 avant, contre un ennemi ordinaire). Convoi de Noël, avec la neige qui ralentit maintenant le convoi : 4 sur 6.

### Vérifications

- 76 scénarios sur 76 (un nouveau, qui mesure les quatre corrections).
- Douze parties IA contre IA par temps clair, tempête, et pluie sur boue : toutes terminées, pas de véhicules coincés par l'adhérence.
- Non fait : essai humain des deux missions refaites ; essai sur appareil. Les parties sauvegardées avant la 0.26 dans la neige ou la boue reprennent avec les nouvelles règles de météo.

## Carte d'accueil remise en ordre — version 0.25.1

Défaut signalé par capture : les lignes « Événements » et « Modificateurs » débordaient à droite et la carte défilait horizontalement.

- Les lignes de boutons passent à la ligne au lieu de déborder ; plus aucun défilement horizontal.
- La carte est plus large sur grand écran (760 px au lieu de 620) et les conseils de jeu sont repliés sous « Comment jouer ». À 928 × 1090, toute la carte tient sans défilement (1 236 px de contenu avant, 936 après).
- Les boutons de départ (Bataille personnalisée, Observer, Déployer) restent visibles en bas de la carte, sur une ligne.
- Mesuré à cinq tailles (928 × 1090, 1366 × 768, téléphone portrait, petit écran 340 × 640, paysage) : aucun bouton hors de la carte, coupé ou chevauchant un autre. Mes vérifications précédentes ne mesuraient que le débordement de la page, pas celui de la carte ; c'est pourquoi le défaut m'avait échappé.

## Campagne persistante — version 0.25.0 (WT.08)

- **Où** : bouton « Campagne » à l'accueil. Il lance la mission en cours ; à la fin, le bouton de l'écran de fin devient « Mission suivante ».
- **Enchaînement** : Tête de pont, Ligne de défense, Prise de l'aérodrome, Tenir la piste. Les missions restent jouables à l'unité comme avant.
- **Le corps** : les unités qui finissent une mission avec un grade le retrouvent dans la suivante, sur une unité du même type (seize au plus). C'est gratuit et distinct du registre des vétérans, qui continue de fonctionner.
- **La réserve** : douze hommes au départ. Chaque perte est remplacée sur la réserve ; les étoiles d'une mission gagnée y ramènent un, deux ou trois hommes.
- **Réserve vide** : les pertes non remplacées manquent au départ de la mission suivante, sous forme de fusiliers en moins (six au plus, jamais plus de la moitié des fusiliers ; les gradés restent).
- **Échec** : la mission se rejoue, un homme quitte la réserve.
- **Fin** : médaille « Campagne menée à terme », 60 points de commandement, score (dix par étoile, plus la réserve restante) et meilleur score gardés au profil. « Démarrer » ouvre ensuite une nouvelle campagne ; on peut aussi recommencer depuis le panneau « Profil ».
- **Ce que ça change en jeu** : une campagne mal engagée rend les missions suivantes plus dures, une campagne propre les aborde avec des gradés. Les missions elles-mêmes, leurs objectifs et l'ennemi ne changent pas.
- **Non fait** : carte stratégique, choix d'itinéraire entre missions, report du matériel (véhicules) ; l'équilibrage de la réserve est mon choix, sans essai humain.
- 75 scénarios sur 75 ; campagne complète jouée de bout en bout en navigateur émulé (PC et téléphone portrait).

## Défi du jour, modificateurs, secours sur ordre, dépôts avancés — version 0.24.0

### Rejouabilité (WT.14)

- **Défi du jour** : bouton à l'accueil. La date donne la graine, le mode (bataille classique ou combat rapide) et deux modificateurs ; le défi est donc le même pour tous les joueurs ce jour-là, sans serveur. Difficulté fixée à Vétéran.
- **Huit modificateurs**, aussi activables à la main pour les modes Classique, Escarmouche et Combat rapide : Brume, Dégel, Nuit, Collines, Ennemi ravitaillé (+ 30 % de revenus), Ennemi aguerri, Caisses vides (moitié du ravitaillement de départ), Contre la montre (douze minutes). Ils changent les conditions, pas les règles du combat. Les missions ne sont pas modifiables.
- **Profil** : une victoire par date compte. Récompense de 30 points de commandement, + 5 par jour de série jusqu'à 55. Trois médailles : Défi relevé, Trois jours de suite, Habitué.
- Non fait : classement entre joueurs (il faudrait un serveur), modificateurs dans le configurateur.

### Service médical (WT.13)

- **Ordre « Secourir »** : toucher un blessé ami. Dans la sélection, l'infirmier y va d'abord, sinon l'ambulance ou le véhicule d'évacuation, sinon le fantassin le plus proche. Le triage et les postes avancés datent de la 0.20.0.

### Dépôts avancés (WT.04d)

- **Construction** : « Dépôt avancé » dans le menu du génie (200), aussi plaçable au déploiement. Il part vide, capacité 1 200.
- **Transfert** : ordre « Transférer » sur un camion, puis toucher le dépôt ; un voyage par ordre. Un camion libre et chargé part de lui-même garnir un dépôt tombé sous 35 %.
- **Service** : le dépôt recomplète les munitions à 150 px et donne du carburant, sur son stock. Un camion vide recharge au dépôt garni le plus proche plutôt qu'au poste de commandement.
- **Comptes** : le grand livre logistique reste équilibré (un transfert est une livraison côté camion et une entrée côté dépôt).
- Limite : l'IA ne construit pas de dépôt avancé.

### Vérifications

- 74 scénarios sur 74 (deux nouveaux, un étendu). Six parties IA contre IA terminées sans erreur.
- Boutons et accueil vérifiés en émulation (PC, téléphone portrait et paysage). Rien sur appareil.

## Vignettes de recrutement agrandies — version 0.23.1

- **PC** : 158 × 88 px au lieu de 122 × 66, image de 46 px au lieu de 33, prix et nom plus gros. Contrepartie : quatre vignettes par ligne au lieu de six à 1366 px de large, donc plus de défilement.
- **Téléphone** : 150 × 82 px au lieu de 122 × 63. En portrait, les quatre onglets passent sur une ligne au-dessus et les vignettes défilent sur toute la largeur du bandeau (avant, les onglets en prenaient les deux tiers et une seule vignette était visible à moitié).
- Le réglage « Taille des commandes » (Petite, Normale, Grande) agit aussi sur les vignettes : 132, 158 ou 184 px de large.
- Vérifié en émulation (PC, portrait, paysage, petit écran) : changement d'onglet et mise en production au toucher.

## Vétérans et points de commandement — version 0.23.0 (WT.11, WT.12)

### Vétérans persistants (WT.11)

- **Entrée au registre** : une unité du joueur (fantassin ou véhicule) qui finit une partie avec un grade (aguerri, vétéran, élite) reçoit un nom et entre au registre. Trois nouveaux au plus par partie, douze places. Registre plein : un nouveau plus expérimenté prend la place du moins expérimenté des non-rappelés.
- **Rappel** : dans le panneau « Profil », bouton « Rappeler ». Au début de la partie suivante, le vétéran **remplace** une unité de départ du même type (grade et expérience gardés) ; il ne s'ajoute pas à la force. Si la force n'a pas d'unité de ce type, il n'est pas rappelé et rien n'est débité.
- **Mort définitive** : un vétéran tué quitte le registre. S'il survit, son expérience et ses promotions sont gardées.
- **Effet en jeu** : celui du grade, qui existait déjà (+ 7 % de précision par grade). C'est le seul effet du profil sur la simulation ; il vaut pour les missions comme pour les batailles.
- Le nom du vétéran s'affiche dans l'état de l'unité ; l'écran de fin annonce entrées, promotions et morts.

### Points de commandement (WT.12)

- **Gagnés en jouant seulement** : 5 par partie, 20 par victoire, 15 par étoile nouvelle, 10 par médaille. Aucun achat, aucun serveur.
- **Dépensés** pour rappeler un vétéran : 15 (aguerri), 30 (vétéran), 50 (élite), débités au début de la partie.
- **Limite** : c'est pour l'instant le seul usage de ces points.

### Vérifications

- 72 scénarios sur 72 (un nouveau).
- Cycle complet joué en navigateur émulé, PC et téléphone portrait : gagner, entrer au registre, rappeler, être déployé, tomber.
- Un profil de la 0.22.0 est complété à la lecture, sans rien perdre. Les sauvegardes de partie gardent le lien entre l'unité et son vétéran.
- Non fait : essai sur appareil ; équilibrage des coûts et des gains, fixés par moi sans retour de joueur.

## Profil militaire — version 0.22.0 (WT.10)

- **Où** : ligne de profil sous le titre de l'accueil, bouton « Profil ». Les boutons de mission affichent les étoiles obtenues ; l'écran de fin annonce étoiles, points, promotion et médailles.
- **Étoiles par mission** : ★ mission gagnée ; ★★ avec tous les objectifs bonus, ou à défaut des pertes d'au plus la moitié de la force de départ ; ★★★ avec en plus des pertes d'au plus un quart (30 % si la mission a un objectif bonus). Le meilleur résultat et le meilleur temps sont gardés.
- **Carrière** : 10 points par partie, 100 par victoire, 50 par étoile nouvelle. Huit grades, de Recrue (0) à Colonel (6 500).
- **Quatorze médailles** : première victoire, dix victoires, campagne, sans faute, campagne exemplaire, économe du sang, sauveteur, maître du terrain, et une par mission d'événement (obtenables toute l'année).
- **Ce qui ne compte pas** : spectateur, triche, camp confié à l'IA, essais automatiques.
- **Stockage** : dans ce navigateur seulement (`warlike.profil`), sans compte ni serveur. Export et import en fichier pour changer d'appareil ; réinitialisation sur confirmation. Les sauvegardes de partie ne sont pas touchées.
- **Aucun effet sur le jeu** en 0.22.0 : le profil était un relevé. Depuis la 0.23.0, les vétérans rappelés gardent leur grade.
- 71 scénarios sur 71 ; accueil, écran de fin et panneau vérifiés en émulation (PC, téléphone portrait et paysage).

## Aérodrome « duel » — version 0.21.4

- **Nouvelle carte pour les batailles personnalisées** : « Aérodrome, duel ». Même terrain, mais cinq objectifs placés symétriquement par demi-tour autour du centre, à égale distance des deux bases. Les missions et l'aérodrome d'origine ne changent pas.
- **Mesure, 120 parties IA contre IA** : le sud-ouest gagne 67 fois (56 %), contre 59 % sur l'aérodrome d'origine (119 parties) et 64 % sur sa version vallonnée (120 parties).
- **Ce qu'on peut en dire** : 56 % sur 120 parties est compatible avec l'égalité, mais aussi avec un avantage restant. L'hypothèse « les objectifs groupés près du nord-est expliquent l'écart » n'est ni confirmée ni écartée ; le reste du terrain (village, bois, piste) n'est pas symétrique non plus.
- 70 scénarios sur 70.

## Aérodrome : le déséquilibre vient de la carte, pas du relief — version 0.21.3

**Correction d'une conclusion de la 0.21.2.** J'y écrivais que l'aérodrome plat était équilibré (28 sur 60) et que le relief créait le déséquilibre. C'était un hasard de tirage.

| Série, IA contre IA, les deux coins joués par chaque camp | Parties | Victoires du sud-ouest |
|---|---|---|
| Aérodrome plat, graines 11 à 40 | 60 | 28 |
| Aérodrome plat, graines 41 à 70 | 59 | 42 |
| **Aérodrome plat, total** | 119 | 70 (59 %) |
| Aérodrome vallonné | 120 | 77 (64 %) |
| Vallonné, sans ligne de vue coupée par le terrain | 59 | 41 |
| Vallonné, sans effet des pentes | 60 | 38 |
| Vallonné, sans bonus d'observation | 58 | 37 |
| Vallonné, tous les effets du relief coupés | 60 | 40 |

- Couper un effet du relief, ou tous, ne change rien : le relief n'est pas en cause.
- L'aérodrome plat donne le même avantage au sud-ouest une fois l'échantillon doublé.
- **Conclusion** : c'est la disposition de l'aérodrome qui avantage le sud-ouest, à peu près six parties sur dix entre deux IA. Hypothèse non vérifiée : les objectifs sont groupés près de la base du nord-est, les combats s'y déroulent et son poste de commandement est exposé, alors que celui du sud-ouest reste à l'écart.
- **Ce qui est fait** : rien n'est modifié dans la carte, conçue pour les missions d'opération où le joueur attaque depuis le sud-ouest. Le configurateur signale maintenant l'asymétrie sur les deux cartes d'aérodrome. La carte « Rivière et ponts », elle, est symétrique et mesurée à l'équilibre.
- Quatre interrupteurs de diagnostic ajoutés (jamais actifs en jeu) : ligne de vue, pentes, observation, portée.
- **Leçon de méthode** : 60 parties ne suffisent pas pour conclure sur un écart de dix points ; il en faut au moins 120.

## Confirmations et aérodrome vallonné — version 0.21.2

- **Écart entre camps, confirmation** : 200 parties de plus après la correction (ordre de mise à jour alterné). Sur les 320 parties jouées depuis, le bleu gagne 154 fois sur 319 terminées (48,3 %), ce qui est compatible avec l'égalité. Avant correction : 44,5 % sur 398 parties. La différence entre les deux reste dans la marge d'erreur ; l'équilibre actuel, lui, est mesuré.
- **Aérodrome plat** : 60 parties IA contre IA, bleu tantôt au sud-ouest, tantôt au nord-est. Le camp du sud-ouest gagne 28 fois sur 60. (Conclusion « équilibré » retirée en 0.21.3 : voir ci-dessus.)
- **Aérodrome vallonné** : son relief est maintenant symétrique par demi-tour autour du centre, comme les deux bases. Malgré cela le camp du sud-ouest gagne 77 parties sur 120 (64 %). Retirer les talus ne change rien (36 sur 60). (Explication corrigée en 0.21.3 : la carte elle-même est en cause, pas le relief.) Sur cette carte, le sud-ouest est avantagé ; c'est le camp du joueur dans les missions d'opération.
- 70 scénarios sur 70.

## Recherche sur l'écart entre camps, tir courbe — version 0.21.1

### Écart de victoires entre camps

Sept séries IA contre IA, carte plate, soit 579 parties. Camp bleu :

| Série | Parties | Victoires du bleu |
|---|---|---|
| Normales (0.19 à 0.21) | 180 | 77 (43 %) |
| Camps échangés d'est en ouest | 99 | 42 (42 %) |
| Factions échangées | 60 | 30 (50 %) |
| Bleu « pense » avant le rouge | 59 | 28 (47 %) |
| Sans pertes d'équipage (déjà comptée dans les normales) | 40 | 19 |
| Ordre de mise à jour des unités inversé | 60 | 34 (57 %) |
| **Ordre alterné à chaque pas (correction retenue)** | 120 | 60 (50 %) |

- Le côté de la carte, la faction, les pertes d'équipage et l'ordre de réflexion de l'IA n'expliquent rien.
- La seule piste qui tient : le camp dont les unités sont mises à jour en dernier dans chaque pas gagne un peu plus souvent. C'était toujours le rouge.
- **Correction** : l'ordre de mise à jour des unités et des camps alterne d'un pas à l'autre. Aucune règle de combat ne change.
- **Réserve** : sur 398 parties avant correction le bleu gagnait 44 %, sur 120 après il gagne 50 %. L'écart d'origine était faible et le résultat d'une partie change avec un rien (décaler une minuterie d'une seconde change le vainqueur sur 32 graines sur 60). La correction est sans risque, mais ces 120 parties ne suffisent pas à prouver qu'elle était la cause.

### Tir courbe et relief

- Un obus tombe sur la crête si le sol dépasse sa trajectoire. Flèche de 45 % de la distance pour les mortiers, 14 % pour les canons et roquettes.
- Scénario : cible à 38 px derrière un à-pic de 26 m, le canon est arrêté à 91 % du trajet, le mortier passe, une cible 80 px plus loin est atteinte.

### Missions de défense après le retrait du raccourci

Six graines, IA dans le camp du joueur : « Ligne de défense » 3 sur 6, « Tenir la piste » 6 sur 6, « Rose des sables » 0 sur 6. « Rose des sables » est très dure pour l'IA ; à juger à l'essai humain.

« Minuit moins une » : 4 sur 6 après le changement d'ordre de mise à jour (3 sur 3 avant, sur d'autres tirages).

## Tout ce qui restait de la 0.20 — version 0.21.0

- **Relief partout** : nouvelle carte « Aérodrome vallonné » (piste, routes, bâtiments et bases restent plats, le relief est autour). Le choix « Relief : Collines » de l'accueil vaut maintenant aussi pour les dix missions ; sans ce choix elles restent plates, comme avant.
- **Altitude et tir** : portée du tir direct + 1 % par mètre de surplomb (+ 12 % au plus), − 1 % par mètre vers le haut (− 6 % au plus). Le souffle d'un obus est réduit à 45 % pour qui est masqué par le terrain (contre-pente) : 34 de dégâts à découvert contre 16 derrière une crête dans le scénario.
- **Évacuation par véhicule de troupe** : ordre « Évacuer » sur un transport. Il débarque ses passagers, ramasse jusqu'à quatre blessés, les plus urgents d'abord, et les porte au poste de secours. Embarquer de la troupe arrête l'évacuation.
- **Escorte logistique prélevée** : sans unité libre et sur une route menacée, l'IA détache trois hommes de l'escouade la plus proche, si elle compte au moins six valides et n'est pas au contact.
- **Panneaux déplaçables** : sur grand écran, Commandement et Logistique se tirent par leur titre ; la position est gardée dans le navigateur, « Replacer » la remet à zéro (onglet Réglages). Sur téléphone ils restent ancrés en bas.
- **« Nuit sans lune »** : les blessés sont maintenant de l'autre côté du pont central, les groupes ennemis reculés d'autant. Sondage, six graines, IA dans le camp du joueur : 4 gagnées en 75 à 85 s avec 6 à 14 pertes sur 26, 2 perdues. Avant : 6 sur 6 en une minute, presque sans perte.
- **Missions de défense** : dans « Ligne de défense », « Tenir la piste » et « Rose des sables », détruire le poste de commandement adverse ne termine plus la mission ; il faut tenir jusqu'au bout. Les autres missions gardent cette règle.
- **Mesures** : 70 scénarios sur 70. Huit parties IA contre IA sur « Collines » : toutes terminées, 601 s en moyenne, victoires 2 / 6, 0,14 ms par pas.
- **Limites** : les tirs indirects passent toujours par-dessus les crêtes sans calcul de trajectoire ; l'aérodrome vallonné n'est pas symétrique, son équilibre entre camps n'est pas mesuré ; aucun essai sur appareil.

## Suites de la 0.20 — version 0.20.1

- **IA de mission, missions de campagne** : les quatre missions ont maintenant une directive pour chaque camp (mission 1 : le joueur seulement). Neuf missions sur dix en ont une ; « Première ligne » garde l'IA générale, qui convient à son objectif.
- **Mesure, dix graines par mission, IA dans le camp du joueur** (sans directive → avec) : Tête de pont 3 → 4 sur 10 ; Ligne de défense 10 → 5 ; Prise de l'aérodrome 9 → 9 ; Tenir la piste 9 → 10. Pour « Ligne de défense », l'IA générale gagnait par un raccourci, en détruisant le poste de commandement adverse vers la septième minute ; avec la directive elle tient le point A comme le veut la mission, et le perd une fois sur deux.
- **Effet des directives ennemies seules** (camp du joueur inchangé) : Ligne de défense 10 → 10, Prise de l'aérodrome 9 → 9, Tenir la piste 9 → 7. L'ennemi de « Tenir la piste » concentre davantage ses assauts ; l'écart est dans le bruit de dix parties. Aucune force n'a été modifiée.
- **« Nuit sans lune »** : la patrouille ennemie fouille le secteur du pont dès la 25ᵉ seconde au lieu d'attendre quatre minutes. La mission reste gagnée en une minute par l'IA : les distances sont courtes pour l'allure des hommes. L'allonger demande un choix de conception (blessés au-delà de la rivière, par exemple).
- **Écart de victoires entre camps** : trois séries de 40 parties. Normale 14 / 26, camps échangés 21 / 19, sans pertes d'équipage 19 / 21. Ni le côté de la carte ni les pertes d'équipage n'expliquent l'écart ; sur 160 parties depuis la 0.19 le bleu gagne 70 fois (44 %), ce qui reste compatible avec le hasard. Point laissé ouvert, sans correction.
- **Relief** : courbes de niveau lissées.

## Relief, équipages, coordination et IA de mission — version 0.20.0

Sept lots, chacun dans son fichier. Tout reste du RTS : on affecte, on ordonne, on ne pilote rien.

### Relief (WT.06.RELIEF, `js/relief.js`) — lot isolé

Choix « Relief : Collines » à l'accueil, carte « Collines » dans le configurateur. Les cartes plates et les missions ne changent pas : sans relief, le moteur suit exactement les mêmes chemins de code qu'avant.

- **Terrain** : collines, crêtes nord-sud, vallées, fossés, talus (infranchissables aux véhicules) et à-pics (infranchissables à tous), symétriques d'est en ouest, tirés de la graine. Poste de commandement, rivière et routes restent praticables ; la génération vérifie que tout reste accessible.
- **Vue et tir** : une crête coupe la ligne de vue et le tir direct, dans les deux sens. Une cible juste derrière la crête reçoit un abri de 0,5. Une unité dans un bâtiment voit de 3 m plus haut.
- **Observation** : + 2 % de portée de vue par mètre de surplomb, jusqu'à + 30 % ; − 10 % au plus vers le haut.
- **Déplacement** : montée plus lente (véhicules davantage) et plus fatigante ; le calcul de trajet préfère contourner une pente raide.
- **Affichage** : estompage, courbes de niveau tous les 4 m, hachures sur talus et à-pics, repris par la mini-carte ; l'altitude s'affiche dans l'état de l'unité.
- **Sauvegarde** : le relief revient à l'identique au rechargement.
- **Limites** : une seule carte à relief ; les tirs indirects passent par-dessus sans calcul ; pas de bonus de portée de tir en hauteur ; courbes de niveau en escalier.

### Équipages (WT.06.CREW, `js/crew.js`)

- **Sièges** : conducteur, tireur, chef (deux ou trois selon le véhicule). Panneau « Cmdt », onglet Équipages : un bouton par siège (✓ valide, ✚ blessé, — vide).
- **Pertes** : un coup pénétrant peut blesser ou tuer un membre (4 à 35 % selon la force du coup, 74 cas sur 400 à 20 % de la coque).
- **Conséquences** : sans conducteur le véhicule ne roule plus, sans tireur il ne tire plus, sans chef il voit à 80 %.
- **Affectation automatique** (débrayable par véhicule) : le chef, sinon le tireur, prend le poste vital ; l'échange immobilise quatre secondes.
- **Relève sans abandon** : « Compléter » envoie les fantassins libres les plus proches ; un blessé relevé est déposé à terre pour les infirmiers. À l'arrêt et au calme, les blessés sont sortis d'eux-mêmes.
- **Transfert** : toucher un siège valide avec un autre véhicule sélectionné y envoie ce membre ; sinon il descend.
- **Plus aucun valide** : le véhicule reste sur place et peut être repris.
- L'IA complète ses équipages toutes les vingt secondes.

### Coordination (WT.06.COORD, `js/coord.js`)

Groupe « Coordination » du bandeau d'ordres ; un groupe est une escouade complète, les véhicules isolés ou les fantassins isolés de la sélection.

- **Synchro** : chaque groupe gagne un point de rassemblement à 260 px de l'objectif, attend les autres (75 s au plus), puis tous partent ensemble.
- **Bonds** : un groupe avance de 170 px pendant que les autres s'abritent et l'appuient, puis on alterne.
- **Repli** : même mécanique vers l'arrière, sans s'arrêter pour combattre.
- **Annulation** : un autre ordre retire un groupe du plan, qui continue ; « Annuler » arrête tout.
- **Adaptation** : un groupe détruit ou immobilisé n'est plus attendu.
- Mesure du scénario : deux escouades parties à 320 px d'écart arrivent à 5 s d'intervalle sans coordination, à 1 s avec.

### IA orientée mission (WT.07.A, `js/aimission.js`)

Une mission peut donner une directive à chaque camp : escorter, détruire, se replier, secourir, capturer plusieurs positions ensemble, défendre avec réserve, chercher l'adversaire. Sans directive, l'IA garde son comportement habituel. Aucune force ni règle de combat n'a été modifiée.

- **Convoi** : il attend son escorte, roule à l'allure des fantassins, s'arrête devant une menace, choisit entre la route directe, les points de contrôle et deux détours par les flancs.
- **Repli** : marche sans chercher le combat ; les isolés suivent.
- **Capture simultanée** : rassemblement à 250 px de chaque position, départ commun.
- **Défense** : la dernière escouade reste en réserve et ne monte que si la position est débordée.
- **Conservation des forces** : une escouade réduite à deux hommes rejoint la plus proche.
- **Directives posées** : les cinq missions d'événement à objectif propre. Les quatre missions de campagne et « Première ligne » gardent l'IA générale.

Sondage, IA dans le camp du joueur, graines 7, 21 et 33 (0.19 → 0.20) : Noël 1 → 2 sur 3 ; Minuit moins une 0 → 3 sur 3 ; Dégel 0 → 1 sur 3 ; Rose des sables 0 → 1 sur 3 ; Nuit sans lune 3 sur 3 en une minute ; Première ligne 3 sur 3. « Nuit sans lune » est trop courte : les blessés sont relevés et ramenés avant que l'ennemi n'arrive. Rien n'a été réglé pour viser un taux.

### Évacuation médicale (WT.06.MED, `js/medical.js`)

- **Triage** : urgent (moins de 40 s à vivre), grave, stabilisé. Infirmiers et ambulances vont d'abord aux urgents ; une ambulance ne va sous le feu que pour un urgent. Croix rouge, orange ou verte sur chaque blessé ; décompte dans le panneau « Cmdt ».
- **Poste de secours avancé** : ordre « Poste avancé » sur une ambulance. Elle reçoit six blessés au plus et les remet sur pied en 22 s (tente 9 s, poste de commandement 16 s). Un ordre de mouvement lève le poste.
- **Reprise** : l'infirmier retourne à son poste ou reprend sa route après les soins.
- Inchangé : soins sur place, brancardiers, capacité de l'ambulance (trois), tentes.

### Convois logistiques (WT.06.LOG, `js/logconvoy.js`)

- **Itinéraire** : un camion en mission évite une route où des ennemis ont été repérés (réévalué toutes les 20 s) ; vaut pour le joueur comme pour l'IA.
- **Unités isolées** : priorité × 1,3 dans la file.
- **IA** : escorte par des unités libres (un véhicule armé ou trois fantassins), mise en colonne de deux camions qui partent du même côté, relève des escortes à la fin.
- Limite : l'IA n'escorte qu'avec des unités hors escouade ; elle n'en détache pas d'une escouade engagée.

### Interface (WT.06.UI)

- **Taille des commandes** : Auto, Petite, Normale, Grande (panneau « Cmdt », onglet Réglages), gardée dans le navigateur. En automatique, un écran de moins de 380 px passe en petite taille.
- **Groupes repliables** : toucher le nom d'un groupe du bandeau d'ordres le replie ; Posture, Secteur et Coordination sont repliés d'office sur petit écran.
- **État de l'unité** : sièges d'équipage, altitude, plan coordonné en cours.

### Mesures

- 69 scénarios sur 69 (63 rejoués, 6 nouveaux), chacun joué deux fois.
- 40 parties IA contre IA, carte plate : 648 s en moyenne (605 en 0.19), victoires 14 / 26 (16 / 24), mortalité à terre 30,0 % (30,2 %), 0,21 ms par pas.
- **Point ouvert** : le camp rouge gagne 50 parties sur 80 sur les deux dernières séries. L'écart n'est pas expliqué.
- Interface vérifiée en émulation (PC 1366 × 768, téléphone portrait et paysage, petit écran 340 × 640), pas sur appareil.

## Finalisation de WT.06 et missions d'événement — version 0.19.0

### Couvert et postures (WT.06e)

- **Postures** : automatique, debout, accroupi, couché (groupe « Posture »). Accroupi : cible plus petite (touché × 0,82), allure × 0,7, tir un peu plus stable. Couché : touché × 0,6, on rampe. Aucune posture ne vaut un abri. En automatique, un soldat arrêté à l'abri ou sous le feu s'accroupit.
- **Tenir l'abri** : se mettre à couvert et ne plus le quitter de soi-même.
- **Abris** : affiche les abris proches face à la menace, vert solide, orange léger, bleu déjà pris.
- **Secteur de surveillance** : « Surveiller » puis un point ; la sélection se tourne vers lui et choisit ses abris face à lui. « Lever » l'annule.
- **IA** : une escouade arrêtée à découvert se met à couvert d'elle-même, avec le même ordre que le joueur.
- Mesure du scénario, 40 s sous une mitrailleuse, position imposée : 328 de dégâts debout, 248 accroupi, 152 couché.

### Véhicules et coordination (WT.06d, WT.06f)

- **Convoi** : les véhicules sélectionnés roulent en colonne à l'allure du plus lent ; l'infanterie sélectionnée les escorte (soutien). Un véhicule en panne sèche ou immobilisé reste sur place et est signalé.
- **Déplacement de groupe** : les véhicules immobilisés sont retirés de l'ordre et nommés dans le message.
- **Équipage de remplacement** : panneau « Cmdt », onglet Équipages, bouton « Envoyer un équipage » sur un véhicule abandonné. Les fantassins libres les plus proches vont le reprendre.
- **Passagers** : bouton « Embarquer la sélection » sur chaque transport du même onglet.

### Ergonomie (WT.06h)

- **Groupes de commandement au toucher** : panneau « Cmdt », ligne « Groupes » ; « ＝ » affecte la sélection, le chiffre la rappelle et centre la carte.
- **Sélection multiple sur Android** : bouton « ＋ Sél. » ; chaque toucher ajoute ou retire une unité.
- **Barre du haut en paysage sur téléphone** : elle tient désormais dans l'écran.
- **Déploiement** : « Exporter » et « Importer » enregistrent en fichier la configuration complète (règles, armées, positions, escouades, passagers).

### Missions d'événement

Ligne « Événements » à l'accueil, jouable toute l'année. Chaque mission fixe son terrain et sa météo.

| Événement | Mission | Famille | Objectif |
|---|---|---|---|
| Noël | Convoi de Noël | opération | Sous la neige, amener deux camions sur trois au pont central |
| Nouvel An | Minuit moins une | opération | De nuit, détruire le radar de l'aérodrome puis ramener trois hommes |
| Printemps | Dégel | autonomie | Sous la pluie, dans la boue, tenir les trois ponts deux minutes |
| Été | Rose des sables | opération | Au désert, tenir le dépôt de carburant huit minutes |
| Halloween | Nuit sans lune | opération | De nuit dans le brouillard, relever trois blessés et les ramener |
| Anniversaire WarLike | Première ligne | autonomie | La première bataille, avec des vétérans : détruire le QG adverse |

Sondage avec l'IA dans le camp du joueur, trois graines, avant le dernier réglage d'Halloween : Noël 1 sur 3, Nouvel An 0 sur 3 (le radar tombe à chaque fois, l'IA ne sait pas se replier), Printemps 0 sur 3, Été 0 sur 3, Anniversaire 3 sur 3. Aucune n'a été jouée à la main ; rien n'a été réglé pour viser un taux.

## Directive permanente (24 décembre)

Jeu autonome, d'abord pour le Web, multiplateforme : Android, Windows, Linux, macOS et tablettes à égalité ; tactile et souris/clavier développés ensemble ; portrait et paysage ; 30 images/s au minimum et 60 en cible ; infrastructure gratuite, aucun service payant sans accord. Pour chaque lot : quatre modes, tactile et souris, portrait et paysage, compatibilité des sauvegardes, mesure des performances, tests émulés distingués des tests sur appareil réel, version, README et feuille de route à jour, publication sur `main` après validation. **Aucune plateforme n'est certifiée à ce jour : tous les tests tactiles ont été faits par émulation.**
