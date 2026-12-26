
# Twiggy Genie – System Architecture

## 1. Project Overview
Twiggy Genie is an AI-powered food ordering application. Users can search restaurants, discover dishes, manage dietary preferences, add food to their cart and place orders using natural language.

## 2. System Architecture

```mermaid
flowchart TD
    U[User] --> UI[Web Frontend]
    UI --> API[Express.js Backend]
    API --> AUTH[Authentication and Profile]
    API --> CHAT[AI Chat Service]
    API --> CART[Cart and Order Services]
    CHAT --> AI[Gemini / Groq]
    CHAT --> MCP[MCP Server]
    MCP --> SEARCH[Restaurant Search]
    MCP --> MENU[Menu Tools]
    MCP --> ORDER[Cart and Order Tools]
    AUTH --> DB[(PostgreSQL)]
    SEARCH --> DB
    MENU --> DB
    CART --> DB
    ORDER --> DB
```

## 3. Main Components

### Frontend
- Responsive HTML, CSS and JavaScript interface.
- Natural-language chat interface.
- User profile and dietary preference management.
- Restaurant and dish search results.
- Cart and order confirmation.

### Backend
- Node.js and Express.js.
- REST APIs for authentication, profiles, chat, cart and orders.
- JWT-based authentication.
- Input validation and error handling.

### AI and MCP Integration
- Google Gemini and Groq as AI providers.
- Model Context Protocol for structured tool integration.
- Restaurant search, menu retrieval, cart management and order placement.

### Database
PostgreSQL stores:
- Users and authentication details.
- User profiles and dietary preferences.
- Restaurants and dishes.
- Cart items and orders.
- Allergen information and verification status.

## 4. Data Model

| Entity | Purpose |
|---|---|
| Users | User accounts and login |
| Profiles | City, address, diet and allergens |
| Restaurants | Restaurant details and location |
| Dishes | Menu, price, spice and allergen details |
| Carts | User shopping cart |
| Cart Items | Selected dishes and quantities |
| Orders | Order details and status |
| Order Items | Dishes included in an order |

Relationships:
- One user has one profile.
- One restaurant has multiple dishes.
- One user can have multiple orders.
- One order can contain multiple order items.

## 5. Food Search and Safety

The search service applies:
- City and restaurant availability filters.
- Dietary preference filtering.
- Allergen restrictions.
- Price and spice-level filters.
- Estimated delivery time.
- Restaurant and dish ranking.

Saved dietary and allergen restrictions are enforced by the backend independently of AI-generated responses.

Dishes with unverified allergen information are not treated as safe for allergy-sensitive searches.

## 6. Order Workflow

1. User submits a food request.
2. AI interprets the request.
3. MCP search tool retrieves matching restaurants and dishes.
4. User selects a dish.
5. Cart tool adds or updates the item.
6. Backend validates dietary and allergen restrictions.
7. Order preview displays items, total and estimated delivery time.
8. User confirms the order.
9. Backend creates the order and returns confirmation.

## 7. API and MCP Integration

Important REST endpoints:
- POST /api/signup
- POST /api/login
- GET /api/profile
- PUT /api/profile
- POST /api/chat

MCP tools:
- search_restaurants
- get_menu
- add_to_cart
- update_cart
- preview_order
- place_order

## 8. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Language | TypeScript |
| AI | Google Gemini, Groq |
| Tool Integration | Model Context Protocol |
| Database | PostgreSQL |
| Validation | Zod |
| Authentication | JWT, bcryptjs |
| Deployment | Render |
| Version Control | GitHub |

## 9. Design Trade-offs

- MCP provides structured tool execution instead of unrestricted database access.
- PostgreSQL provides relational data consistency.
- Multiple AI providers provide fallback options, subject to provider availability and rate limits.
- Server-side dietary and allergen checks add a safety layer independent of AI responses.
- Delivery time is estimated using preparation time and distance-based travel time. It is not a guaranteed delivery commitment.
- A responsive web interface supports desktop and mobile users.

## 10. Limitations and Future Improvements

- Improve AI provider rate-limit handling.
- Expand restaurant-verified allergen information.
- Add real-time delivery tracking and notifications.
- Improve automated testing and monitoring.
- Integrate a production payment gateway.
