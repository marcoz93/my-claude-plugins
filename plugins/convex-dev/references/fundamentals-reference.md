# Convex Fundamentals Reference

## Function Syntax

All Convex functions use the object syntax with validators.

### Query
```typescript
import { query } from "./_generated/server";
import { v } from "convex/values";

export const getUser = query({
  args: { userId: v.id("users") },
  returns: v.union(v.object({ name: v.string(), email: v.string() }), v.null()),
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});
```

### Mutation
```typescript
import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const createUser = mutation({
  args: { name: v.string(), email: v.string() },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("users", args);
  },
});
```

### Action (External APIs)
```typescript
"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";

export const sendEmail = action({
  args: { to: v.string(), subject: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const apiKey = process.env.SENDGRID_API_KEY;
    // External API call...
    return true;
  },
});
```

### Internal Functions
```typescript
import { internalQuery, internalMutation, internalAction } from "./_generated/server";

export const internalGetUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => ctx.db.get(args.userId),
});

// Call from other functions
await ctx.runQuery(internal.users.internalGetUser, { userId });
```

## Validators

```typescript
import { v } from "convex/values";

// Primitives
v.string()
v.number()
v.boolean()
v.null()
v.int64()
v.float64()
v.bytes()

// Complex
v.id("tableName")              // Document ID
v.object({ key: v.string() })  // Object with specific shape
v.array(v.string())            // Array of type
v.union(v.string(), v.null()) // One of multiple types
v.optional(v.string())         // Optional field
v.literal("value")             // Exact value
v.any()                        // Any value (use sparingly)

// Examples
v.object({
  name: v.string(),
  age: v.optional(v.number()),
  role: v.union(v.literal("admin"), v.literal("user")),
  tags: v.array(v.string()),
})
```

## Schema Definition

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    createdAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_role", ["role"]),

  messages: defineTable({
    userId: v.id("users"),
    content: v.string(),
    channelId: v.id("channels"),
  })
    .index("by_user", ["userId"])
    .index("by_channel", ["channelId"])
    .index("by_channel_and_user", ["channelId", "userId"]),
});
```

## Database Operations

```typescript
// Get by ID
const doc = await ctx.db.get(id);

// Insert
const newId = await ctx.db.insert("tableName", { field: "value" });

// Patch (update specific fields)
await ctx.db.patch(id, { field: "newValue" });

// Replace (replace entire document)
await ctx.db.replace(id, { ...newDoc });

// Delete
await ctx.db.delete(id);

// Query with index
const results = await ctx.db
  .query("tableName")
  .withIndex("by_field", (q) => q.eq("field", value))
  .collect();

// Query with order
const ordered = await ctx.db
  .query("tableName")
  .order("desc")
  .take(10);

// Pagination
const page = await ctx.db
  .query("tableName")
  .paginate(paginationOpts);
```

## Index Patterns

```typescript
// Single field
.index("by_email", ["email"])

// Compound (order matters!)
.index("by_status_and_priority", ["status", "priority"])

// For sorting
.index("by_createdAt", ["createdAt"])

// Query compound index
const results = await ctx.db
  .query("tasks")
  .withIndex("by_status_and_priority", (q) =>
    q.eq("status", "active").eq("priority", "high")
  )
  .collect();

// Range query
const results = await ctx.db
  .query("products")
  .withIndex("by_price", (q) =>
    q.gte("price", 100).lte("price", 500)
  )
  .collect();
```

## Authentication

```typescript
// Get current user identity
const identity = await ctx.auth.getUserIdentity();
if (!identity) {
  throw new Error("Not authenticated");
}

// Identity fields
identity.subject       // User ID from auth provider
identity.tokenIdentifier // Unique per auth session
identity.email         // User email (if available)
identity.name          // User name (if available)
```

## Scheduling

```typescript
// Schedule after delay
await ctx.scheduler.runAfter(
  60000, // 1 minute
  internal.tasks.processTask,
  { taskId }
);

// Schedule at specific time
await ctx.scheduler.runAt(
  new Date("2025-01-01T00:00:00Z").getTime(),
  internal.notifications.sendNewYear,
  {}
);

// Cancel scheduled job
await ctx.scheduler.cancel(scheduledJobId);
```

## File Storage

```typescript
// Generate upload URL
const uploadUrl = await ctx.storage.generateUploadUrl();

// Get file URL
const url = await ctx.storage.getUrl(storageId);

// Delete file
await ctx.storage.delete(storageId);
```

## HTTP Endpoints

```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";

const http = httpRouter();

http.route({
  path: "/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    await ctx.runMutation(internal.webhooks.process, { data: body });
    return new Response("OK", { status: 200 });
  }),
});

export default http;
```

## Best Practices

1. **Always use validators** for args and returns
2. **Always use indexes** for queries (never .filter() alone)
3. **Paginate large queries** with .paginate() or .take()
4. **Use internal functions** for scheduling and ctx.run*
5. **Trust ctx.auth** not user-provided auth data
6. **Separate hot/cold data** to minimize re-renders
