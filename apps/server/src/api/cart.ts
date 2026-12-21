import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireAuth } from "../services/auth.js";
import { addItem, setQuantity, removeItem, clearCart, viewCart, CartError } from "../services/cart.js";

export const router = Router();

function fail(res: Response, e: unknown) {
  if (e instanceof CartError) return res.status(e.status).json({ error: e.code, message: e.message });
  console.error(e);
  return res.status(500).json({ error: "server_error" });
}

const addBody = z.object({ dish_id: z.string().min(1), quantity: z.number().int().optional() });
const qtyBody = z.object({ quantity: z.number().int() });

router.get("/api/cart", requireAuth, async (req, res) => {
  try {
    res.json(await viewCart((req as any).userId));
  } catch (e) {
    fail(res, e);
  }
});

router.post("/api/cart/items", requireAuth, async (req, res) => {
  const p = addBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "invalid_input", message: "dish_id is required" });
  try {
    res.json(await addItem((req as any).userId, p.data.dish_id, p.data.quantity ?? 1));
  } catch (e) {
    fail(res, e);
  }
});

router.patch("/api/cart/items/:dishId", requireAuth, async (req, res) => {
  const p = qtyBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "invalid_input", message: "quantity is required" });
  try {
    res.json(await setQuantity((req as any).userId, String(req.params.dishId), p.data.quantity));
  } catch (e) {
    fail(res, e);
  }
});

router.delete("/api/cart/items/:dishId", requireAuth, async (req, res) => {
  try {
    res.json(await removeItem((req as any).userId, String(req.params.dishId)));
  } catch (e) {
    fail(res, e);
  }
});

router.delete("/api/cart", requireAuth, async (req, res) => {
  try {
    res.json(await clearCart((req as any).userId));
  } catch (e) {
    fail(res, e);
  }
});