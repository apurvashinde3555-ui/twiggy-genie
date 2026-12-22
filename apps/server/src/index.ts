import "dotenv/config";
import express from "express";
import { db } from "./db.js";
import { router as authRouter } from "./api/auth.js";
import { router as restaurantRouter } from "./api/restaurants.js";
import { router as cartRouter } from "./api/cart.js";
import { router as orderRouter } from "./api/orders.js";
import { router as mcpRouter } from "./api/mcp.js";

const app = express();
app.use(express.json());

app.get("/health", async (_req, res) => {
  try {
    const r = await db.query("select now()");
    res.json({ ok: true, time: r.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false });
  }
});

app.use(authRouter);
app.use(restaurantRouter);
app.use(cartRouter);
app.use(orderRouter);
app.use(mcpRouter);

app.listen(process.env.PORT ?? 4000, () => console.log("server running"));