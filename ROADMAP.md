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
| WT.05 | Endurance, fatigue et moral | Suivant | 0.13.0 |
| WT.06 | Contrôle direct (soldat, véhicules ; tactile, clavier-souris, manette) | À faire | |
| WT.10 | Profil militaire local, trois étoiles et médailles par mission | À faire | |
| WT.11 | Vétérans persistants | À faire | |
| WT.12 | Points de commandement (monnaie locale, jamais d'argent réel) | À faire | |
| WT.13 | Service médical avancé (triage, postes avancés, affectation des sauveteurs) | À faire | |
| WT.07 | IA tactique | À faire | |
| WT.08 | Campagne persistante | Amorcé : quatre missions (0.11.0) | |
| WT.14 | Rejouabilité (défi du jour, modificateurs) | À faire | |
| WT.15 | Replays | À faire (déterminisme à vérifier d'abord) | |
| WT.16 | Éditeur de missions | À faire | |
| WT.09 | Multijoueur hébergé par un joueur (WebRTC à l'étude) | À faire | |
| WT.17 | Communauté (architecture seulement) | À faire | |

## Points ouverts

- **Aucune plateforme n'est certifiée.** Les essais tactiles sont émulés ; Firefox, Edge, Chrome Android et Samsung Internet n'ont pas été essayés.
- **Mortalité à terre : 31,7 %** sur 90 parties. La cible de 25 % reste un objectif d'amélioration, à reprendre avec WT.13, sans réduire les dégâts.
- **Équilibrage des missions**, sondé en laissant l'IA jouer le camp du joueur sur six graines : mission 1 gagnée 2 fois sur 6, mission 3 gagnée 6 fois sur 6. Aucune n'a été jouée à la main. Rien n'a été réglé pour viser un taux de victoire.
- La partie Observer ne se termine pas toujours dans les quinze minutes du script d'essai.

## Certification de chaque version

Quatre modes (Observer compris), quatre missions, sauvegardes et migrations, simulation mesurée à part du rendu, images par seconde et mémoire, commandes tactiles, portrait et paysage, navigateurs compatibles, résultats émulés distingués des résultats sur matériel. README, ROADMAP et tests mis à jour.
