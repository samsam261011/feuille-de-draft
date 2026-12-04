# Assistant de draft classé — conception

Date : 2026-12-04 · Version 3 (après relecture « réalité du jeu » et vérification sur données réelles, voir `day1-findings.md`) · Statut : en attente d'approbation

> **Mise à jour données réelles :** l'indice de rang par joueur est confirmé, et **les bans sont exposés par l'API** (`bannedBrawler` sur chaque joueur), avec les stats de chaque joueur (kills, dégâts…). Le taux de ban est donc mesurable et utilisé dans les conseils de ban. L'ordre des picks reste absent.

Nom du site : **provisoire**. « BrawlDraft » est déjà pris par un concurrent, et la politique de Supercell interdit le nom du jeu dans le nom de domaine. Le dossier du projet s'appelle `brawl-draft` en attendant.

## 1. Intention

Un site gratuit qui aide un joueur de Brawl Stars à choisir le brawleur qui a le plus de chances de gagner **en classé**, **à son niveau**.

Les outils existants (DeepDraft, MetaPick AI, DraftMeta, Brawl360, BrawlDraft) conseillent surtout d'après des parties de haut niveau (Masters et plus). Notre promesse : un brawleur fort chez les meilleurs joueurs peut être un mauvais choix pour un joueur Mythique. Le site compare **le même brawleur, sur la même map, face aux mêmes adversaires**, selon le niveau du joueur, et recommande ce qui gagne **au niveau de l'utilisateur**.

Le site est d'abord pour le porteur du projet et ses amis, puis pour n'importe quel joueur. On commence sur un hébergement gratuit.

**Promesse non négociable : de vraies stats.** Chaque chiffre affiché vient de parties réelles collectées par nous, avec la taille d'échantillon et le taux de pick visibles. Pas de chiffre inventé, pas de chiffre présenté comme fiable sans assez de données, et pas de classement entre deux choix dont l'écart n'est pas significatif.

## 2. Le classé tel qu'il est (vérifié le 2026-12-04)

| Rangs (indice) | Format | Ce que le joueur voit / fait |
|---|---|---|
| Bronze, Argent, Or (1–9) | 1 manche, pas de bans | Pick à l'aveugle face aux adversaires ; on voit les présélections de ses coéquipiers ; pas de doublon dans une équipe |
| Diamant (10–12) | 1 manche | Chaque joueur bannit 1 brawleur (22,5 s), bans de l'équipe adverse cachés, pas de doublon de ban dans une équipe ; puis pick à l'aveugle comme en dessous |
| Mythique (13–15) et plus : Légendaire 16–18, Masters 19–21, Pro 22 | BO3, un seul draft par série | Bans comme en Diamant ; pile ou face pour l'équipe qui commence ; ordre **B3, R3, R2, B2, B1, R1** (serpent 1-2-2-1), 22 s par pick ; **le capitaine (Elo le plus haut, ou l'hôte d'un groupe) pick en dernier** ; deux coéquipiers peuvent **échanger leur tour** (depuis nov. 2026) |

Autres règles : niveau 11 obligatoire à tous les rangs ; 12 brawleurs requis à partir de Diamant ; groupes d'amis possibles en dessous de Masters, **Masters et Pro uniquement en solo** ; chaque saison, **6 brawleurs d'essai gratuits au maximum** (cette saison : Frank, Bonnie, Mico, Max, Spike, Amber) jouables en classé ; un pool d'environ 24 maps par saison, mode et map tirés au hasard ; reset de saison de −2 rangs le 3e jeudi du mois (prochain : 17 déc. 2026).

Point à vérifier sur données réelles : s'il y a des égalités, est-ce bien un seul draft par série (mêmes 6 brawleurs sur les manches consécutives) ?

## 3. Objectifs

Le site a **trois modes d'assistant**, selon le rang :

1. **Bronze à Or : compléter l'équipe.** Le joueur saisit les présélections de ses coéquipiers ; le site recommande le brawleur qui complète le mieux l'équipe sur cette map, à ce niveau.
2. **Diamant : ban, puis compléter l'équipe.** Dès que la map est choisie, une liste ordonnée de bans (le joueur prend le premier encore libre, puisque ses coéquipiers bannissent aussi). Ensuite, même logique qu'en 1.
3. **Mythique et plus : draft complet en direct (deuxième écran, PC).** Le joueur saisit les bans révélés puis les picks dans l'ordre réel. Le site recommande en continu pour sa position, qui peut changer en cours de draft (échange de tour).

