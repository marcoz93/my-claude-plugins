---
name: convex-queries
description: "Use when writing database queries, implementing pagination, or optimizing data access patterns in Convex."
---

# Convex Queries & Mutations

## Query Patterns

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

### Filter with Index + Runtime Filter
```typescript
export const getUnreadMessages = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("isRead"), false))
      .collect();
  },
});
```

### Take First N
```typescript
export const getRecentMessages = query({
  args: { limit: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .order("desc")
      .take(args.limit);
  },
});
```

### Get Single Document
```typescript
export const getMessage = query({
  args: { id: v.id("messages") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});
```

## Mutation Patterns

### Insert
```typescript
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
```

### Patch (update specific fields)
```typescript
export const markAsRead = mutation({
  args: { id: v.id("messages") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { isRead: true });
  },
});
```

### Replace (replace entire document)
```typescript
export const updateMessage = mutation({
  args: { id: v.id("messages"), content: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Message not found");
    await ctx.db.replace(args.id, { ...existing, content: args.content });
  },
});
```

### Delete
```typescript
export const deleteMessage = mutation({
  args: { id: v.id("messages") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});
```

## Client-Side Patterns

### useQuery
```typescript
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

function MessageList({ userId }: { userId: Id<"users"> }) {
  const messages = useQuery(api.messages.getByUser, { userId });

  if (messages === undefined) return <Loading />;
  return <ul>{messages.map(m => <li key={m._id}>{m.content}</li>)}</ul>;
}
```

### useQuery with Skip
```typescript
const messages = useQuery(
  api.messages.getByUser,
  userId ? { userId } : "skip"
);
```

### useMutation
```typescript
import { useMutation } from "convex/react";

function CreateMessage() {
  const createMessage = useMutation(api.messages.create);

  const handleSubmit = async (content: string) => {
    await createMessage({ content });
  };
}
```

### usePaginatedQuery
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

## Advanced Query Patterns

### Bulk Operation Limits

Convex enforces strict limits to ensure fast performance:

**Read Limits:**
- Maximum 16,384 documents per query
- Maximum 8 MiB of data read per query/mutation

**Write Limits:**
- Maximum 8,192 documents per mutation
- Maximum 8 MiB of data written per mutation

**Handling Large Datasets with Pagination:**
```typescript
import { paginationOptsValidator } from "convex/server";

export const processAllUsers = mutation({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const { page, isDone, continueCursor } = await ctx.db
      .query("users")
      .paginate(args.paginationOpts);

    // Process documents within limits
    for (const user of page) {
      await ctx.db.patch(user._id, { processed: true });
    }

    return { isDone, continueCursor, processedCount: page.length };
  },
});
```

**Batch Processing Pattern (Client-Side):**
```typescript
async function processAllInBatches() {
  let cursor: string | null = null;
  let totalProcessed = 0;

  do {
    const result = await processAllUsers({
      paginationOpts: { numItems: 100, cursor }
    });
    totalProcessed += result.processedCount;
    cursor = result.isDone ? null : result.continueCursor;
  } while (cursor !== null);

  return totalProcessed;
}
```

### Query Deduplication

Convex automatically deduplicates identical queries with the same arguments. This means:

```typescript
// These two queries are deduplicated - only one request is made
const messages1 = useQuery(api.messages.list, { channelId: "abc123" });
const messages2 = useQuery(api.messages.list, { channelId: "abc123" });

// Different arguments = different queries (not deduplicated)
const messages3 = useQuery(api.messages.list, { channelId: "xyz789" });
```

**When to Use Unique Query Arguments:**
```typescript
// AVOID: Creating new object reference each render
const messages = useQuery(api.messages.list, { filters: { type: "text" } });

// PREFER: Stable argument references
const filters = useMemo(() => ({ type: "text" }), []);
const messages = useQuery(api.messages.list, { filters });

// Or use primitive arguments when possible
const messages = useQuery(api.messages.list, { type: "text" });
```

**Performance Implications:**
- Deduplicated queries share the same subscription
- Reduces bandwidth and server load
- Keep query arguments stable to maximize deduplication

### Subscription Cleanup

