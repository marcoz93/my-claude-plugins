---
name: convex-patterns
description: "Use when implementing queries, mutations, actions, pagination, optimistic updates, file uploads, webhooks, or Convex components (presence, collaborative editing, email)."
---

# Convex Patterns

## Queries & Mutations

### Basic Query with Index
```typescript
export const getMessagesByUser = query({
  args: { userId: v.id("users") },
  returns: v.array(v.object({ content: v.string() })),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
  },
});
```

### Pagination
```typescript
import { paginationOptsValidator } from "convex/server";

export const listMessages = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .order("desc")
      .paginate(args.paginationOpts);
  },
});
```

### Client-Side Pagination
```typescript
import { usePaginatedQuery } from "convex/react";

function InfiniteMessages() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.messages.list,
    {},
    { initialNumItems: 10 }
  );

  return (
    <>
      {results.map(m => <Message key={m._id} message={m} />)}
      {status === "CanLoadMore" && (
        <button onClick={() => loadMore(10)}>Load More</button>
      )}
    </>
  );
}
```

### Mutations (Insert, Patch, Delete)
```typescript
// Insert
export const createMessage = mutation({
  args: { userId: v.id("users"), content: v.string() },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("messages", {
      userId: args.userId,
      content: args.content,
      isRead: false,
    });
  },
});

// Patch (update specific fields)
export const markAsRead = mutation({
  args: { id: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { isRead: true });
    return null;
  },
});

// Delete
export const deleteMessage = mutation({
  args: { id: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return null;
  },
});
```

### Index Patterns

**Compound Index:**
```typescript
// Schema: .index("by_channel_and_author", ["channelId", "authorId"])
export const getByChannelAndAuthor = query({
  args: { channelId: v.id("channels"), authorId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_channel_and_author", (q) =>
        q.eq("channelId", args.channelId).eq("authorId", args.authorId)
      )
      .collect();
  },
});
```

**Range Queries:**
```typescript
// Schema: .index("by_user_and_date", ["userId", "createdAt"])
export const getUserMessagesInDateRange = query({
  args: { userId: v.id("users"), startDate: v.number(), endDate: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_user_and_date", (q) =>
        q.eq("userId", args.userId)
          .gte("createdAt", args.startDate)
          .lte("createdAt", args.endDate)
      )
      .collect();
  },
});
```

### Async Iteration (Memory-Efficient)
```typescript
export const calculateSum = query({
  args: { category: v.string() },
  handler: async (ctx, args) => {
    let sum = 0;
    for await (const item of ctx.db
      .query("items")
      .withIndex("by_category", (q) => q.eq("category", args.category))
    ) {
      sum += item.value;
    }
    return { sum };
  },
});
```

---

## Actions & Scheduling

### Action with External API
```typescript
"use node";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

export const fetchAndSave = action({
  args: { url: v.string() },
  returns: v.any(),
  handler: async (ctx, args) => {
    const response = await fetch(args.url);
    const data = await response.json();
    await ctx.runMutation(internal.data.save, { data });
    return data;
  },
});
```

### Scheduled Jobs
```typescript
// One-time scheduled job
export const scheduleReminder = mutation({
  args: { userId: v.id("users"), message: v.string(), delayMs: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.scheduler.runAfter(
      args.delayMs,
      internal.notifications.send,
      { userId: args.userId, message: args.message }
    );
    return null;
  },
});
```

### Cron Jobs
```typescript
// convex/crons.ts
import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("cleanup", { hours: 1 }, internal.cleanup.run, {});
crons.daily("daily-report", { hourUTC: 0, minuteUTC: 0 }, internal.reports.generate, {});
crons.weekly("weekly-digest", { dayOfWeek: "monday", hourUTC: 9 }, internal.digest.send, {});

export default crons;
```

### File Storage
```typescript
// Generate upload URL
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

// Save file reference
export const saveFile = mutation({
  args: { storageId: v.id("_storage"), fileName: v.string() },
  returns: v.id("files"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("files", {
      storageId: args.storageId,
      fileName: args.fileName,
      uploadedAt: Date.now(),
    });
  },
});

// Get file URL
export const getFileUrl = query({
  args: { storageId: v.id("_storage") },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});
```

### HTTP Endpoints
```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

http.route({
  path: "/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    await ctx.runMutation(internal.webhooks.process, { data: body });
    return new Response("OK", { status: 200 });
  }),
});

http.route({
  path: "/api/users/{id}",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const id = url.pathname.split("/").pop();
    const user = await ctx.runQuery(api.users.get, { id });
    return user ? Response.json(user) : Response.json({ error: "Not found" }, { status: 404 });
  }),
});

export default http;
```

