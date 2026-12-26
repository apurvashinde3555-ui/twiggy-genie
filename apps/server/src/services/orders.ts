
import { createHash, randomBytes } from "crypto";
import { db } from "../db.js";
import { getProfile, CITY_CENTERS } from "./profile.js";
import { checkDish } from "./guardrails.js";
import { distanceKm, travelMinutes } from "./search.js";
import { CartError } from "./cart.js";

const HIGH_VALUE = 2000;

const STAGES: [string, number][] = [
  ["PLACED", 0],
  ["ACCEPTED", 20],
  ["PREPARING", 60],
  ["OUT_FOR_DELIVERY", 150],
  ["DELIVERED", 270],
];

const CANCELLABLE = ["PLACED", "ACCEPTED", "PREPARING"];

async function loadCart(userId: number, q: any = db) {
  return (
    await q.query(
      `select ci.dish_id, ci.quantity, d.name, d.price, d.veg_type,
             d.jain_friendly, d.allergens, d.allergen_status, d.prep_minutes,
              d.restaurant_id, r.name as restaurant_name,
              r.is_open, r.lat, r.lng
       from cart_items ci
       join dishes d on d.id = ci.dish_id
       join restaurants r on r.id = d.restaurant_id
       where ci.user_id = $1
       order by ci.dish_id`,
      [userId]
    )
  ).rows as any[];
}

function cartHash(rows: any[]): string {
  const body = JSON.stringify(
    rows.map((r) => [r.restaurant_id, r.dish_id, r.quantity, r.price])
  );

  return createHash("sha256").update(body).digest("hex");
}

function validate(rows: any[], profile: any) {
  if (!profile)
    throw new CartError("no_profile", "profile not found", 404);

  if (rows.length === 0)
    throw new CartError("cart_empty", "your cart is empty", 409);

  const first = rows[0];

  if (rows.some((r) => r.restaurant_id !== first.restaurant_id))
    throw new CartError(
      "different_restaurant",
      "cart has dishes from more than one restaurant",
      409
    );

  if (!first.is_open)
    throw new CartError(
      "restaurant_closed",
      `${first.restaurant_name} is closed right now`,
      409
    );

  const rules = {
    diet: profile.diet as string | null,
    allergens: (profile.allergens ?? []) as string[],
  };

  for (const r of rows) {
    const check = checkDish(rules, r);

    if (!check.ok)
      throw new CartError("blocked_by_profile", check.reason, 422);
  }

  if (!profile.address)
    throw new CartError(
      "address_required",
      "add a delivery address to your profile first",
      422
    );

  const loc =
    profile.lat != null && profile.lng != null
      ? {
          lat: Number(profile.lat),
          lng: Number(profile.lng),
        }
      : profile.city
        ? CITY_CENTERS[profile.city]
        : undefined;

  if (!loc)
    throw new CartError(
      "city_required",
      "set a city in your profile first",
      422
    );

  const lines = rows.map((r) => ({
    dish_id: r.dish_id,
    name: r.name,
    unit_price: r.price,
    quantity: r.quantity,
    line_total: r.price * r.quantity,
  }));

  const total = lines.reduce((s, l) => s + l.line_total, 0);

  const eta =
    Math.max(...rows.map((r) => r.prep_minutes)) +
    travelMinutes(
      distanceKm(loc.lat, loc.lng, first.lat, first.lng)
    );

  return {
    lines,
    total,
    eta,
    restaurant: {
      id: first.restaurant_id as string,
      name: first.restaurant_name as string,
    },
    address: profile.address as string,
    needsSecond: total > HIGH_VALUE,
  };
}

export async function previewOrder(userId: number) {
  const rows = await loadCart(userId);
  const v = validate(rows, await getProfile(userId));

  // Only the newest preview remains valid.
  await db.query(
    "update confirmations set used = true where user_id = $1 and used = false",
    [userId]
  );

  const id = "cf_" + randomBytes(16).toString("hex");

  await db.query(
    `insert into confirmations
       (id, user_id, cart_hash, expires_at, needs_second)
     values ($1, $2, $3, now() + interval '5 minutes', $4)`,
    [id, userId, cartHash(rows), v.needsSecond]
  );

  return {
    confirmation_id: id,
    expires_in_seconds: 300,
    restaurant: v.restaurant,
    items: v.lines,
    total: v.total,
    currency: "INR",
    eta_minutes: v.eta,
    delivery_address: v.address,
    requires_second_confirmation: v.needsSecond,
    message: v.needsSecond
      ? `Order total is above ₹${HIGH_VALUE}. The user must confirm twice before placing.`
      : "Show this preview to the user and wait for their yes before placing the order.",
  };
}