Communs aux trois :
- **Préparation avant de jouer** : pour chaque map du pool de la saison, les meilleurs brawleurs **à un niveau donné**, avec un signal « piège à ton niveau » (fort chez les Masters et plus, faible chez toi).
- **Compte du joueur** : avec son tag, le site recommande uniquement les brawleurs qu'il peut jouer (niveau 11 + les 6 d'essai de la saison), détecte son rang, et tient compte de son expérience sur chaque brawleur.
- **En groupe d'amis** : un joueur guide les autres ; le site recommande **tous les picks de son équipe**. Uniquement en mode « groupe » ; en solo, il ne recommande que le pick du joueur.
- **Fraîcheur** : les stats suivent la saison et les équilibrages.

## 4. Non-objectifs

- Pas de lecture automatique de l'écran du jeu, pas d'application mobile.
- Pas de comptes utilisateurs (le tag est gardé dans le navigateur).
- Pas d'historique personnel, de recap de saison, de tournois ni de chat IA.
- Pas de modes hors classé.
- Pas de monétisation au départ (la politique de Supercell autorise plus tard publicité et dons).

## 5. Anti-objectifs (échec même si « ça marche »)

- Afficher un pourcentage calculé sur trop peu de parties comme s'il était fiable.
- Classer A devant B alors que leur écart est du bruit.
- Mélanger les niveaux au point que le conseil redevienne « ce que jouent les meilleurs ».
- Présenter le taux de victoire d'un brawleur joué surtout par des spécialistes comme ce qu'obtiendra n'importe qui.
- Mélanger les données d'avant et d'après un équilibrage sans le dire.
- Recommander un brawleur que le joueur ne peut pas jouer, ou en cacher un qu'il peut jouer (essais gratuits).
- Être trop lent : la map se découvre au début du draft et il y a 22 s par pick. Tout doit se faire au clavier ou en 1–2 clics, avec annulation.
- Se faire couper l'accès à l'API, ou laisser la collecte s'arrêter en silence.

## 6. Contraintes techniques établies

