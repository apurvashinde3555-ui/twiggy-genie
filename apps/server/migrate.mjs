import "dotenv/config";
import fs from "fs";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await db.query(fs.readFileSync("../../db/schema.sql", "utf8"));
console.log("schema applied");
await db.end();