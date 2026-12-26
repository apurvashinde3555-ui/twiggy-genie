
import { db } from "../db.js";
import { getProfile, normalizeDiet, CITY_CENTERS } from "./profile.js";
import { checkDish, normalizeAllergen } from "./guardrails.js";

export class UserError extends Error {}

export type SearchFilters = {
  city?: string;
  cuisine?: string;
  q?: string;
  diet?: string;
  exclude_allergens?: string[];
  max_price?: number;
  max_eta?: number;
  min_rating?: number;
  min_spice?: number;
  max_spice?: number;
  open_only?: boolean;
  limit?: number;
};

export function distanceKm(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) *
      Math.cos(rad(bLat)) *
      Math.sin(dLng / 2) ** 2;

  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

// 5 minutes handover + 3 minutes per km
export function travelMinutes(km: number): number {
  return Math.round(5 + km * 3);
}

function userLocation(profile: any, city?: string | null) {
  if (
    profile.lat != null &&
    profile.lng != null &&
    (!city || city === profile.city)
  ) {
    return {
      lat: Number(profile.lat),
      lng: Number(profile.lng),
    };
  }

  if (city && CITY_CENTERS[city]) {
    return CITY_CENTERS[city];
  }

  return null;
}

function isDessert(name: string): boolean {
  return /\b(rasmalai|fruit custard|gulab jamun|chocolate brownie|kheer|cake|ice cream|halwa|dessert|sweet)\b/i.test(
    name
  );
}

export async function searchRestaurants(
  userId: number,
  f: SearchFilters
) {
  const profile = await getProfile(userId);

  if (!profile) {
    throw new UserError("profile not found");
  }

  const city = f.city ?? profile.city;

  if (!city) {
    throw new UserError(
      "city_required: set a city in the profile or pass city"
    );
  }

  const loc = userLocation(profile, city);

  if (!loc) {
    throw new UserError(`unknown city: ${city}`);
  }

  // Always enforce saved profile dietary restrictions.
  const profileRules = {
    diet: normalizeDiet(profile.diet),
    allergens: ((profile.allergens ?? []) as string[]).map(
      normalizeAllergen
    ),
  };

  // Also enforce restrictions supplied in the current request.
  const askRules = {
    diet: normalizeDiet(f.diet),
    allergens: (f.exclude_allergens ?? []).map(normalizeAllergen),
  };

  const rows = (
    await db.query(
      `select
          r.id as rid,
          r.name as rname,
          r.cuisine,
          r.rating as rrating,
          r.is_open,
          r.open_hours,
          r.price_band,
          r.lat,
          r.lng,
          d.id as did,
          d.name as dname,
          d.veg_type,
          d.jain_friendly,
          d.spice_level,
          d.allergens,
          d.allergen_status,
          d.price,
          d.prep_minutes,
          d.rating as drating
       from restaurants r
       join dishes d on d.restaurant_id = r.id
       where lower(r.city) = lower($1)`,
      [city]
    )
  ).rows;

  const cuisine = f.cuisine?.toLowerCase();

  // Descriptive, dietary and conversational words are not
  // exact dish-name requirements.
  const stopWords = new Set([
    "light", "lunch", "dinner", "breakfast", "healthy",
    "food", "something", "some", "please", "me", "get",
    "want", "i", "am", "a", "an", "the", "for", "under",
    "jain", "veg", "vegetarian", "vegan", "nonveg",
    "nonvegetarian", "non", "egg", "eggetarian",
    "without", "with", "no", "not", "free", "allergy",
    "allergic", "intolerant", "contains", "avoid",
    "dairy", "milk", "gluten", "soy", "peanut", "peanuts",
    "tree", "nut", "nuts", "shellfish", "sesame",
    "nice", "good", "best", "recommend", "recommended",
    "make", "it", "two", "one", "another", "same",
    "more", "again", "order", "whatever", "arrives",
    "arrive", "minutes", "minute", "spicy", "mild",
    "under", "servings", "serving",
    "show", "all", "available", "dishes", "dish",
"find", "in", "pune", "available", "options",
"list", "suggest", "suggestions"
  ]);

  const queryTerms = (f.q ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (term) =>
        term.length > 0 &&
        !stopWords.has(term) &&
        !/^\d+$/.test(term)
    );

  const openOnly = f.open_only ?? true;
  const groups = new Map<string, any>();

  for (const x of rows) {
    if (openOnly && !x.is_open) continue;

    if (
      cuisine &&
      !String(x.cuisine).toLowerCase().includes(cuisine)
    ) {
      continue;
    }

    if (
      f.min_rating != null &&
      Number(x.rrating) < f.min_rating
    ) {
      continue;
    }

    // Include cuisine so requests such as Chinese food
    // can match the restaurant's cuisine.
    const searchable =
      `${x.dname} ${x.rname} ${x.cuisine}`.toLowerCase();

    const dessert = isDessert(String(x.dname));

    // Recognise food categories instead of requiring
    // the category word to appear in the dish name.
    const matchesQuery = queryTerms.every((term) => {
      if (
        term === "dessert" ||
        term === "desserts" ||
        term === "sweet" ||
        term === "sweets"
      ) {
        return dessert;
      }

      return searchable.includes(term);
    });

    if (!matchesQuery) continue;

    if (
      f.max_price != null &&
      Number(x.price) > f.max_price
    ) {
      continue;
    }

    if (
      f.min_spice != null &&
      Number(x.spice_level) < f.min_spice
    ) {
      continue;
    }

    if (
      f.max_spice != null &&
      Number(x.spice_level) > f.max_spice
    ) {
      continue;
    }
const dish = {
  name: x.dname,
  veg_type: x.veg_type,
  jain_friendly: x.jain_friendly,
  allergens: x.allergens,
  allergen_status: x.allergen_status,
};


    // Never bypass profile or request safety restrictions.
    if (!checkDish(profileRules, dish).ok) continue;
    if (!checkDish(askRules, dish).ok) continue;

    const km = distanceKm(
      loc.lat,
      loc.lng,
      Number(x.lat),
      Number(x.lng)
    );

    const travel = travelMinutes(km);
    const eta = Number(x.prep_minutes) + travel;

    if (f.max_eta != null && eta > f.max_eta) {
      continue;
    }

    let g = groups.get(x.rid);

    if (!g) {
      g = {
        id: x.rid,
        name: x.rname,
        cuisine: x.cuisine,
        rating: Number(x.rrating),
        is_open: x.is_open,
        open_hours: x.open_hours,
        price_band: x.price_band,
        distance_km: Math.round(km * 10) / 10,
        travel_minutes: travel,
        matching_dishes: [] as any[],
      };

      groups.set(x.rid, g);
    }

    g.matching_dishes.push({
      id: x.did,
      name: x.dname,
      veg_type: x.veg_type,
      jain_friendly: x.jain_friendly,
      spice_level: x.spice_level,
      allergens: x.allergens,
      price: Number(x.price),
      eta_minutes: eta,
      rating: Number(x.drating),
    });
  }

  const list = [...groups.values()].map((g) => {
    g.matching_dishes.sort(
      (a: any, b: any) =>
        b.rating - a.rating || a.price - b.price
    );

    const count = g.matching_dishes.length;

    const best = Math.min(
      ...g.matching_dishes.map(
        (d: any) => d.eta_minutes
      )
    );

    return {
      ...g,
      matching_count: count,
      best_eta_minutes: best,
      matching_dishes: g.matching_dishes.slice(0, 5),
    };
  });

  list.sort(
    (a, b) =>
      b.rating - a.rating ||
      a.best_eta_minutes - b.best_eta_minutes
  );

  const limit = Math.min(f.limit ?? 10, 25);

  return {
    city,
    count: list.length,
    restaurants: list.slice(0, limit),
  };
}

