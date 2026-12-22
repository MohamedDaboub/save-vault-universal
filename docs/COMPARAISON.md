# SaveVault Universal 0.2 · comparaison

Les références sont [Save Vault](https://github.com/MohamedDaboub/save-vault/tree/028f09200145b9506c414cdc5c73d7966f444a01) et [Universal Save Editor](https://github.com/Lucasifium/universal-save-editor/tree/fecec222b7690328c601add32d7f90f4d5390681). La comparaison porte sur les écrans, les commandes et les catalogues des révisions indiquées.

| Fonction | Origine | Dans SaveVault Universal |
| --- | --- | --- |
| Détection et dossiers personnalisés | Save Vault et Universal | Bibliothèque, onglets Sauvegardes et Installations, page Chemins |
| Jaquettes et galerie | Save Vault | Images locales, import par dossier, jaquettes Steam et GOG, captures et albums |
| Copies de dossiers | Save Vault | Archives ZIP, épinglage, restauration, import intelligent, transfert global |
| Édition par format et par jeu | Universal | Mode avancé intégré, décodage, hexadécimal et vérification au réencodage |
| Filtres rapides et opérations groupées | Save Vault | Filtres par type ou nom et remplacement de plusieurs nombres |
| Ouverture de plusieurs parties | Universal | Six fichiers, brouillons indépendants et transfert de valeurs compatibles |
| Affichage des changements | Les deux | Récapitulatif, retrait individuel, comparaison des versions et reprise de valeurs compatibles |
| Commandes de navigation | Save Vault | Ctrl + Maj + P ouvre les commandes et Ctrl + K le catalogue |
| Édition par entrée | Nouvelle vue | Fiches, compteurs, progression et boutons de réglage |
| Ligne de commande | Universal | info, list, get, set, decode, encode, games, backup, backups, restore, presets |

## Vérifier une partie

Fermez le jeu. Pour obtenir des informations sans modifier le fichier depuis PowerShell, utilisez par exemple la commande suivante.

```powershell
& .\SaveVault-Universal-0.2.2.exe info .\public\exemple.json --json
```

Le mode avancé reste dans la fenêtre principale. Les changements proposés depuis Comparer sont ajoutés au brouillon et nécessitent une confirmation. La comparaison porte sur les versions enregistrées et affiche les 500 premières différences.

## Limites de la reprise

Les interfaces spécialisées utilisent les changements de valeurs simples. Les opérations structurelles de certains inventaires, la totalité des inspecteurs propres à Save Vault, notamment SQLite, les préréglages graphiques et certains outils de scripts d’Universal ne sont pas repris à l’identique. L’interface principale est disponible en français et anglais. Les autres langues des deux projets, les mises à jour automatiques, la recherche de clés et le contournement du chiffrement sont exclus de cette version.

La détection n’est pas infaillible. Les scènes 3ds Max et dossiers de travail courants sont écartés. Un véritable jeu sans sauvegarde reconnaissable peut être ajouté manuellement. Les jaquettes distantes dépendent de la présence du jeu dans les boutiques et de la correspondance du titre. Le réglage des jaquettes en ligne permet de les désactiver.

## Jeux ajoutés en 0.2

Le filtre **Nouveautés** compare les noms au catalogue de la version 0.1. Les 817 entrées incluent 109 nouveautés.

- A Hat in Time (écran dédié)
- American Fugitive (écran dédié)
- Animal Crossing: New Horizons (Switch) (écran dédié)
- Aragami 2 (écran dédié)
- Battle Princess Madelyn (écran dédié)
- Blue Fire (écran dédié)
- Booster Pack Heroes (écran dédié)
- Bus Simulator 18 (écran dédié)
- Car Mechanic Simulator 2015 (écran dédié)
- Castle on the Coast (écran dédié)
- Cat Quest II (écran dédié)
- Coffin Dodgers (écran dédié)
- DC League of Super-Pets: The Adventures of Krypto and Ace (écran dédié)
- Dead Age 2 (écran dédié)
- Death's Door (écran dédié)
- Devil's Hunt (écran dédié)
- Dragon Age: Inquisition (écran dédié)
- DYSMANTLE (écran dédié)
- Dyson Sphere Program (écran dédié)
- Enshrouded (écran dédié)
- Evil West (écran dédié)
- Expeditions: A MudRunner Game (écran dédié)
- Farm Together (écran dédié)
- Fast & Furious Spy Racers: Rise of SH1FT3R (écran dédié)
- Fire Emblem Engage (Switch) (écran dédié)
- Fishing Sim World (écran dédié)
- FNaF World (écran dédié)
- Foreclosed (écran dédié)
- Freeman: Guerrilla Warfare (écran dédié)
- Fury Unleashed (écran dédié)
- Gas Guzzlers Extreme (écran dédié)
- Grain Rot (écran dédié)
- Hellpoint (écran dédié)
- Hellsplit: Arena (écran dédié)
- Home Behind 2 (écran dédié)
- Horizon Chase 2 (écran dédié)
- Hot Wheels Unleashed (écran dédié)
- Infernax (écran dédié)
- Jet Kave Adventure (écran dédié)
- Kingdom Hearts Birth by Sleep Final Mix (1.5+2.5 ReMIX, PC) (écran dédié)
- Knights of Braveland (écran dédié)
- Lucky Tower Ultimate (écran dédié)
- Madballs in Babo: Invasion (écran dédié)
- Mail Mole (écran dédié)
- Miasma Chronicles (écran dédié)
- Minoria (écran dédié)
- Mist Survival (écran dédié)
- Momodora: Reverie Under the Moonlight (écran dédié)
- Monster Energy Supercross - The Official Videogame 2 (écran dédié)
- Monster Outbreak (écran dédié)
- Monster Sanctuary (écran dédié)
- Morbid: The Seven Acolytes (écran dédié)
- MOTHERGUNSHIP (écran dédié)
- Moto Racer 4 (écran dédié)
- MotoGP 20 (écran dédié)
- Mr. Prepper (écran dédié)
- Naninovel games (écran dédié)
- Neighbours back From Hell (écran dédié)
- No Straight Roads (écran dédié)
- Overcooked (écran dédié)
- Party Hard (écran dédié)
- PIGFACE (écran dédié)
- Police Force 2 (écran dédié)
- POSTAL Redux (écran dédié)
- Project Wingman (écran dédié)
- Punch Club 2: Fast Forward (écran dédié)
- Rad Rodgers (écran dédié)
- Ravenous Devils (écran dédié)
- Rescue 2013: Everyday Heroes (écran dédié)
- RIDE 3 (écran dédié)
- RIDE 4 (écran dédié)
- River City Girls (écran dédié)
- Rune II (écran dédié)
- Scrapnaut (écran dédié)
- Shadow Warrior 3 (écran dédié)
- Shovel Knight: Treasure Trove (écran dédié)
- SpongeBob SquarePants: Battle for Bikini Bottom - Rehydrated (écran dédié)
- SpongeBob SquarePants: The Cosmic Shake (écran dédié)
- Startup Company (écran dédié)
- Startup Panic (écran dédié)
- Steven Universe: Unleash the Light (écran dédié)
- Subsistence (écran dédié)
- Supraland Six Inches Under (écran dédié)
- Table Top Racing: World Tour (écran dédié)
- Tails of Iron (écran dédié)
- TerraTech (écran dédié)
- The Dark Occult (écran dédié)
- The Persistence (écran dédié)
- The Tenants (écran dédié)
- The Vagrant (écran dédié)
- This Is the Police (écran dédié)
- This Is the Police 2 (écran dédié)
- Timespinner (écran dédié)
- Torchlight (écran dédié)
- TowerFall Ascension (écran dédié)
- Twine games (SugarCube) (écran dédié)
- TyranoScript and TyranoBuilder games (écran dédié)
- Ultimate Fishing Simulator (écran dédié)
- Void Bastards (écran dédié)
- Volcanoids (écran dédié)
- while True: learn() (écran dédié)
- Wobbly Life (écran dédié)
- Xenoblade Chronicles 2 (Switch, emulator saves) (écran dédié)
- Xenoblade Chronicles: Definitive Edition (Switch, emulator saves) (écran dédié)
- Yaga (écran dédié)
- Yoku's Island Express (écran dédié)
- Yooka-Laylee (écran dédié)
- Yooka-Laylee and the Impossible Lair (écran dédié)
- Zombie Driver HD (écran dédié)
