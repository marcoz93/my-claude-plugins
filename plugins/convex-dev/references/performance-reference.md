# Performance & Cost Optimization

**Bandwidth is often the largest cost.** Costs driven by function execution time, storage, and database bandwidth.

## Golden Rule: "Index What You Query"

Queries without `.withIndex()` perform full table scans — the single largest contributor to excess bandwidth usage.

```typescript
// BAD - full table scan
const tomsMessages = await ctx.db
  .query("messages")
  .filter((q) => q.eq(q.field("author"), "Tom"))
  .collect();

// GOOD - indexed query
defineTable({
  author: v.string(),
}).index("by_author", ["author"]);

const tomsMessages = await ctx.db
  .query("messages")
  .withIndex("by_author", (q) => q.eq("author", "Tom"))
  .collect();
```

## Never Fetch Unbounded Collections

A query returning 1,000+ documents consumes significant bandwidth. Always use `.paginate()` or `.take()`.

```typescript
// BAD - could return millions of documents
const allMovies = await ctx.db.query("movies").collect();

// GOOD - paginated
import { paginationOptsValidator } from "convex/server";

export const listMessages = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    return await ctx.db
      .query("messages")
      .order("desc")
      .paginate(paginationOpts);
  },
});

// GOOD - limited
const messages = await ctx.db.query("messages").take(100);
```

## Compound Indexes for Multi-Field Queries

Order matters. Match the order of your `eq` filters.

```typescript
defineTable({
  status: v.string(),
  priority: v.string(),
  dueDate: v.number(),
})
  .index("by_status_and_priority", ["status", "priority"])
  .index("by_status_and_due", ["status", "dueDate"]);

// Query matches index order
const tasks = await ctx.db
  .query("tasks")
  .withIndex("by_status_and_priority", (q) =>
    q.eq("status", "active").eq("priority", "high")
  )
  .collect();
```

## Indexes Define Sort Order

An index also defines sort order. To sort by a field, you need an index on it.

```typescript
// Ordered query
const messages = await ctx.db
  .query("messages")
  .withIndex("by_channel", (q) => q.eq("channelId", channelId))
  .order("desc")
  .take(50);
```

## Separate Hot and Cold Data

When a document has frequently-updated fields mixed with static fields, the entire document is re-sent on every update.

```typescript
// BAD - view counter causes entire doc to resend
defineTable({
  title: v.string(),
  body: v.string(),
  viewCount: v.number(),
});

// GOOD - separated by update frequency
defineTable({ title: v.string(), body: v.string() }); // posts (rarely changes)
defineTable({ postId: v.id("posts"), viewCount: v.number() }) // stats (frequently)
  .index("by_post", ["postId"]);
```

## Batch Mutations

Instead of many small mutations, create a single mutation accepting an array.

```typescript
// BAD - loop of mutations
for (const item of items) {
  await api.items.create(item);
}

// GOOD - batch mutation
export const batchCreateItems = mutation({
  args: { items: v.array(v.object({ name: v.string() })) },
  returns: v.null(),
  handler: async (ctx, { items }) => {
    for (const item of items) {
      await ctx.db.insert("items", item);
    }
    return null;
  },
});
```

## Query Segmentation for Better Caching

Separate queries by update frequency.

```typescript
// BAD - entire result invalidates if ANY part changes
export const getUser = query({
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    const notifications = await ctx.db.query("notifications")...collect();
    return { user, notifications };
  },
});

// GOOD - separate queries
export const getUser = query({
  handler: (ctx, { userId }) => ctx.db.get(userId),
});

export const getUnreadNotifications = query({
  handler: async (ctx, { userId }) => {
    return await ctx.db.query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
  },
});
```

## Use `.unique()` vs `.first()` Appropriately

- **`.unique()`**: Enforces exactly one result (throws if multiple)
- **`.first()`**: Returns first result or null

```typescript
// Use .unique() when expecting exactly one
const user = await ctx.db
  .query("users")
  .withIndex("by_email", (q) => q.eq("email", email))
  .unique();

// Use .first() when getting most recent
const latestMessage = await ctx.db
  .query("messages")
  .withIndex("by_channel", (q) => q.eq("channelId", channelId))
  .order("desc")
  .first();
```

## Minimize `ctx.runQuery/runMutation` Calls from Actions

Each call is a separate transaction; risk of inconsistency between calls.

```typescript
// BAD - multiple sequential transactions
export const processOrder = action({
  handler: async (ctx, { orderId }) => {
    const order = await ctx.runQuery(api.orders.get, { orderId });
    const user = await ctx.runQuery(api.users.get, { userId: order.userId });
    // Order might have changed between these calls!
  },
});

// GOOD - single transaction
export const processOrder = action({
  handler: async (ctx, { orderId }) => {
    const { order, user } = await ctx.runQuery(
      internal.orders.getOrderWithUser,
      { orderId }
    );
  },
});
```

## Performance Checklist

- [ ] Indexes exist for all query patterns
- [ ] Compound indexes match filter order
- [ ] No unbounded `.collect()` calls
- [ ] Pagination used for large result sets
- [ ] Query segmentation for cache optimization
- [ ] Hot/cold data separated
- [ ] Minimal `ctx.runQuery/runMutation` from actions
- [ ] Use `.withIndex()` not `.filter()` on queries
- [ ] Proper `.unique()` vs `.first()` usage
