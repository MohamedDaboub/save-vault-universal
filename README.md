# SaveVault Universal 0.2

Éditeur de sauvegardes pour Windows, avec une interface en français et anglais adaptée de Save Vault et le moteur Rust d’Universal Save Editor.

[Télécharger la version Windows x64](https://github.com/MohamedDaboub/save-vault-universal/releases/latest) · [Feuille de route](ROADMAP.md)

## Version officielle 0.2 · build 0.2.5.2

Détection de compteurs explicites, comparaison de copies et éditeurs d’icônes PS1 et PS2. Consultez les [formats et limites](docs/PROFILES.md).

- [Détection automatique et profils](docs/PROFILES.md) · LEGO Harry Potter Collection sur Steam détecte les pièces et les briques dorées. Les années 5 à 7 proposent 223 personnages. Remnant 2 présente les valeurs numériques et booléennes reconnues. Ōkami HD permet de dupliquer un des 30 emplacements dans un nouveau fichier.
- Pour les fichiers binaires sans schéma, confirmez une position dans **Mode avancé → Profils de jeu** et mémorisez-la sur ce PC. L’application relit la valeur si la taille et les octets voisins correspondent. Vérifiez le résultat sur une copie.

- **Windows x64** · choisissez l’installeur EXE en français ou anglais, le paquet MSI pour Windows Installer, ou le portable sans installation. Utilisez un seul type d’installation. La mise à jour intégrée cible l’installeur EXE. Pour une installation gérée par MSI, désactivez la vérification au démarrage et mettez à jour avec le MSI.
- [117 nouvelles entrées](docs/COMPARAISON.md) dans Universal Save Editor 1.0.2, dont les séries Battlefield et Call of Duty. Tous les titres de la 0.2.5 sont conservés.
- **Mode avancé → Déchiffrer** utilise le mot de passe connu du fichier ou l’identifiant Steam requis par le format. N’indiquez jamais un mot de passe de compte. La valeur reste en mémoire pour l’onglet et les copies ouvertes. Elle est absente des préférences et de l’historique. Une tentative refusée laisse le fichier et la vue intacts. L’export du décodage peut contenir des données en clair.
- Prise en charge supplémentaire des codes JSON imbriqués Base64 URL et UTF-16 avec marque d’ordre des octets. Vérification du décodage sous le nom de destination avant la création d’une copie.

- **Changer de jeu** liste les dossiers de la bibliothèque. Choisissez ensuite la sauvegarde. Les modifications restent dans leurs onglets. La flèche de retour, le bouton latéral de la souris et Alt + ← reviennent à la liste précédente.
- **Mode avancé → Vue du jeu** conserve les écrans spécialisés. Pour les fichiers structurés, la vue guidée suggère des groupes d’après les noms des champs. Vérifiez le chemin de chaque valeur et les limites disponibles avant de confirmer.
- Le cache local conserve les jaquettes consultées. Si une image ne correspond pas au titre, saisissez son Steam App ID sur la fiche du catalogue. Le bouton **Automatique** retire cette correction.
- **Paramètres** permet de vider le cache et de transférer les préférences entre PC au format JSON. Les chemins, les parties, les images locales et les clés API restent sur le PC d’origine.

![Catalogue Universal](docs/bibliotheque.png)

## Ouvrir une partie

1. Lancez **SaveVault-Universal-0.2.5.2.exe** à la racine. Le bouton **Essayer un exemple** ouvre un fichier JSON indépendant de vos jeux.
2. Fermez le jeu avant toute modification. Gardez une copie externe pour les parties importantes. Réservez les modifications aux parties hors ligne.
3. Dans **Bibliothèque**, choisissez une sauvegarde locale ou une installation Steam ou Epic. Dans **Jeux compatibles**, recherchez les entrées Universal avec Ctrl + K. Vous pouvez aussi choisir directement **Ouvrir un fichier** avec Ctrl + O.
4. Filtrez les champs ou choisissez une section. Le cadenas signale les valeurs en lecture seule. La flèche à droite annule un changement.
5. Avec **Ctrl + S**, vérifiez les anciennes et nouvelles valeurs, puis confirmez. Pour revenir en arrière, ouvrez le même fichier puis **Copies de sécurité**.

![Édition d’une sauvegarde Palworld de test](docs/palworld.png)

## Nouveautés

[Comparaison des fonctionnalités et ajouts Universal](docs/COMPARAISON.md)

Ouvrez plusieurs fichiers avec Ctrl + O et passez d’un onglet à l’autre. Jusqu’à six parties restent ouvertes avec leurs brouillons. Fermez les onglets inactifs avec la croix. Ctrl + F sélectionne la recherche de champs. Ctrl + Maj + P ouvre les commandes. Dans l’éditeur, le dossier sélectionne la sauvegarde dans l’Explorateur Windows.

La vue Fiches regroupe les champs de chaque entrée de la page actuelle et affiche la progression quand les deux compteurs sont présents. Les commandes de copie et de collage transfèrent les valeurs de même type entre fichiers. Comparer permet d’appliquer des valeurs modifiables du fichier comparé.

![Mode Fiches sur des données de démonstration](docs/fiches.png)

## Utilisation

Le **Guide d’utilisation** et la **Feuille de route** sont accessibles depuis le menu latéral, qui peut se réduire aux icônes. Les évolutions prévues figurent aussi dans [ROADMAP.md](ROADMAP.md).

- **Bibliothèque** distingue les sauvegardes présentes des installations Steam et Epic dont les dossiers existent. Un dossier de partie peut subsister après désinstallation. Les jeux installés par d’autres moyens sont repérés par leurs sauvegardes ou par ajout manuel. La détection utilise des heuristiques. Vérifiez le dossier avant une suppression, un import ou une restauration.
- **Chemins** interroge les 49 640 fiches livrées dans [known_games.json](src-tauri/known_games.json). Les chemins personnels restent dans les préférences locales. Ces fiches d’emplacements ne mesurent pas la compatibilité des éditeurs.
- **Archives ZIP** gère les copies des dossiers de jeux, les épingles et les restaurations. La bibliothèque propose l’import intelligent et les packs globaux. Les archives sont placées dans le dossier de données de l’application ou sous `SaveVaultData/backups` si le dossier `SaveVaultData` existe près de l’exécutable. Les copies automatiques de l’éditeur restent séparées.
- **Galerie** indexe les captures et clips disponibles. Les paramètres permettent de choisir les répertoires, la portée de l’indexation et un dossier de jaquettes. Nommez les images d’après le jeu ou son identifiant Steam et laissez-les à leur emplacement. Le choix individuel est également disponible dans les fiches.
- **Mode avancé** conserve la fenêtre de SaveVault. Le moteur dessine ses interfaces spécialisées via un canevas WebGL 2. Les modifications scalaires utilisent le même récapitulatif que les champs. L’ajout et le retrait d’éléments structurés par les écrans spécialisés ne sont pas pris en charge.
- **Décodage** accepte les fichiers reconnus et les codes collés. Ces derniers sont conservés dans le dossier de données `Codes` sur PC. Les données structurées sont exportées en JSON pour inspection. Utilisez **Enregistrer une copie** pour réencoder un fichier de jeu. L’aperçu de texte est limité à 8 Mio. Hex montre les octets décodés et autorise les modifications binaires. Comparer utilise le fichier enregistré et renvoie jusqu’à 500 différences.
- La version 0.2 ne reprend pas l’installateur de mises à jour du dépôt Save Vault, la recherche de clés ni les outils de contournement du chiffrement. Les outils de format suivent le moteur Universal.

![Vue spécialisée intégrée](docs/avance.png)

## Couverture et limites

- Le catalogue versionné contient 1 776 entrées. SaveVault en classe 1734 avec écran dédié, 33 avec valeurs nommées et 9 en hexadécimal. Certaines entrées correspondent à des variantes ou types de fichiers d’un même titre. La compatibilité dépend du fichier et de la version du jeu.
- L’éditeur principal ouvre un fichier ordinaire de 512 Mio maximum. Il indexe jusqu’à 250 000 valeurs sur 128 niveaux et affiche 60 lignes par page. Les textes de plus de 64 Kio sont abrégés et verrouillés. Un fichier sans valeurs nommées peut être consulté en mode avancé.
- Les sections sont déduites des groupes de premier niveau du fichier. Les noms et certaines descriptions viennent du jeu ou du moteur et peuvent conserver leur langue d’origine. Certaines erreurs du moteur restent en français.
- Les fichiers de jeu restent sur l’appareil. Les jaquettes locales sont prioritaires. Sur Windows, les titres du catalogue et les jeux reconnus peuvent être recherchés par titre sur Steam, GOG et Epic via EGData. Le titre envoyé ne contient pas le chemin de sauvegarde. Les résultats sont mis en cache et la recherche en ligne peut être désactivée. Les dossiers personnalisés sans identifiant nécessitent une recherche manuelle. Les fichiers récents sont limités à six pour la session. Le thème, les favoris et la vue sont conservés localement.
- La version navigateur fournit le catalogue, l’édition JSON jusqu’à 16 Mio et l’export sous un nouveau nom. Ses copies sont temporaires. La détection et le moteur Rust nécessitent la version de bureau.

## Protection des parties

L’interface n’envoie que des chemins issus des résultats de recherche ou de la session en cours. Le sélecteur manuel est géré par Rust. Pour une édition, le moteur valide les champs, réencode et relit le résultat en mémoire. Le programme contrôle le contenu sur disque et refuse de remplacer un fichier modifié depuis l’ouverture. Il utilise les copies et l’écriture vérifiée d’Universal, y compris pour les fichiers compagnons reconnus.

Le moteur conserve normalement les copies dans `Save Editor Backups` à côté du fichier, avec un dossier de repli selon l’emplacement. Il réutilise la dernière copie si son contenu est identique. Les copies nommées sont conservées séparément des copies automatiques. Une relecture réussie ne garantit pas que le jeu acceptera toute combinaison de valeurs.

## Développement

Prérequis de la compilation Windows utilisée ici : Git, Node.js 24 avec npm, Rust stable MSVC, outils C++ de Visual Studio, WebView2.

```powershell
npm ci
npm run tauri dev
```

La première installation télécharge la révision épinglée du moteur dans `engine/` via `scripts/engine.mjs`. Le script rend publics les modules Rust utilisés par le pont Tauri. La logique de lecture et d’écriture du moteur est conservée. Le dossier `.sources/` utilisé lors de l’intégration ne participe pas à la compilation.

| Commande | Fonction |
| --- | --- |
| `npm run desktop` | Compiler l’application Windows et copier l’exécutable à la racine |
| `npm run dev` | Lancer uniquement la version navigateur sur le port 1420 |
| `npm run build` | Vérifier les types et compiler l’interface |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Tester l’édition, les copies, les conflits, la pagination, les fichiers de jeu et le catalogue |
| `npm run test:desktop` | Après compilation Windows, tester une copie temporaire de la fixture Palworld dans WebView2, avec le mode avancé et la restauration |
| `npm test` | Tester le parcours web avec Chrome installé. Utiliser `$env:BROWSER_CHANNEL="msedge"` pour Edge |

Pour régénérer le catalogue navigateur après une mise à jour du moteur, utilisez `$env:EXPORT_CATALOG="1"`, lancez le test Rust `catalog_matches_browser` puis retirez la variable. Les anciens indices de favoris sont migrés grâce à la liste de titres de la version initiale.

## Nouveautés de la 0.2

Le filtre **Nouveautés** regroupe les 117 entrées ajoutées depuis la 0.2.5. Astroneer et Dead Cells bénéficient des écrans du moteur Universal mis à jour. Pour Control, SaveVault reconnaît les tables triées de variables de certains fichiers persistent.chunk et laisse Universal vérifier puis recalculer le CRC. Une partie des entrées en vue hexadécimale bénéficie maintenant d’une décompression avant la recherche de valeurs.

### Correctif 0.2.1 et chantier 0.3

Après compilation du portable Windows, `node tests/binary.mjs` vérifie la saisie numérique sur un fichier synthétique isolé.

L’anglais est la langue initiale. Un choix de langue déjà enregistré reste prioritaire. Après configuration du dépôt de mises à jour, la recherche au démarrage est désactivable. L’installation demande toujours une intervention.

- Le module d’édition binaire interprète les valeurs à la position sélectionnée en petit-boutiste. Sélectionnez le format, saisissez la valeur et cliquez sur **Appliquer**. Les modifications restent en attente jusqu’à validation. Les 9 entrées Hex ne disposent pas encore d’un schéma complet.
- Godot 4 accepte des dictionnaires et tableaux simples de `store_var`. Les nombres et booléens sont modifiables. Les chaînes sont conservées. Les objets et conteneurs typés restent exclus.
- Le JSON précédé de sa taille sur quatre octets est pris en charge, notamment pour des formats personnalisés de type Unity. Le lecteur de secours Unreal recherche les propriétés numériques balisées quand le fichier reste binaire. Les tests de Ren’Py couvrent les protocoles 2 et 5.
- Le catalogue embarque 81 associations Steam supplémentaires. Les images nécessitent une connexion ou une jaquette locale.

### Spider-Man Remastered

1. Fermez le jeu et créez une copie de secours du dossier complet. Choisissez un fichier de partie DAT1 dans l’éditeur.
2. Sur les variantes reconnues, l’onglet Spider-Man présente le niveau, l’expérience et les points de compétence. Le niveau et l’expérience sont indépendants. Les points se dépensent dans l’arbre du jeu. Le panneau expérimental expose 33 indicateurs présumés de compétences. Leur rôle exact, leurs noms et les prérequis restent à valider en jeu. Modifier un indicateur ne change pas les points.
3. Les piles de l’inventaire contiennent des identifiants, sans nom de jeton. Ouvrez deux parties prises avant et après avoir gagné ou dépensé un jeton. Dans la plus récente, sélectionnez l’ancienne comme référence et cochez **Piles différentes** pour voir les écarts. Choisissez le type de jeton, puis indiquez la quantité en jeu ou cochez **Par variation** et saisissez le changement signé. Confirmez la pile proposée uniquement si elle correspond à votre action. Plusieurs correspondances bloquent l’association. Ces libellés sont locaux et ne modifient pas le fichier.
4. Utilisez **Enregistrer sous** pour travailler sur une copie. Les compteurs sont expérimentaux. La relecture de 12 fichiers de Remastered a été testée en mémoire, sans lancement du jeu. Miles Morales et Spider-Man 2 conservent la vue générique DAT1 quand leur structure est reconnue.
5. Le bouton **Résultat en jeu** permet de noter le succès ou l’échec du chargement, par plateforme et version. L’historique local associe le résultat à une empreinte du contenu exact du fichier et conserve 200 entrées au maximum. Le catalogue distingue les résultats déclarés par l’utilisateur des vérifications techniques.

Pour tester le parcours Windows après compilation, définissez la variable d’environnement `SPIDER_SAMPLE` sur une partie Remastered compatible, puis exécutez `node tests/spider.mjs`. Le test utilise un exemplaire isolé sous `.tools/`.

## Formats complémentaires sous Windows

| Format | Lecture et écriture | Limite de validation |
| --- | --- | --- |
| Insomniac DAT1, signature `1TAD` | Champs entiers, booléens et flottants des nœuds de configuration reconnus. Les chaînes et les zones inconnues restent intactes. | Lecture et modification en mémoire vérifiées sur des fichiers de Spider-Man Remastered. Miles Morales et Spider-Man 2 sont des compatibilités de format à confirmer en jeu. |
| Godot GCPF | JSON en blocs Deflate, Zstandard ou gzip, avec conservation du mode et de la taille des blocs. | Tests synthétiques. Les données Variant, FastLZ et les variantes chiffrées ne sont pas couvertes par ce lecteur. |
| Codes web | JSON sous forme de texte hexadécimal ou encodé en pourcentage, éventuellement combiné avec gzip ou zlib. | Objets et tableaux JSON, jusqu’à 16 Mio par étape. |

Le jeu peut conserver un index, un fichier compagnon ou des contrôles propres à sa version. Utilisez **Enregistrer sous…** et testez la copie avant de remplacer une partie. La vue avancée permet d’inspecter les champs reconnus sans transmettre de fichier à un site externe.

Pour vérifier localement les fichiers DAT1, définissez `DAT1_SAMPLES` sur un dossier contenant vos parties puis lancez `cargo test --manifest-path src-tauri/Cargo.toml local_dat1 -- --ignored --nocapture`. Le test ouvre les fichiers en lecture seule et modifie uniquement des tampons en mémoire.

## Choisir une partie

- Le menu **Éditeur** ouvre le sélecteur. Les brouillons restent dans leurs onglets. Recherchez un jeu, un chemin ou un fichier parmi les dossiers détectés. **Changer de fichier** se limite au dossier de la partie ouverte.
- **Ajouter une sauvegarde** examine le fichier, le dossier ou le ZIP. Pour un fichier individuel jusqu’à 32 Mio, Universal analyse aussi le contenu. Vérifiez la proposition ou choisissez le jeu et le dossier manuellement. Un fichier remplace son homonyme. Un ZIP ou un dossier remplace le contenu du dossier cible après sauvegarde. Fermez le jeu avant l’import.
- **Enregistrer sous…** crée une copie des modifications dans le même dossier. Le nom proposé garde la largeur du compteur final et saute les numéros pris. Un nom personnalisé doit garder l’extension. Les conteneurs WGS et les copies qui nécessitent une réécriture de fichiers compagnons sont refusés. Certains jeux maintiennent un index séparé et peuvent ignorer un nouveau fichier. La version web télécharge le JSON et ne peut pas inspecter les fichiers présents sur disque.
- **Jeux compatibles** mémorise le choix de 20, 40 ou tous les jeux. Les paramètres masquent séparément les chemins et les fichiers récents du menu. Les onglets de travail restent accessibles.
- Pour les jaquettes Epic, obtenez une clé avec le droit `search:read` sur [EGData](https://devs.egdata.app/docs/searchOffers). Saisissez-la dans Paramètres pour la session ou définissez la variable d’environnement `EGDATA_API_KEY` avant le lancement. Pour un jeu Epic, la recherche privilégie EGData. Sans clé, les autres sources et les images personnalisées restent disponibles.

## Versions Windows et mises à jour

La version publique 0.2.5.2 correspond à la version technique 0.2.7. Windows et la vérification des mises à jour utilisent ce numéro à trois composantes. Le dépôt de mises à jour officiel est `MohamedDaboub/save-vault-universal`. Le [module de mise à jour Tauri](https://v2.tauri.app/plugin/updater/) vérifie la signature de l’installeur NSIS Windows x64. Cette signature est distincte de la signature Windows Authenticode. L’installation depuis la version portable lance aussi l’installeur et laisse le fichier portable à son emplacement.

1. Conservez une copie sécurisée hors du dépôt de `%USERPROFILE%\.tauri\savevault-universal.key` et du fichier public associé. La clé publique est intégrée dans `src-tauri/tauri.conf.json`. Gardez la même paire pour toute la série. La compilation accepte aussi `TAURI_SIGNING_PRIVATE_KEY` et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Ne publiez jamais la clé privée.
2. Pour un essai sans dépôt, `npm run release` produit un installeur et son fichier .sig dans `release/local-0.2.5.2/`. Renseignez ensuite le dépôt public dans Paramètres pour contrôler les mises à jour.
3. Pour une distribution, lancez `npm run release -- propriétaire/dépôt` avec le vrai nom GitHub. Le programme mémorise ce dépôt par défaut. La commande prépare les fichiers localement, sans envoi.
4. Créez une release GitHub publique stable, avec le tag exact `v0.2.5.2`. Joignez les fichiers de `release/v0.2.5.2/` sans les renommer, y compris `latest.json`. Fournissez également les sources et mentions requises par les licences.
5. Pour la suite, mettez à jour releaseVersion dans package.json et choisissez une version technique supérieure à 0.2.7. Augmentez la version dans package.json, package-lock.json, src-tauri/Cargo.toml et src-tauri/tauri.conf.json. Actualisez le titre et les libellés de version, puis répétez la génération et la publication avec le nouveau tag. Vérifiez depuis Paramètres sur la version précédente. L’utilisateur choisit quand installer après avoir enregistré ses brouillons.

## Provenance

- [Save Vault · MohamedDaboub](https://github.com/MohamedDaboub/save-vault/tree/028f09200145b9506c414cdc5c73d7966f444a01). Base React, composants d’interface, thèmes, barre latérale, cartes, traductions, gestion des archives et des médias, détection et base de chemins. Le dépôt consulté ne contient pas de fichier de licence explicite. Clarifier les droits sur ces éléments avant toute redistribution.
- [Universal Save Editor · Lucasifium](https://github.com/Lucasifium/universal-save-editor/tree/e66d753f440cca5cd96a0c1526f7b0375c89c825). Moteur, catalogue, écrans avancés et fixture Ren’Py. Copyright 2026 Lucasifium, GPL-3.0-or-later. Voir [LICENSE](LICENSE) et [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- [gvas · localcc](https://github.com/localcc/gvas). Fichier de test Palworld repris de Save Vault, sous [licence MIT](src-tauri/fixtures/LICENSE-gvas).
- [Illustration originale de la bannière](public/vallee.png) créée avec imagegen. [Consigne de génération](PROMPT.md).
