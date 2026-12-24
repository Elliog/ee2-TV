# Conquerors data extraction

Builds `renderer/public/data/conquerors/conquerors.json` (troops, missions,
troop advantages) from the Path of Exile 2 game files, for the army widget.

```bash
cd tools/conquerors-data
npm ci
node extract.mjs --steam "/path/to/steamapps/common/Path of Exile 2"   # local install, read-only
node extract.mjs --patch <poe2 patch version>                          # GGG patch CDN, cached in .cache/
```

Reading uses [pathofexile-dat](https://github.com/SnosMe/poe-dat-viewer) (MIT)
and the community [dat-schema](https://github.com/poe-tool-dev/dat-schema) (MIT),
the same pipeline Exiled Exchange 2 uses for its item data. Game data belongs to
Grinding Gear Games.

## Portraits

`portraits` maps each troop's portrait to the feature the widget computes on
screen (`main/src/vision/army-portrait.ts`, imported as is through Node's
TypeScript stripping), here from the game's art read by
`main/src/vision/game-art.ts` (texture and rectangle from `art/uiimages1.txt`,
BC7 decoder), which the app also uses to show the portraits from the local
install. The widget recognises troops in battle windows and in the
reserve by nearest feature. Needs Node 23.6 or later.

## Column mapping

Most numeric columns of the Conquerors tables have no name in dat-schema yet,
so `extract.mjs` reads them by position. Every position below is checked
against known in-game values at the end of each run; a patch that moves a
column makes the run fail instead of writing wrong numbers.

| Table | Column (position) | Meaning | Checked against |
|---|---|---|---|
| ConquerorsTroopTypes | 1 | faction (row in ConquerorsFactions) | |
| | 6 | properties (rows in ConquerorsTroopProperties) | Ezomyte Soldier has BlocksRanged |
| | 8 | Army Power | Ezomyte Soldier = 4 |
| | 23 | rank (row in ConquerorsTroopVeterancy: Regular / Veteran / Elite) | `…GiantElite` = Elite |
| | 24 | Bastion recruit cost, Gold (0 = not recruitable there) | Ezomyte Soldier = 38 |
| | 12 | small monsters beside each troop (row in ConquerorsUnitTypes). How many is not in the files: `ESCORTS` in `extract.mjs` | Wardrum Kin: 144 life, 8 damage |
| ConquerorsUnitTypes | 3, 4 | Life, Damage | Ezomyte Soldier = 512, 26 |
| ConquerorsUnitTypes | 1 | The monster it fights as: MonsterVarieties, then MonsterTypes `Armour` | Ezomyte Soldier = 0, Karui Warrior = 25 |
| ConquerorsAtlasRecruits | 4 | Atlas recruit cost, Gold | Azak Spearfighter = 175 |
| ConquerorsMissions | 5, 6 | required Army Power, Supplies | Forest Outpost = 42, 10 |
| ConquerorsMissionEnemyTroops | 4 | troop count | Forest Outpost = 7, 8, 9 |
| | byte 16 | 1 = front row, 0 = back row (observed) | melee front, ranged back |
| | byte 17 | column 0–3 (observed) | |

Not exported, read by hand on 1.0.0c data (`ConquerorsTroopProperties`), and
modelled in `renderer/src/web/army-check/recommend.ts`:

| Column (position) | Meaning |
|---|---|
| 4 | area: 0 Adjacent, 1 Aligned, 2 the ally in front, -1 the troop itself |
| 5 | who it affects: 0 allies, 1 enemies |
| 6 | tag the effect is limited to (Melee for elemental empowerment) |
| 7 | damage element: 1 Cold, 2 Fire, 3 Lightning, 4 none |
| 8 | property granted (Invigorated, Inspired, Siphoned, Endurance, Intangible, Fire / Lightning Damage) |

The granted keywords are rows of the same table, and the same text as
`KeywordPopups`: Invigorated 100% more Damage, Inspired 50% more Damage,
Siphoned 50% less Life, Endurance 50% more Life. Adjacent is "directly in front
of, behind, left and right", Aligned "in a line in front of, behind, left and
right". Battles are fought in real time by monsters (`ConquerorsUnitTypes`
column 1 is a MonsterVariety, ranged troops cast a `ConquerorsRangedEffects`
skill): no table holds a battle formula.

Cross-checks done on 1.0.0c data: enemy Power computed as Σ count × troop Power
gives 96 (Forest Outpost) and 158 (Corrupted Hamlet), the values community
guides read from the mission screen; values match poe2db.tw.

## Not known yet

- `ConquerorsTroopAdvantages` (26 rows, troop → troop, plus a flag): exported
  as `strong` / `weak` / `flag`, but which side is the advantaged one and what
  the flag means are not verified.
- Veteran and Elite rows carry the same Power, life and damage as the Regular
  troop. `ConquerorsTroopVeterancy` (1.0.1, last column) reads "50% more Life
  and Damage" and "100% more Life and Damage"; the widget applies it
  (`rankFactor`). Whether the small monsters of a troop get it is unknown.
- `ConquerorsBalancePerMapTier`: column 0 is the map tier, 3 the Supplies, 4 the
  1800 floor of the enemy's Power. Column 1 went from 2051-7062 to 701-1256 in
  1.0.1; its meaning and the one of column 2 are unknown.
