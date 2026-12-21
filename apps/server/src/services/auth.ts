import "dotenv/config";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { db } from "../db.js";

const SECRET = process.env.JWT_SECRET as string;

export function makeToken(userId: number, days = 7): string {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn: `${days}d` });
}

export function readToken(token: string): number | null {
  try {
    const payload = jwt.verify(token, SECRET) as { sub: number | string };
    return Number(payload.sub);
  } catch {
    return null;
  }
}

export async function createUser(email: string, password: string): Promise<number> {
  const hash = await bcrypt.hash(password, 10);
  const r = await db.query(
    "insert into users (email, password_hash) values ($1, $2) returning id",
    [email, hash]
  );
  const id = r.rows[0].id as number;
  await db.query("insert into profiles (user_id) values ($1)", [id]);
  return id;
}

export async function checkLogin(email: string, password: string): Promise<number | null> {
  const r = await db.query("select id, password_hash from users where email = $1", [email]);
  if (!r.rows[0]) return null;
  const ok = await bcrypt.compare(password, r.rows[0].password_hash);
  return ok ? (r.rows[0].id as number) : null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const userId = header.startsWith("Bearer ") ? readToken(header.slice(7)) : null;
  if (!userId) return res.status(401).json({ error: "unauthorized" });
  (req as any).userId = userId;
  next();
}