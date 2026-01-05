---
name: convex-constraints
description: "Use when encountering errors, limits, or unexpected behavior. Critical constraints and limitations of Convex."
---

# Convex Constraints & Limitations

## Function Call Restrictions

### CRITICAL: Cannot call actions from queries/mutations
- Queries can call: other queries (via `ctx.runQuery`)
- Mutations can call: queries and other mutations (via `ctx.runQuery`, `ctx.runMutation`)
- Actions can call: queries, mutations, and other actions (via `ctx.runQuery`, `ctx.runMutation`, `ctx.runAction`)
- **NEVER**: Query/Mutation calling an action

```typescript
// WRONG - Will fail at runtime
export const badMutation = mutation({
  handler: async (ctx) => {
    await ctx.runAction(api.myAction); // ERROR: Cannot call action from mutation
  },
});

// CORRECT - Pull out shared logic into helper function
async function sharedLogic() { /* ... */ }

export const myMutation = mutation({
  handler: async (ctx) => {
    await sharedLogic();
  },
});

export const myAction = action({
  handler: async (ctx) => {
    await sharedLogic();
  },
});
```

### Auth State Propagation
- `getAuthUserId()` returns `null` in scheduled functions
- `ctx.getUserIdentity()` returns `null` in scheduled functions
- Must pass userId explicitly to scheduled jobs if needed
- Auth context does NOT propagate across `ctx.scheduler.runAfter()`

```typescript
// WRONG - Auth will be null in scheduled function
export const scheduleTask = mutation({
  handler: async (ctx) => {
    await ctx.scheduler.runAfter(0, internal.tasks.processTask, {});
  },
});

// CORRECT - Pass userId explicitly
export const scheduleTask = mutation({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    await ctx.scheduler.runAfter(0, internal.tasks.processTask, { userId });
  },
});
```

### Race Conditions
- NEVER split read-then-write logic across multiple functions
- Use single mutation for atomic operations
- Convex is ACID per document, not globally
- Multiple function calls from actions can introduce race conditions

## Size Limits

| Resource | Limit |
|----------|-------|
| Document size | 1 MiB |
| Array elements | 8,192 |
| Object entries | 1,024 |
| Object nesting | 16 levels |
| Arguments size | 8 MiB |
| Return value size | 8 MiB |
| Query reads | 16,384 documents |
| Query read size | 8 MiB |
| Mutation writes | 8,192 documents |
| Mutation write size | 8 MiB |
| Query/Mutation time | 1 second |
| Action time | 10 minutes |
| HTTP action response | 20 MiB |
| Scheduled interval | min 10 seconds |

### Hitting Limits
Hitting any limit causes function failure. Design your app to avoid limits:
- For large datasets: Use file storage + JSON files instead of many documents
- For time-intensive operations: Use actions instead of queries/mutations
- For large results: Use pagination

## Index Constraints

- Max 32 indexes per table
- Max 16 fields per index
- Index fields must be at document root (no nested paths like `address.city`)
- Cannot index on optional fields that may be undefined
- Index names `by_id` and `by_creation_time` are reserved (automatic)
- Index definitions MUST be non-empty (`.index("name", [])` is ALWAYS wrong)
- Do NOT include `_creationTime` as last field - it's automatic

```typescript
// WRONG - _creationTime is automatic
.index("by_user_and_time", ["userId", "_creationTime"])

// CORRECT - _creationTime added automatically
.index("by_user", ["userId"])
```

## TypeScript Constraints

- `undefined` becomes `null` in Convex return values
- Functions returning `undefined` or nothing return `null` to client
- Use `v.optional()` for optional fields, not TypeScript `?`
- IDs are strings with type: `Id<"tableName">`
- No `Map`, `Set`, `Date` - use arrays, objects, numbers (timestamps)
- Object field names must be ASCII, non-empty, not start with `$` or `_`

```typescript
// WRONG - Using Date
const event = { date: new Date() };

// CORRECT - Use timestamp number
const event = { date: Date.now() };
```

## Full Text Search Constraints

- Requires `searchIndex` definition in schema
- Max 16 `filterFields` per search index
- Search queries return max 256 results
- Cannot combine `.withSearchIndex()` with `.withIndex()` in same query
- Only ONE search index can be used per query

```typescript
// WRONG - Cannot combine search with regular index
await ctx.db
  .query("messages")
  .withSearchIndex("search_body", (q) => q.search("body", "hello"))
  .withIndex("by_channel", (q) => q.eq("channel", "general")) // ERROR
  .collect();

// CORRECT - Use filterFields in search index
// Schema: .searchIndex("search_body", { searchField: "body", filterFields: ["channel"] })
await ctx.db
  .query("messages")
  .withSearchIndex("search_body", (q) =>
    q.search("body", "hello").eq("channel", "general")
  )
  .collect();
```

## Query Constraints

- Do NOT use `.filter()` - use indexes with `.withIndex()` instead
- No `.delete()` method - use `.collect()` then `ctx.db.delete(doc._id)`
- `.unique()` throws if multiple results match
- Cannot call queries directly - use function references (`api.module.func`)

## Scheduler Constraints

- Minimum interval: 10 seconds between scheduled calls
- Scheduled jobs have no auth context
- Must use function references, not function directly
- Scheduling is transactional within mutations

```typescript
// WRONG - Scheduling too frequently
for (let i = 0; i < 100; i++) {
  await ctx.scheduler.runAfter(i * 1000, internal.process, {}); // 1 second apart
}

// CORRECT - Batch work or use longer intervals
await ctx.scheduler.runAfter(0, internal.processBatch, { items: allItems });
```

## HTTP Action Constraints

- No request body size limit (streaming)
- Response limit: 20 MiB
- Path must be exact (e.g., `/api/webhook` is registered at `/api/webhook`)
- No auth context by default - must validate tokens manually
