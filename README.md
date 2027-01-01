# Sable Noir Studio – interface web
Interface publique, accès aux contenus authentifié côté serveur. Aucune donnée, photo ni mot de passe dans ce dépôt.


## Détourage automatique local

Dans le comparatif d’un visuel, choisir « Détourer le visuel actuel avec l’IA ».
Dans la préparation d’un visuel importé ou d’un élément de montage, choisir
« Activer le détourage IA ». Le moteur reconnaît le premier plan et produit un masque utilisé pour le PNG
transparent et son ombre. Sur mobile, le mode léger U²-Net est proposé par défaut.
Le mode détaillé IS-Net peut être choisi dans le comparatif. Le réglage
des contours réutilise le masque sans relancer le modèle. Vérifier le résultat
en grand avant de l’appliquer. Le mode classique et le tracé manuel restent
disponibles.

Le premier usage télécharge environ 16 Mo en mode léger, ou 188 Mo en mode
détaillé, moteur WebAssembly compris.
Une connexion HTTPS et un navigateur compatible WebAssembly, Web Workers et
Web Crypto sont nécessaires. Le navigateur conserve les fichiers lourds dans
son cache si le stockage est disponible. La mémoire et la vitesse dépendent
de l’appareil. Les photos sont traitées dans le navigateur. Les hébergeurs
du modèle et du moteur reçoivent les requêtes de téléchargement des fichiers.
En cas d’échec, désactiver l’IA pour revenir au mode classique.

Les versions, empreintes et adresses des fichiers sont définies dans
`ai-cutout-worker.js`. Les licences et attributions figurent dans
`ai-cutout-notices.txt`, `ai-isnet-LICENSE.txt` et
`onnxruntime-LICENSE.txt`.


Dans « Composer un lot de visuels », choisissez un produit puis « Isoler un
produit au toucher » pour conserver une zone transparente distincte. Touchez
le produit dans l’original du comparatif. Les produits qui se touchent peuvent
nécessiter un contour manuel. L’aperçu du montage apparaît avant la recherche
Lens sur mobile. Activez « Déplacer au doigt » pour déplacer un calque sur
l’aperçu. Les réglages de position restent disponibles.


## Comparatif et diffusion du lot — Studio 1.0.83

Dans **Publicités écran**, ouvrez **Importer les promotions mensuelles (Oté)**.
Vous pouvez choisir le ZIP des photos avant le PowerPoint. Les noms et les
contenances servent à proposer des photos. Le Studio compare aussi les
visuels disponibles pour les rapprocher des diapositives. Une proposition
reste à vérifier. Choisissez le visuel PowerPoint ou la proposition ZIP pour
chaque diapositive. Le bouton **Associer les correspondances fiables** applique
les associations visuellement reconnues. La galerie permet de choisir d’autres
photos et de chercher dans tout le ZIP.

Le thème et les couleurs se règlent pour la diapositive affichée. Utilisez
**Appliquer cette apparence à tout le lot** pour les reprendre partout.
L’aperçu final reste à droite sur ordinateur. **Animation en plein écran**
affiche la publicité courante. **Prévisualiser la boucle** fait défiler le lot
avec les commandes de lecture.

En bas, choisissez le mois en cours, le mois prochain, le mois suivant ou des
dates personnalisées. Les mois et les dates suivent le calendrier de La
Réunion. **Publier toute la boucle** ajoute ou met à jour les publicités du
lot dans le brouillon puis publie la playlist et le planning enregistrés,
après confirmation. Les autres contenus du brouillon sont conservés.
L’enregistrement dans Mes créations et l’export PDF restent disponibles.

Les étiquettes jaunes disposent du même comparatif PowerPoint et ZIP.
Tests avec Node 20 ou plus récent
`node --test tests/studio-batch-tools.test.cjs tests/studio-import-workspace.test.cjs`.

## Import PowerPoint simplifié — Studio 1.0.82

Dans **Publicités écran**, ouvrez **Importer les promotions mensuelles (Oté)**.
Pour les étiquettes, ouvrez **Importer un PowerPoint complet** dans
**Étiquettes jaunes**. Choisissez le fichier PowerPoint. Les textes de toutes
les diapositives sont proposés dans une seule liste.

Sélectionnez une diapositive pour modifier ses champs et voir l’aperçu final.
Les éléments incomplets sont signalés en orange. Les deux visuels peuvent être
agrandis séparément. Le visuel PowerPoint est retenu par défaut. Vous pouvez
importer une image, choisir une photo dans un ZIP ou retirer le visuel.

Les outils supplémentaires donnent accès au détourage, à la galerie Google
Images, à Google Lens et au montage de plusieurs produits. Une recherche est
lancée uniquement à votre demande. Les images du PowerPoint et du ZIP restent
locales jusqu’à la préparation d’une sauvegarde ou d’un export.

En bas du parcours, enregistrez le lot dans **Mes créations**, téléchargez le
PDF A4 ou ajoutez les publicités au brouillon de diffusion. La diffusion reste
à publier séparément. Pour les étiquettes jaunes, vous pouvez aussi ajouter
le lot à la planche jaune. Les promotions enregistrées peuvent être reprises
sur le même navigateur avec **Reprendre le dernier lot enregistré ici**.

Le ZIP accepte les fichiers PNG, JPEG, WebP et AVIF, dans les limites de
250 Mo, 800 photos et 500 Mo décompressés. Chaque photo doit faire au plus
30 Mo et 40 mégapixels. Les ZIP64 et chiffrés ne sont pas pris en charge.
Les diapositives composées uniquement d’une image peuvent nécessiter une
saisie manuelle des textes. Les prix ambigus demandent une vérification.

Les tests du parcours sont dans `tests/studio-import-workspace.test.cjs`.

## Détourage BiRefNet_HR

