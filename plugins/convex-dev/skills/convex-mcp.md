---
name: convex-mcp
description: "Use when you need to interact with Convex deployment - query data, run functions, manage environment variables, view logs, or automate testing."
---

# Convex MCP Operations

## CLI Location

```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs
```

## Get Deployment Selector

First, always get the deployment selector:

```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs status --project-dir .
```

Output:
```json
{
  "availableDeployments": [{
    "kind": "ownDev",
    "deploymentSelector": "ownDev:eyJ...",
    "url": "https://your-deployment.convex.cloud"
  }]
}
```

## Available Commands

### status - Deployment info
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs status --project-dir .
```

### tables - List tables and schemas
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs tables --deployment-selector 'SELECTOR'
```

### data - Read table data
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs data \
  --deployment-selector 'SELECTOR' \
  --table-name users \
  --order desc \
  --limit 10
```

### run - Execute function
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs run \
  --deployment-selector 'SELECTOR' \
  --function-name "api:users.get" \
  --args '{"userId": "abc123"}'
```

### functionSpec - List all functions
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs functionSpec --deployment-selector 'SELECTOR'
```

### envList - List environment variables
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs envList --deployment-selector 'SELECTOR'
```

### envSet - Set environment variable
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs envSet \
  --deployment-selector 'SELECTOR' \
  --name API_KEY \
  --value "sk-xxx"
```

### logs - View execution logs
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs logs \
  --deployment-selector 'SELECTOR' \
  --entries-limit 50
```

### runOneoffQuery - Ad-hoc readonly query
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs runOneoffQuery \
  --deployment-selector 'SELECTOR' \
  --query 'import { query } from "convex:/_system/repl/wrappers.js";
export default query({
  handler: async (ctx) => {
    return await ctx.db.query("users").take(5);
  },
});'
```

## TypeScript Client for Automation

```typescript
import { createConvexClient } from 'mcporter';

async function massTest() {
  const convex = await createConvexClient();

  // Get deployment
  const status = await convex.status({ projectDir: '.' });
  const selector = status.json().availableDeployments[0].deploymentSelector;

  // Run tests in parallel
  const testCases = [/* ... */];
  const results = await Promise.all(
    testCases.map(tc => convex.run({
      deploymentSelector: selector,
      functionName: 'api:tests.run',
      args: JSON.stringify(tc),
    }))
  );

  await convex.close();
  return results;
}
```
