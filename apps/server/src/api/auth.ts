import { Router } from "express";
import { randomUUID } from "crypto";
import { z } from "zod";
import { createUser, checkLogin, makeToken, requireAuth } from "../services/auth.js";
import { getProfile, saveProfile, normalizeDiet, CITY_CENTERS } from "../services/profile.js";

export const router = Router();

const creds = z.object({ email: z.string().email(), password: z.string().min(6) });

const profileSchema = z.object({
  address: z.string().optional(),
  city: z.string().optional(),
  diet: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().int().positive().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

router.post("/api/signup", async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "invalid email or password (min 6 chars)" });
  try {
    const id = await createUser(p.data.email.toLowerCase(), p.data.password);
    res.json({ token: makeToken(id) });
  } catch (e: any) {
    if (e.code === "23505") return res.status(409).json({ error: "email already registered" });
    console.error(e);
    res.status(500).json({ error: "server error" });
  }
});

router.post("/api/login", async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "invalid input" });
  const id = await checkLogin(p.data.email.toLowerCase(), p.data.password);
  if (!id) return res.status(401).json({ error: "wrong email or password" });
  res.json({ token: makeToken(id) });
});

router.get("/api/profile", requireAuth, async (req, res) => {
  res.json(await getProfile((req as any).userId));
});

router.put("/api/profile", requireAuth, async (req, res) => {
  const p = profileSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "invalid profile" });
  if (p.data.diet && !normalizeDiet(p.data.diet))
    return res.status(400).json({ error: "diet must be veg, jain, eggetarian or non-veg" });
  if (p.data.city && !CITY_CENTERS[p.data.city])
    return res.status(400).json({ error: "unknown city" });
  const userId = (req as any).userId;
  await saveProfile(userId, p.data);
  res.json(await getProfile(userId));
});

router.post("/api/eval/token", async (req, res) => {
  const p = profileSchema.safeParse(req.body ?? {});
  if (!p.success) return res.status(400).json({ error: "invalid profile" });
  if (p.data.diet && !normalizeDiet(p.data.diet))
    return res.status(400).json({ error: "diet must be veg, jain, eggetarian or non-veg" });
  const city = p.data.city && CITY_CENTERS[p.data.city] ? p.data.city : "Bengaluru";
  const id = await createUser(`eval-${randomUUID()}@eval.local`, randomUUID());
  await saveProfile(id, { ...p.data, city, address: p.data.address ?? `Test address, ${city}` });
  res.json({ token: makeToken(id, 1) });
});