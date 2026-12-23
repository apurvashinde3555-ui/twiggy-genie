import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { readToken } from "../services/auth.js";
import { searchRestaurants, getMenu, UserError } from "../services/search.js";
import { addItem, setQuantity, removeItem, viewCart, CartError } from "../services/cart.js";
import { previewOrder, placeOrder, trackOrder, cancelOrder } from "../services/orders.js";

export const router = Router();

function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

function bad(e: unknown) {
  if (e instanceof CartError)
    return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ error: e.code, message: e.message }) }] };
  if (e instanceof UserError)
    return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ error: "invalid_request", message: e.message }) }] };
  console.error(e);
  return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ error: "server_error" }) }] };
}

async function run(fn: () => Promise<unknown>) {
  try {
    return ok(await fn());
  } catch (e) {
    return bad(e);
  }
}

export function buildServer(userId: number) {
  const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });

  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search open restaurants and matching dishes. The user's saved diet and allergens are always applied by the server. Returns dishes with price and delivery ETA in minutes.",
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        q: z.string().optional().describe("dish or restaurant name text"),
        diet: z.string().optional(),
        exclude_allergens: z.array(z.string()).optional(),
        max_price: z.number().optional().describe("max price per dish in INR"),
        max_eta: z.number().optional().describe("max delivery time in minutes"),
        min_rating: z.number().optional(),
        min_spice: z.number().optional(),
        max_spice: z.number().optional(),
        open_only: z.boolean().optional(),
        limit: z.number().int().optional(),
      },
    },
    async (args: any) => run(() => searchRestaurants(userId, args))
  );

  server.registerTool(
    "get_menu",
    {
      description: "Get the full menu of one restaurant. Each dish shows safe_for_you and a blocked_reason.",
      inputSchema: { restaurant_id: z.string() },
    },
    async (args: any) =>
      run(async () => {
        const m = await getMenu(userId, args.restaurant_id);
        if (!m) throw new CartError("restaurant_not_found", "restaurant not found", 404);
        return m;
      })
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish to the cart. The server refuses dishes that break the user's diet or allergens, closed restaurants, and dishes from a second restaurant.",
      inputSchema: { dish_id: z.string(), quantity: z.number().int().optional() },
    },
    async (args: any) => run(() => addItem(userId, args.dish_id, args.quantity ?? 1))
  );

  server.registerTool(
    "update_cart",
    {
      description: "Set the quantity of a dish already in the cart. Use quantity 0 to remove it.",
      inputSchema: { dish_id: z.string(), quantity: z.number().int() },
    },
    async (args: any) =>
      run(() =>
        args.quantity === 0 ? removeItem(userId, args.dish_id) : setQuantity(userId, args.dish_id, args.quantity)
      )
  );

  server.registerTool(
    "view_cart",
    { description: "Show the cart with line totals and the total, calculated by the server.", inputSchema: {} },
    async () => run(() => viewCart(userId))
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Create an order preview and a confirmation_id. Show the preview to the user and wait for their clear yes before calling place_order. Never place an order without it.",
      inputSchema: {},
    },
    async () => run(() => previewOrder(userId))
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place the order. Only call this after the user said yes to the latest preview. confirmation_id works once, expires in 5 minutes and is tied to the exact cart. If the server asks for a second confirmation (total above 2000 INR), ask the user again, then set confirm_high_value to true.",
      inputSchema: { confirmation_id: z.string(), confirm_high_value: z.boolean().optional() },
    },
    async (args: any) => run(() => placeOrder(userId, args.confirmation_id, args.confirm_high_value ?? false))
  );

  server.registerTool(
    "track_order",
    {
      description: "Get the status of an order. Set action to cancel to cancel it, if it has not left for delivery yet.",
      inputSchema: { order_id: z.number().int(), action: z.enum(["track", "cancel"]).optional() },
    },
    async (args: any) =>
      run(() => (args.action === "cancel" ? cancelOrder(userId, args.order_id) : trackOrder(userId, args.order_id)))
  );

  return server;
}

router.post("/mcp", async (req: Request, res: Response) => {
  const header = req.headers.authorization ?? "";
  const userId = header.startsWith("Bearer ") ? readToken(header.slice(7)) : null;
  if (!userId) {
    return res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "unauthorized" }, id: null });
  }
  try {
    const server = buildServer(userId);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error(e);
    if (!res.headersSent)
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "server error" }, id: null });
  }
});

const notAllowed = (_req: Request, res: Response) =>
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "method not allowed" }, id: null });
router.get("/mcp", notAllowed);
router.delete("/mcp", notAllowed);