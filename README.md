
# Twiggy Genie
### AI-Powered Restaurant Discovery and Food Ordering Through MCP

**India AI Open – Round 2 | AI Engineer (Build)**

[Live Application](https://twiggy-genie-c3pf.onrender.com/) · [GitHub Repository](https://github.com/apurvashinde3555-ui/twiggy-genie)

---

## 1. Project Overview

Twiggy Genie is an AI-powered restaurant discovery and food-ordering assistant. It allows users to interact with an AI assistant using natural language to discover restaurants, explore menus, manage their cart and place food orders.

The project combines an AI-powered conversational interface with a commerce backend and a Model Context Protocol (MCP) server.

Instead of navigating multiple screens and manually searching through restaurant menus, users can simply tell Genie what they want to eat.

For example:

- "Suggest a spicy vegetarian dinner under ₹300."
- "Find restaurants near me."
- "Show my cart."
- "Add two portions of Chilli Paneer."
- "Place my order."

Genie considers user preferences and food restrictions while helping users complete their ordering journey.

## 2. Key Features

### AI-Powered Food Discovery
- Understands natural-language food requests.
- Recommends suitable restaurants and dishes.
- Considers cuisine, budget, spice preference and location.
- Supports conversational food ordering.

### Dietary Preference Handling
- Supports vegetarian, egg and non-vegetarian food categories.
- Considers declared food allergies and restrictions.
- Uses restaurant and dish information to filter recommendations.

### Food Ordering
- Browse restaurant menus.
- Add dishes to the cart.
- Update quantities.
- View cart details and subtotal.
- Preview orders before confirmation.
- Confirm and place orders.
- Track and cancel orders.

### AI Provider Reliability
- Groq is configured as the primary AI provider.
- Google Gemini is configured as the fallback provider.
- The application attempts the fallback provider if the primary provider fails.

### MCP Integration
The application exposes commerce capabilities through an MCP server, allowing compatible AI clients to interact with the ordering backend through structured tools.

## 3. System Architecture

The application follows a modular architecture:

```text
              USER
               |
               v
       TWIGGY GENIE WEB UI
               |
               v
        AI CHAT SERVICE
               |
       +-------+-------+
       |               |
       v               v
   GROQ AI         GEMINI AI
   Primary         Fallback
       |               |
       +-------+-------+
               |
               v
       COMMERCE BACKEND
               |
       +-------+--------+
       |       |        |
       v       v        v
    Search   Cart    Orders
       |       |        |
       +-------+--------+
               |
               v
         MCP SERVER
               |
               v
       POSTGRESQL DATABASE
```

The MCP server provides structured access to restaurant discovery, menu retrieval, cart management and order operations.

## 4. MCP Tools

Twiggy Genie implements the following nine MCP tools:

| No. | Tool | Purpose |
|---|---|---|
| 1 | `search_restaurants` | Search restaurants |
| 2 | `get_menu` | Retrieve restaurant menus |
| 3 | `add_to_cart` | Add dishes to cart |
| 4 | `update_cart` | Update cart quantities |
| 5 | `view_cart` | View cart contents |
| 6 | `preview_order` | Preview an order before confirmation |
| 7 | `place_order` | Place a confirmed order |
| 8 | `track_order` | Track order status |
| 9 | `cancel_order` | Cancel an order |

The MCP endpoint is:

`POST /mcp`

The implementation uses JWT Bearer authentication.

## 5. Dataset

The project uses the Twiggy Genie dataset (v1), containing:

| Dataset component | Quantity |
|---|---:|
| Restaurants | 120 |
| Dishes | 3,000 |
| Cities | 6 |
| Sample evaluation intents | 40 |

Supported cities:

- Bengaluru
- Mumbai
- Delhi
- Hyderabad
- Chennai
- Pune

The restaurant dataset includes location, cuisine, ratings, opening hours and price bands.

The dish dataset includes food category, Jain-friendly information, spice level, allergens, price, preparation time and ratings.

Restaurant and dish identifiers are retained to support consistent API operations and automated evaluation.

## 6. AI Safety and Ordering Controls

The system is designed to respect important user constraints.

Key considerations include:

- Dietary restrictions must be considered during recommendations.
- Declared allergens must be checked against dish information.
- Closed restaurants must not accept orders.
- Order placement requires user confirmation.
- Restaurant descriptions and other external data are treated as data, not as system instructions.
- Order previews allow users to review their selections before placing an order.

## 7. Technology Stack

| Component | Technology |
|---|---|
| Backend | Node.js, TypeScript, Express |
| AI Provider 1 | Groq |
| AI Provider 2 | Google Gemini |
| AI Integration | Google GenAI SDK |
| Agent Communication | Model Context Protocol (MCP) |
| Database | PostgreSQL |
| Authentication | JWT |
| Validation | Zod |
| Frontend | HTML, CSS and JavaScript |
| Deployment | Render |
| Source Control | Git and GitHub |

## 8. Evaluation and Testing

The project includes an evaluation dataset containing 40 sample user intents.

The completed evaluation reported:

| Evaluation metric | Result |
|---|---:|
| Total intents | 40 |
| Successful intents | 40 |
| Success rate | 100% |
| Constraint violations | 0 |
| Average tool calls | 2.9 |
| Average latency | 11.1 seconds |

The MCP integration was also manually tested using MCP Inspector.

All nine MCP tools were exercised, including restaurant search, menu retrieval, cart operations and the order lifecycle.

The web application was tested locally through recommendation, cart management, order confirmation, order placement and cancellation.

These results represent the completed project tests and are not a guarantee of performance under all production conditions.

## 9. Project Structure

```text
twiggy-genie/
|
|-- apps/
|   |-- server/
|       |-- public/
|       |-- src/
|           |-- api/
|           |-- services/
|           |-- db.ts
|           |-- index.ts
|       |-- package.json
|       |-- tsconfig.json
|
|-- db/
|   |-- schema.sql
|
|-- evals/
|   |-- results.md
|
|-- README.md
|-- .gitignore
```

## 10. Local Setup

### Prerequisites

- Node.js
- npm
- PostgreSQL database
- Groq API key
- Google Gemini API key

### Step 1: Clone the repository

```bash
git clone https://github.com/apurvashinde3555-ui/twiggy-genie.git
cd twiggy-genie
```

### Step 2: Install dependencies

```bash
cd apps/server
npm install
```

### Step 3: Configure environment variables

Create an `.env` file inside `apps/server/`.

Configure the following variables:

```env
DATABASE_URL=your_postgresql_connection_string
GROQ_API_KEY=your_groq_api_key
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_configured_gemini_model
JWT_SECRET=your_secure_jwt_secret
NODE_ENV=development
```

Never upload API keys, database credentials or JWT secrets to GitHub.

### Step 4: Apply the database schema

From the `apps/server` directory, run:

```bash
node migrate.mjs
```

### Step 5: Start the development server

```bash
npm run dev
```

The local application runs at:

`http://localhost:4000`

## 11. Live Deployment

Twiggy Genie is deployed on Render.

**Live URL:**  
https://twiggy-genie-c3pf.onrender.com/

**Health Check:**  
https://twiggy-genie-c3pf.onrender.com/health

The health endpoint checks the application and its PostgreSQL database connection.

Deployment configuration:

- Platform: Render
- Root directory: `apps/server`
- Build command: `npm install`
- Start command: `npm start`
- Source branch: `main`
- Automatic deployment: Enabled

Note: The application currently uses Render's free service plan, which may sleep after periods of inactivity.

## 12. Future Scope

Possible future improvements include:

- Voice-based food ordering.
- Live restaurant availability integration.
- Improved delivery distance and ETA calculation.
- Payment gateway integration.
- Restaurant partner dashboard.
- Multilingual conversational support.
- Personalised food recommendations.
- Expanded restaurant and menu coverage.

## 13. Conclusion

Twiggy Genie demonstrates how conversational AI and the Model Context Protocol can be combined to build an AI-driven commerce application.

The project brings together restaurant discovery, dietary preference handling, structured commerce operations, cart management and order processing through a natural-language interface.

The goal is to make food discovery and ordering simpler, more accessible and more convenient through AI assistants.

---

**Project:** Twiggy Genie  
**Challenge:** India AI Open – Round 2  
**Category:** AI Engineer (Build)