export async function getMenu(
  userId: number,
  restaurantId: string
) {
  const profile = await getProfile(userId);

  if (!profile) {
    throw new UserError("profile not found");
  }

  const r = (
    await db.query(
      "select * from restaurants where id = $1",
      [restaurantId]
    )
  ).rows[0];

  if (!r) {
    return null;
  }

  const loc = userLocation(profile, profile.city);

  const travel = loc
    ? travelMinutes(
        distanceKm(
          loc.lat,
          loc.lng,
          Number(r.lat),
          Number(r.lng)
        )
      )
    : null;

  const rules = {
    diet: normalizeDiet(profile.diet),
    allergens: ((profile.allergens ?? []) as string[]).map(
      normalizeAllergen
    ),
  };

  const dishes = (
    await db.query(
      "select * from dishes where restaurant_id = $1 order by id",
      [restaurantId]
    )
  ).rows.map((d) => {
    const c = checkDish(rules, d);

    return {
      id: d.id,
      name: d.name,
      veg_type: d.veg_type,
      jain_friendly: d.jain_friendly,
      spice_level: d.spice_level,
      allergens: d.allergens,
      price: Number(d.price),
      prep_minutes: d.prep_minutes,
      eta_minutes:
        travel == null
          ? null
          : Number(d.prep_minutes) + travel,
      rating: Number(d.rating),
      safe_for_you: c.ok,
      blocked_reason: c.ok ? null : c.reason,
    };
  });

  return {
    restaurant: {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: Number(r.rating),
      is_open: r.is_open,
      open_hours: r.open_hours,
      price_band: r.price_band,
      travel_minutes: travel,
    },
    dishes,
  };
}
