---
name: validate-convex
description: "Validates Convex code patterns before writing files"
event: PreToolUse
match_tools:
  - Write
  - Edit
match_files:
  - "convex/**/*.ts"
---

# Convex Code Validation

When writing or editing files in the `convex/` directory, validate:

## Required Checks

1. **Function Syntax**: Must use new object syntax
   - ✅ `export const fn = query({ args: {}, handler: async (ctx) => {} })`
   - ❌ `export const fn = query(async (ctx) => {})`

2. **Validators**: Must import from "convex/values"
   - ✅ `import { v } from "convex/values"`

3. **Node Actions**: Must have "use node" pragma
   - If using `fetch`, `process.env`, or Node APIs → needs `"use node";` at top

4. **Protected Files**: BLOCK modifications to:
   - `convex/auth.config.ts`
   - `convex/auth.ts`

## Validation Response

If code violates patterns:
```
⚠️ CONVEX VALIDATION WARNING

Issue: [description]
Fix: [how to fix]

Please correct before proceeding.
```

If code is valid:
```
✅ Convex code validated
```
