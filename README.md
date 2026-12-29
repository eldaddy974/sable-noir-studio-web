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
