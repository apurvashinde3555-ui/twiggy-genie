import { db } from "../db.js";

export const CITY_CENTERS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function normalizeDiet(d?: string | null): string | null {
  if (!d) return null;
  const x = d.toLowerCase().replace(/[\s_-]/g, "");
  if (x === "veg" || x === "vegetarian") return "veg";
  if (x === "jain") return "jain";
  if (x === "egg" || x === "eggetarian") return "eggetarian";
  if (x === "nonveg" || x === "nonvegetarian") return "non-veg";
  return null;
}

export type ProfileInput = {
  address?: string;
  city?: string;
  diet?: string;
  allergens?: string[];
  budget?: number;
  lat?: number;
  lng?: number;
};

export async function saveProfile(userId: number, p: ProfileInput) {
  const center = p.city ? CITY_CENTERS[p.city] : undefined;
  await db.query(
    `update profiles set
       address = coalesce($2, address),
       city = coalesce($3, city),
       diet = coalesce($4, diet),
       allergens = coalesce($5, allergens),
       budget = coalesce($6, budget),
       lat = coalesce($7, lat),
       lng = coalesce($8, lng)
     where user_id = $1`,
    [
      userId,
      p.address ?? null,
      p.city ?? null,
      normalizeDiet(p.diet),
      p.allergens ? p.allergens.map((a) => a.toLowerCase()) : null,
      p.budget ?? null,
      p.lat ?? center?.lat ?? null,
      p.lng ?? center?.lng ?? null,
    ]
  );
}

export async function getProfile(userId: number) {
  const r = await db.query("select * from profiles where user_id = $1", [userId]);
  return r.rows[0] ?? null;
}