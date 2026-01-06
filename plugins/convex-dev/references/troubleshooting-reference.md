# Troubleshooting Guide

## Common Errors

### "Cannot find module './_generated/api'"

**Cause:** Generated types not created yet.

**Fix:**
```bash
npx convex dev
# Or
npx convex codegen
```

### "Index 'by_field' is not defined"

**Cause:** Schema doesn't have the index you're querying.

**Fix:** Add index to schema.ts:
```typescript
defineTable({
  field: v.string(),
}).index("by_field", ["field"])
```

Then redeploy:
```bash
npx convex dev --once
```

### "Document validation failed"

**Cause:** Data doesn't match schema validators.

**Fix:** Check that inserted data matches schema exactly:
```typescript
// Schema expects
{ name: v.string(), age: v.number() }

// Wrong
await ctx.db.insert("users", { name: "John" }); // Missing age!

// Correct
await ctx.db.insert("users", { name: "John", age: 30 });
```

### "Function 'x' is not a query/mutation"

**Cause:** Using wrong import (api vs internal).

**Fix:**
```typescript
// For public functions
import { api } from "./_generated/api";
await ctx.runQuery(api.users.get, { ... });

// For internal functions
import { internal } from "./_generated/api";
await ctx.runMutation(internal.users.create, { ... });
```

### "Convex deployment failed"

**Cause:** Usually TypeScript errors or schema issues.

**Fix:**
```bash
# Check for TS errors first
npx tsc --noEmit

# Then deploy
npx convex deploy
```

### "Query timeout exceeded"

**Cause:** Query taking too long (>5 seconds).

**Fix:**
1. Add index for the query
2. Use pagination instead of .collect()
3. Reduce data size

```typescript
// Before (slow)
const all = await ctx.db.query("items").collect();

// After (fast)
const page = await ctx.db
  .query("items")
  .withIndex("by_category", (q) => q.eq("category", cat))
  .paginate(paginationOpts);
```

### "Too many documents read"

**Cause:** Exceeding 16,384 document limit per query.

**Fix:** Use pagination:
```typescript
const { page, isDone, continueCursor } = await ctx.db
  .query("items")
  .paginate({ numItems: 100, cursor });
```

### Reserved Word Filename Error

**Cause:** File named with reserved word (import.ts, export.ts, class.ts).

**Fix:** Rename file:
- `import.ts` → `dataImport.ts`
- `export.ts` → `dataExport.ts`
- `class.ts` → `userClass.ts`

## Deploy Loop Pattern

When Convex dev fails, follow this loop:

```
1. Read error message
2. Fix the issue in code
3. Save files
4. Check if npx convex dev picks it up
5. If not, run: npx convex dev --once
6. Repeat until success
```

## Debugging Tips

### View Logs
```bash
# Recent logs
npx convex logs

# Production logs
npx convex logs --prod

# Follow logs in real-time
npx convex logs --follow

# More history
npx convex logs --history 50
```

### Inspect Data
```bash
# View table data
npx convex data users

# List functions
npx convex function-spec
```

### Test Functions Directly
```bash
# Run a query
npx convex run users:get '{"userId": "..."}'

# Run a mutation
npx convex run users:create '{"name": "Test"}'
```

## Testing

### Unit Tests (Pure Functions)
```typescript
// convex/model/orders.test.ts
import { calculateTotal } from "./orders";

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    console.log(`✗ ${name}: ${e}`);
  }
}

test("calculates total correctly", () => {
  const items = [{ price: 100, quantity: 2 }];
  const total = calculateTotal(items);
  if (total !== 200) throw new Error(`Expected 200, got ${total}`);
});

// Run: npx tsx convex/model/orders.test.ts
```

### Integration Tests
```bash
npm install -D convex-test vitest
```

```typescript
// convex/orders.test.ts
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

test("create order", async () => {
  const t = convexTest(schema);

  const orderId = await t.mutation(api.orders.create, {
    items: [{ price: 100, quantity: 2 }],
  });

  expect(orderId).toBeDefined();

  const order = await t.query(api.orders.get, { orderId });
  expect(order?.total).toBe(200);
});
```

## Common Anti-Patterns

| Anti-Pattern | Problem | Solution |
|--------------|---------|----------|
| `.filter()` without index | Full table scan | Use `.withIndex()` |
| Unbounded `.collect()` | Memory/bandwidth | Use `.paginate()` or `.take()` |
| Missing `returns` validator | Type safety lost | Always add `returns` |
| Public function in scheduler | Security risk | Use `internal.*` |
| Trusting user input for auth | Spoofable | Use `ctx.auth` |
| Logic in mutations | Hard to test | Use deep modules pattern |
| Reserved word filenames | Import errors | Rename files |

## Getting Help

1. **Convex Discord**: https://discord.gg/convex
2. **Convex Docs**: https://docs.convex.dev
3. **Stack Overflow**: Tag `convex`
4. **GitHub Issues**: https://github.com/get-convex/convex-backend
