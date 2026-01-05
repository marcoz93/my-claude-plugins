---
name: convex-secrets
description: "Use when working with API keys, secrets, or environment variables in Convex."
---

# Convex Secrets & Environment Variables

## Setup Process

### Step 1: Define variables needed
List all API keys and secrets required for your application:
- API keys for external services (OpenAI, Stripe, etc.)
- Authentication secrets
- Third-party service credentials

### Step 2: Add to Convex Dashboard
Navigate to the environment variables settings:
https://dashboard.convex.dev/d/{deploymentName}/settings/environment-variables

Or instruct the user:
1. Open the "Database" tab
2. Click on "Settings" (with the gear icon)
3. Click on "Environment variables"
4. Add the variable with the exact name needed

### Step 3: Access in code (actions only with "use node")
Environment variables can ONLY be accessed in Convex actions that use the Node.js runtime:

```typescript
"use node";

import { action } from "./_generated/server";

export const myAction = action({
  handler: async () => {
    const apiKey = process.env.OPENAI_API_KEY;
    // Use the API key...
  },
});
```

## Rules

1. **NEVER hardcode secrets in source code** - Always use environment variables
2. **NEVER commit .env files with real secrets** - Add `.env` to `.gitignore`
3. **Actions only**: `process.env` only works in actions with `"use node"` directive
4. **Queries/mutations**: Cannot access environment variables directly - they run in Convex's V8 runtime without Node.js APIs

## CLI Commands

Use the Convex MCP tools or CLI to manage environment variables:

```bash
# List environment variables
node .claude/plugins/convex-dev/bin/convex-cli.cjs envList --deployment-selector "$SELECTOR"

# Set variable
node .claude/plugins/convex-dev/bin/convex-cli.cjs envSet --deployment-selector "$SELECTOR" --name "API_KEY" --value "sk-..."

# Get a specific variable
node .claude/plugins/convex-dev/bin/convex-cli.cjs envGet --deployment-selector "$SELECTOR" --name "API_KEY"

# Remove variable
node .claude/plugins/convex-dev/bin/convex-cli.cjs envRemove --deployment-selector "$SELECTOR" --name "API_KEY"
```

## MCP Tools Available

- `mcp__convex__envList` - List all environment variables
- `mcp__convex__envGet` - Get a specific environment variable
- `mcp__convex__envSet` - Set an environment variable
- `mcp__convex__envRemove` - Remove an environment variable

## Common Secrets

| Service | Variable Name | Example |
|---------|--------------|---------|
| OpenAI | `OPENAI_API_KEY` | `sk-...` |
| Anthropic | `ANTHROPIC_API_KEY` | `sk-ant-...` |
| Stripe | `STRIPE_SECRET_KEY` | `sk_live_...` |
| Resend | `RESEND_API_KEY` | `re_...` |
