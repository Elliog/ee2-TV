// Conquerors of Wraeclast data, extracted from the game files by
// tools/conquerors-data and shipped in public/data/conquerors/.

import type { Advantage } from "./matchup";

export interface TroopProperty {
  id: string;
  name: string;
  description: string;
}

const RANKS = ["Regular", "Veteran", "Elite"] as const;
type Rank = (typeof RANKS)[number];

export interface Troop {
  id: string;
  name: string;
  faction: string;
  rank: Rank;
  power: number;
  life: number | null;
  damage: number | null;
  /** the monster type's armour, 0..100; not shown in game */
  armour: number | null;
  /** small monsters fighting beside each troop, not shown in game */
  escort: { count: number; life: number; damage: number } | null;
  tags: string[];
  /** e.g. "FireVulnerable", "ColdResistant" */
  resistances: string[];
  properties: TroopProperty[];
  bastionGold: number | null;
  atlasGold: number | null;
  description: string;
  portrait: string;
}

export interface MissionEnemy {
  troop: string;
  count: number;
  row: "front" | "back";
  column: number;
}

export interface Mission {
  id: string;
  name: string;
  act: number | null;
  kind: "campaign" | "endgame" | "castle";
  requiredPower: number | null;
  supplies: number | null;
  enemies: MissionEnemy[];
}

export interface ConquerorsData {
  troops: Troop[];
  missions: Mission[];
  /** portrait path -> feature of the game's art (main/src/vision/army-portrait.ts) */
  portraits: Record<string, number[]>;
  /** the game's "strong deals more damage to weak" pairs */
  advantages: Advantage[];
}

let pending: Promise<ConquerorsData> | null = null;

export function loadConquerorsData(): Promise<ConquerorsData> {
  pending ??= fetch(
    `${import.meta.env.BASE_URL}data/conquerors/conquerors.json`,
  )
    .then((r) => {
      if (!r.ok) throw new Error(`conquerors.json: HTTP ${r.status}`);
      return r.json() as Promise<ConquerorsData>;
    })
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}

/**
 * Multiplier per rank, on Army Power (patch 1.0.0c notes) as on life and damage
 * (ConquerorsTroopVeterancy, 1.0.1: "50% more Life and Damage", "100% more").
 * The troop tables give the three ranks the same base values.
 */
const RANK_FACTOR: Record<Rank, number> = {
  Regular: 1,
  Veteran: 1.5,
  Elite: 2,
};

export const rankFactor = (troop: Troop) => RANK_FACTOR[troop.rank];

/** A troop's Army Power, rank included. */
export function armyPower(troop: Troop): number {
  return troop.power * rankFactor(troop);
}

/** The same troop one rank up, Elite back to Regular; null when it has no ranks. */
export function nextRank(troops: Troop[], troop: Troop): Troop | null {
  const ranks = troops.filter(
    (t) =>
      t.name === troop.name &&
      t.faction === troop.faction &&
      t.portrait === troop.portrait,
  );
  if (ranks.length < 2) return null;
  for (let i = 1; i <= RANKS.length; i++) {
    const rank = RANKS[(RANKS.indexOf(troop.rank) + i) % RANKS.length];
    const next = ranks.find((t) => t.rank === rank);
    if (next) return next;
  }
  return null;
}

/** Troops the player can recruit (a Gold cost at the Bastion or the Atlas). */
export function recruitable(troops: Troop[]): Troop[] {
  return troops.filter(
    (t) =>
      t.rank === "Regular" && (t.bastionGold !== null || t.atlasGold !== null),
  );
}
