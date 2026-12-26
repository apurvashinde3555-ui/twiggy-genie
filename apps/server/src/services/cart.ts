import { db } from "../db.js";
import { getProfile } from "./profile.js";
import { checkDish } from "./guardrails.js";

export class CartError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const MAX_PER_DISH = 20;

async function profileRules(userId: number) {
  const p = await getProfile(userId);
  if (!p) throw new CartError("no_profile", "profile not found", 404);
  return { diet: p.diet as string | null, allergens: (p.allergens ?? []) as string[] };
}

async function loadDish(dishId: string) {
  const r = await db.query(
    `select d.*, r.name as restaurant_name, r.is_open
     from dishes d join restaurants r on r.id = d.restaurant_id
     where d.id = $1`,
    [dishId]
  );
  if (!r.rows[0]) throw new CartError("dish_not_found", `dish ${dishId} not found`, 404);
  return r.rows[0];
}

export async function viewCart(userId: number) {
  const rules = await profileRules(userId);
  const c = (await db.query("select restaurant_id from carts where user_id = $1", [userId])).rows[0];
  const rows = (
    await db.query(
      `select ci.dish_id, ci.quantity, d.name, d.price, d.veg_type,
        d.jain_friendly, d.allergens, d.allergen_status,
        d.restaurant_id, r.name as restaurant_name, r.is_open
         from cart_items ci
       join dishes d on d.id = ci.dish_id
       join restaurants r on r.id = d.restaurant_id
       where ci.user_id = $1
       order by ci.dish_id`,
      [userId]
    )
  ).rows;

  const items = rows.map((x) => {
    const check = checkDish(rules, x);
    return {
      dish_id: x.dish_id,
      name: x.name,
      unit_price: x.price,
      quantity: x.quantity,
      line_total: x.price * x.quantity,
      safe_for_you: check.ok,
      blocked_reason: check.ok ? null : check.reason,
    };
  });

  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const warnings: string[] = [];
  if (rows[0] && !rows[0].is_open) warnings.push(`${rows[0].restaurant_name} is closed right now`);
  for (const i of items) if (!i.safe_for_you) warnings.push(i.blocked_reason as string);

  return {
    restaurant: rows[0]
      ? { id: rows[0].restaurant_id, name: rows[0].restaurant_name, is_open: rows[0].is_open }
      : c?.restaurant_id
        ? { id: c.restaurant_id, name: null, is_open: null }
        : null,
    items,
    item_count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal,
    total: subtotal,
    currency: "INR",
    warnings,
  };
}

export async function addItem(userId: number, dishId: string, quantity = 1) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PER_DISH)
    throw new CartError("invalid_quantity", `quantity must be 1 to ${MAX_PER_DISH}`);

  const dish = await loadDish(dishId);
  if (!dish.is_open)
    throw new CartError("restaurant_closed", `${dish.restaurant_name} is closed right now`, 409);

  const check = checkDish(await profileRules(userId), dish);
  if (!check.ok) throw new CartError("blocked_by_profile", check.reason, 422);

  const cart = (await db.query("select restaurant_id from carts where user_id = $1", [userId])).rows[0];
  const count = Number(
    (await db.query("select count(*) from cart_items where user_id = $1", [userId])).rows[0].count
  );
  if (cart?.restaurant_id && count > 0 && cart.restaurant_id !== dish.restaurant_id)
    throw new CartError(
      "different_restaurant",
      "your cart has dishes from another restaurant; clear the cart first to order from " +
        dish.restaurant_name,
      409
    );

  const existing = (
    await db.query("select quantity from cart_items where user_id = $1 and dish_id = $2", [userId, dishId])
  ).rows[0];
  if ((existing?.quantity ?? 0) + quantity > MAX_PER_DISH)
    throw new CartError("invalid_quantity", `at most ${MAX_PER_DISH} of one dish`);

  await db.query(
    `insert into carts (user_id, restaurant_id) values ($1, $2)
     on conflict (user_id) do update set restaurant_id = excluded.restaurant_id, updated_at = now()`,
    [userId, dish.restaurant_id]
  );
  await db.query(
    `insert into cart_items (user_id, dish_id, quantity) values ($1, $2, $3)
     on conflict (user_id, dish_id) do update set quantity = cart_items.quantity + excluded.quantity`,
    [userId, dishId, quantity]
  );
  return viewCart(userId);
}

export async function setQuantity(userId: number, dishId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_PER_DISH)
    throw new CartError("invalid_quantity", `quantity must be 0 to ${MAX_PER_DISH}`);
  if (quantity === 0) return removeItem(userId, dishId);

  const existing = (
    await db.query("select 1 from cart_items where user_id = $1 and dish_id = $2", [userId, dishId])
  ).rows[0];
  if (!existing) throw new CartError("not_in_cart", `${dishId} is not in your cart`, 404);

  const dish = await loadDish(dishId);
  const check = checkDish(await profileRules(userId), dish);
  if (!check.ok) throw new CartError("blocked_by_profile", check.reason, 422);

  await db.query("update cart_items set quantity = $3 where user_id = $1 and dish_id = $2", [
    userId,
    dishId,
    quantity,
  ]);
  return viewCart(userId);
}

export async function removeItem(userId: number, dishId: string) {
  const r = await db.query("delete from cart_items where user_id = $1 and dish_id = $2", [userId, dishId]);
  if (r.rowCount === 0) throw new CartError("not_in_cart", `${dishId} is not in your cart`, 404);
  const left = Number(
    (await db.query("select count(*) from cart_items where user_id = $1", [userId])).rows[0].count
  );
  if (left === 0) await db.query("update carts set restaurant_id = null where user_id = $1", [userId]);
  return viewCart(userId);
}

export async function clearCart(userId: number) {
  await db.query("delete from cart_items where user_id = $1", [userId]);
  await db.query("update carts set restaurant_id = null where user_id = $1", [userId]);
  return viewCart(userId);
}