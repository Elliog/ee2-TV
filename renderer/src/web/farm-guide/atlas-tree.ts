// Pieces of the atlas tree of patch 1.0 (poe2db.tw/data/atlas-skill-tree), and its passives
// with a choice that the farm guide uses.
import { atlasIcon } from "./profiles";

/** SVG paths in the tree's own units; the dots are lines of no length. */
interface Tree {
  links: string;
  dots: string;
  notables: string;
}

export const ATLAS_TREES = {
  Abyss: {
    links:
      "M3274 -4826L3057 -4828M3274 -4826L3489 -4826M4333 -5907L4333 -5534M4333 -5907L4126 -6114M3489 -5812L3252 -5714M3489 -5812L3489 -6026M3824 -5477L3726 -5240M3824 -5477L3726 -5714M4169 -5860L3962 -6068M4169 -5860L4169 -5658M3154 -5477L3252 -5240M3154 -5477L3252 -5714M2644 -5534L2644 -5241M2644 -5534L2644 -5827M3726 -5240L3489 -5142M3489 -5477L3604 -5592M2851 -5034L2644 -5241M2851 -5034L3057 -4828M3093 -6068L2854 -5827M4169 -5658L4169 -5405M2854 -5827L2644 -5827M4126 -5034L4333 -5241M4126 -5034L3919 -4826M4169 -5405L4333 -5241M3726 -5714L3489 -5812M3726 -5714L3604 -5592M3138 -6322L3373 -6322M3138 -6322L2851 -6034M3919 -6322L4126 -6114M2644 -5827L2851 -6034M3373 -6322L3608 -6322M4333 -5241L4333 -5534M3704 -4826L3489 -4826M3704 -4826L3919 -4826M3489 -5142L3489 -4826",
    dots: "M3274 -4826h0M3489 -5812h0M3824 -5477h0M4169 -5860h0M3154 -5477h0M2644 -5534h0M2851 -5034h0M2854 -5827h0M4126 -5034h0M4169 -5405h0M3604 -5592h0M3373 -6322h0M3704 -4826h0M3489 -5142h0M4333 -5534h0M4126 -6114h0M2851 -6034h0M3489 -4826h0",
    notables:
      "M3489 -6026h0M3252 -5240h0M4333 -5907h0M3919 -4826h0M3726 -5240h0M3962 -6068h0M3489 -5477h0M3093 -6068h0M4169 -5658h0M2644 -5241h0M3726 -5714h0M3138 -6322h0M3919 -6322h0M2644 -5827h0M3057 -4828h0M4333 -5241h0M3608 -6322h0M3252 -5714h0",
  },
  Breach: {
    links:
      "M-3144 -615L-3175 -902M-3144 -615L-3492 -282M-3433 -1127L-3447 -878M-2942 -735L-2829 -527M-2942 -735L-2843 -973M-2586 -892L-2829 -527M-2586 -892L-2597 -1200M-2893 -1368L-3175 -902M-2893 -1368L-2965 -1729M-3111 -1428L-3223 -1181M-3564 -1209L-3447 -878M-3564 -1209L-3632 -1452M-3891 -417L-3938 -724M-3891 -417L-3492 -282M-2829 -527L-3129 -351M-3793 -975L-3938 -724M-3793 -975L-3860 -1198M-3454 -1854L-3523 -1622M-3362 -1434L-3523 -1622M-3362 -1434L-3433 -1127M-4176 -1394L-4142 -1161M-4176 -1394L-4076 -1626M-3129 -351L-3492 -282M-3991 -944L-3938 -724M-3991 -944L-4142 -1161M-4148 -789L-4257 -962M-4148 -789L-3938 -724M-3558 -592L-3492 -282M-3558 -592L-3447 -878M-3175 -902L-3223 -1181M-3914 -1459L-3860 -1198M-3914 -1459L-3793 -1733",
    dots: "M-3144 -615h0M-3523 -1622h0M-3433 -1127h0M-3492 -282h0M-2942 -735h0M-2586 -892h0M-2893 -1368h0M-3564 -1209h0M-3891 -417h0M-3793 -975h0M-4176 -1394h0M-3129 -351h0M-3991 -944h0M-4148 -789h0M-3558 -592h0M-3914 -1459h0M-3223 -1181h0",
    notables:
      "M-3938 -724h0M-3632 -1452h0M-3111 -1428h0M-2829 -527h0M-3454 -1854h0M-3362 -1434h0M-2597 -1200h0M-4257 -962h0M-3175 -902h0M-2965 -1729h0M-2843 -973h0M-4142 -1161h0M-4076 -1626h0M-3447 -878h0M-3860 -1198h0M-3793 -1733h0",
  },
  Expedition: {
    links:
      "M3687 -2446L3746 -2994M2681 -2504L2519 -2723M3060 -3408L3115 -3691M3060 -3408L3207 -3139M4315 -2725L4206 -3019M4315 -2725L4229 -2466M3309 -2585L2978 -2459M3309 -2585L3549 -2797M3876 -3619L3404 -3336M2978 -2459L2681 -2504M3404 -3336L3477 -3066M3549 -2797L3477 -3066M3568 -4081L3701 -3848M3568 -4081L3338 -3963M3477 -3066L3746 -2994M3477 -3066L3674 -3264M3477 -3066L3207 -3139M3477 -3066L3235 -2927M2769 -3220L3235 -2927M3995 -2581L4229 -2466M3338 -3963L3115 -3691M2799 -2821L2519 -2723M3981 -3271L3674 -3264M3981 -3271L4206 -3019",
    dots: "M2519 -2723h0M3235 -2927h0M4229 -2466h0M2978 -2459h0M3404 -3336h0M3549 -2797h0M3568 -4081h0M3477 -3066h0M3746 -2994h0M3115 -3691h0M3674 -3264h0M3207 -3139h0M4206 -3019h0",
    notables:
      "M3687 -2446h0M3701 -3848h0M2681 -2504h0M3060 -3408h0M4315 -2725h0M3309 -2585h0M3876 -3619h0M2769 -3220h0M3995 -2581h0M3338 -3963h0M2799 -2821h0M3981 -3271h0",
  },
  Atlas: {
    links:
      "M988 -894L813 -1069M664 -1565L571 -1181M664 -1565L813 -1069M664 -1565L490 -1953M819 -686L2 -467M819 -686L813 -1069M-655 -4245L-655 -4627M-655 -4245L-655 -3863M171 -931L2 -467M171 -931L169 -1295M659 -3863L659 -3481M659 -3863L659 -4245M659 -3863L994 -4245M659 -3863L324 -4245M659 -3863L2 -3863M659 -3863L993 -3863M-443 -2976L-655 -3099M825 -1953L664 -1565M825 -1953L495 -2329M511 -2951L659 -3099M994 -5009L659 -4627M994 -5009L659 -5391M664 -2717L414 -2717M664 -2717L495 -2329M664 -2717L994 -3099M664 -2717L659 -3099M-486 -1953L-660 -1565M-486 -1953L-491 -2329M324 -5009L659 -4627M324 -5009L659 -5391M324 -5009L155 -5179M-821 -1953L-660 -1565M-821 -1953L-491 -2329M-657 -5009L-655 -4627M-657 -5009L-658 -5391M659 -5009L659 -4627M659 -5009L659 -5391M495 -2329L155 -1953M495 -2329L2 -2717M495 -2329L490 -1953M-900 -2717L-660 -2717M2 -5520L659 -5391M2 -5520L-658 -5391M-660 -1565L-567 -1181M-660 -1565L-808 -1069M2 -467L575 -798M2 -467L-571 -798M2 -467L-815 -686M2 -467L-166 -931M994 -3099L659 -3481M994 -3099L993 -3344M575 -798L571 -1181M-153 -5179L-322 -5009M169 -3344L169 -3099M659 -4627L993 -4627M659 -4627L2 -4627M659 -4627L659 -4245M659 -4627L994 -4245M659 -4627L324 -4245M6 -4368L2 -4627M659 -3481L169 -3099M659 -3481L659 -3099M659 -3481L2 -3633M-989 -4627L-655 -4627M-989 -3863L-655 -3863M169 -3099L317 -2951M169 -3099L2 -2717M-393 -1008L-567 -1181M-655 -3481L-990 -3099M-655 -3481L-655 -3099M-655 -3481L-165 -3099M-655 -3481L-655 -3863M-655 -3481L2 -3633M-322 -5009L-655 -4627M-322 -5009L-658 -5391M-655 -4627L-990 -4245M-655 -4627L2 -4627M-655 -4627L-992 -5009M-655 -4627L-320 -4245M-338 -1468L-165 -1295M-990 -4245L-655 -3863M-990 -3099L-660 -2717M-655 -3099L-660 -2717M-571 -798L-567 -1181M-165 -3344L-165 -3099M2 -4627L-181 -4810M2 -4627L186 -4810M2 -1565L-165 -1295M2 -1565L169 -1295M2 -1565L155 -1953M2 -1565L-151 -1953M-165 -1295L-166 -931M571 -1181L399 -1009M-165 -3099L2 -2717M-992 -5009L-658 -5391M-655 -3863L2 -3863M-655 -3863L-320 -4245M-660 -2717L-491 -2329M169 -1295L342 -1468M-243 -2717L2 -2717M-808 -1069L-980 -898M-808 -1069L-815 -686M-491 -2329L-151 -1953M-491 -2329L2 -2717",
    dots: "M414 -2717h0M511 -2951h0M-900 -2717h0M2 -467h0M317 -2951h0M-243 -2717h0",
    notables:
      "M-320 -4245h0M988 -894h0M664 -1565h0M819 -686h0M-655 -4245h0M994 -4245h0M813 -1069h0M-980 -898h0M-815 -686h0M-166 -931h0M490 -1953h0M171 -931h0M659 -3863h0M-443 -2976h0M825 -1953h0M994 -5009h0M664 -2717h0M-486 -1953h0M324 -5009h0M-821 -1953h0M-657 -5009h0M659 -5009h0M495 -2329h0M2 -5520h0M-660 -1565h0M994 -3099h0M575 -798h0M-153 -5179h0M169 -3344h0M659 -4627h0M659 -5391h0M6 -4368h0M659 -3481h0M993 -4627h0M-989 -4627h0M-989 -3863h0M169 -3099h0M-393 -1008h0M-655 -3481h0M-322 -5009h0M-655 -4627h0M-338 -1468h0M-990 -4245h0M-990 -3099h0M-655 -3099h0M-571 -798h0M155 -5179h0M-165 -3344h0M2 -4627h0M2 -1565h0M-165 -1295h0M571 -1181h0M-165 -3099h0M659 -4245h0M-992 -5009h0M-655 -3863h0M-660 -2717h0M169 -1295h0M659 -3099h0M155 -1953h0M324 -4245h0M-181 -4810h0M399 -1009h0M2 -3633h0M-567 -1181h0M-658 -5391h0M2 -3863h0M-808 -1069h0M-491 -2329h0M993 -3863h0M-151 -1953h0M342 -1468h0M993 -3344h0M186 -4810h0M2 -2717h0",
  },
  Ritual: {
    links:
      "M-2640 -5671L-2996 -5533M-2640 -5671L-2517 -5954M-3664 -5389L-3482 -5284M-3664 -5389L-3716 -5611M-4155 -5721L-3966 -5533M-4155 -5721L-4209 -5972M-3989 -5973L-3989 -5797M-2882 -6069L-2863 -5811M-2863 -5811L-2996 -5533M-3481 -4840L-3764 -5244M-3481 -4840L-3481 -5088M-3481 -4840L-3198 -5244M-3716 -6068L-3716 -5843M-3989 -5797L-3966 -5533M-3482 -5784L-3482 -5536M-2686 -5929L-2996 -5533M-2686 -5929L-2870 -6325M-4228 -5412L-4491 -5528M-4228 -5412L-3966 -5533M-4394 -5972L-4328 -5671M-4394 -5972L-4277 -6216M-3764 -5244L-3966 -5533M-3481 -5088L-3482 -5284M-3716 -5843L-3716 -5611M-3962 -6372L-4277 -6216M-3250 -5841L-3247 -5610M-3250 -5841L-3250 -6066M-3247 -5610L-3077 -5780M-3247 -5610L-3300 -5389M-3077 -5780L-3077 -5956M-3482 -5284L-3482 -5536M-3482 -5284L-3300 -5389M-2996 -5533L-3198 -5244M-2996 -5533L-2737 -5412M-3966 -5533L-4328 -5671M-2495 -5528L-2737 -5412",
    dots: "M-3198 -5244h0M-2737 -5412h0M-4277 -6216h0M-2640 -5671h0M-3664 -5389h0M-4155 -5721h0M-2863 -5811h0M-3481 -4840h0M-3989 -5797h0M-2686 -5929h0M-4228 -5412h0M-3764 -5244h0M-3481 -5088h0M-3716 -5843h0M-3250 -5841h0M-3077 -5780h0M-3482 -5536h0M-3300 -5389h0M-4328 -5671h0",
    notables:
      "M-3989 -5973h0M-2882 -6069h0M-3716 -6068h0M-3482 -5784h0M-4394 -5972h0M-3962 -6372h0M-3247 -5610h0M-3482 -5284h0M-2996 -5533h0M-4491 -5528h0M-3716 -5611h0M-2870 -6325h0M-3250 -6066h0M-2517 -5954h0M-3966 -5533h0M-3077 -5956h0M-2495 -5528h0M-4209 -5972h0",
  },
  Delirium: {
    links:
      "M-2646 -3403L-2827 -3141M-3803 -3343L-3716 -3019M-3803 -3343L-3647 -3546M-3312 -3546L-3352 -3732M-3312 -3546L-3156 -3343M-2647 -3954L-2459 -3628M-2647 -3954L-2856 -4146M-3636 -3214L-3479 -3338M-3636 -3214L-3803 -3343M-2459 -3628L-2393 -3256M-3323 -3214L-3479 -3338M-3323 -3214L-3156 -3343M-2393 -3256L-2827 -3141M-2906 -2925L-3479 -2594M-2906 -2925L-2827 -3141M-4052 -2925L-3479 -2594M-4052 -2925L-4131 -3141M-2747 -3679L-2646 -3403M-3607 -3732L-3647 -3546M-3479 -2594L-3716 -3019M-3479 -2594L-4023 -2608M-3479 -2594L-3242 -3019M-3479 -2594L-2935 -2608M-4311 -3954L-4500 -3628M-4311 -3954L-4102 -4146M-4312 -3403L-4212 -3679M-4312 -3403L-4131 -3141M-4246 -2899L-4023 -2608M-4500 -3628L-4565 -3256M-4565 -3256L-4131 -3141M-3156 -3343L-3242 -3019M-2712 -2899L-2935 -2608",
    dots: "M-2646 -3403h0M-3312 -3546h0M-2647 -3954h0M-3636 -3214h0M-3323 -3214h0M-2393 -3256h0M-2906 -2925h0M-4052 -2925h0M-3479 -2594h0M-4311 -3954h0M-4312 -3403h0M-4565 -3256h0M-3716 -3019h0M-4023 -2608h0M-3242 -3019h0M-2935 -2608h0M-3647 -3546h0",
    notables:
      "M-3803 -3343h0M-2459 -3628h0M-3479 -3338h0M-2747 -3679h0M-3607 -3732h0M-3352 -3732h0M-2827 -3141h0M-4246 -2899h0M-4500 -3628h0M-2856 -4146h0M-4212 -3679h0M-3156 -3343h0M-2712 -2899h0M-4131 -3141h0M-4102 -4146h0",
  },
} satisfies Record<string, Tree>;

