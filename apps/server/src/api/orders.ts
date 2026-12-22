import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireAuth } from "../services/auth.js";
import { CartError } from "../services/cart.js";
import { previewOrder, placeOrder, trackOrder, cancelOrder, listOrders } from "../services/orders.js";

export const router = Router();

function fail(res: Response, e: unknown) {
  if (e instanceof CartError) return res.status(e.status).json({ error: e.code, message: e.message });
  console.error(e);
  return res.status(500).json({ error: "server_error" });
}

const placeBody = z.object({
  confirmation_id: z.string().min(1),
  confirm_high_value: z.boolean().optional(),
});

function orderId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

router.post("/api/orders/preview", requireAuth, async (req, res) => {
  try {
    res.json(await previewOrder((req as any).userId));
  } catch (e) {
    fail(res, e);
  }
});

router.post("/api/orders/place", requireAuth, async (req, res) => {
  const p = placeBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "invalid_input", message: "confirmation_id is required" });
  try {
    res.json(await placeOrder((req as any).userId, p.data.confirmation_id, p.data.confirm_high_value ?? false));
  } catch (e) {
    fail(res, e);
  }
});

router.get("/api/orders", requireAuth, async (req, res) => {
  try {
    res.json(await listOrders((req as any).userId));
  } catch (e) {
    fail(res, e);
  }
});

router.get("/api/orders/:id", requireAuth, async (req, res) => {
  const id = orderId(req.params.id);
  if (!id) return res.status(400).json({ error: "invalid_input", message: "bad order id" });
  try {
    res.json(await trackOrder((req as any).userId, id));
  } catch (e) {
    fail(res, e);
  }
});

router.post("/api/orders/:id/cancel", requireAuth, async (req, res) => {
  const id = orderId(req.params.id);
  if (!id) return res.status(400).json({ error: "invalid_input", message: "bad order id" });
  try {
    res.json(await cancelOrder((req as any).userId, id));
  } catch (e) {
    fail(res, e);
  }
});