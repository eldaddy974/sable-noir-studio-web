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


## Photos originales avec un PowerPoint

Dans le Studio, ouvrez **Importer les promotions mensuelles (Oté)** ou
**Importer un PowerPoint complet** pour les étiquettes jaunes. Choisissez le
PowerPoint, puis ouvrez **Ajouter les photos originales (ZIP)**. Les fichiers
PNG, JPEG, WebP et AVIF sont lus localement dans le navigateur. Les AVIF sont
convertis en PNG lorsque le navigateur sait les décoder. Aucun ZIP n’est envoyé
au serveur. Seuls les visuels retenus sont importés dans la médiathèque lors
de la création des promotions.

Les noms de fichiers et les noms de produits du PowerPoint servent à
présélectionner des candidats. L’association automatique vérifie aussi leurs
détails visuels contre le PowerPoint. Les photos inutilisées restent dans le
ZIP. Les variantes trop proches restent à choisir manuellement. Vérifiez les produits, les variantes et les
contenances avant la création. Pour un lot, ajoutez plusieurs photos, choisissez
la disposition et préparez chaque détourage si nécessaire. Vous pouvez conserver
le visuel PowerPoint pour chaque diapositive. La création reste manuelle et la
playlist n’est pas publiée automatiquement.

Le ZIP est limité à 250 Mo, 800 photos et 500 Mo décompressés. Chaque photo
doit faire au plus 30 Mo et 40 mégapixels. Les ZIP64 et chiffrés ne sont pas
pris en charge. Pour les tests de l’import, exécutez
`node --test tests/pptx-photos.test.cjs` avec Node 20 ou plus récent.

### Reconstituer les montages de produits

Dans l’import PowerPoint des promotions Oté ou des étiquettes jaunes, ajoutez
le ZIP des photos originales. Pour les lots, choisissez **Proposer les montages
des offres groupées**. Le Studio recherche des photos candidates par leur nom,
compare leurs détails au visuel PowerPoint et estime leur position, leur taille,
leur rotation et leur ordre de superposition. Vérifiez les propositions avec
**Voir la diapositive**, puis **Reconstruire et ajuster les chevauchements**.
Le déplacement au doigt, la taille, la rotation et l’ordre des calques sont
modifiables. Utilisez ensuite **Utiliser les montages proposés** ou validez
chaque montage séparément.

Un passage propose jusqu’à huit montages. Les offres non reconnues restent à
vérifier. Vous pouvez ajouter les photos une par une et choisir
**Reproduire le montage PowerPoint**. Un visuel aplati ne contient pas les
parties masquées des produits ni l’ordre explicite des calques. La
reconstruction est estimée à partir des détails visibles et des originaux du
ZIP. Vérifiez les variantes, les contours et les chevauchements avant la
création. Certains fonds nécessitent un détourage manuel. La mise en page
finale conserve le modèle Studio choisi pour la promotion.

Tests locaux des transformations et de la reconnaissance sur des images
synthétiques, avec Node 20 ou plus récent
`node --test tests/pptx-layout.test.cjs`.

Pour une diapositive dont les fichiers sont mal nommés, **Chercher visuellement
dans tout le ZIP** compare les photos une par une à la référence. Cette recherche
peut être longue sur un téléphone. Elle peut être interrompue. Les résultats
restent à vérifier avant de les utiliser.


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
