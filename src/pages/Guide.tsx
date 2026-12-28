import { useState } from "react";
import { BookOpen, Map, Search, CheckCircle2, FlaskConical, Compass } from "lucide-react";
import { ArrowRight } from "lucide-react";
import { title, type Page } from "@/components/Sidebar";
import { L } from "@/lib/i18n";
export function Guide({ go }: { go: (page: Page) => void }) {
  const [query, filter] = useState("");
  const topics: [Page, string, string][] = [
    [
      "editor",
      L("Ouvrir une sauvegarde protégée", "Open a protected save"),
      L(
        "Dans Mode avancé, choisissez Déchiffrer. Selon le jeu, entrez le mot de passe connu du fichier ou votre identifiant Steam à 17 chiffres. Ne saisissez jamais le mot de passe de votre compte. Le traitement est local. Enregistrez une copie et vérifiez son chargement. Exporter le décodage produit des données en clair.",
        "In Advanced mode, select Decrypt. Enter the known file password or your 17-digit Steam ID as required by the game. Never enter your account password. Processing is local. Save a copy and check that it loads. Export decoded data produces a plaintext file.",
      ),
    ],
    [
      "editor",
      L("Spider-Man · progression et jetons", "Spider-Man · progress and tokens"),
      L(
        "Sur une partie Remastered reconnue, modifiez le niveau, l’expérience ou les points à dépenser en jeu. Les 33 indicateurs de compétence présumés sont classés par identifiant. Saisissez une quantité ou une variation entre deux parties et validez l’association si une seule pile correspond. Créez une copie, vérifiez son chargement puis notez le résultat. Les champs sont expérimentaux.",
        "For recognized Remastered saves, edit level, XP or points to spend in game. The 33 possible skill flags are listed by ID. Enter a quantity or a change between saves and confirm the token if exactly one stack matches. Create a copy, test loading it and record the result. These fields are experimental.",
      ),
    ],
    [
      "editor",
      L("Trois vues et plusieurs fichiers", "Three views and multiple files"),
      L(
        "Champs affiche une liste compacte. Fiches regroupe les valeurs par entrée et propose des boutons de réglage. Changer de jeu ouvre les sauvegardes locales dans l’éditeur. Retour ou le bouton latéral de la souris retrouve la liste précédente. Dans Mode avancé, ouvrez Vue du jeu ou Édition guidée pour modifier les valeurs par groupe. Le dossier sélectionne le fichier dans l’Explorateur. Ouvrez jusqu’à six parties, copiez une valeur et collez-la dans un champ du même type. Les brouillons restent dans leurs onglets jusqu’à la fermeture. Ctrl + Maj + P recherche une commande ou un jeu.",
        "Fields is a compact list. Cards groups values by record and adds step buttons. Switch game opens local saves inside the editor. Back or your mouse side button returns to the previous list. In Advanced mode, use Game view or Guided editing to edit groups of values. The folder button selects the file in Explorer. Open up to six saves, copy a value and paste it into a field of the same type. Drafts remain in their tabs until closed. Ctrl + Shift + P searches commands or games.",
      ),
    ],
    [
      "library",
      L("Trouver une partie", "Find a save"),
      L(
        "Fermez le jeu et suspendez sa synchronisation avant toute écriture. Sauvegardes liste les parties locales. Installations vérifie les dossiers signalés par Steam et Epic. Un jeu sans partie peut manquer et un dossier peut rester après désinstallation. Filtrez par lanceur, moteur ou favoris, puis cliquez sur Modifier et choisissez un fichier. Ctrl + O ouvre directement un fichier. L’œil barré masque un dossier sans supprimer de fichier. Réaffichez-le dans Paramètres.",
        "Close the game and pause cloud sync before writing. Saves lists local save folders. Installed checks game folders reported by Steam and Epic. A game with no saves may be absent, and a folder can remain after uninstall. Filter by launcher, engine or favorites, click Edit and choose a file. Ctrl + O opens a file directly. The crossed-out eye hides a folder without deleting files. Restore it in Settings.",
      ),
    ],
    [
      "paths",
      L("Ajouter un dossier", "Add a folder"),
      L(
        "Consultez les emplacements habituels. Les accolades désignent des dossiers Windows ou de lanceurs et * remplace un identifiant variable. Ajoutez le dossier précis d’une partie. Retirer un chemin de la liste conserve les fichiers sur le disque.",
        "Browse expected locations. Braces represent Windows or launcher folders and * matches a variable ID. Add the specific folder of a save. Removing a path from the list keeps its files on disk.",
      ),
    ],
    [
      "catalog",
      L("Vérifier la compatibilité", "Check compatibility"),
      L(
        "Ctrl + K ouvre la recherche Universal. Consultez les fichiers attendus et le niveau de prise en charge. L’éditeur dédié dépend du contenu détecté. Valeurs donne accès aux champs reconnus. Hex ouvre les octets. L’étoile du catalogue conserve un raccourci indépendant des favoris du PC.",
        "Ctrl + K opens Universal search. Check expected files and support level. A dedicated editor depends on detected data. Values shows recognized fields. Hex opens bytes. The catalog star saves a shortcut separately from local favorites.",
      ),
    ],
    [
      "editor",
      L("Modifier et vérifier", "Edit and verify"),
      L(
        "Essayez l’exemple depuis la bibliothèque. Utilisez les sections, la recherche et les filtres. Les filtres rapides repèrent les monnaies, les statistiques et la progression par nom. Modifier en groupe permet de fixer plusieurs nombres sur une page. Un cadenas indique une valeur protégée. Ctrl + S affiche le récapitulatif. Retirez les changements indésirables avant de confirmer. Sur Windows, une copie précède le remplacement. Le navigateur exporte un nouveau JSON.",
        "Try the sample from Library. Use sections, search and filters. Quick filters identify currency, stats and progress by name. Bulk edit sets several numbers on one page. A lock marks read-only data. Ctrl + S shows the review. Remove unwanted changes before confirming. Windows makes a backup before replacing the file. The browser downloads a new JSON file.",
      ),
    ],
    [
      "editor",
      L("Décoder en mode avancé", "Decode in advanced mode"),
      L(
        "Ouvrez un fichier ou collez un code dans la bibliothèque. Universal reconnaît les formats disponibles automatiquement. Le mode avancé affiche la vue du jeu quand elle existe et permet de parcourir les entrées d’une archive. Le texte et le JSON peuvent être modifiés directement, séparément des champs. Exportez le décodage pour inspection ou enregistrez une copie réencodée pour le jeu.",
        "Open a file or paste a code in Library. Universal detects supported formats automatically. Advanced mode offers a game view when available and lets you switch archive entries. Edit text and JSON directly, separately from field edits. Export decoded data for inspection or save a re-encoded copy for the game.",
      ),
    ],
    [
      "editor",
      L("Détection automatique", "Automatic detection"),
      L(
        "LEGO Harry Potter Collection ouvre les fichiers Steam HP1Slot et HP2Slot. Les personnages des années 5 à 7 se débloquent individuellement. La liste externe des parties reste inchangée. Sur Ōkami HD, ouvrez OKAMI puis dupliquez un emplacement dans un nouveau fichier. Pour les formats sans schéma, confirmez une position dans Profils de jeu et mémorisez-la. À la réouverture, sa taille et son voisinage doivent correspondre. Vérifiez la valeur détectée avant toute modification.",
        "LEGO Harry Potter Collection opens Steam HP1Slot and HP2Slot files. Unlock individual characters in years 5–7. The external save list stays unchanged. For Ōkami HD, open OKAMI and duplicate a slot into a new file. For unknown formats, confirm a position in Game profiles and remember it. On reopening, size and neighboring bytes must match. Verify detected values before editing.",
      ),
    ],
    [
      "editor",
      L("Profils de jeu et comparaison", "Game profiles and comparison"),
      L(
        "Dans Mode avancé → Profils de jeu, choisissez une ressource et saisissez sa valeur actuelle. Pour réduire les résultats, indiquez sa valeur dans une autre copie du même emplacement puis choisissez cette copie. Vérifiez le codage et la position avant de préparer la modification. Les intitulés sont indicatifs. Enregistrez une copie et testez-la dans le jeu.",
        "In Advanced mode → Game profiles, choose a resource and enter its current value. Narrow the results by entering its value in another copy of the same slot and selecting that copy. Check encoding and position before staging. Labels are suggestions. Save a copy and test it in game.",
      ),
    ],
    [
      "editor",
      L("Examiner les octets", "Inspect bytes"),
      L(
        "Hex recherche du texte UTF-8 ou des nombres en ordre petit-boutiste. Choisissez une adresse dans les résultats. Seuls les fichiers binaires permettent de remplacer un octet avec deux chiffres hexadécimaux. Une mauvaise valeur peut rendre la partie illisible. Comparer montre jusqu’à 500 différences. Filtrez, copiez ou reprenez une valeur compatible avant validation.",
        "Hex searches UTF-8 text or little-endian numbers. Pick an address from the results. Only binary data allows replacing a byte with two hex digits. A wrong value can make a save unreadable. Compare shows up to 500 differences. Filter, copy or apply compatible values for review.",
      ),
    ],
    [
      "backups",
      L("Restaurer un fichier", "Restore a file"),
      L(
        "Ouvrez la partie et créez une copie nommée avant de tester. La restauration conserve à son tour l’état précédent. Dans le navigateur, les copies disparaissent à la fermeture de l’onglet.",
        "Open a save and create a named backup before experimenting. Restoring also preserves the previous state. In the browser, backups disappear when the tab closes.",
      ),
    ],
    [
      "archives",
      L("Archiver et transférer", "Archive and transfer"),
      L(
        "Depuis une fiche locale, archivez le dossier complet. Épinglez une archive pour la conserver ou restaurez-la depuis Archives ZIP. L’import intelligent propose une destination. L’export global regroupe les jeux sélectionnés. Vérifiez le chemin avant de remplacer ou supprimer des données.",
        "From a local card, archive the entire folder. Pin an archive to keep it or restore it in ZIP archives. Smart import suggests a destination. Global export bundles selected games. Check paths before replacing or deleting any data.",
      ),
    ],
    [
      "media",
      L("Jaquettes et captures", "Covers and captures"),
      L(
        "Personnalisez les jaquettes depuis les fiches et ajoutez des étiquettes aux jeux locaux. La galerie regroupe les images et vidéos détectées. Utilisez les favoris et albums pour les organiser. Dans les paramètres, ajoutez des dossiers de médias ou importez des jaquettes nommées comme le jeu ou son identifiant Steam. Conservez les images à leur emplacement.",
        "Customize covers on game cards and tag local games. The gallery groups detected images and videos. Organize them with favorites and albums. In Settings, add media folders or import covers named after the game or Steam ID. Keep the images in place.",
      ),
    ],
    [
      "settings",
      L("Personnaliser SaveVault", "Customize SaveVault"),
      L(
        "Choisissez la langue, le thème, la couleur, le nombre d’archives et le dossier miroir. Steam, GOG et Epic (EGData) reçoivent le titre recherché. Pour une jaquette manquante, utilisez Chercher la jaquette et saisissez le nom officiel du jeu. Le bouton du panneau latéral conserve les icônes lorsque les libellés sont masqués.",
        "Choose language, theme, color, archive limit and mirror folder. Steam, GOG and Epic (EGData) receive the search title. Use Find cover to search by the official game title. The sidebar toggle keeps icons visible when labels are hidden.",
      ),
    ],
    [
      "editor",
      L("Créer un emplacement", "Create a save slot"),
      L(
        "Choisissez une partie, modifiez les champs puis utilisez Enregistrer sous. Le numéro suivant libre est proposé. Gardez l’extension et vérifiez que le jeu reconnaît la copie.",
        "Choose a save, edit the fields and use Save as. The next free number is suggested. Keep the extension and check that the game recognizes the copy.",
      ),
    ],
    [
      "editor",
      L("Associer un fichier à un jeu", "Assign a save to a game"),
      L(
        "Dans le sélecteur, utilisez Ajouter une sauvegarde. Vérifiez le jeu suggéré ou choisissez un autre jeu et son dossier. Changer de fichier liste les autres sauvegardes du même dossier.",
        "In the picker, use Add a save. Review the suggestion or select another game and folder. Switch file lists the other saves in the same folder.",
      ),
    ],
    [
      "settings",
      L("Mettre à jour sous Windows", "Update on Windows"),
      L(
        "Dans Paramètres, utilisez le dépôt officiel MohamedDaboub/save-vault-universal, vérifiez la version et enregistrez vos changements avant d’installer la mise à jour signée.",
        "In Settings, use the official MohamedDaboub/save-vault-universal repository, check for updates and save your changes before installing the signed update.",
      ),
    ],
  ];
  const matches = topics.filter(([, h, p]) => (h + p).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section className="handbook">
      <div className="vault-banner">
        <BookOpen />
        <h2>{L("Guide de SaveVault", "SaveVault guide")}</h2>
        <label className="search">
          <Search size={16} />
          <input
            placeholder={L("Rechercher dans le guide…", "Search the guide…")}
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
          <small>
            {matches.length} / {topics.length}
          </small>
        </label>
      </div>
      {!matches.length && <p>{L("Aucune rubrique trouvée", "No topics found")}</p>}
      <div className="topic-grid">
        {matches.map(([page, h, p]) => (
          <article key={h}>
            <div>
              <h3>{h}</h3>
              <button onClick={() => go(page)}>
                {title(page)} <ArrowRight size={14} />
              </button>
            </div>
            <p>{p}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
export function Roadmap() {
  const stages = [
    [
      L("0.1 · Disponible", "0.1 · Available"),
      L(
        "Éditeur local, copies numérotées et restauration. Lecture DAT1 pour Spider-Man, JSON compressé Godot et codes de sauvegarde web.",
        "Local editor, numbered copies and restore. DAT1 support for Spider-Man, compressed Godot JSON and web save codes.",
      ),
    ],
    [
      L("0.2 · Disponible", "0.2 · Available"),
      L(
        "0.2.5.1 · Universal 1.0.2, 1 776 entrées, dont 117 nouveautés. Après l’écriture, indiquez la plateforme, la version du jeu et le résultat du chargement.",
        "0.2.5.1 · Universal 1.0.2, 1,776 entries including 117 new titles and variants. After saving, record the platform, game version and load result.",
      ),
    ],
    [
      L("0.3 · Étendre les moteurs", "0.3 · More engine formats"),
      L(
        "En test dans 0.2.1, lecture de dictionnaires Godot 4, du JSON préfixé par sa taille et de propriétés numériques Unreal. Ren’Py testé sur les protocoles 2 et 5. Les variantes propriétaires restent à vérifier.",
        "Testing in 0.2.1 includes Godot 4 dictionaries, length-prefixed JSON and tagged Unreal numbers. Ren’Py protocols 2 and 5 are tested. Custom variants still need validation.",
      ),
    ],
    [
      L("0.4 · Simplifier les modifications", "0.4 · Easier editing"),
      L(
        "La vue du jeu regroupe les champs reconnus et indique les limites connues avant confirmation. Les groupes suggérés reposent sur les noms des champs.",
        "Game view groups recognized fields and shows known limits before confirmation. Suggested groups use field names.",
      ),
    ],
    [
      L("0.5 · Bibliothèque hors ligne", "0.5 · Offline library"),
      L(
        "Les jaquettes sont conservées sur ce PC. Corrigez un identifiant Steam dans le catalogue et transférez vos préférences dans Paramètres.",
        "Covers are stored locally. Correct Steam IDs in the catalog and transfer preferences in Settings.",
      ),
    ],
    [
      L("0.6 · Profils binaires expérimentaux", "0.6 · Experimental binary profiles"),
      L(
        "0.2.5.2 · Ouvrez une icône PS1 ou icon.sys sur PS2 pour modifier sa palette ou son fond. Comparez deux copies après une seule action pour isoler des valeurs. La vérification en jeu reste nécessaire.",
        "0.2.5.2 · Open a PS1 icon or PS2 icon.sys to edit its palette or background. Compare copies after one action to isolate values. Verify changes in game.",
      ),
    ],
    [
      L("1.0 · Version stable", "1.0 · Stable release"),
      L(
        "Valider les migrations depuis 0.1, la restauration après interruption et les mises à jour signées sur une installation Windows vierge.",
        "Verify upgrades from 0.1, recovery after interruption and signed updates on a clean Windows installation.",
      ),
    ],
  ];
  return (
    <section className="handbook">
      <div className="vault-banner">
        <Map />
        <h2>{L("Feuille de route", "Roadmap")}</h2>
        <p>
          {L(
            "De 0.1 à 1.0 · Les prochaines étapes sont prévisionnelles.",
            "From 0.1 to 1.0 · Future milestones are provisional.",
          )}
        </p>
      </div>
      <div className="timeline">
        {stages.map(([h, p], i) => (
          <article key={h}>
            <span>
              {i < 2 || i === 3 || i === 4 ? <CheckCircle2 /> : i === 2 || i === 5 ? <FlaskConical /> : <Compass />}
            </span>
            <div>
              <h3>{h}</h3>
              <p>{p}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
