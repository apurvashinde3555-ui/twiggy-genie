import "dotenv/config";
import express from "express";
import pg from "pg";

const app = express();
app.use(express.json());
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

app.get("/health", async (_req, res) => {
  try {
    const r = await db.query("select now()");
    res.json({ ok: true, time: r.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false });
  }
});

app.listen(process.env.PORT ?? 4000, () => console.log("server running"));