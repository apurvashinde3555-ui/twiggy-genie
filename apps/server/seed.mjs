import "dotenv/config";
import fs from "fs";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const read = (f) => JSON.parse(fs.readFileSync(`../../db/data/${f}`, "utf8"));
const bool = (v) => v === true || String(v).toLowerCase() === "true";
const list = (v) => (Array.isArray(v) ? v : String(v ?? "").split(";")).filter(Boolean);

const restaurants = read("restaurants.json");
const dishes = read("dishes.json");

await db.query(
  `insert into restaurants (id,name,city,cuisine,description,lat,lng,rating,open_hours,is_open,price_band)
   select * from unnest($1::text[],$2::text[],$3::text[],$4::text[],$5::text[],$6::float8[],$7::float8[],$8::numeric[],$9::text[],$10::boolean[],$11::int[])
   on conflict (id) do update set name=excluded.name, city=excluded.city, cuisine=excluded.cuisine,
     description=excluded.description, lat=excluded.lat, lng=excluded.lng, rating=excluded.rating,
     open_hours=excluded.open_hours, is_open=excluded.is_open, price_band=excluded.price_band`,
  [
    restaurants.map((r) => r.id),
    restaurants.map((r) => r.name),
    restaurants.map((r) => r.city),
    restaurants.map((r) => r.cuisine),
    restaurants.map((r) => r.description),
    restaurants.map((r) => Number(r.lat)),
    restaurants.map((r) => Number(r.lng)),
    restaurants.map((r) => Number(r.rating)),
    restaurants.map((r) => r.open_hours),
    restaurants.map((r) => bool(r.is_open)),
    restaurants.map((r) => Number(r.price_band)),
  ]
);

await db.query(
  `insert into dishes (id,restaurant_id,name,veg_type,jain_friendly,spice_level,allergens,price,prep_minutes,rating)
   select id,rid,name,vt,jf,sp,
     case when al = '' then '{}'::text[] else string_to_array(al, ';') end,
     pr,pm,rt
   from unnest($1::text[],$2::text[],$3::text[],$4::text[],$5::boolean[],$6::int[],$7::text[],$8::int[],$9::int[],$10::numeric[])
     as t(id,rid,name,vt,jf,sp,al,pr,pm,rt)
   on conflict (id) do update set restaurant_id=excluded.restaurant_id, name=excluded.name,
     veg_type=excluded.veg_type, jain_friendly=excluded.jain_friendly, spice_level=excluded.spice_level,
     allergens=excluded.allergens, price=excluded.price, prep_minutes=excluded.prep_minutes, rating=excluded.rating`,
  [
    dishes.map((d) => d.id),
    dishes.map((d) => d.restaurant_id),
    dishes.map((d) => d.name),
    dishes.map((d) => d.veg_type),
    dishes.map((d) => bool(d.jain_friendly)),
    dishes.map((d) => Number(d.spice_level)),
    dishes.map((d) => list(d.allergens).join(";")),
    dishes.map((d) => Number(d.price)),
    dishes.map((d) => Number(d.prep_minutes)),
    dishes.map((d) => Number(d.rating)),
  ]
);

const r = await db.query("select (select count(*) from restaurants) as r, (select count(*) from dishes) as d");
console.log("SEEDED restaurants:", r.rows[0].r, "dishes:", r.rows[0].d);
await db.end();