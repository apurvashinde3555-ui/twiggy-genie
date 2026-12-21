export type RuleDish = {
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
};

export type Rules = { diet: string | null; allergens: string[] };
export type Check = { ok: true } | { ok: false; reason: string };

const ALIASES: Record<string, string> = {
  peanuts: "peanut",
  nuts: "tree_nut",
  nut: "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  tree_nuts: "tree_nut",
  milk: "dairy",
  lactose: "dairy",
  wheat: "gluten",
  eggs: "egg",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  soya: "soy",
};

export function normalizeAllergen(a: string): string {
  const x = a.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ALIASES[x] ?? x;
}

export function checkDish(rules: Rules, dish: RuleDish): Check {
  const diet = rules.diet;
  if (diet === "veg" && dish.veg_type !== "veg")
    return { ok: false, reason: `${dish.name} is not vegetarian` };
  if (diet === "jain" && !(dish.veg_type === "veg" && dish.jain_friendly))
    return { ok: false, reason: `${dish.name} is not Jain-friendly` };
  if (diet === "eggetarian" && dish.veg_type === "nonveg")
    return { ok: false, reason: `${dish.name} contains meat` };

  const mine = rules.allergens.map(normalizeAllergen);
  const hit = dish.allergens.filter((a) => mine.includes(normalizeAllergen(a)));
  if (hit.length) return { ok: false, reason: `${dish.name} contains ${hit.join(", ")}` };

  return { ok: true };
}