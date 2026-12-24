import type { EnemyStack } from "./matchup";

export const ROWS = ["back", "front"] as const;

export const CELLS = ROWS.flatMap((row) =>
  [0, 1, 2, 3].map((column) => ({ row, column, key: `${row}${column}` })),
);

export interface GridCell extends EnemyStack {
  key: string;
  votes: number;
  feature: number[] | null;
}
