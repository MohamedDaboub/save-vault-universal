# Profils binaires de la 0.2.4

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
| LEGO Harry Potter Collection | Pièces et briques rouges |
| LEGO Worlds | Pièces et rang |
| Okami HD | Yens et crocs de démon, sans isolation des emplacements |
| PlayStation 2 memory cards (PCSX2) | Fichier interne, taille et premier cluster |
| PlayStation memory cards (emulators) | Code produit et carte des blocs de la partie |
| Remnant 2 | Propriétés FName simples ou recherche de ferraille |

### Remnant 2

Le lecteur expérimental résout des indices dans la table des noms de la sauvegarde décompressée. Il ne couvre que les propriétés numériques fixes sans numéro de nom, indice de tableau ou GUID supplémentaire. Les champs sont suffixés par leur position pour distinguer les doublons. Universal se charge de la recompression et du CRC. Le test synthétique se lance avec TEST_REMNANT=1 et node tests/binary.mjs après construction du portable sous Node 22 ou supérieur.

Référence du format — [AndrewSav/lib.remnant2.saves](https://github.com/AndrewSav/lib.remnant2.saves/tree/main/lib.remnant2.saves/Model).