export interface AtlasPassive {
  tree: keyof typeof ATLAS_TREES;
  x: number;
  y: number;
  /** In the game's order: a choice is its place here, from 1. */
  options: string[];
}

export const ATLAS_PASSIVES: Record<string, AtlasPassive> = {
  "Balance of Power": {
    tree: "Abyss",
    x: 3489,
    y: -6026,
    options: ["Amanamu", "Kurgal", "Ulaman", "Any Faction"],
  },
  "Breeding Program": {
    tree: "Breach",
    x: -3938,
    y: -724,
    options: [
      "Lavish Wombgifts",
      "Ornate Wombgifts",
      "Banded Wombgifts",
      "Signet Wombgifts",
    ],
  },
  "Calculated Investment": {
    tree: "Expedition",
    x: 2799,
    y: -2821,
    options: [
      "25% chance Verisium Remnants count as affected by a Power Rune",
      "5% increased Experience from Monsters per Runic Modifier",
      "1% increased Quantity of Items dropped by Monsters per Runic Modifier",
    ],
  },
  "Cultivate the Sea": {
    tree: "Expedition",
    x: 3701,
    y: -3848,
    options: ["Water", "Mountain", "Grass", "Forest", "Swamp", "Desert"],
  },
  "Desert Mastery": {
    tree: "Atlas",
    x: 324,
    y: -4245,
    options: [
      "20% chance base Regal Orbs drop as Alchemy Orbs",
      "20% chance Alchemy Orbs drop as base Regal Orbs",
      "10% increased Effectiveness of Monsters",
    ],
  },
  "Double or Nothing": {
    tree: "Expedition",
    x: 3338,
    y: -3963,
    options: [
      "25% chance to add an additional Runic Modifier",
      "Will not add Runic Modifiers",
      "Adds a single Runic Modifier (no change)",
    ],
  },
  "Forest Mastery": {
    tree: "Atlas",
    x: 994,
    y: -4245,
    options: [
      "60% increased chance to find Uncut Gems",
      "60% increased chance to find Lineage Supports",
      "18% increased Rare Monsters",
    ],
  },
  "History of the Precursors": {
    tree: "Atlas",
    x: 2,
    y: -4627,
    options: [
      "An additional Tablet may be used, Tablets have 25% reduced effect",
      "5 Powerful Map Bosses empower the Citadel Boss",
      "Every second map gathers a Fragment of Precursor Power",
    ],
  },
  "Invigorated Sacrifices": {
    tree: "Ritual",
    x: -3716,
    y: -6068,
    options: [
      "5% reduced Tribute penalty of revived monsters",
      "50% increased Altar Damage, 10% more Favours",
      "Revived monsters are tougher, 50% reduced Tribute penalty",
    ],
  },
  "Lord of the Pit": {
    tree: "Abyss",
    x: 2644,
    y: -5241,
    options: [
      "Abyss Pits are scattered throughout Areas with Abysses",
      "Abyssal Monsters have 10% increased Effectiveness for each closed Pit, up to 100%",
      "Abysses have a 20% chance to contain an additional Abyss",
    ],
  },
  "Mountain Mastery": {
    tree: "Atlas",
    x: -990,
    y: -4245,
    options: [
      "60% increased Quantity of Tablets found",
      "60% increased Quantity of Runes found",
      "8% increased Rarity of Items found",
    ],
  },
  "Nemesis Rising": {
    tree: "Atlas",
    x: 2,
    y: -2717,
    options: [
      "25% increased Effectiveness of Rare Monsters",
      "50% increased chance of Monster Modifiers",
      "75% increased chance of an Additional Rare Monster",
      "15% increased Rarity of Items from Rare Monsters",
    ],
  },
  "Overlord's Domain": {
    tree: "Atlas",
    x: 659,
    y: -3481,
    options: [
      "1 additional Essence",
      "A Summoning Circle",
      "1 additional Rogue Exile",
    ],
  },
  "Recurring Nightmares": {
    tree: "Delirium",
    x: -3479,
    y: -3338,
    options: [
      "Maps within the Delirium Fog have +30% additional Deliriousness",
      "Delirium Fog spreads to +4 additional Maps",
    ],
  },
  "Shape the Chains": {
    tree: "Breach",
    x: -4076,
    y: -1626,
    options: [
      "30% increased Effectiveness of Rare Breach Monsters",
      "Breaches have 20% reduced Pack Size, 20% increased Effectiveness of Breach Monsters",
      "Breaches have 15% increased Pack Size",
    ],
  },
  "Sole Purpose": {
    tree: "Breach",
    x: -3454,
    y: -1854,
    options: [
      "100% increased damage of skills created",
      "50% increased number of skills created",
    ],
  },
  "Steady Development": {
    tree: "Expedition",
    x: 3981,
    y: -3271,
    options: ["Remnant", "Explosive"],
  },
  "The Chosen Path": {
    tree: "Atlas",
    x: 2,
    y: -3633,
    options: [
      "Strongboxes",
      "Shrines",
      "Azmeri Spirits",
      "Rogue Exiles",
      "Essences",
      "Summoning Circles",
    ],
  },
  "The Journey Ahead": {
    tree: "Atlas",
    x: 664,
    y: -2717,
    options: [
      "10% increased Pack Size",
      "25% increased Effectiveness of Monsters",
      "15% increased Rarity of Items",
    ],
  },
  "Traveller's Woe": {
    tree: "Ritual",
    x: -3247,
    y: -5610,
    options: ["Contaminated", "Infested", "Tainted", "Smothered", "Sapping"],
  },
  "Vile Treasures": {
    tree: "Abyss",
    x: 3489,
    y: -5477,
    options: ["Abyssal Eyes", "Omens", "Lineage Supports"],
  },
};

/** "Traveller's Woe" -> travellers-woe */
export const passiveIcon = (passive: string) =>
  atlasIcon(
    `passive/${passive.toLowerCase().replaceAll("'", "").replaceAll(" ", "-")}`,
  );
