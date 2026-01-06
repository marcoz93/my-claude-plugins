# Production Deployment Guide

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

Before deploying:

1. [ ] Run tests: `npm test`
2. [ ] Check types: `npx convex codegen && npx tsc --noEmit`
3. [ ] Verify env vars: `npx convex env list --prod`
4. [ ] Deploy backend: `npx convex deploy`
5. [ ] Build frontend: `npm run build`
6. [ ] Deploy frontend: Use hosting provider
7. [ ] Verify: Check logs and test endpoints

## Deploy Keys

For CI/CD without interactive login:

```bash
# Generate production deploy key
npx convex deploy-key create --name "github-actions" --prod
# Output: prod:xxx

# Use in CI
CONVEX_DEPLOY_KEY=prod:xxx npx convex deploy
```

Types:
- **prod:** Deploy to production only
- **preview:** Deploy preview deployments
- **admin:** Full access (avoid in CI)

## Environment Variables

```bash
# Set via CLI
npx convex env set --prod OPENAI_API_KEY=sk-xxx

# List all
npx convex env list --prod

# Access in code (actions only)
const apiKey = process.env.OPENAI_API_KEY;
```

**System variables (auto-set):**
- `CONVEX_CLOUD_URL` - Your deployment URL
- `CONVEX_SITE_URL` - Your HTTP endpoints URL

## CI/CD Workflow (GitHub Actions)

```yaml
# .github/workflows/convex.yml
name: Deploy Convex

on:
  push:
    branches: [main]
  pull_request:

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

## Preview Deployments

For PR-based testing with isolated backend:

```bash
# Create preview deployment
npx convex deploy --preview my-feature-branch
```

**Lifetime limits:**
- Free: 5 days
- Pro: 14 days

## Migrations (Expand & Contract)

Safe schema changes in 4 phases:

**Phase 1: Expand** - Add new optional field
```typescript
name: v.optional(v.string()), // NEW - optional first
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
name: v.string(), // Now required
```

**Phase 4: Cleanup** - Remove old field handling

## Frontend Hosting

### Cloudflare Pages
```bash
# Production (MUST use --branch main)
wrangler pages deploy dist --project-name myapp --branch main

# Preview
wrangler pages deploy dist --project-name myapp
```

### Vercel
```bash
vercel --prod
```

### Netlify
```bash
netlify deploy --prod
```

## Monitoring

```bash
# View logs
npx convex logs --prod

# Recent logs
npx convex logs --prod --history 20

# Follow logs
npx convex logs --prod --follow
```

## Rollback

If deployment fails:

1. Check logs: `npx convex logs --prod`
2. Revert code: `git revert HEAD && git push`
3. Redeploy: `npx convex deploy`

Or use Convex Dashboard to revert to previous deployment.
