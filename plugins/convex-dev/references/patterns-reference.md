# Convex Architecture Patterns

## Deep Modules Pattern

Separate business logic from Convex wrappers for testability.

```
convex/
├── model/                    # Business logic (pure, testable)
│   ├── orders.ts             # Pure functions
│   └── orders.test.ts        # Unit tests
├── orders.ts                 # Thin wrappers (query/mutation)
└── schema.ts                 # Database schema
```

### Example

**convex/model/orders.ts** (Pure logic):
```typescript
export type OrderStatus = "pending" | "confirmed" | "shipped" | "delivered";

export function calculateTotal(items: { price: number; quantity: number }[]): number {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

export function canCancel(status: OrderStatus): boolean {
  return status === "pending" || status === "confirmed";
}
```

**convex/orders.ts** (Thin wrapper):
```typescript
import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { calculateTotal } from "./model/orders";

export const create = mutation({
  args: { items: v.array(v.object({ price: v.number(), quantity: v.number() })) },
  returns: v.id("orders"),
  handler: async (ctx, { items }) => {
    const total = calculateTotal(items);
    return await ctx.db.insert("orders", { items, total, status: "pending" });
  },
});
```

### Testing
```bash
npx tsx convex/model/orders.test.ts
```

## Transactional State Machines

Entity status changes with validation.

```typescript
// convex/model/orderStateMachine.ts
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

// convex/orders.ts
export const updateStatus = mutation({
  args: { orderId: v.id("orders"), newStatus: v.string() },
  returns: v.null(),
  handler: async (ctx, { orderId, newStatus }) => {
    const order = await ctx.db.get(orderId);
    if (!order) throw new Error("Order not found");

    if (!canTransition(order.status, newStatus as OrderStatus)) {
      throw new Error(`Invalid transition: ${order.status} -> ${newStatus}`);
    }

    await ctx.db.patch(orderId, { status: newStatus });
    return null;
  },
});
```

## CQRS-Like Separation

Queries for reads, httpActions for webhooks.

```typescript
// Queries - read-only, real-time
export const getOrder = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => ctx.db.get(orderId),
});

// HTTP Actions - for webhooks
// convex/http.ts
http.route({
  path: "/stripe/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();
    await ctx.runAction(internal.stripe.processWebhook, { payload: body });
    return new Response("OK", { status: 200 });
  }),
});
```

## Function Type Selection

| Type | Use For | Characteristics |
|------|---------|-----------------|
| `query` | Read data | Real-time, cached, no side effects |
| `mutation` | Write data | Transactional, atomic |
| `action` | External APIs | Can call mutations, async |
| `httpAction` | Webhooks, REST | HTTP interface |
| `internalQuery` | Internal reads | Not exposed to client |
| `internalMutation` | Internal writes | For scheduling |
| `internalAction` | Internal external calls | For cron jobs |

## Error Handling

```typescript
import { ConvexError } from "convex/values";

export const createOrder = mutation({
  args: { ... },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError({ code: "UNAUTHENTICATED", message: "Login required" });
    }

    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new ConvexError({ code: "NOT_FOUND", message: "User not found" });
    }

    if (user.balance < args.total) {
      throw new ConvexError({
        code: "INSUFFICIENT_FUNDS",
        message: "Not enough balance",
        data: { required: args.total, available: user.balance },
      });
    }

    // Process order...
  },
});

// Client-side
try {
  await createOrder(args);
} catch (error) {
  if (error instanceof ConvexError) {
    const { code, message, data } = error.data;
    // Handle structured error
  }
}
```

## Naming Conventions

**Tables:** Plural, camelCase (`users`, `orderItems`)

**Indexes:** `by_field` or `by_field1_and_field2`

**Functions:** Verb-based, camelCase
- Queries: `get*`, `list*`, `search*`
- Mutations: `create*`, `update*`, `delete*`
- Actions: `send*`, `process*`, `fetch*`

**Avoid generic names:**
- BAD: `getData`, `processItem`
- GOOD: `getOrderById`, `processPaymentRefund`

## File Organization

```
convex/
├── _generated/           # Auto-generated (commit to git!)
├── model/                # Business logic
│   ├── orders.ts
│   └── orders.test.ts
├── schema.ts             # Database schema
├── http.ts               # HTTP endpoints
├── crons.ts              # Scheduled jobs
├── auth.ts               # Auth config
├── orders.ts             # Order functions
├── users.ts              # User functions
└── notifications.ts      # Notification functions
```

## Version Control

**ALWAYS commit `convex/_generated/`** to git:
- Required for CI/CD
- Contains TypeScript types
- Enables type-safe imports
