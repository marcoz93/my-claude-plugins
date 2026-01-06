# Convex Development Plugin v3.0

Comprehensive Claude Code plugin for Convex development with validation hooks, code review agent, and consolidated knowledge base.

## Features

- **5 Skills** covering all Convex development (consolidated from 10)
- **5 Agents** including code reviewer for best practices
- **2 Validation Hooks** (post-edit + pre-deploy)
- **6 Reference Guides** for deep-dive topics
- **Bundled CLI** (1.4MB) for MCP-independent operation
- **Anti-patterns Scanner** script

## Skills

| Skill | Description |
|-------|-------------|
| convex-fundamentals | Functions, validators, schema, indexes |
| convex-patterns | Queries, mutations, actions, components, optimistic updates |
| convex-production | CI/CD, deploy keys, migrations, deep modules pattern |
| convex-constraints | System limits and restrictions |
| convex-ui | React patterns and hooks |

## Agents

| Agent | Purpose |
|-------|---------|
| convex-expert | Primary expert, orchestrates development |
| schema-designer | Database schema and indexes |
| query-builder | Query and mutation optimization |
| ui-creator | React component patterns |
| code-reviewer | Review code for best practices, security, performance |

## Validation Hooks

| Hook | Trigger | Purpose |
|------|---------|---------|
| validate-convex-edit | PostToolUse (Edit/Write) | Check patterns after edits |
| validate-convex-deploy | PreToolUse (Bash) | Validate before deploy |

**Automatic checks:**
- `.filter()` without index → warn
- Unbounded `.collect()` → warn
- Missing `returns` validator → info
- Reserved word filenames → block
- TypeScript errors before deploy → block

## References

Detailed guides in `references/`:

| Reference | Topics |
|-----------|--------|
| fundamentals-reference.md | Validators, schema, functions, authentication |
| patterns-reference.md | Deep modules, CQRS, state machines, error handling |
| production-reference.md | Deploy keys, CI/CD, migrations, env vars |
| security-reference.md | Auth, RLS, RBAC, input validation |
| performance-reference.md | Indexes, pagination, cost optimization |
| troubleshooting-reference.md | Common errors, debugging, testing |

## Scripts

```bash
# Run anti-patterns scanner
python ${CLAUDE_PLUGIN_ROOT}/scripts/anti_patterns_scanner.py ./convex
```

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

### v3.0 (2026-01-06)
- **Consolidated skills:** 10 → 5 for better organization
- **Added code-reviewer agent:** Review code for best practices
- **Added validation hooks:** Automatic post-edit + pre-deploy checks
- **Consolidated references:** 16 docs → 6 organized guides
- **Added anti-patterns scanner:** Python script for code analysis
- **Improved structure:** Skills + agents + hooks + references

### v2.0 (2026-01-05)
- Added 4 new skills (constraints, errors, secrets, advanced)
- Expanded 3 existing skills with detailed documentation
- Updated all agents to use CLI instead of MCP
- Added comprehensive deploy loop pattern
- Total: ~3000+ lines of Convex knowledge

### v1.0
- Initial release with 6 skills and 4 agents
