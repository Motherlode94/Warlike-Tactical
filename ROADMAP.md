# WarLike Tactical — feuille de route vers la version 1.0

Jeu Web autonome (aucune dépendance à WarLike Engine). PC, Android et tablette de même priorité. Budget supplémentaire : 0 €, aucun service payant, aucun nouveau service Cloudflare sans autorisation. Cadre militaire fictif. Les sauvegardes restent compatibles d'une version à l'autre.

Un lot à la fois : on ne développe pas tous les chantiers en parallèle.

## État des lots

| Lot | Chantier | État | Version |
|---|---|---|---|
| WT.01 | Sauvegarde et reprise | Fait | 0.9 |
| WT.02 | Performances PC et Android | En attente d'une mesure sur appareil réel | — |
| WT.03a | Secours : fiabilisation | Clos sur le plan fonctionnel (référence : 90 parties, 31,7 % de morts à terre) | 0.10.1 |
| WT.04a | Carburant | Fait | 0.9 |
| WT.04b | Ravitaillement manuel et autonome | Fait | 0.10.0 |
| WT.04c | Interface logistique | Fait | 0.12.0 |
| WT.05 | Endurance, fatigue, moral, stress, cohésion | Fait | 0.13.0 |
| WT.06 | Commandement : file d'ordres, patrouille, dépose, escouades, formations, panneau de commandement, touches configurables, configurateur de bataille | Fait (voir limites) | 0.14.0 |
| WT.06 | Phase de déploiement : manuel, sandbox, enregistrement | Fait | 0.15.0 |
| WT.06e | Couvert : véhicules et épaves, invalidation, ordres « À couvert » et « Quitter » | En cours (voir audit) | 0.15.0 |
| WT.06e | Ordre « Soutenir une unité » ; météo de neige | Fait | 0.16.0 |
| WT.ENV | Météo (brouillard, pluie, neige, tempête), intensité, nuit, cycle, éclairage nocturne, effets réglables | Fait (voir limites) | 0.17.0 |
| WT.SUPPORT | Soutien entre escouades, derrière un blindé, médical et logistique, reprise de l'ordre, emploi par l'IA | Fait | 0.17.0 |
| WT.COVER | Indicateur de dissimulation, couvert mobile derrière un blindé soutenu | En cours | 0.17.0 |
| WT.ENV | Terrains : été, printemps boueux, désert | Fait | 0.18.0 |
| WT.EVT | Calendrier d'événements : proposition à l'accueil selon la date | Amorcé | 0.18.0 |
| WT.06 | Finalisation : postures, tenir l'abri, abris affichés, secteurs, convois, équipages, groupes au toucher, sélection multiple, export du déploiement | En cours (voir limites) | 0.19.0 |
| WT.EVT | Six missions d'événement jouables | Fait (équilibrage à l'essai humain) | 0.19.0 |
| WT.06.RELIEF | Relief : vue, tir, abri de crête, observation, portée, souffle, pentes, talus, trajets, mini-carte ; deux cartes, option dans toutes les missions | Fait, tir courbe compris | 0.21.1 |
| WT.06.CREW | Sièges d'équipage, pertes, relève, transfert | Fait | 0.20.0 |
| WT.06.COORD | Assaut synchronisé, bonds, retrait coordonné, annulations | Fait | 0.20.0 |
| WT.06.MED | Triage, poste de secours avancé, reprise des ordres | Fait | 0.20.0 |
| WT.06.LOG | Itinéraires selon les menaces, escortes et colonnes de l'IA | Fait (escorte limitée aux unités libres) | 0.20.0 |
| WT.06.UI | Taille des commandes, groupes repliables, état contextuel | Fait | 0.20.0 |
| WT.07.A | IA orientée mission : sept directives, neuf missions sur dix équipées | En cours | 0.20.1 |
| WT.04d | Dépôts avancés constructibles et transferts | Fait (l'IA n'en construit pas) | 0.24.0 |
| WT.10 | Profil militaire local, trois étoiles et médailles par mission | Fait | 0.22.0 |
| WT.11 | Vétérans persistants | Fait | 0.23.0 |
| WT.12 | Points de commandement (monnaie locale, jamais d'argent réel) | Fait (un seul usage : rappel des vétérans) | 0.23.0 |
| WT.13 | Service médical avancé (triage, postes avancés, affectation des sauveteurs) | Fait | 0.24.0 |
| WT.07 | IA tactique | À faire | |
| WT.08 | Campagne persistante | Fait : enchaînement, corps de gradés, réserve (sans carte stratégique) | 0.25.0 |
| WT.14 | Rejouabilité (défi du jour, modificateurs) | Fait (sans classement) | 0.24.0 |
| WT.15 | Replays | À faire (déterminisme à vérifier d'abord) | |
| WT.16 | Éditeur de missions | À faire | |
| WT.09 | Multijoueur hébergé par un joueur (WebRTC à l'étude) | À faire | |
| WT.17 | Communauté (architecture seulement) | À faire | |

## Direction de conception (24 décembre)

WarLike Tactical est exclusivement un RTS militaire : **le joueur commande, les unités exécutent**. Aucun mode FPS ou TPS, aucun contrôle direct d'un soldat, aucune conduite ni pilotage manuel. Le chantier de contrôle direct est annulé.

Références d'inspiration : Defilade, Ukrainian Warfare: Gostomel Heroes, Command & Conquer: Red Alert, Sudden Strike, Company of Heroes. On s'inspire de leurs mécaniques ; aucun asset, carte, interface ni contenu de ces jeux n'est repris. Cadre fictif.

Trois familles de règles, réglables dans « Bataille personnalisée » : guerre classique (base, production, convois), opération tactique (force fixe, ni production ni construction), domination territoriale (points tenus).

### Audit de l'existant face aux piliers (0.14.0)

| Pilier | Déjà dans le jeu | Manque |
|---|---|---|
| Construction et production | QG, production d'unités et d'escouades, ouvrages du génie (sacs de sable, tranchées, tourelles, tente, radar, mines) | Bâtiments de production distincts, arbre de dépendances |
| Économie et infrastructures | Ravitaillement par convois, revenu par point tenu, plafond d'effectifs | Infrastructures à capturer ou à bâtir, plusieurs ressources |
| Logistique | Carburant, munitions, camions, missions, priorités, stock du QG, comptabilité | Dépôts avancés, transferts, lignes de ravitaillement coupables (WT.04d) |
| Commandement | Sélection, groupes, file d'ordres, patrouille, formations, panneau de commandement | Secteurs de tir assignés, postures au choix, journal côté IA |
| Escouades et équipages | Escouades, chef, fusion, division, équipages, abandon et reprise de véhicules | Remplacement d'équipage nominatif, affectation siège par siège |
| Terrain et protections | Couverts orientés, bâtiments occupables, tranchées, blés, gués, fumigènes | Hauteurs, destruction avancée, routes qui accélèrent |
| Capture territoriale | Cinq points, capitulation, domination | Zones et secteurs reliés, ressources par zone |
| Vétérance et carrière | Grades et expérience dans une partie | Persistance entre parties (WT.11), profil (WT.10) |
| Factions | Deux doctrines avec unités interdites | Unités, bonus et bâtiments propres à chacune |
| Campagne persistante | Quatre missions indépendantes | Enchaînement, carte stratégique, effectifs reportés (WT.08) |
| Missions à effectifs limités | Missions 3 et 4, règle « opération tactique » du configurateur | Davantage de missions, éditeur (WT.16) |

Nouveaux lots issus de cette direction, à planifier après WT.10 à WT.12 : WT.18 bâtiments de production et arbre technologique ; WT.19 infrastructures et zones de capture reliées ; WT.20 factions différenciées.

### Audit du couvert face au découpage demandé (0.15.0)

Tout se joue dans le navigateur ; aucun contrôle direct.

| Système | Dans le jeu | Manque |
|---|---|---|
| Protection physique | Tracé du tir à travers obstacles, bâtiments, tranchées, cratères ; caisses de véhicules et épaves (0.15.0) ; fortifications construites prises en compte aussitôt | Relief et dénivelés (la carte est plate), débris comme abris |
| Dissimulation | Blés et fumigènes coupent la vue sans protéger ; météo et nuit réduisent la portée de vue ; indicateur sur la carte et dans le panneau (0.17.0) | Végétation dense |
| Postures | Debout, à plat ventre ; se coucher ne donne aucun couvert, seulement une cible plus petite | Posture accroupie, choix manuel |
| Soutien entre unités | Soutien d'une unité, d'une escouade ou d'un blindé, médical et logistique, emploi par l'IA (0.17.0) | Soutien décidé par l'IA pour ses véhicules |
| Réservation | Un emplacement par soldat, libéré quand il part | Affichage des emplacements libres |
| Comportements | Mise à l'abri autonome sous le feu, changement d'abri quand il disparaît, consigne « Tenir » | Couvert derrière un véhicule en mouvement choisi exprès, réglage fin de l'autonomie |
| Ordres | À couvert, Quitter (reprend l'ordre précédent), Tenir | Maintenir la couverture comme ordre distinct, Soutenir |
| IA | Mêmes règles et mêmes abris que le joueur | Emploi délibéré de l'ordre « À couvert » par l'IA |

### Calendrier d'événements (vision à long terme)

Chaque jeu WarLike aura son calendrier. Seule la colonne Tactical est développée dans ce dépôt ; Rise of Empire et Rapid Rescue sont notés ici pour mémoire.

| Événement | Rise of Empire | Tactical | Rapid Rescue |
|---|---|---|---|
| Noël | Royaume enneigé | Opérations hivernales — **fait** (« Convoi de Noël », neige, tempête) | Sauvetage polaire |
| Nouvel An | Festival royal | Opérations spéciales — **fait** (« Minuit moins une ») | Courses festives |
| Printemps | Festival des récoltes | Opérations sous la pluie — **fait** (« Dégel », terrain boueux) | Rivières et crues |
| Été | Tournoi royal | Campagnes désertiques — **fait** (« Rose des sables ») | Sauvetage tropical |
| Halloween | Royaume maudit | Missions nocturnes — **fait** (« Nuit sans lune ») | Îles mystérieuses |
| Anniversaire WarLike | Récompenses exclusives | Missions commémoratives — **fait** (« Première ligne ») ; **date à fixer** | Défis spéciaux |

À faire pour Tactical : missions propres à chaque événement, médailles d'événement (avec WT.10), défis datés (avec WT.14). Aucun contenu ne doit être perdu pour qui ne joue pas pendant la période.

## Version 0.27.0 — division, bâtiments de production, escouades mixtes

Fait : cinq manières de diviser une escouade ; fiche de véhicule et étiquettes en vue éloignée ; caserne, atelier de véhicules, héliport, piste d'aviation, casemate ; quatre fantassins et cinq escouades ouverts aux deux camps ; dix-huit modèles nouveaux.
0.27.1 : l'IA bâtit sa base (10 casernes pour 24 camps observés) ; sacs distincts pour les quatre fantassins ; coûts corrigés après 600 duels mesurés.
Reste : rendre la construction de l'IA plus régulière ; essais sur appareils physiques.

## Points ouverts

- **Aucune plateforme n'est certifiée.** Les essais tactiles sont émulés ; Firefox, Edge, Chrome Android et Samsung Internet n'ont pas été essayés.
- **Mortalité à terre : 31,7 %** sur 90 parties. La cible de 25 % reste un objectif d'amélioration, à reprendre avec WT.13, sans réduire les dégâts.
- **Équilibrage des missions** : mission 1 inchangée en attendant des essais humains. Mission 3, essai d'une garnison qui tient ses positions (30 graines, IA dans le camp du joueur) : 26 victoires sur 30 contre 25 sans, durée médiane 291 s contre 298 s. Pas de différence : le comportement actuel est conservé, l'essai reste disponible (`G.expGarrison`).
- **WT.ENV, ce qui n'est pas fait** : la pluie et la neige ne changent pas l'adhérence des véhicules ni la précision des tirs ; pas de vent ; l'éclairage nocturne est un habillage (la portée de vue de nuit est la même près ou loin d'un halo) ; le réglage « effets réduits » est manuel.
- **WT.COVER, ce qui reste** : posture accroupie, relief, affichage des emplacements libres, ordre « Maintenir la couverture » distinct de « Tenir ».
- **Après la 0.21.3, ce qui reste** : l'aérodrome avantage le sud-ouest (six parties sur dix entre IA), propriété de la carte, signalée dans le configurateur, à rééquilibrer seulement si on veut en faire une carte d'escarmouche ; « Rose des sables » perdue 6 fois sur 6 par l'IA, à juger à l'essai humain ; essais humains des missions ; essais sur appareils.
- **WT.06 après la 0.19.0 (relevé d'origine, traité en 0.20.0 sauf mention ci-dessus)** : relief ; affectation des passagers siège par siège ; remplacement d'un équipage blessé sans abandon du véhicule ; convois logistiques planifiés par l'IA ; synchronisation de l'arrivée de plusieurs groupes ; interface qui se recompose selon la résolution au-delà des trois gabarits actuels.
- **WT.06, ancien relevé (0.14.0)** : rotation de la caméra (le rendu en vue de dessus fixe ne s'y prête pas), secteurs de surveillance assignés par le joueur, choix manuel de la posture, remplacement d'équipage nominatif, groupes de commandement numérotés au toucher (ils existent au clavier, Ctrl+chiffre).
- **Configurateur** : deux cartes seulement ; les drones ne sont pas proposés (ils dépendent d'un opérateur) ; 150 unités au plus par armée.
- **Dépôts** : le QG est le seul dépôt. Les dépôts avancés et les transferts entre dépôts sont le lot WT.04d.

## Certification de chaque version

Quatre modes (Observer compris), quatre missions, sauvegardes et migrations, simulation mesurée à part du rendu, images par seconde et mémoire, commandes tactiles, portrait et paysage, navigateurs compatibles, résultats émulés distingués des résultats sur matériel. README, ROADMAP et tests mis à jour.
