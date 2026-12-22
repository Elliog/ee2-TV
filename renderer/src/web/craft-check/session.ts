import { computed, shallowRef } from "vue";
import { ECHOES, type Action, type Omens } from "./engine/actions";
import { rng } from "./engine/engine";
import { white } from "./engine/route";
import {
  revealDesecrated,
  revealMarks,
  tryAction,
  wellChoices,
  type Trial,
} from "./engine/simulate";
import type { Dataset, Item, ItemMod, ModDef } from "./engine/types";

interface Step {
  item: Item;
  /** Currencies used up. */
  used: string[];
  got: ItemMod[];
}

/** A trial craft: its history, what it used up and its random numbers. */
export function useCraftSession(ds: Dataset) {
  const steps = shallowRef<Step[]>([]);
  const seed = shallowRef(1);
  /** Open Well of Souls: the choices for one unrevealed mod. */
  const well = shallowRef<{
    mod: ItemMod;
    choices: ModDef[];
    rerolled: boolean;
  } | null>(null);
  let rand = rng(seed.value);

  const current = computed(() => steps.value[steps.value.length - 1] ?? null);
  const item = computed(() => current.value?.item ?? null);
  const used = computed(() => steps.value.flatMap((s) => s.used));

  function start(first: Item) {
    steps.value = [{ item: first, used: [], got: [] }];
    well.value = null;
    rand = rng(seed.value);
  }
  function push({ item, got }: Trial, currencies: string[]) {
    steps.value = [...steps.value, { item, got, used: currencies }];
    well.value = null;
  }

  return {
    steps,
    item,
    used,
    well,
    seed: computed({
      get: () => seed.value,
      set: (value) => {
        seed.value = value;
        reset();
      },
    }),
    /** Mods the last step brought. */
    fresh: computed(() => current.value?.got ?? []),
    start,
    reset,
    startWhite: () => start(white(steps.value[0].item)),
    undo() {
      if (steps.value.length > 1) steps.value = steps.value.slice(0, -1);
      well.value = null;
    },
    use(action: Action, omens: Omens, chosen: ItemMod | null) {
      const trial = tryAction(ds, item.value!, action, omens, rand, chosen);
      if (trial) push(trial, [action.name, ...omens]);
    },
    reforge: () => push(revealMarks(ds, item.value!, rand), []),
    openWell(mod: ItemMod, rerolled = false) {
      const choices = wellChoices(ds, item.value!, mod, rand);
      well.value = { mod, choices, rerolled };
    },
    reveal(def: ModDef) {
      const { mod, rerolled } = well.value!;
      const trial = revealDesecrated(item.value!, mod, def, rand);
      push(trial, rerolled ? [ECHOES] : []);
    },
  };

  function reset() {
    if (steps.value.length) start(steps.value[0].item);
  }
}
