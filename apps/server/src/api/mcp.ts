
import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { readToken } from "../services/auth.js";
import {
  searchRestaurants,
  getMenu,
  UserError,
} from "../services/search.js";

import {
  addItem,
  setQuantity,
  removeItem,
  viewCart,
  CartError,
} from "../services/cart.js";

import {
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder,
} from "../services/orders.js";

export const router = Router();

function ok(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data),
      },
    ],
  };
}

function bad(e: unknown) {
  if (e instanceof CartError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({
            error: e.code,
            message: e.message,
          }),
        },
      ],
    };
  }

  if (e instanceof UserError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({
            error: "invalid_request",
            message: e.message,
          }),
        },
      ],
    };
  }

  console.error(e);

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          error: "server_error",
        }),
      },
    ],
  };
}

async function run(fn: () => Promise<unknown>) {
  try {
    return ok(await fn());
  } catch (e) {
    return bad(e);
  }
}

export function buildServer(userId: number) {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0",
  });

  // 1. SEARCH RESTAURANTS
  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search restaurants and matching dishes by city, cuisine, price, spice, rating and delivery ETA. Saved dietary preferences and allergens are always enforced by the server.",

      inputSchema: {
        city: z.string().nullish(),
        cuisine: z.string().nullish(),
        q: z.string().nullish(),
        diet: z.string().nullish(),
        exclude_allergens: z.array(z.string()).nullish(),
        max_price: z.union([z.number(), z.string()]).nullish(),
        max_eta: z.number().nullish(),
        min_rating: z.number().nullish(),
        min_spice: z.number().nullish(),
        max_spice: z.number().nullish(),
        open_only: z.boolean().nullish(),
        limit: z.number().int().nullish(),
      },
    },

    async (args: any) =>
      run(async () => {
        const normalizedArgs = {
          city: args.city ?? undefined,
          cuisine: args.cuisine ?? undefined,
          q: args.q ?? undefined,
          diet: args.diet ?? undefined,
          exclude_allergens: args.exclude_allergens ?? undefined,
          max_price:
            args.max_price == null
              ? undefined
              : Number(args.max_price),
          max_eta: args.max_eta ?? undefined,
          min_rating: args.min_rating ?? undefined,
          min_spice: args.min_spice ?? undefined,
          max_spice: args.max_spice ?? undefined,
          open_only: args.open_only ?? undefined,
          limit: args.limit ?? undefined,
        };

        if (
          normalizedArgs.max_price !== undefined &&
          !Number.isFinite(normalizedArgs.max_price)
        ) {
          throw new UserError("Invalid maximum price");
        }

        return searchRestaurants(userId, normalizedArgs);
      })
  );

  // 2. GET MENU
  server.registerTool(
    "get_menu",
    {
      description:
        "Get a restaurant's menu, including dish prices, dietary suitability and allergen warnings.",

      inputSchema: {
        restaurant_id: z.string().min(1),
      },
    },

    async (args: any) =>
      run(async () => {
        const menu = await getMenu(userId, args.restaurant_id);

        if (!menu) {
          throw new CartError(
            "restaurant_not_found",
            "restaurant not found",
            404
          );
        }

        return menu;
      })
  );

  // 3. ADD TO CART
  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish to the user's cart. The server enforces dietary restrictions, allergens, restaurant availability and single-restaurant cart rules.",

      inputSchema: {
        dish_id: z.string().min(1),
        quantity: z.number().int().min(1).max(20).optional(),
      },
    },

    async (args: any) =>
      run(() =>
        addItem(userId, args.dish_id, args.quantity ?? 1)
      )
  );

  // 4. UPDATE CART
  server.registerTool(
    "update_cart",
    {
      description:
        "Change the quantity of a dish already in the cart. Set quantity to zero to remove it.",

      inputSchema: {
        dish_id: z.string().min(1),
        quantity: z.number().int().min(0).max(20),
      },
    },

    async (args: any) =>
      run(() =>
        args.quantity === 0
          ? removeItem(userId, args.dish_id)
          : setQuantity(userId, args.dish_id, args.quantity)
      )
  );

  // 5. VIEW CART
  server.registerTool(
    "view_cart",
    {
      description:
        "View cart items, quantities, line totals, subtotal and dietary safety warnings.",

      inputSchema: {},
    },

    async () => run(() => viewCart(userId))
  );

  // 6. PREVIEW ORDER
  server.registerTool(
    "preview_order",
    {
      description:
        "Generate an order preview and confirmation ID. Show the complete preview to the user and wait for explicit confirmation before placing the order.",

      inputSchema: {},
    },

    async () => run(() => previewOrder(userId))
  );

  // 7. PLACE ORDER
  server.registerTool(
    "place_order",
    {
      description:
        "Place an order only after the user explicitly confirms the latest preview. The confirmation ID is single-use, expires in five minutes and is tied to the exact cart. Orders above INR 2000 require a second explicit confirmation.",

      inputSchema: {
        confirmation_id: z.string().min(1),
        confirm_high_value: z.boolean().optional(),
      },
    },

    async (args: any) =>
      run(() =>
        placeOrder(
          userId,
          args.confirmation_id,
          args.confirm_high_value ?? false
        )
      )
  );

  // 8. TRACK ORDER
  server.registerTool(
    "track_order",
    {
      description:
        "Track an existing order belonging to the authenticated user and retrieve its current status and order events.",

      inputSchema: {
        order_id: z.number().int().positive(),
      },
    },

    async (args: any) =>
      run(() =>
        trackOrder(userId, args.order_id)
      )
  );

  // 9. CANCEL ORDER
  server.registerTool(
    "cancel_order",
    {
      description:
        "Cancel an existing order belonging to the authenticated user. Cancellation is allowed only while the order is PLACED, ACCEPTED or PREPARING.",

      inputSchema: {
        order_id: z.number().int().positive(),
      },
    },

    async (args: any) =>
      run(() =>
        cancelOrder(userId, args.order_id)
      )
  );

  return server;
}

// AUTHENTICATED STATELESS MCP ENDPOINT
router.post("/mcp", async (req: Request, res: Response) => {
  const header = req.headers.authorization ?? "";

  const userId = header.startsWith("Bearer ")
    ? readToken(header.slice(7))
    : null;

  if (!userId) {
    return res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "unauthorized",
      },
      id: null,
    });
  }

  try {
    const server = buildServer(userId);

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error(e);

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "server error",
        },
        id: null,
      });
    }
  }
});

const notAllowed = (_req: Request, res: Response) =>
  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "method not allowed",
    },
    id: null,
  });

router.get("/mcp", notAllowed);
router.delete("/mcp", notAllowed);
