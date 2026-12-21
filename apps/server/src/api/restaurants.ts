import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../services/auth.js";
import { searchRestaurants, getMenu, UserError } from "../services/search.js";

export const router = Router();

const query = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  q: z.string().optional(),
  diet: z.string().optional(),
  exclude: z.string().optional(),
  max_price: z.coerce.number().optional(),
  max_eta: z.coerce.number().optional(),
  min_rating: z.coerce.number().optional(),
  min_spice: z.coerce.number().optional(),
  max_spice: z.coerce.number().optional(),
  open_only: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().positive().optional(),
});

router.get("/api/restaurants", requireAuth, async (req, res) => {
  const p = query.safeParse(req.query);
  if (!p.success) return res.status(400).json({ error: "invalid search filters" });
  const { exclude, open_only, ...rest } = p.data;
  try {
    res.json(
      await searchRestaurants((req as any).userId, {
        ...rest,
        exclude_allergens: exclude ? exclude.split(",").filter(Boolean) : undefined,
        open_only: open_only === undefined ? undefined : open_only === "true",
      })
    );
  } catch (e) {
    if (e instanceof UserError) return res.status(400).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: "server error" });
  }
});

router.get("/api/restaurants/:id/menu", requireAuth, async (req, res) => {
  try {
    const menu = await getMenu((req as any).userId, String(req.params.id));
    if (!menu) return res.status(404).json({ error: "restaurant not found" });
    res.json(menu);
  } catch (e) {
    if (e instanceof UserError) return res.status(400).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: "server error" });
  }
});