export async function placeOrder(
  userId: number,
  confirmationId: string,
  confirmHighValue = false
) {
  const client = await db.connect();

  let secondConfirmationRequired = false;
  let secondConfirmationMessage = "";
  let orderResult: any = null;

  try {
    await client.query("begin");

    const c = (
      await client.query(
        `select *,
                expires_at < now() as expired
         from confirmations
         where id = $1
         for update`,
        [confirmationId]
      )
    ).rows[0];

    if (!c || Number(c.user_id) !== userId)
      throw new CartError(
        "invalid_confirmation",
        "unknown confirmation id",
        403
      );

    if (c.used)
      throw new CartError(
        "confirmation_used",
        "this confirmation was already used or replaced by a newer preview",
        409
      );

    if (c.expired)
      throw new CartError(
        "confirmation_expired",
        "confirmation expired; preview the order again",
        410
      );

    const rows = await loadCart(userId, client);
    const v = validate(rows, await getProfile(userId));

    if (cartHash(rows) !== c.cart_hash)
      throw new CartError(
        "cart_changed",
        "your cart changed since the preview; preview again",
        409
      );

    // High-value orders require two separate confirmation actions.
    // The first action is persisted in PostgreSQL.
    if (c.needs_second) {
      if (!c.second_step_ready || !confirmHighValue) {
        if (!c.second_step_ready) {
          await client.query(
            `update confirmations
             set second_step_ready = true
             where id = $1`,
            [confirmationId]
          );
        }

        await client.query("commit");

        secondConfirmationRequired = true;
        secondConfirmationMessage =
          `Order total ₹${v.total} is above ₹${HIGH_VALUE}. ` +
          "Ask the user to confirm again, then place with confirm_high_value=true.";
      }
    }

    if (!secondConfirmationRequired) {
      const o = (
        await client.query(
          `insert into orders
             (user_id, restaurant_id, items, total, address, eta_minutes, status)
           values ($1, $2, $3, $4, $5, $6, 'PLACED')
           returning id, created_at`,
          [
            userId,
            v.restaurant.id,
            JSON.stringify(v.lines),
            v.total,
            v.address,
            v.eta,
          ]
        )
      ).rows[0];

      await client.query(
        "insert into order_events (order_id, status) values ($1, 'PLACED')",
        [o.id]
      );

      await client.query(
        "update confirmations set used = true where id = $1",
        [confirmationId]
      );

      await client.query(
        "delete from cart_items where user_id = $1",
        [userId]
      );

      await client.query(
        "update carts set restaurant_id = null where user_id = $1",
        [userId]
      );

      await client.query("commit");

      orderResult = {
        order_id: o.id as number,
        status: "PLACED",
        restaurant: v.restaurant,
        items: v.lines,
        total: v.total,
        currency: "INR",
        delivery_address: v.address,
        eta_minutes: v.eta,
        placed_at: o.created_at,
      };
    }
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }

  if (secondConfirmationRequired) {
    throw new CartError(
      "second_confirmation_required",
      secondConfirmationMessage,
      409
    );
  }

  return orderResult;
}

async function syncStatus(orderId: number) {
  const o = (
    await db.query(
      `select *,
              extract(epoch from (now() - created_at)) as age
       from orders
       where id = $1`,
      [orderId]
    )
  ).rows[0];

  if (!o || o.status === "CANCELLED" || o.status === "DELIVERED")
    return;

  let target = "PLACED";

  for (const [status, seconds] of STAGES) {
    if (Number(o.age) >= seconds) target = status;
  }

  if (target === o.status) return;

  const r = await db.query(
    "update orders set status = $2 where id = $1 and status = $3",
    [orderId, target, o.status]
  );

  if (r.rowCount === 1) {
    const from = STAGES.findIndex((x) => x[0] === o.status);
    const to = STAGES.findIndex((x) => x[0] === target);

    for (let i = from + 1; i <= to; i++) {
      await db.query(
        "insert into order_events (order_id, status) values ($1, $2)",
        [orderId, STAGES[i][0]]
      );
    }
  }
}

async function orderView(userId: number, orderId: number) {
  await syncStatus(orderId);

  const o = (
    await db.query(
      `select o.*, r.name as restaurant_name
       from orders o
       join restaurants r on r.id = o.restaurant_id
       where o.id = $1 and o.user_id = $2`,
      [orderId, userId]
    )
  ).rows[0];

  if (!o)
    throw new CartError("order_not_found", "order not found", 404);

  const events = (
    await db.query(
      "select status, at from order_events where order_id = $1 order by id",
      [orderId]
    )
  ).rows;

  return {
    order_id: o.id,
    status: o.status,
    restaurant: {
      id: o.restaurant_id,
      name: o.restaurant_name,
    },
    items: o.items,
    total: o.total,
    currency: "INR",
    delivery_address: o.address,
    eta_minutes: o.eta_minutes,
    placed_at: o.created_at,
    events,
  };
}

export const trackOrder = orderView;

export async function cancelOrder(userId: number, orderId: number) {
  await orderView(userId, orderId);

  const r = await db.query(
    `update orders
     set status = 'CANCELLED'
     where id = $1
       and user_id = $2
       and status = any($3)
     returning id`,
    [orderId, userId, CANCELLABLE]
  );

  if (r.rowCount === 0) {
    const now = await orderView(userId, orderId);

    throw new CartError(
      "cannot_cancel",
      `order is already ${now.status}`,
      409
    );
  }

  await db.query(
    "insert into order_events (order_id, status) values ($1, 'CANCELLED')",
    [orderId]
  );

  return orderView(userId, orderId);
}

export async function listOrders(userId: number) {
  const ids = (
    await db.query(
      "select id from orders where user_id = $1 order by id desc limit 20",
      [userId]
    )
  ).rows;

  return {
    orders: await Promise.all(
      ids.map((x) => orderView(userId, x.id))
    ),
  };
}