Le Studio propose BiRefNet_HR via la démo publique de ZhengPeng7 sur
Hugging Face. Dans le comparatif d’un visuel, choisissez
« Détourer avec BiRefNet_HR », ou ouvrez le réglage BiRefNet_HR en haut
du Studio. L’autorisation d’envoi vaut pour la page ouverte et peut être
retirée à tout moment. Un jeton Hugging Face est facultatif. Il reste en
mémoire dans l’onglet et est envoyé uniquement à Hugging Face. Les quotas
de la démo publique peuvent empêcher un traitement. Dans ce cas, réactivez
le mode avec un jeton disposant de quota ou réessayez plus tard.

Le détourage produit un PNG transparent à comparer à l’original. Le modèle
ne restaure pas les détails absents de la photo. Les options de détourage local,
de tracé manuel et d’agrandissement restent disponibles. Les photos envoyées
à la démo sont soumises aux conditions du service tiers.


## Détourage sur plusieurs diapositives

Dans l’import PowerPoint avec ZIP, chaque photo propose « Détourer avec
BiRefNet_HR » et « Essayer l’IA locale ». Le sélecteur de méthode permet
aussi de passer au mode classique. Les échecs peuvent être relancés.
Changer de méthode ou fermer l’aperçu interrompt la demande distante lorsqu’elle n’est plus utilisée.

## RemoveBG.net

Dans « Détourer avec RemoveBG.net », téléchargez la source, ouvrez le site
et importez le PNG transparent obtenu. Le Studio ne transmet pas la photo
automatiquement à ce site. RemoveBG.net ne publie pas d’API d’intégration
identifiée et ses conditions encadrent la réutilisation de son contenu.
Vérifiez les conditions du site pour un usage professionnel.

### Studio 1.0.77 — détourage local
Les calculs locaux sont exécutés un par un. Une annulation ou un arrêt du moteur libère les ressources et permet de relancer le détourage. Le bouton « Relancer le détourage » apparaît en cas d’échec. Le mode léger utilise moins de mémoire. Les images restent dans le navigateur.

### Studio 1.0.78 — suivi et comparaison des détourages
Le détourage affiche les étapes et le temps écoulé. Pendant l’analyse, le modèle ne fournit pas de pourcentage exact. Chaque côté du comparatif dispose de son propre bouton « Voir en grand ». La recherche Google Lens via SerpApi et la galerie Google Images restent accessibles dans le comparatif.

### Studio 1.0.79 — galerie ZIP et ombre à l’import
Toutes les photos du ZIP sont accessibles sur une seule page à faire défiler. Les miniatures proches de l’écran sont chargées à la demande. À la réimportation d’un PNG depuis RemoveBG.net, le Studio ajoute par défaut son ombre portée. Décochez cette option si le fichier contient déjà une ombre.

### Studio 1.0.80 — textes et visuels de toutes les diapositives

Après l’import d’un PowerPoint complet, ouvrez **Vérifier et modifier les
textes** pour consulter et corriger les champs préremplis de chaque diapositive
avant de créer les étiquettes ou les promotions Oté. Les textes situés sous un
fond opaque restent consultables. Si aucun texte visible n’est extrait, le
Studio tente de récupérer les textes sous ce fond et signale qu’ils doivent
être vérifiés. Une diapositive composée uniquement d’une image ne contient
pas de texte modifiable à extraire.

Dans le comparatif, chaque visuel dispose de son propre bouton **Voir en
grand**. Choisissez **Le visuel PowerPoint** dans le comparatif ou dans la
section **Choisir les visuels PowerPoint sans ZIP**. Le choix peut être fait
pour chaque diapositive ou pour tout le lot. Avec un ZIP, vous pouvez également
garder le visuel PowerPoint pour certaines diapositives et choisir une photo
du ZIP pour les autres.

Tests de préremplissage et de sélection
`node --test tests/pptx-import-review.test.cjs` avec Node 20 ou plus récent.

### Studio 1.0.81 — préremplissage Oté des diapositives

Lorsque les tailles de police ou la disposition habituelle sont absentes,
l’import propose les champs à partir des textes détectés. Les prix au litre
sont écartés du prix de vente. Les montants ambigus sont signalés pour
vérification. Dans les textes d’origine d’une diapositive, vous pouvez copier
un bloc vers le champ choisi.

Tests avec Node 20 ou plus récent
`node --test tests/pptx-text-recovery.test.cjs`.

## Édition sur la diapositive — Studio 1.0.84

Dans le comparatif des promotions Oté, cliquez sur le texte, le prix ou le
visuel de l’aperçu pour ouvrir ses réglages juste sous la diapositive.
Le bouton **Thème et couleurs** donne accès aux réglages de la diapositive
courante et à leur application au lot entier.

La comparaison des photos ZIP s’exécute dans un processus de travail du
navigateur. La recherche peut être interrompue en choisissant une photo.
Si le navigateur ne prend pas en charge cette comparaison, la galerie ZIP
reste disponible pour sélectionner les images manuellement.

Tests avec Node 20 ou plus récent `node --test tests/*.cjs`.

## Couleurs et cadrage sur l’aperçu — Studio 1.0.85

Dans les étiquettes jaunes ou les publicités, cliquez sur une zone de
l’aperçu ou sur **Couleurs et visuel**. Le visuel agrandi reste affiché à côté
des réglages. Choisissez une palette ou une couleur, puis cliquez sur le
produit pour régler sa taille, son orientation et sa position. Les réglages
sont repris dans les créations enregistrées et les exports PDF.

Dans un lot, **Appliquer ces couleurs au lot** copie les couleurs de la
diapositive courante. Le cadrage reste propre à chaque visuel. La durée
initiale des nouvelles publicités de la boucle est de 8 secondes.
