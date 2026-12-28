# Éditeurs et détection dans la 0.2.5.2

### Compteurs et cartes mémoire

Dans un profil binaire compatible, la détection lit les entiers décimaux précédés d’un nom reconnu et de = ou : dans les données décodées. Par exemple, Studs=1234 dans LEGO Worlds. Vérifiez le libellé et la position, gardez la longueur et préparez les changements. Les sauvegardes sans ces libellés exigent encore une vérification manuelle.

Le comparateur examine les différences entre la partie ouverte et une copie de même taille décodée. Choisissez des parties du même jeu, du même emplacement et de la même version. Il affiche jusqu’à 128 positions alignées dont les 12 octets voisins de chaque côté restent stables. Le sens de lecture est copie → partie ouverte. Une variation peut être une horloge ou un contrôle d’intégrité. Sur Ōkami HD, la comparaison vise l’emplacement sélectionné. La recherche manuelle couvre le fichier entier.

- PS1 · aperçu des images SC et édition de la palette 16 couleurs. [Format des icônes](https://static.grumpycoder.net/pixel/document.pdf#page=178).
- PS2 · couleurs des quatre coins et transparence du fond dans les fichiers icon.sys reconnus. [Structure icon.sys](https://www.www2.ps2savetools.com/documents/iconsys-format/).
- Ces écrans concernent les icônes des cartes mémoire. Les ressources et la progression dépendent du jeu. Travaillez sur une copie et testez son chargement.


### Détection intégrée

- **LEGO Harry Potter Collection** · ouvrez un emplacement Steam HP1Slot ou HP2Slot. Les pièces peuvent être modifiées de 0 à 999 999 999. Le nombre de briques dorées est en lecture seule. Pour les années 5 à 7, recherchez un des 223 personnages, débloquez-le et vérifiez les modifications avant d’enregistrer. Le compteur de progression tient compte des personnages payants. La liste externe des parties n’est pas modifiée et peut afficher une ancienne progression. Sont exclus les anciens conteneurs GOG, les variantes protégées et les fichiers dont les contrôles ne correspondent pas. [Référence du format et des données](https://github.com/arielkuzminski/lego-harry-potter-save-converter/blob/23155d7c8baf14fe3f4d8117c63ae5b256dd6b3b/docs/format.md).
- **Ōkami HD** · ouvrez le fichier PC OKAMI. Le profil indique les 30 emplacements et les doublons octet par octet. Choisissez la source puis la destination à remplacer dans une nouvelle copie du fichier. Aucun fichier existant ne sera écrasé. Les octets de chaque emplacement restent intacts. Un bloc identique ou rempli de zéros ne prouve pas qu’une partie est libre. Les yens et les crocs ne sont pas identifiés automatiquement. [Découpage des emplacements](https://github.com/Shintensu/OkamiHD-SFSAM).
- **Remnant 2** · les champs FName numériques et booléens reconnus sont regroupés par fichier. Les adresses distinguent les propriétés portant le même nom.
- Les autres profils présentent des champs quand le moteur décode déjà une structure nommée. La sélection des ressources compare des noms complets, en ignorant espaces, ponctuation et casse. Un nom seul ne permet pas de confirmer la signification dans le jeu.

### Repères personnels

Après avoir identifié et confirmé une position unique, cliquez sur **Mémoriser pour ce fichier**. Le repère comprend un identifiant local dérivé du chemin, du conteneur et du profil, le codage, la taille décodée, la position et une empreinte de 12 octets de chaque côté. Le compteur lui-même n’est pas conservé. Si la structure semble identique, la valeur est relue automatiquement à la prochaine ouverture du profil. Un fichier renommé doit être configuré à nouveau. Un contexte trop court ou répétitif est refusé. **Oublier** retire le repère. Aucune valeur n’est appliquée sans confirmation.

### Recherche manuelle

Dans **Éditeur → Mode avancé → Profils de jeu**, choisissez le bon profil si le chemin n’a pas permis de l’identifier. Une sauvegarde déjà structurée utilise directement les champs ou l’écran du moteur.

1. Fermez le jeu et conservez deux copies du même emplacement dans lesquelles le compteur souhaité a changé.
2. Ouvrez la plus récente. Sélectionnez une ressource et son codage. Les entiers non signés de 8 à 64 bits, les nombres entiers exacts en F32 et le décimal codé BCD sur quatre octets sont lus en petit-boutiste.
3. Saisissez les deux valeurs observées puis choisissez l’autre fichier. Le lecteur compare les données décodées de même taille et de mêmes couches. Avec une seule valeur, une recherche simple est possible.
4. Si plusieurs positions correspondent, l’éditeur bloque la préparation. Même unique, une position peut être fortuite. Contrôlez les octets et utilisez **Enregistrer sous** pour tester une copie. Les limites indiquées concernent le codage, pas les règles du jeu.

## Couverture

Les suggestions de ressources servent à organiser la recherche. Les profils ne constituent pas des schémas validés. Un changement de profil ne déverrouille pas un format protégé. Les jeux qui imposent une vérification interne peuvent refuser les modifications.

| Entrée | Exemple ou fonction |
| --- | --- |
| Assassin's Creed (Ubisoft Connect games) | Argent, expérience et compétences |
| Avatar: Frontiers of Pandora | Pièces détachées et compétences |
| Dead Rising 3 | PP et points d’attribut |
| Deus Ex: Human Revolution | Crédits et Praxis |
| DOOM Eternal | Profil décodé uniquement, hors données de niveau |
| Far Cry (Ubisoft Connect games) | Argent et munitions |
| Koei Tecmo games (Nioh, Wo Long, Stranger of Paradise) | Conteneur reconnu, JSON dans la vue des champs |
| LEGO Harry Potter Collection | Pièces, briques dorées et personnages |
| LEGO Worlds | Pièces et rang |
| Okami HD | Duplication d’un emplacement complet |
| PlayStation 2 memory cards (PCSX2) | Fichier interne, taille et premier cluster |
| PlayStation memory cards (emulators) | Code produit et carte des blocs de la partie |
| Remnant 2 | Propriétés FName simples ou recherche de ferraille |

### Remnant 2

Le lecteur expérimental résout des indices dans la table des noms de la sauvegarde décompressée. Il ne couvre que les propriétés numériques et booléennes fixes sans numéro de nom, indice de tableau ou GUID supplémentaire. Les champs sont suffixés par leur position pour distinguer les doublons. Universal se charge de la recompression et du CRC. Le test synthétique se lance avec TEST_REMNANT=1 et node tests/binary.mjs après construction du portable sous Node 22 ou supérieur.

Référence du format — [AndrewSav/lib.remnant2.saves](https://github.com/AndrewSav/lib.remnant2.saves/tree/main/lib.remnant2.saves/Model).
