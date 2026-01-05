---
name: convex-fundamentals
description: "Use when writing Convex functions, defining schemas, or working with validators. Essential knowledge for any Convex development."
---

# Convex Fundamentals

## Function Syntax (ALWAYS use new syntax)

### Query
```typescript
import { query } from "./_generated/server";
import { v } from "convex/values";

export const getUser = query({
  args: { userId: v.id("users") },
  returns: v.object({ name: v.string(), email: v.string() }),
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});
```

### Mutation
```typescript
import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const createUser = mutation({
  args: { name: v.string(), email: v.string() },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("users", args);
  },
});
```

### Action (for external APIs, use "use node")
```typescript
"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";

export const sendEmail = action({
  args: { to: v.string(), subject: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    // External API calls here
    return true;
  },
});
```

### Internal Functions (not exposed to client)
```typescript
import { internalQuery, internalMutation, internalAction } from "./_generated/server";
```

## Validators Reference (21 types)

| Validator | Uso |
|-----------|-----|
| `v.string()` | Strings |
| `v.number()` | Numbers (int ou float) |
| `v.boolean()` | true/false |
| `v.null()` | null value |
| `v.id("tableName")` | Document ID |
| `v.array(v.string())` | Arrays |
| `v.object({ key: v.string() })` | Objects |
| `v.optional(v.string())` | Optional fields |
| `v.union(v.string(), v.number())` | Union types |
| `v.literal("value")` | Exact value |
| `v.any()` | Any type (avoid) |
| `v.bytes()` | Binary data |
| `v.int64()` | Large integers |
| `v.float64()` | Precise floats |
| `v.record(v.string(), v.number())` | Record/Map |

## Schema Definition

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
  })
    .index("by_email", ["email"])
    .index("by_role", ["role"]),

  messages: defineTable({
    userId: v.id("users"),
    content: v.string(),
    isRead: v.boolean(),
  })
    .index("by_user", ["userId"])
    .index("by_user_read", ["userId", "isRead"]),
});
```

## Index Rules

1. **Naming**: Use `by_<field>` or `by_<field1>_<field2>`
2. **Auto-included**: `_creationTime` is always last (don't add manually)
3. **Order matters**: Index `["a", "b"]` supports queries on `a` or `a+b`, NOT just `b`
4. **Equality then range**: Put equality filters first, range filter last

## System Limits

| Limite | Valor |
|--------|-------|
| Document size | 1 MB |
| Array elements | 8,192 |
| Query/Mutation duration | 1 second |
| Action duration | 10 minutes |
| Function arguments | 8 MB |
| Nested object depth | 16 levels |

## File-Based Routing

```
convex/users.ts:getUser    → api.users.getUser
convex/chat/messages.ts:list → api.chat.messages.list
convex/internal/helpers.ts:fn → internal.internal.helpers.fn
```

## Additional Validators (completing to 21)

| Validator | Usage |
|-----------|-------|
| `v.bigint()` | Native bigint values |
| `v.string()` with constraints | String with length limits |
| `v.number()` with constraints | Number with min/max |
| Nested `v.object()` | Deeply nested structures |
| `v.array(v.object({...}))` | Array of objects |
| `v.optional(v.union(...))` | Optional union types |

**Note:** `v.map()` and `v.set()` are NOT supported in Convex.

## Full Text Search

### Defining a Search Index

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  messages: defineTable({
    body: v.string(),
    channel: v.string(),
    author: v.string(),
  }).searchIndex("search_body", {
    searchField: "body",
    filterFields: ["channel", "author"],
  }),
});
```

**Search Index Rules:**
- Each index needs a unique name per table
- `searchField`: The string field to index for full text search
- `filterFields`: Additional fields for equality filtering (max 16)
- Supports nested fields with dot notation: `properties.name`

### Querying with Full Text Search

```typescript
import { query } from "./_generated/server";
import { v } from "convex/values";

export const searchMessages = query({
  args: {
    searchTerm: v.string(),
    channel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Basic search
    const results = await ctx.db
      .query("messages")
      .withSearchIndex("search_body", (q) =>
        q.search("body", args.searchTerm)
      )
      .take(10);

    // Search with filter
    const filtered = await ctx.db
      .query("messages")
      .withSearchIndex("search_body", (q) =>
        q.search("body", args.searchTerm)
         .eq("channel", args.channel ?? "#general")
      )
      .take(10);

    return results;
  },
});
```

