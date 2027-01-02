# Installer Op BOREAL (une seule commande)

Pour Op BOREAL 0.5.0 et plus. Environ 15 minutes avec une bonne connexion, plus le contenu choisi.

> Traduction produite par IA : à faire relire par une personne francophone avant la publication.

## Il vous faut

- Un ordinateur Linux 64 bits : Intel/AMD, ou un Raspberry Pi 5. Trousses prises en charge : Pi 5 de 8 Go avec SSD NVMe, ou mini-PC Intel N100.
- Au moins 20 Go libres pour commencer. Wikipédia et les cartes demandent beaucoup plus : 32 Go pour la plus petite bibliothèque, 128 Go ou plus pour une bibliothèque communautaire.
- **Docker Engine avec le module Compose.** Étapes d'installation : https://docs.docker.com/engine/install/ (Linux Mint et Pop!_OS : suivez les étapes d'Ubuntu).
- Une connexion Internet pendant l'installation et le téléchargement du contenu. Ensuite, le nœud fonctionne hors ligne.

## Installation

Ouvrez un terminal et lancez ces deux lignes :

```sh
curl -fsSLO https://raw.githubusercontent.com/opboreal/boreal-grid/v0.5.0/bench/install-opboreal.sh
sudo bash install-opboreal.sh
```

Pour les messages en français, lancez plutôt `sudo LANG=fr_CA.UTF-8 bash install-opboreal.sh`.

Le programme d'installation :

1. Vérifie l'ordinateur (Linux, 64 bits, Docker, Compose, espace disque). S'il manque quelque chose, il s'arrête et indique quoi installer.
2. Télécharge la liste des fichiers de la version et vérifie son sceau Op BOREAL. Un téléchargement qui n'est pas authentique s'arrête ici, et rien n'est installé.
3. Télécharge les fichiers et vérifie chacun d'eux selon cette liste.
4. Télécharge les conteneurs, vérifiés par leur empreinte.
5. Crée les mots de passe propres à cet ordinateur et démarre Op BOREAL.

Si la connexion coupe, relancez la même commande : elle reprend où elle s'est arrêtée.

## Terminer dans le navigateur

À la fin, le programme affiche une adresse comme `http://192.168.1.20:1867`. Ouvrez-la sur cet ordinateur, ou sur un téléphone branché au même réseau Wi-Fi, puis choisissez la langue, votre région et le contenu à télécharger.

## Mises à jour

Dans le tableau de bord, ouvrez **Paramètres > Rechercher des mises à jour**. Quand une version plus récente est sortie, tapez le NIP de mise à jour affiché par le programme d'installation (il se trouve aussi dans `/opt/opboreal/config/bench.env`) et appuyez sur **Installer**. Le nœud vérifie la nouvelle version comme l'a fait le programme d'installation, sauvegarde la base de données du tableau de bord, démarre la nouvelle version et garde l'ancienne. Si la nouvelle version ne démarre pas correctement, le nœud revient en arrière de lui-même. **Revenir à** sur la même page ramène la version précédente. Le contenu téléchargé, les notes et les messages de Beacon ne sont jamais touchés.

## Bon à savoir

- **Pas encore de connexion par mot de passe.** Toute personne sur votre réseau peut ouvrir le tableau de bord. Gardez le nœud sur un réseau privé.
- Op BOREAL se trouve dans `/opt/opboreal` : un dossier par version, et `config/` pour les mots de passe de cet ordinateur. Le contenu téléchargé reste dans `/opt/boreal-bench/storage`.
- Op BOREAL fonctionne déjà? Faites plutôt la mise à jour dans **Paramètres > Rechercher des mises à jour** du tableau de bord.