**useEffect Cleanup Pattern:**
```typescript
function MessageList({ channelId }: { channelId: Id<"channels"> | null }) {
  // Convex handles subscription cleanup automatically when:
  // 1. Component unmounts
  // 2. Arguments change
  // 3. Query is skipped

  const messages = useQuery(
    api.messages.list,
    channelId ? { channelId } : "skip"
  );

  return <div>{/* render messages */}</div>;
}
```

**Avoiding Memory Leaks:**
```typescript
function SafeDataFetcher({ id }: { id: string | null }) {
  // Use "skip" to prevent subscriptions when data isn't needed
  const data = useQuery(api.data.get, id ? { id } : "skip");

  // Convex React hooks handle cleanup automatically
  // No manual useEffect cleanup needed for subscriptions

  return <div>{data ? <DataView data={data} /> : <Placeholder />}</div>;
}
```

**Query Lifecycle Management:**
```typescript
function ConditionalSubscription() {
  const [isActive, setIsActive] = useState(true);

  // Subscription is automatically cleaned up when skipped
  const liveData = useQuery(
    api.data.stream,
    isActive ? {} : "skip"
  );

  return (
    <div>
      <button onClick={() => setIsActive(!isActive)}>
        {isActive ? "Pause" : "Resume"} Updates
      </button>
      {liveData && <LiveView data={liveData} />}
    </div>
  );
}
```

### Optimistic Updates with Rollback

**Complete Pattern with Temporary IDs:**
```typescript
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";

function MessageComposer({ channelId }: { channelId: Id<"channels"> }) {
  const sendMessage = useMutation(api.messages.send).withOptimisticUpdate(
    (localStore, args) => {
      const { channelId, content } = args;

      // Get current query value
      const currentMessages = localStore.getQuery(api.messages.list, { channelId });
      if (currentMessages === undefined) return;

      // Create optimistic message with temporary ID
      const tempId = `temp_${Date.now()}` as Id<"messages">;
      const optimisticMessage = {
        _id: tempId,
        _creationTime: Date.now(),
        channelId,
        content,
        authorId: "currentUser" as Id<"users">,
        pending: true, // Mark as pending for UI feedback
      };

      // Optimistically update the query
      localStore.setQuery(api.messages.list, { channelId }, [
        optimisticMessage,
        ...currentMessages,
      ]);
    }
  );

  const handleSend = async (content: string) => {
    try {
      await sendMessage({ channelId, content });
      // Success: Convex automatically replaces optimistic update with real data
    } catch (error) {
      // Error: Convex automatically rolls back the optimistic update
      console.error("Failed to send message:", error);
    }
  };

  return <form onSubmit={e => handleSend(e.target.value)} />;
}
```

**Error Handling and Rollback:**
```typescript
const deleteItem = useMutation(api.items.delete).withOptimisticUpdate(
  (localStore, args) => {
    const currentItems = localStore.getQuery(api.items.list, {});
    if (currentItems === undefined) return;

    // Optimistically remove the item
    localStore.setQuery(
      api.items.list,
      {},
      currentItems.filter(item => item._id !== args.id)
    );
  }
);

// If mutation fails, Convex automatically restores the deleted item
```

**Coordinating with Server State:**
```typescript
const updateStatus = useMutation(api.tasks.updateStatus).withOptimisticUpdate(
  (localStore, args) => {
    const { taskId, newStatus } = args;

    // Update in list view
    const tasks = localStore.getQuery(api.tasks.list, {});
    if (tasks) {
      localStore.setQuery(
        api.tasks.list,
        {},
        tasks.map(t => t._id === taskId ? { ...t, status: newStatus } : t)
      );
    }

    // Update in detail view (if loaded)
    const taskDetail = localStore.getQuery(api.tasks.get, { id: taskId });
    if (taskDetail) {
      localStore.setQuery(api.tasks.get, { id: taskId }, {
        ...taskDetail,
        status: newStatus,
      });
    }
  }
);
```

### Index Query Patterns