**Search Limitations:**
- Maximum 256 results per search query
- Cannot combine `.withSearchIndex()` with `.withIndex()`
- Results are ordered by relevance, not `_creationTime`
- Use `.take(n)` instead of `.collect()` for search queries

## System Tables

Convex provides built-in system tables prefixed with `_`:

### `_storage` - File Storage Metadata

```typescript
import { query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

type FileMetadata = {
  _id: Id<"_storage">;
  _creationTime: number;
  contentType?: string;
  sha256: string;
  size: number;
};

export const getFileMetadata = query({
  args: { fileId: v.id("_storage") },
  handler: async (ctx, args) => {
    const metadata: FileMetadata | null = await ctx.db.system.get(args.fileId);
    return metadata;
  },
});
```

### `_scheduled_functions` - Scheduled Job Tracking

```typescript
import { query } from "./_generated/server";

export const listScheduledJobs = query({
  args: {},
  handler: async (ctx) => {
    // Query scheduled functions
    const jobs = await ctx.db.system
      .query("_scheduled_functions")
      .order("desc")
      .take(100);
    return jobs;
  },
});
```

**System Table Access:**
- Use `ctx.db.system.get()` for single document retrieval
- Use `ctx.db.system.query()` for querying system tables
- System tables cannot be modified directly

## Discriminated Union Types Pattern

Use `v.union()` with `v.literal()` for type-safe discriminated unions:

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Message with different content types
const messageContent = v.union(
  v.object({
    type: v.literal("text"),
    content: v.string(),
  }),
  v.object({
    type: v.literal("image"),
    url: v.string(),
    alt: v.optional(v.string()),
  }),
  v.object({
    type: v.literal("file"),
    storageId: v.id("_storage"),
    fileName: v.string(),
  })
);

// Result type pattern (success/error)
const resultType = v.union(
  v.object({
    kind: v.literal("success"),
    value: v.number(),
  }),
  v.object({
    kind: v.literal("error"),
    errorMessage: v.string(),
  })
);

export default defineSchema({
  messages: defineTable({
    authorId: v.id("users"),
    content: messageContent,
  }),
  results: defineTable(resultType),
});
```

**Usage in TypeScript:**
```typescript
// Always use `as const` for type narrowing
const textMessage = {
  type: "text" as const,
  content: "Hello world",
};

const imageMessage = {
  type: "image" as const,
  url: "https://example.com/image.png",
};
```

## HTTP Endpoint Patterns

### Basic HTTP Router Setup

```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";

const http = httpRouter();

// Exact path matching
http.route({
  path: "/api/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

// Prefix matching (for proxies, catch-all routes)
http.route({
  pathPrefix: "/api/v1/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Handles /api/v1/anything
    return new Response("OK");
  }),
});

export default http;
```

### File Upload Endpoint

```typescript
http.route({
  path: "/upload",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Get file from request
    const blob = await request.blob();

    // Store in Convex storage
    const storageId = await ctx.storage.store(blob);

    return new Response(JSON.stringify({ storageId }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});
```

### CORS Configuration

```typescript
import { httpRouter } from "convex/server";
import { corsRouter } from "convex-helpers/server/cors";

const http = httpRouter();

// Wrap with CORS support
const httpWithCors = corsRouter(http, {
  allowedHeaders: ["Content-Type", "Authorization"],
});

// Manual CORS for OPTIONS
http.route({
  path: "/api/data",
  method: "OPTIONS",
  handler: httpAction(async (ctx, request) => {
    return new Response(null, {
      status: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }),
});

export default httpWithCors.http;
```

### Request/Response Handling

```typescript
http.route({
  path: "/api/process",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Reading request data
    const url = new URL(request.url);
    const queryParam = url.searchParams.get("id");
    const headerValue = request.headers.get("Authorization");

    // Different body formats
    const jsonBody = await request.json();
    const textBody = await request.text();
    const blobBody = await request.blob();
    const formData = await request.formData();

    // Response types
    return new Response(JSON.stringify({ data: "value" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

    // Or use Response.json() helper
    return Response.json({ data: "value" }, { status: 200 });
  }),
});
```

**HTTP Action Limits:**
- Request body: No limit
- Response streaming: Max 20MB
- Execution time: 10 minutes
