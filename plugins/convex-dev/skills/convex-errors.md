---
name: convex-errors
description: "Use when debugging errors, deploy failures, or API issues. Error codes, recovery patterns, and troubleshooting."
---

# Convex Error Handling

## Deploy Errors

### esbuild Bundler Errors
**Symptom:** Error mentioning esbuild, bundling, or Node.js APIs
**Cause:** Using Node.js APIs (fetch, process, fs) in query/mutation
**Fix:** Create separate file with "use node"; at top, move code to action

Example of correct structure:
```ts
// convex/nodeActions.ts
"use node";

import { internalAction } from "./_generated/server";
import { v } from "convex/values";

export const fetchExternal = internalAction({
  args: { url: v.string() },
  handler: async (ctx, args) => {
    const response = await fetch(args.url);
    return await response.json();
  },
});
```

### TypeScript Errors
**Symptom:** Type errors in convex/_generated/
**Fix:** Run `npx convex dev` to regenerate types

**Symptom:** Circular type reference
**Fix:** Add explicit type annotation when calling same-file functions:
```ts
const result: string = await ctx.runQuery(api.example.f, { name: "Bob" });
```

### Schema Mismatch
**Symptom:** "Document does not match schema"
**Fix:** Update schema or data to match

**Symptom:** "Index already exists" or duplicate index error
**Fix:** Remove duplicate index definitions. Remember:
- `by_id` and `by_creation_time` are automatic - never define them
- Never include `_creationTime` as the last field in custom indexes

### Import/Module Errors
**Symptom:** "Cannot find module"
**Causes and fixes:**
- Missing npm package: Run `npm install`
- Wrong import path: Check relative paths in convex/ folder
- Missing generated files: Run `npx convex dev`

## HTTP Status Codes

| Code | Meaning | Action |
|------|---------|--------|
| 401 | Invalid API key | Check CONVEX_DEPLOY_KEY or provider API key |
| 413 | Request too large | Reduce payload size (max 8 MiB for args/return) |
| 429 | Rate limited | Wait and retry with exponential backoff |
| 500 | Server error | Retry, check function logs |
| 529 | API overloaded | Wait longer, retry with backoff |

## Exponential Backoff Pattern

Use this pattern when retrying failed requests:

```typescript
function exponentialBackoff(numFailures: number): number {
  const jitter = Math.random() + 0.5; // 0.5 to 1.5
  const delay = 1000 * Math.pow(2, numFailures) * jitter;
  return Math.min(delay, 30000); // Cap at 30 seconds
}

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 5
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      // Don't retry on non-retryable errors
      if (error instanceof Error) {
        const status = (error as any).status;
        if (status === 401 || status === 413) {
          throw error; // Not retryable
        }
      }

      const delay = exponentialBackoff(attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}
```

## Deploy Loop Pattern

When developing with Convex, follow this cycle:

1. Make changes to convex/ files
2. Deploy: `npx convex dev --once`
3. If error: parse message, fix the issue, go to step 2
4. Max 5 consecutive failures = stop and ask user for help
5. Success = continue development

## Common Error Messages and Solutions

### Database Access Errors

**Error:** "ctx.db is not available in actions"
**Solution:** Actions cannot directly access the database. Use `ctx.runQuery` or `ctx.runMutation`:
```ts
export const myAction = action({
  args: {},
  handler: async (ctx) => {
    // Wrong: const doc = await ctx.db.get(id);
    // Correct:
    const doc = await ctx.runQuery(internal.myModule.getDoc, { id });
  },
});
```

**Error:** "Document not found" or null from ctx.db.get
**Solution:** Always check if document exists:
```ts
const doc = await ctx.db.get(id);
if (!doc) {
  throw new Error(`Document ${id} not found`);
}
```

### Function Execution Errors

**Error:** "Function took too long" / Timeout
**Solutions:**
- Queries/mutations: Must complete within 1 second
- Actions: Must complete within 10 minutes
- Split large operations into smaller chunks
- Use pagination for large data sets
- Move heavy computation to actions

**Error:** "Too many documents read/written"
**Solutions:**
- Queries/mutations can read max 16,384 documents
- Mutations can write max 8,192 documents
- Use pagination or batch processing
- Filter with indexes instead of collecting all

### Limit Errors

**Error:** "Array too large" / "Array has more than 8192 elements"
**Solution:** Arrays can have at most 8,192 elements. Paginate or restructure data.

**Error:** "Object too deep" / "Nesting depth exceeded"
**Solution:** Objects can only be nested up to 16 levels deep.

**Error:** "Document too large" / "Record exceeds 1MiB"
**Solution:** Store large data in file storage, keep document under 1MiB.

**Error:** "Return value too large"
**Solution:** Return values must be under 8MiB. Use pagination or file storage.

### Validator Errors

**Error:** "Argument validation failed"
**Solution:** Check that arguments match the validators exactly:
```ts
// Validator expects v.string(), but received undefined
args: { name: v.optional(v.string()) } // Add v.optional if field is optional
```

**Error:** "Invalid field name" / "Field names must be ASCII"
**Solution:** Object field names must be ASCII, non-empty, and not start with "$" or "_":
```ts
// Wrong: { "emoji-key": value, "_private": data }
// Correct: { "emojiKey": value, "privateData": data }
```

### Auth Errors

**Error:** "User not found" / "Not authenticated"
**Solution:** Check auth state and handle unauthenticated users:
```ts
const userId = await getAuthUserId(ctx);
if (!userId) {
  throw new Error("Must be logged in");
}
```

**Error:** Auth returns null in scheduled job
**Solution:** Auth doesn't propagate to scheduled functions. Pass user ID explicitly:
```ts
// In the scheduling function:
await ctx.scheduler.runAfter(0, internal.jobs.process, {
  userId: userId, // Pass explicitly
});
```

### Index Errors

**Error:** "Index not found"
**Solution:** Define the index in schema.ts and redeploy:
```ts
defineTable({ ... })
  .index("by_field", ["field"])
```

**Error:** "Query uses index incorrectly"
**Solution:** Index fields must be queried in order:
```ts
// Index: ["field1", "field2"]
// Correct: q.eq("field1", val1).eq("field2", val2)
// Wrong: q.eq("field2", val2) // Can't skip field1
```

## Provider-Specific Error Handling

### Rate Limiting with Fallback

When using external APIs, implement fallback mechanisms:

```typescript
// Example: Anthropic rate limit fallback
async function callWithFallback(request: Request) {
  const response = await fetch(request);

  if (response.status === 429 || response.status === 529) {
    // Rate limited or overloaded - use backup
    const backupKey = process.env.BACKUP_API_KEY;
    if (backupKey) {
      request.headers.set("Authorization", `Bearer ${backupKey}`);
      return await fetch(request);
    }
  }

  return response;
}
```

## Debugging Tips

1. **Check function logs:** Use `npx convex logs` to see real-time logs
2. **Add console.log:** Logs appear in the Convex dashboard
3. **Validate locally:** Test validators with sample data before deploying
4. **Inspect data:** Use Convex dashboard to view table contents
5. **Check schema:** Ensure schema.ts matches your data structure
