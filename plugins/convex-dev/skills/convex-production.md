---
name: convex-production
description: "Use when deploying Convex to production, setting up CI/CD, managing environment variables, migrations, preview deployments, or implementing the deep modules pattern for testable code."
---

# Convex Production & Deployment

## Quick Reference

| Command | Purpose |
|---------|---------|
| `npx convex dev --once` | Push to DEV deployment |
| `npx convex deploy` | Push to PROD deployment |
| `npx convex env list --prod` | List PROD env vars |
| `npx convex env set --prod KEY=value` | Set PROD env var |
| `npx convex logs --prod` | View production logs |
| `npx convex deploy-key create --prod` | Create deploy key for CI/CD |

## Production Checklist

Before deploying to production:

1. [ ] **Run tests**: `npm test`
2. [ ] **Check types**: `npx convex codegen && npx tsc --noEmit`
3. [ ] **Verify env vars**: `npx convex env list --prod`
4. [ ] **Deploy backend**: `npx convex deploy`
5. [ ] **Build frontend**: `npm run build`
6. [ ] **Deploy frontend**: Use hosting provider (Vercel, Netlify, Cloudflare)
7. [ ] **Verify**: Check logs and test endpoints

---

## Deep Modules Pattern (Testable Code)

### Structure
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
    return await ctx.db.insert("orders", { items, total, status: "pending", createdAt: Date.now() });
  },
});
```

### Running Tests
```bash
npx tsx convex/model/orders.test.ts
```

---

## Deploy Keys (CI/CD)

Generate deploy key for automated deployments:

```bash
# Generate production deploy key
npx convex deploy-key create --name "github-actions" --prod
```

Use in CI:
```yaml
# .github/workflows/deploy.yml
- name: Deploy to Convex
  env:
    CONVEX_DEPLOY_KEY: ${{ secrets.CONVEX_DEPLOY_KEY }}
  run: npx convex deploy
```

---

## Environment Variables

```bash
# Set via CLI
npx convex env set --prod OPENAI_API_KEY=sk-xxx

# List all
npx convex env list --prod
```

Access in code (actions only):
```typescript
"use node";
export const callApi = action({
  handler: async (ctx) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY not set");
    // Use apiKey...
  },
});
```

---

## Migrations (Expand & Contract)

Safe schema changes in 4 phases:

**Phase 1: Expand** - Add new optional field
```typescript
// schema.ts
users: defineTable({
  email: v.string(),
  name: v.optional(v.string()), // NEW - optional first
})
```

**Phase 2: Migrate** - Backfill existing data
```typescript
export const backfillNames = mutation({
  handler: async (ctx) => {
    const users = await ctx.db.query("users").take(100);
    for (const user of users) {
      if (!user.name) {
        await ctx.db.patch(user._id, { name: "Unknown" });
      }
    }
    return { processed: users.length };
  },
});
```

**Phase 3: Contract** - Make field required
```typescript
// schema.ts (after migration)
users: defineTable({
  email: v.string(),
  name: v.string(), // Now required
})
```

**Phase 4: Cleanup** - Remove old field handling

---

## CI/CD Workflow (GitHub Actions)

```yaml
# .github/workflows/convex.yml
name: Deploy Convex

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci

      - name: Type Check
        run: npx convex codegen && npx tsc --noEmit

      - name: Run Tests
        run: npm test

      - name: Deploy to Convex (main only)
        if: github.ref == 'refs/heads/main'
        env:
          CONVEX_DEPLOY_KEY: ${{ secrets.CONVEX_DEPLOY_KEY }}
        run: npx convex deploy
```

---

## Preview Deployments

For PR-based testing with isolated backend:

```bash
# Create preview deployment
npx convex deploy --preview my-feature-branch

# Get preview URL
# Returns: https://your-project-preview-xyz.convex.cloud
```

**Limits:**
- Free: 5 days retention
- Pro: 14 days retention

---

## Common Mistakes

| Mistake | Why It's Bad | Fix |
|---------|--------------|-----|
| Skipping tests | Bugs in production | Test pure functions first |
| Logic in wrappers | Hard to test | Move to `model/` |
| No validators | Security risk | Always define `args` and `returns` |
| Using `.filter()` | Full table scan | Use `.withIndex()` |
| Deleting fields directly | Breaks existing queries | Use expand & contract pattern |
| Committing secrets | Security breach | Use `npx convex env set` |

---

## Useful Commands

```bash
# Development
npx convex dev              # Watch mode
npx convex dev --once       # Deploy once

# Production
npx convex deploy           # Deploy to prod
npx convex logs --prod      # View prod logs

# Data inspection
npx convex data [table]     # View table data
npx convex function-spec    # List all functions

# Testing
npx tsx convex/model/[file].test.ts
```

---

## References

For detailed guides, see `references/`:
- `production-reference.md` - Full production guide
- `security-reference.md` - Auth and access control
- `performance-reference.md` - Cost and query optimization