**Compound Index Queries:**
```typescript
// Schema with compound index
// .index("by_channel_and_author", ["channelId", "authorId"])

export const getMessagesByChannelAndAuthor = query({
  args: {
    channelId: v.id("channels"),
    authorId: v.id("users"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_channel_and_author", (q) =>
        q.eq("channelId", args.channelId).eq("authorId", args.authorId)
      )
      .collect();
  },
});

// Partial index usage (only first field)
export const getMessagesByChannel = query({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_channel_and_author", (q) =>
        q.eq("channelId", args.channelId)
      )
      .collect();
  },
});
```

**Range Queries (lt, lte, gt, gte):**
```typescript
// Schema: .index("by_price", ["price"])

export const getProductsInPriceRange = query({
  args: {
    minPrice: v.number(),
    maxPrice: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("products")
      .withIndex("by_price", (q) =>
        q.gte("price", args.minPrice).lte("price", args.maxPrice)
      )
      .collect();
  },
});

// One-sided range
export const getExpensiveProducts = query({
  args: { threshold: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("products")
      .withIndex("by_price", (q) => q.gt("price", args.threshold))
      .collect();
  },
});
```

**Ordering with Indexes:**
```typescript
// Default: ascending by _creationTime
export const getOldestMessages = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("messages")
      .order("asc") // oldest first
      .take(10);
  },
});

// Descending: newest first
export const getNewestMessages = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("messages")
      .order("desc") // newest first
      .take(10);
  },
});

// Index-based ordering
// Schema: .index("by_score", ["score"])
export const getTopScores = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("leaderboard")
      .withIndex("by_score")
      .order("desc") // highest scores first
      .take(100);
  },
});
```

**Index Equality + Range Combination:**
```typescript
// Schema: .index("by_user_and_date", ["userId", "createdAt"])

export const getUserMessagesInDateRange = query({
  args: {
    userId: v.id("users"),
    startDate: v.number(),
    endDate: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_user_and_date", (q) =>
        q
          .eq("userId", args.userId)        // Equality on first field
          .gte("createdAt", args.startDate) // Range on second field
          .lte("createdAt", args.endDate)
      )
      .collect();
  },
});

// Get recent messages for a user (equality + one-sided range)
export const getRecentUserMessages = query({
  args: {
    userId: v.id("users"),
    since: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_user_and_date", (q) =>
        q.eq("userId", args.userId).gt("createdAt", args.since)
      )
      .order("desc")
      .take(50);
  },
});
```

### Async Iteration Pattern

Process documents one at a time without loading all into memory:

```typescript
export const processLargeDataset = mutation({
  args: { threshold: v.number() },
  handler: async (ctx, args) => {
    let processedCount = 0;

    // Async iteration avoids loading all documents at once
    for await (const doc of ctx.db
      .query("analytics")
      .withIndex("by_value", (q) => q.gt("value", args.threshold))
    ) {
      // Process each document individually
      await ctx.db.patch(doc._id, {
        processed: true,
        processedAt: Date.now(),
      });
      processedCount++;

      // Respect write limits (8,192 documents max)
      if (processedCount >= 8000) break;
    }

    return { processedCount };
  },
});
```

**Memory-Efficient Aggregation:**
```typescript
export const calculateSum = query({
  args: { category: v.string() },
  handler: async (ctx, args) => {
    let sum = 0;
    let count = 0;

    // Stream through documents without collecting all in memory
    for await (const item of ctx.db
      .query("items")
      .withIndex("by_category", (q) => q.eq("category", args.category))
    ) {
      sum += item.value;
      count++;
    }

    return { sum, count, average: count > 0 ? sum / count : 0 };
  },
});
```

**Early Termination:**
```typescript
export const findFirst = query({
  args: { searchTerm: v.string() },
  handler: async (ctx, args) => {
    for await (const doc of ctx.db.query("documents")) {
      if (doc.content.includes(args.searchTerm)) {
        return doc; // Stop iteration early when found
      }
    }
    return null;
  },
});
```

**Combining with Filtering:**
```typescript
export const getFilteredResults = query({
  args: {
    userId: v.id("users"),
    minValue: v.number(),
  },
  handler: async (ctx, args) => {
    const results = [];

    for await (const doc of ctx.db
      .query("records")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
    ) {
      // Runtime filter during iteration
      if (doc.value >= args.minValue && doc.isActive) {
        results.push(doc);
        if (results.length >= 100) break; // Limit results
      }
    }

    return results;
  },
});
```
