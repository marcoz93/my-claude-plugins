# Convex Development Plugin v2.0

A comprehensive Claude Code plugin for Convex development with bundled CLI and extensive knowledge base.

## Features

- **10 Skills** covering all aspects of Convex development
- **4 Specialized Agents** for schema design, queries, UI, and expert assistance
- **Bundled CLI** (1.4MB) for MCP-independent operation
- **Deploy Loop Pattern** for iterative development
- **70KB+ of knowledge** extracted from Convex Chef

## Skills

| Skill | Description |
|-------|-------------|
| convex-fundamentals | Functions, validators, schema, indexes, full-text search |
| convex-queries | Queries, mutations, pagination, optimistic updates |
| convex-actions | Actions, scheduling, HTTP endpoints, file storage |
| convex-components | Presence, ProseMirror, Resend components |
| convex-constraints | Critical limits and restrictions |
| convex-errors | Error handling, deploy loop, troubleshooting |
| convex-secrets | Environment variables and API keys |
| convex-advanced | Optimistic updates, file upload, webhooks |
| convex-ui | React patterns, hooks, components |
| convex-mcp | MCP/CLI operations reference |

## Agents

| Agent | Purpose |
|-------|---------|
| convex-expert | Primary expert for all Convex tasks with deploy loop |
| schema-designer | Schema and index design specialist |
| query-builder | Query and mutation optimization |
| ui-creator | React component and hook patterns |

## CLI Usage

The plugin includes a bundled CLI that works without MCP:

```bash
# Get deployment selector
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs status --project-dir .

# Common operations
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs tables --deployment-selector "$SELECTOR"
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs data --deployment-selector "$SELECTOR" --table-name "tasks"
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs run --deployment-selector "$SELECTOR" --function-name "tasks.js:list" --args '{}'
node ${CLAUDE_PLUGIN_ROOT}/bin/convex-cli.cjs logs --deployment-selector "$SELECTOR"
```

## Installation

This plugin is installed at:
```
.claude/plugins/convex-dev/
```

No additional installation required. The CLI is bundled and self-contained.

## Version History

### v2.0 (2026-01-05)
- Added 4 new skills (constraints, errors, secrets, advanced)
- Expanded 3 existing skills with detailed documentation
- Updated all agents to use CLI instead of MCP
- Added comprehensive deploy loop pattern
- Total: ~3000+ lines of Convex knowledge

### v1.0
- Initial release with 6 skills and 4 agents
