# Security & Access Control

## Critical Rule: Trust `ctx.auth`, Never User Input

Authentication data from users is spoofable. Always use `ctx.auth.getUserIdentity()`.

```typescript
// BAD - Email can be faked!
export const deleteMessage = mutation({
  args: { messageId: v.id("messages"), userEmail: v.string() },
  handler: async (ctx, { messageId, userEmail }) => {
    const message = await ctx.db.get(messageId);
    if (message.authorEmail === userEmail) { // VULNERABLE!
      await ctx.db.delete(messageId);
    }
  },
});

// GOOD - Use ctx.auth
export const deleteMessage = mutation({
  args: { messageId: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, { messageId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const message = await ctx.db.get(messageId);
    if (!message) throw new Error("Message not found");
    if (message.authorTokenIdentifier !== identity.tokenIdentifier) {
      throw new Error("Unauthorized");
    }

    await ctx.db.delete(messageId);
    return null;
  },
});
```

## Row-Level Security (RLS) Pattern

Most common pattern: users can only access their own data.

```typescript
// Schema
defineTable({
  userId: v.string(),
  content: v.string(),
}).index("by_user", ["userId"]);

// Query
export const getMyDocuments = query({
  args: {},
  returns: v.array(v.object({ ... })),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    return await ctx.db
      .query("documents")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .collect();
  },
});
```

## Centralize Authorization with convex-helpers

```typescript
// convex/functions.ts
import { customMutation } from "convex-helpers/server/customFunctions";
import { mutation } from "./_generated/server";

// Authenticated mutation builder
export const userMutation = customMutation(mutation, {
  args: {},
  input: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();

    if (!user) throw new Error("User not found");
    return { ctx: { user }, args: {} };
  },
});

// Usage: ctx.user is type-safe and guaranteed
export const createNote = userMutation({
  args: { content: v.string() },
  handler: async (ctx, { content }) => {
    await ctx.db.insert("notes", {
      content,
      authorId: ctx.user._id,
    });
  },
});
```

## Argument Validators for All Public Functions

Public functions are exposed to the internet. Validate all arguments.

```typescript
// BAD - vulnerable
export const updateMessage = mutation({
  handler: async (ctx, { id, update }) => {
    await ctx.db.patch(id, update); // Can update ANY document, ANY field!
  },
});

// GOOD - strict validation
export const updateMessage = mutation({
  args: {
    id: v.id("messages"),
    update: v.object({
      body: v.optional(v.string()),
      author: v.optional(v.string()),
    }),
  },
  returns: v.null(),
  handler: async (ctx, { id, update }) => {
    await ctx.db.patch(id, update);
    return null;
  },
});
```

## Only Schedule Internal Functions

Public functions are exposed to attackers. Use `internal.*` for scheduling and `ctx.run*` calls.

```typescript
// BAD - public function - anyone can call!
crons.daily("send reminder", { hourUTC: 17 }, api.messages.sendMessage, { ... });

// GOOD - internal function
export const sendInternalMessage = internalMutation({
  args: { body: v.string(), author: v.string() },
  handler: async (ctx, { body, author }) => {
    await sendMessageHelper(ctx, { body, author });
  },
});

crons.daily("send reminder", { hourUTC: 17 }, internal.messages.sendInternalMessage, { ... });
```

## Security Review Checklist

- [ ] All public functions have argument validators
- [ ] Auth uses `ctx.auth` (never user-provided data)
- [ ] Internal functions used for scheduling/`ctx.run*`
- [ ] No sensitive data in client-visible errors
- [ ] Environment variables used (not hardcoded)
- [ ] Input sanitization for user-provided content
- [ ] ConvexError used for structured error responses
- [ ] Row-Level Security (RLS) or RBAC implemented
