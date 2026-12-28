# SaveVault Universal · de 0.1 à 1.0

Les versions 0.1 et 0.2 sont disponibles. Les autres étapes sont des objectifs proposés, sans date de sortie annoncée.

## 0.1 · Éditeur local

- Bibliothèque locale, catalogue de 708 entrées, recherche, favoris et jaquettes.
- Sélection des parties, filtres pour les copies de secours et les réglages, onglets et copies numérotées.
- Édition par champs, fiches et mode avancé, comparaison, restauration, archives et mises à jour signées.
- Extension du décodage aux sections DAT1 reconnues, à Godot GCPF avec JSON et aux codes web hexadécimaux ou URL.

## 0.2 · Progression et vérification

- 817 entrées, dont 109 nouvelles. Écrans Astroneer et Dead Cells, lecture des variables Northlight de Control.
- Éditeur expérimental de Spider-Man Remastered avec niveau, expérience, points et piles d’inventaire à identifier.
- Suivi des réécritures et des résultats de chargement déclarés sur le PC, par version et plateforme.
- Vérification en mémoire de 12 fichiers Remastered. Les essais dans les trois jeux Spider-Man restent ouverts, sans confirmation en jeu à ce jour.

## 0.2.3 · Moteur et installations Windows

- Universal 0.9.17, 1 659 entrées, recherche indexée, détection des dossiers Documents publics et mise à jour des jaquettes Steam.
- Ouverture locale avec mot de passe connu ou identifiant de jeu, vérification des copies avant écriture et lecture des codes JSON imbriqués.
- Installeur Windows EXE avec choix du français ou de l’anglais, paquet MSI et portable x64.

## 0.2.5.2 · Comparaison de sauvegardes

- Compteurs décimaux nommés, différences isolées et reconnaissance des dossiers Ubisoft Connect référencés.
- Éditeurs de palette PS1 et de fond PS2. Sur les onze entrées précédentes, neuf restent en Hex. Les deux écrans de cartes mémoire ne décodent pas les statistiques propres aux jeux.
- Suite prévue · confronter les candidats à des parties avant et après un achat ou une progression, vérifier le rechargement et documenter les variantes avant de proposer des noms fixes.

## 0.2.5.1 · Catalogue Universal 1.0.2

- 117 entrées supplémentaires, pour un total de 1 776. Le filtre Nouveautés compare les titres à la 0.2.5.
- Vérification sur un profil Battlefield Bad Company 2 synthétique et contrôle de la cohérence des catalogues français et anglais.
- [Liste des ajouts et fichiers pris en charge](docs/COMPARAISON.md).

## 0.3 · Formats de moteurs en cours

Première étape livrée en 0.2.1. Le lecteur Godot 4 couvre des tableaux et dictionnaires simples. Le moteur reconnaît le JSON préfixé par sa longueur et certaines propriétés numériques Unreal. Les tests de Ren’Py couvrent les protocoles 2 et 5. Les entrées Hex restantes bénéficient de la lecture et de la saisie numériques par position. Les schémas propres aux jeux restent à établir.

Les 33 indicateurs de progression de Spider-Man sont expérimentaux. Prochaine vérification sur des paires avant et après l’achat d’une seule compétence ou d’un seul type de jeton. L’association par quantité ou variation exige une correspondance unique et une confirmation.

- Étudier les variantes binaires Godot, les formats personnalisés Unity et les structures imbriquées Unreal.
- Conserver les données inconnues et refuser les valeurs hors limites.
- Critère de sortie proposé — couvrir chaque nouveau lecteur avec des exemples valides, tronqués et modifiés.

## 0.4 · Édition guidée intégrée à la version 0.2.2

- Les écrans dédiés restent prioritaires. Les autres documents structurés disposent de groupes suggérés par nom de champ pour la progression, les compétences, l’inventaire, les statistiques et les monnaies.
- Les limites disponibles sont affichées dans la revue des changements et les valeurs hors plage bloquent la confirmation.
- Les formats binaires sans champs identifiés conservent le lecteur numérique. La correspondance avec les valeurs du jeu reste à tester titre par titre.

## 0.5 · Bibliothèque hors ligne intégrée à la version 0.2.2

- Les images téléchargées sont conservées dans IndexedDB. Un identifiant Steam personnalisé peut être attribué ou réinitialisé dans le catalogue.
- Paramètres permet d’exporter les options d’affichage, la langue, le thème, les favoris du catalogue et les identifiants Steam. Les fichiers locaux, les chemins et les clés API sont exclus.
- Vérification sur huit jaquettes après rechargement sans accès réseau.

## 0.6 · Profils binaires en cours depuis la 0.2.4

- Disponible dans la 0.2.4 — [13 profils](docs/PROFILES.md), comparaison de valeurs entre deux copies, propriétés Remnant 2 simples et inspection des cartes mémoire PlayStation.
- Disponible dans la 0.2.5 — pièces et personnages LEGO Harry Potter, duplication des emplacements Ōkami, propriétés booléennes Remnant 2 et repères personnels avec contrôle des octets voisins.
- Avant de déclarer un champ vérifié, réunir des paires avant/après de la même version du jeu, vérifier sa position, ses bornes et le chargement de la copie en jeu. Garder les profils expérimentaux séparés des écrans dédiés.
- Prochaines étapes — tables imbriquées de Remnant 2, compteurs internes d’Ōkami HD et validation des profils restants sur plusieurs versions.

## 1.0 · Version stable

- Valider les migrations depuis 0.1, la reprise après interruption et les mises à jour signées sur Windows.
- Critère de sortie proposé — réaliser une mise à niveau sur une installation vierge et restaurer une sauvegarde créée en 0.1.
