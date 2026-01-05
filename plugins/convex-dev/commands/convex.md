---
name: convex
description: "Quick Convex operations - status, deploy, tables, logs"
arguments:
  - name: operation
    description: "Operation to run: status, deploy, tables, logs, data, run, env"
    required: true
  - name: args
    description: "Additional arguments for the operation"
    required: false
---

# Convex Operation: $ARGUMENTS

Execute the requested Convex operation using the MCP CLI.

## Available Operations

- **status**: Get deployment info
- **deploy**: Run `npx convex dev` to deploy
- **tables**: List all tables and schemas
- **logs**: View recent execution logs
- **data [table]**: Read data from a table
- **run [function] [args]**: Execute a function
- **env**: List environment variables

## Execution

Based on the operation requested, run the appropriate command:

### status
```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs status --project-dir .
```

### deploy
```bash
npx convex dev
```

### tables
```bash
# First get selector, then list tables
SELECTOR=$(node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs status --project-dir . --output json | jq -r '.availableDeployments[0].deploymentSelector')
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs tables --deployment-selector "$SELECTOR"
```

### logs
```bash
SELECTOR=$(node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs status --project-dir . --output json | jq -r '.availableDeployments[0].deploymentSelector')
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs logs --deployment-selector "$SELECTOR" --entries-limit 20
```