---

## Advanced Patterns

### Optimistic Updates
```typescript
function TodoItem({ todoId }: { todoId: Id<"todos"> }) {
  const todo = useQuery(api.todos.get, { todoId });
  const toggleTodo = useMutation(api.todos.toggle);
  const [optimisticCompleted, setOptimisticCompleted] = useState<boolean | null>(null);

  const handleToggle = async () => {
    const newValue = !(todo?.completed ?? false);
    setOptimisticCompleted(newValue); // Optimistic update

    try {
      await toggleTodo({ todoId });
    } catch (error) {
      setOptimisticCompleted(null); // Rollback on error
    }
  };

  const displayCompleted = optimisticCompleted ?? todo?.completed ?? false;
  // ... render
}
```

### Conditional Queries
```typescript
function UserProfile({ userId }: { userId: Id<"users"> | null }) {
  const user = useQuery(api.users.get, userId ? { userId } : "skip");

  if (userId === null) return <div>No user selected</div>;
  if (user === undefined) return <div>Loading...</div>;
  if (user === null) return <div>User not found</div>;
  return <div>{user.name}</div>;
}
```

### Dependent Queries
```typescript
function ProjectTasks({ projectId }: { projectId: string | undefined }) {
  const project = useQuery(api.projects.get, projectId ? { projectId } : "skip");
  const tasks = useQuery(api.tasks.listByProject, project?._id ? { projectId: project._id } : "skip");
  // ... handle loading states
}
```

### Webhook with Signature Verification (Stripe)
```typescript
// convex/http.ts
http.route({
  path: "/stripe/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const signature = request.headers.get("stripe-signature");
    if (!signature) return new Response("Missing signature", { status: 400 });

    const body = await request.text();
    await ctx.runAction(internal.stripe.verifyAndProcessWebhook, { payload: body, signature });
    return new Response("OK", { status: 200 });
  }),
});
```

---

## Components

### @convex-dev/presence - Real-time Presence
```bash
npm install @convex-dev/presence
```

```typescript
// convex/convex.config.ts
import { defineApp } from "convex/server";
import presence from "@convex-dev/presence/convex.config";

const app = defineApp();
app.use(presence);
export default app;
```

```tsx
// React usage
import usePresence from "@convex-dev/presence/react";
import FacePile from "@convex-dev/presence/facepile";

function PresenceIndicator({ userId, roomId }: { userId: string; roomId: string }) {
  const presenceState = usePresence(api.presence, roomId, userId);
  return <FacePile presenceState={presenceState ?? []} />;
}
```

### @convex-dev/prosemirror-sync - Collaborative Editing
```bash
npm install @convex-dev/prosemirror-sync @tiptap/react @tiptap/starter-kit
```

```typescript
// convex/convex.config.ts
import prosemirrorSync from "@convex-dev/prosemirror-sync/convex.config";
app.use(prosemirrorSync);
```

```tsx
// React usage
import { useEditor, EditorContent } from "@tiptap/react";
import { useSyncedEditor } from "@convex-dev/prosemirror-sync/react";

function CollaborativeEditor({ documentId }: { documentId: string }) {
  const editor = useEditor({ extensions: [StarterKit] });
  useSyncedEditor({ editor, documentId });
  return <EditorContent editor={editor} />;
}
```

### @convex-dev/resend - Email Delivery
```bash
npm install @convex-dev/resend
```

```typescript
// convex/emails.ts
import { components } from "./_generated/api";
import { action } from "./_generated/server";
import { v } from "convex/values";

export const sendWelcome = action({
  args: { to: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    await ctx.runAction(components.resend.public.send, {
      to: args.to,
      subject: `Welcome, ${args.name}!`,
      html: `<h1>Welcome to our app!</h1>`,
    });
  },
});
```

**Environment Variables:** Set `RESEND_API_KEY` in Convex Dashboard.

---

## Bulk Operation Limits

**Read Limits:**
- Max 16,384 documents per query
- Max 8 MiB of data read per query/mutation

**Write Limits:**
- Max 8,192 documents per mutation
- Max 8 MiB of data written per mutation

**Batch Processing Pattern:**
```typescript
export const processBatch = mutation({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const { page, isDone, continueCursor } = await ctx.db
      .query("items")
      .paginate(args.paginationOpts);

    for (const item of page) {
      await ctx.db.patch(item._id, { processed: true });
    }

    return { isDone, continueCursor, processedCount: page.length };
  },
});
```
