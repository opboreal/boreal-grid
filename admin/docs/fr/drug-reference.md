# Référence des médicaments

{% callout type="warning" title="Avis médical : à titre de référence seulement, ne constitue pas un avis médical" %}
La Référence des médicaments présente le texte d’étiquettes de médicaments des États-Unis. Elle ne peut pas poser de diagnostic, vous dire quoi prendre ni vérifier si deux médicaments peuvent être pris ensemble sans danger.

Au Canada, les produits peuvent avoir des noms de marque, des concentrations et des doses différents de ceux des étiquettes américaines présentées ici. Suivez l’étiquette de l’emballage que vous avez réellement en main et, en cas de doute, demandez à un pharmacien, à un médecin ou à une infirmière.

**En cas d’empoisonnement ou de surdose, composez le 911** (ou le numéro d’urgence de votre région) ou appelez un centre antipoison. Le **1-844-POISON-X (1-844-764-7669)** vous met en communication avec le centre antipoison de votre région partout au Canada, sauf au Québec. Au Québec, appelez le **Centre antipoison du Québec au 1-800-463-5060**.
{% /callout %}

La Référence des médicaments est une base de données hors ligne et consultable des **étiquettes de médicaments de la FDA**, soit les renseignements officiels qui accompagnent les médicaments en vente libre et sur ordonnance. Une fois installée, elle vous permet de chercher un médicament par son nom, de partir d’une situation pour trouver les médicaments qui la traitent et de comparer deux étiquettes côte à côte, le tout sans connexion Internet.

C’est un module facultatif. Un nouveau nœud Op BOREAL ne l’a pas tant que vous ne choisissez pas de l’installer, parce que l’ensemble de données est volumineux.

Les étiquettes viennent des États-Unis. Les médicaments vendus au Canada peuvent avoir des noms de marque, des concentrations et des modes d’emploi différents : la Base de données sur les produits pharmaceutiques de Santé Canada répertorie les produits canadiens.

La première fois que vous ouvrez la Référence des médicaments dans un navigateur, une mise en garde semblable s’affiche dans une boîte de dialogue que vous devez accepter avant que la page se charge. Cette acceptation est mémorisée pour chaque navigateur : un autre navigateur ou un autre appareil l’affichera de nouveau.

---

## L’installer

Ouvrez la **Référence des médicaments** à partir de l’écran d’accueil. Si aucune donnée n’est installée, un panneau « Aucune donnée sur les médicaments de la FDA pour l’instant » s’affiche avec un bouton **Télécharger les données sur les médicaments de la FDA**. La Référence des médicaments ne fait pas partie des collections de contenu d’Op BOREAL; ce bouton est donc la façon de l’installer.

L’installation se fait en deux étapes, en arrière-plan :

- **Téléchargement** : Op BOREAL récupère l’ensemble de données des étiquettes de médicaments d’openFDA, environ **1,7 Go** compressé, en plusieurs parties. Si la connexion est interrompue, le téléchargement reprend là où il s’était arrêté.
- **Indexation** : Op BOREAL intègre ces étiquettes dans une base de recherche hors ligne rapide. C’est l’étape la plus longue, et les données occupent ensuite de **8 à 10 Go** environ sur le disque.

Vous n’avez pas à surveiller l’opération. Quittez la page et elle se poursuit; la recherche s’active d’elle-même une fois l’indexation terminée. La page affiche la progression des deux étapes pendant qu’elles s’exécutent.

---

## S’y retrouver

Tout se trouve derrière une seule tuile **Référence des médicaments** sur l’écran d’accueil. Une fois les données installées, la page compte trois onglets.

### Recherche par médicament

Tapez le nom d’un médicament, de marque ou générique, et Op BOREAL affiche les étiquettes de la FDA correspondantes : à quoi sert le médicament, la posologie, les mises en garde et les ingrédients, tels qu’ils figurent sur l’étiquette officielle du fabricant.

Les résultats sont **regroupés par ingrédient actif** plutôt qu’affichés en centaines de produits presque identiques. Une recherche sur un analgésique courant donne un groupe par ingrédient au lieu de chaque marque maison séparément, pour que vous voyiez entre quoi vous choisissez vraiment.

### Par situation

Partez du problème plutôt que du produit. Choisissez une ou plusieurs situations, comme une brûlure, de la fièvre ou de la diarrhée, et Op BOREAL énumère les médicaments dont l’étiquette de la FDA les couvre.

Si vous choisissez plus d’une situation, Op BOREAL cherche d’abord les médicaments qui les couvrent **toutes**, puis affiche les résultats pour chaque situation séparément. C’est utile quand vous avez plusieurs symptômes à la fois et que vous voulez un seul produit, s’il en existe un.

### Données de la FDA

Indique la provenance des données et leur état : téléchargées ou non, indexées ou non, et le nombre d’étiquettes chargées. C’est aussi là que vous relancez un téléchargement ou redémarrez l’indexation au besoin.

---

## Comparer deux médicaments

À partir de la page de détails d’un médicament, utilisez **Comparer les mises en garde des étiquettes** pour placer deux étiquettes côte à côte et lire ce que chacune indique.

Cette fonction place les sections de mises en garde des deux fabricants l’une à côté de l’autre. Elle ne calcule **pas** les interactions médicamenteuses et ne vous dira pas si une combinaison est sécuritaire. Savoir si deux médicaments peuvent être pris ensemble est justement le genre de question à poser à un pharmacien ou à un médecin.

---

## Garder les données à jour

Les étiquettes de la FDA changent avec le temps. Si vous avez activé les **mises à jour automatiques du contenu** (Paramètres → Rechercher des mises à jour), Op BOREAL vérifie périodiquement si openFDA a publié un ensemble de données plus récent et met la Référence des médicaments à jour de lui-même, comme pour votre autre contenu hors ligne.

Si les mises à jour automatiques sont désactivées, les données restent telles qu’elles étaient à l’installation, ce qui convient à un usage hors ligne. Vous pouvez toujours relancer le téléchargement à partir de l’onglet **Données de la FDA** pour obtenir les plus récentes.

---

## Un mot sur l’espace de stockage

Prévoyez de **8 à 10 Go** d’espace disque pour la Référence des médicaments après l’indexation, en plus du téléchargement de 1,7 Go. Vérifiez l’espace libre dans **Paramètres → Système** avant de commencer.
