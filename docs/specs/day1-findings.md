# Vérification sur données réelles — 2026-12-04

Échantillon : battle logs des 15 meilleurs joueurs FR par trophées (374 parties, dont 43 `soloRanked`).

- `battle.type` observés : `ranked` (311, parties à trophées), `friendly` (20), `soloRanked` (43). Pas de `teamRanked` dans l'échantillon.
- **Indice de rang confirmé** : en `soloRanked`, `teams[][].brawler.trophies` vaut 11–20 (= indice de rang 1–22, par joueur et par partie). Le plan B n'est pas nécessaire.
- **Bans exposés** : chaque joueur a `bannedBrawler {id, name}` → le taux de ban est **mesurable**, contrairement à ce que supposait la spec.
- **Stats par joueur** : `stats.{kills, deaths, damageDealt, healing, damageTaken, modeStat{type,value}}`.
- `event.modeId` présent ; `starPlayer` parfois absent.
- **Ordre des picks : absent** (pas de champ). L'ordre des joueurs dans `teams` reste à étudier (correspond-il aux positions ?), sans le supposer.
- Les meilleurs joueurs par trophées jouent peu en classé (11 % de leurs parties) : la boule de neige à partir des adversaires/coéquipiers du classé est indispensable.

## Format par rang (880 parties soloRanked, boule de neige depuis le top FR)
- Diamant : 186 parties, 100 % avec bans, **toujours 1 manche** → bans puis picks à l'aveugle (confirme la spec).
- Mythique (600) et Légendaire (93) : 100 % avec bans, séries de 2–3 manches avec mêmes 6 joueurs et mêmes brawleurs → BO3, un seul draft par série (confirmé).
- Reconstruction des séries par (map + 6 tags + brawleurs) fonctionne.