- **API officielle** (`api.brawlstars.com/v1`), clé liée à une IP. Sans IP fixe : **proxy RoyaleAPI `https://bsproxy.royaleapi.dev`**, avec l'IP `45.79.218.79` autorisée sur la clé.
  - `/players/{tag}` : brawleurs possédés (niveau, gadgets, pouvoirs stars, équipements, trophées par brawleur, prestige).
  - `/players/{tag}/battlelog` : **~25 dernières parties**. Classé = `battle.type` **`soloRanked`** (et `teamRanked` s'il apparaît). **`ranked` = parties à trophées normales : à exclure.** Pour chaque joueur : tag, brawleur, niveau, et un indice de rang 1–22 présumé dans `brawler.trophies`.
  - `/brawlers` et `/rankings/{pays|global}/players` (classements **par trophées**, pas par rang classé).
  - Probablement absents : ordre des picks, bans, gadgets/pouvoirs/équipements joués. Le journal du jeu les montre depuis nov. 2026, donc **on inspecte le JSON brut le premier jour** pour voir si des champs sont apparus.
- **Pool de maps du classé** : déduit des parties collectées (l'API Brawlify n'a pas de rotation utilisable, et nous renvoie une erreur 403).
- **Hébergement** : site statique (Cloudflare Pages), une fonction Cloudflare Worker pour lire un tag, collecte planifiée sur GitHub Actions. Les tâches planifiées d'un dépôt public sont désactivées après 60 jours sans activité, et elles partent en retard : il faut une **alerte si aucune partie n'a été collectée depuis X heures**.
- **Politique de Supercell pour les fans** : non commercial (publicité et dons autorisés), mention exacte en bas de chaque page : « This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy. » Pas de « Brawl Stars » ni de nom de Supercell dans le domaine ou les comptes de réseaux sociaux.

## 7. Approches considérées

| Approche | Pour | Contre |
|---|---|---|
| **A. Collecte maison + site statique** (retenue) | Gratuit, rapide, contrôle total du découpage par niveau | Quelques jours de collecte avant des stats fiables ; les combinaisons fines manquent de données |
| B. Reprendre les stats d'autres sites | Démarrage immédiat | Dépendance, pas notre découpage par niveau, risque juridique |
| C. Vrai serveur + base de données | Souple | Offres gratuites limitées, plus de maintenance |

**Choix du porteur : A**, avec l'exigence d'une collecte fiable et suffisante.

## 8. Conception

### 8.1 Collecte

**Trouver des joueurs à tous les niveaux.**
- Graines : classements par trophées (global et par pays) **et** membres de clubs à trophées modestes, pour atteindre Bronze–Or.
- Boule de neige : chaque partie classée apporte 5 autres tags, mis en file avec leur dernier indice de rang connu.
- **Échantillonnage stratifié** : quota de parties par tranche de rang ; les tranches sous-représentées sont interrogées en priorité.
- Fréquence par joueur adaptée à son activité (pour ne rien perdre avec la limite de 25 parties).
- **Budget** *(décision du porteur)* : gratuit avec le proxy au départ ; si le volume ne suffit pas, petit serveur avec IP fixe (~4–5 €/mois, accepté). Le collecteur tourne à l'identique sur les deux.
- Limites de l'API : débit plafonné et configurable, reprise avec attente croissante, arrêt propre.
- Alerte « collecte arrêtée » (voir §6).

**Rendre chaque partie fiable.**
- Garder `soloRanked` (+ `teamRanked`), jamais `ranked`.
- **Dédoublonnage** : clé = `battleTime` + tags des 6 joueurs triés.
- **Reconstruire les séries BO3** (mêmes 6 tags, même map, horodatages consécutifs). Les manches d'une série ne sont pas indépendantes : on compte le **résultat de la série** (ou chaque manche pondérée par 1/nombre de manches), et les intervalles en tiennent compte.
- Écarter les parties incomplètes (moins de 6 joueurs, bots) ; **les égalités sont exclues** partout de la même façon ; écarter si possible les durées anormalement courtes (abandons), une fois un seuil trouvé sur les données.
- **Niveau d'une partie** = **médiane** des indices de rang des 6 joueurs. Les lobbies qui s'étalent sur plus d'une tranche sont écartés ou moins pondérés. *Plan B (choix de Claude)* si l'indice de rang par partie est absent : rang du joueur au moment de la collecte, en écartant les parties de plus de 48 h.
- **Plafond par joueur** : un même joueur ne peut pas peser plus de N parties dans une case. Ça limite l'effet des spécialistes, des comptes boostés et des comptes de triche (Supercell en a banni plus de 4 000 en nov. 2026). Les comptes aux séries ou aux sauts de rang extrêmes sont écartés.
- Champs conservés sur chaque partie : solo/groupe, pays ou région quand il est connu, jours depuis le début de la saison, période d'équilibrage, et les données de compte disponibles (trophées du brawleur, prestige) pour un échantillon de joueurs.
- **Début de saison** : pendant ~7 jours après chaque reset, des joueurs forts se retrouvent plus bas qu'à leur vrai niveau. Ces parties sont **moins pondérées** dans les stats par niveau.
- **Périodes d'équilibrage** *(décision du porteur)* : les brawleurs non modifiés gardent leurs stats ; les brawleurs modifiés repartent de zéro et, tant qu'ils manquent de parties, le site montre leurs anciennes stats avec l'avertissement « avant le patch ». Même règle pour les contres et synergies qui les impliquent. Dates et brawleurs modifiés dans un fichier de configuration ; une tâche (Firecrawl) surveille les notes de mise à jour officielles et prévient.
- **Solo et groupe** *(choix de Claude)* : mélangés au départ, mais le type est conservé. On vérifie l'écart (les groupes se coordonnent mieux, ce qui gonfle les synergies) et on sépare si besoin.
- Parties brutes dédoublonnées stockées (compactes, par jour) pour pouvoir tout recalculer.

### 8.2 Calcul des stats

**Tranches de niveau** : Bronze–Or, Diamant, Mythique, Légendaire, **Masters+** (Masters et Pro ensemble : Pro est trop rare). Tranches fusionnées tant que les données manquent.

Calculé par période et par tranche :
- **Map × brawleur** : taux de victoire **et taux de pick**, toujours affichés ensemble.
- **Contres et synergies** : écart au taux normal du brawleur, calculés **au niveau du mode** (tranches voisines fusionnées si besoin), et au niveau de la map seulement là où il y a assez de parties.
- **Piège à ton niveau** : écart entre la tranche du joueur et **Masters+**.
- **Expérience** : quand les données de compte sont disponibles (trophées du brawleur, prestige), taux de victoire « joueurs expérimentés » contre « joueurs qui ne le jouent pas d'habitude ». Ça sert à repérer les brawleurs difficiles dont le taux est gonflé par les spécialistes.
- **Brawleurs d'essai de la saison** : signalés, car beaucoup de gens les jouent sans les maîtriser.

**Fiabilité statistique (règles expliquées sur le site) :**
- **Lissage vers le niveau parent** du repli (map → mode → toutes tranches), **pas vers 50 %**. Rapprocher de 50 % rabaisserait à tort les brawleurs vraiment forts.
- Intervalles de confiance qui tiennent compte des séries BO3. Sous un seuil, le chiffre est grisé avec « pas assez de parties ».
- **Repli hiérarchique** affiché : on indique toujours de quel niveau vient un chiffre.
- **Pas de classement dans le bruit** : quand les intervalles de deux choix se chevauchent, le site les présente comme équivalents (« à égalité, choisis celui que tu maîtrises »).
- Les écarts de contre sont présentés comme des **associations**, pas des causes. Le meilleur joueur pick en dernier et choisit souvent un contre, donc une partie de l'écart vient du joueur. Quand c'est possible, on compare le rang de chaque joueur à celui de son lobby pour corriger ce biais.

Sortie : fichiers JSON compacts par tranche, publiés avec le site après chaque calcul.

### 8.3 Recommandation (dans le navigateur)

Le moteur tourne dans le navigateur à partir des fichiers de stats : réponse instantanée, aucun coût serveur.

**Saisie par le joueur (décision du porteur)** : c'est le joueur qui remplit quelle équipe commence, les bans et chaque pick dans l'ordre. Le site suit l'ordre B3, R3, R2, B2, B1, R1, sait quand c'est au tour du joueur et affiche pour chaque choix possible son % de victoire à son niveau (map, bans, adversaires et alliés connus). Les pourcentages ne dépendent pas de la position (l'API ne la donne pas) ; la position agit sur le score.

**Entrées** : mode d'assistant (déduit du rang), map, niveau, solo ou groupe, bans connus, picks dans l'ordre, position du joueur (modifiable à tout moment), brawleurs jouables et expérience du joueur (si tag).

**Score d'un candidat** = combinaison de :
- force sur la map à ce niveau ;
- contres face aux adversaires déjà choisis ;
- synergie avec les alliés déjà choisis, **avec un poids plus faible en solo** (les coéquipiers ne suivent pas forcément) ;
- **confort / maîtrise** : bonus selon l'expérience du joueur sur ce brawleur (trophées, prestige) ; pénalité pour un brawleur difficile qu'il n'a presque jamais joué ;
- **position de pick (Mythique et plus)** :
  - premier pick (B3) : fort et **difficile à contrer** (pénalité selon ses pires contres encore disponibles) ;
  - picks du milieu : équilibre entre contre et sécurité ;
  - dernier pick (souvent le capitaine) : priorité au contre des 3 adversaires connus et à la synergie.
  Par défaut, un joueur solo n'est pas supposé dernier, sauf s'il est le plus haut classé. Un bouton permet de changer sa position en un clic (échange de tour).

**Bans** : liste ordonnée (dès que la map est saisie), score = force au-dessus de la moyenne × fréquence × menace pour les choix probables du joueur. Le site précise que **le taux de ban n'est pas mesurable** (l'API ne donne pas les bans) et que le joueur prend le premier ban encore libre.

**Sortie** : 3 à 5 choix, avec pour chacun une raison courte (« contre Tara +6 », « fort sur cette map à ton niveau », « tu le maîtrises »), le chiffre, son échantillon, le taux de pick et l'indication « à égalité » quand c'est le cas. Alerte « piège à ton niveau ».

**Validation** : on garde de côté les parties les plus récentes (séparées par date et par tranche). On vérifie que le score prédit mieux que le taux par map, que ses probabilités sont bien calibrées, et que suivre la recommandation va avec plus de victoires. On publie la taille de l'effet sur la page Méthode, même si elle est modeste : le draft n'explique qu'une partie du résultat.

### 8.4 Compte du joueur

- Tag (gardé dans le navigateur) → Worker → proxy → `/players/{tag}` et `/battlelog`.
- Brawleurs jouables : niveau 11 **+ les 6 brawleurs d'essai de la saison** (liste en configuration).
- Rang : depuis sa partie classée la plus récente ; modifiable à la main. Le rang choisit le mode d'assistant.
- Expérience par brawleur : trophées du brawleur, prestige.
- Gadgets, pouvoirs stars, équipements débloqués : affichés à titre d'information, **sans statistiques** (on ne sait pas ce qui est joué en partie, sauf si le JSON du premier jour montre de nouveaux champs).

### 8.5 Pages

1. **Draft (accueil)** : choix de la map parmi le pool de la saison (un clic, ou 2–3 lettres) ; rang, solo/groupe ; grille de brawleurs triée par taux de pick sur cette map, avec recherche au clavier ; saisie des bans puis des picks dans l'ordre ; annulation ; recommandations à côté. Pensée pour un PC à côté du téléphone, utilisable **entièrement au clavier**.
2. **Préparation par map** : meilleurs brawleurs à un niveau choisi, comparaison avec Masters+, contres principaux, taux de pick.
3. **Méthode** : collecte, calculs, limites (taux de ban non mesurable, associations et non causes), nombre de parties par tranche, dernière mise à jour, résultats de validation.

Mention Supercell en bas de chaque page. Français d'abord, prêt pour l'anglais.

## 9. Décidé par le porteur

- Option A.
- Différence clé : conseil selon le niveau du joueur, saisie en direct dans l'ordre des bans et des picks, prise en compte de la position de pick.
- Deux usages : avant de jouer et pendant le draft (PC en deuxième écran).
- Cible : le porteur et ses amis, puis tous les joueurs ; hébergement gratuit au départ.
- En dessous des rangs avec draft : conseil d'après les picks des coéquipiers.
- Exigence : des stats réelles et fiables.
- Après un équilibrage : stats gardées pour les brawleurs non modifiés, anciennes stats signalées pour les modifiés.
- Petit serveur payant (~4–5 €/mois) accepté si le gratuit ne suffit pas.
- En groupe d'amis, un joueur guide les autres : le site recommande tous les picks de l'équipe.

## 10. Choix faits par Claude (à corriger si besoin)

- Trois modes d'assistant selon le rang (conséquence du vrai format du classé).
- Rang détecté depuis le tag ; plan B si l'indice de rang par partie est absent.
- Niveau d'une partie = médiane du lobby ; tranche Masters+ ; reset de saison moins pondéré.
- Séries BO3 reconstruites ; plafond par joueur ; lissage vers le niveau parent ; contres au niveau du mode ; pas de classement dans le bruit.
- Terme de confort/maîtrise ; synergie moins pondérée en solo ; position de pick modifiable.
- Solo et groupe mélangés au départ.
- Hébergement Cloudflare + GitHub Actions + proxy RoyaleAPI, avec alerte de collecte.
- Moteur dans le navigateur ; pas de comptes ; français d'abord ; nom provisoire.
- Firecrawl sert à surveiller les notes de patch, pas à récupérer les stats.

## 11. Laissé au constructeur

- Langage et framework (TypeScript recommandé partout).
- Format et lieu de stockage des parties brutes (gratuit, recalcul possible).
- Seuils, plafonds, poids du score, fréquences d'interrogation : à régler sur les données réelles.
- Design visuel (une démo sera proposée avec Hallmark).

## 12. Extension v2 (décidée par le porteur le 2026-12-05)

1. **Maîtrise des joueurs collectés** : le collecteur lit le profil de chaque joueur lu (au plus 1 fois / 24 h) et garde, pour les brawleurs joués en classé, trophées et prestige (`data/raw/<jour>-mastery.jsonl`). Seuil « maîtrise » (configurable) : prestige ≥ 1 ou trophées ≥ 750. Chaque case map × brawleur × tranche a un taux « maîtrise » et un taux « découverte », lissés vers le taux global de la case. Le conseil utilise le taux qui correspond au joueur (son propre prestige / trophées).
2. **Repères de jeu** : moyennes par map × brawleur × tranche de kills, morts, dégâts infligés et reçus, soins, stat du mode (buts, gemmes…), depuis `stats` de chaque joueur dans le battle log.
3. **Mes stats (onglet « Mon profil »)** : base Cloudflare D1. Chaque tag saisi est suivi ; ses parties classées sont enregistrées à chaque consultation et rafraîchies toutes les heures par un Worker planifié. Affichage : saison (parties, %, rang), par brawleur et par map, avec ses moyennes comparées à celles de sa tranche. Dans le draft : « toi : N parties, X % » ; à partir de 10 parties, son taux personnel (lissé vers le taux de sa tranche) entre dans le score.
4. **Débloqué** : pour chaque brawleur conseillé, gadgets / pouvoirs stars / équipements / hypercharges débloqués (x sur y), sans pourcentage (l'API ne dit pas ce qui est joué).
5. **Présentation** : une phrase claire par conseil, détails dessous, une ligne d'explication en haut de page.

Limites : maîtrise et repères ne s'accumulent qu'à partir de cette version ; la lecture des profils ralentit la collecte.
