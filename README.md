# Sable Noir Studio – interface web
Interface publique, accès aux contenus authentifié côté serveur. Aucune donnée, photo ni mot de passe dans ce dépôt.


## Détourage automatique local

Dans le comparatif d’un visuel, choisir « Détourer le visuel actuel avec l’IA ».
Dans la préparation d’un visuel importé ou d’un élément de montage, choisir
« Activer le détourage IA ». Le moteur IS-Net reconnaît le premier plan et
produit un masque utilisé pour le PNG transparent et son ombre. Le réglage
des contours réutilise le masque sans relancer le modèle. Vérifier le résultat
en grand avant de l’appliquer. Le mode classique et le tracé manuel restent
disponibles.

Le premier usage télécharge environ 188 Mo de modèle et de moteur WebAssembly.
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
