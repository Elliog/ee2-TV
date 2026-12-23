/** Prefixes first, each side with its colour: the same everywhere in the widget. */
export const SIDES = [
  {
    id: "p",
    label: ":prefixes",
    text: "text-teal-300",
    edge: "border-teal-600",
  },
  {
    id: "s",
    label: ":suffixes",
    text: "text-orange-400",
    edge: "border-orange-600",
  },
] as const;

/** What a Vaal Orb adds is neither a prefix nor a suffix. */
export const CORRUPTION = {
  id: null,
  label: ":corruption",
  text: "text-red-400",
  edge: "border-red-700",
} as const;
