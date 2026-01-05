---
name: convex-advanced
description: "Advanced Convex patterns: optimistic updates, real-time sync, file uploads, webhooks."
---

# Advanced Convex Patterns

## Optimistic Updates

Pattern with useState + useQuery + rollback on error for instant UI feedback.

### Basic Optimistic Update Pattern

```typescript
import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";

function TodoItem({ todoId }: { todoId: Id<"todos"> }) {
  const todo = useQuery(api.todos.get, { todoId });
  const toggleTodo = useMutation(api.todos.toggle);

  // Optimistic state - null means use server state
  const [optimisticCompleted, setOptimisticCompleted] = useState<boolean | null>(null);

  const handleToggle = async () => {
    const newValue = !(todo?.completed ?? false);
    setOptimisticCompleted(newValue); // Optimistic update

    try {
      await toggleTodo({ todoId });
    } catch (error) {
      setOptimisticCompleted(null); // Rollback on error
      console.error("Failed to toggle todo:", error);
    }
  };

  // When server data updates, clear optimistic state
  const displayCompleted = optimisticCompleted ?? todo?.completed ?? false;

  if (todo === undefined) return <div>Loading...</div>;
  if (todo === null) return <div>Todo not found</div>;

  return (
    <div className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={displayCompleted}
        onChange={handleToggle}
      />
      <span className={displayCompleted ? "line-through" : ""}>
        {todo.title}
      </span>
    </div>
  );
}
```

### Optimistic Update for Counter

```typescript
function LikeButton({ postId }: { postId: Id<"posts"> }) {
  const post = useQuery(api.posts.get, { postId });
  const likePost = useMutation(api.posts.like);
  const [optimisticLikes, setOptimisticLikes] = useState<number | null>(null);

  const handleLike = async () => {
    const currentLikes = optimisticLikes ?? post?.likes ?? 0;
    setOptimisticLikes(currentLikes + 1);

    try {
      await likePost({ postId });
      // Clear optimistic state once server confirms
      setOptimisticLikes(null);
    } catch (error) {
      setOptimisticLikes(null); // Rollback on error
    }
  };

  const displayLikes = optimisticLikes ?? post?.likes ?? 0;

  return (
    <button onClick={handleLike} disabled={post === undefined}>
      {displayLikes} Likes
    </button>
  );
}
```

### Optimistic Update for List Operations

```typescript
function MessageList({ channelId }: { channelId: Id<"channels"> }) {
  const messages = useQuery(api.messages.list, { channelId });
  const sendMessage = useMutation(api.messages.send);
  const [optimisticMessages, setOptimisticMessages] = useState<
    Array<{ tempId: string; content: string; pending: true }>
  >([]);

  const handleSend = async (content: string) => {
    const tempId = crypto.randomUUID();

    // Add optimistic message
    setOptimisticMessages((prev) => [
      ...prev,
      { tempId, content, pending: true },
    ]);

    try {
      await sendMessage({ channelId, content });
      // Remove optimistic message on success (server data will include it)
      setOptimisticMessages((prev) =>
        prev.filter((msg) => msg.tempId !== tempId)
      );
    } catch (error) {
      // Remove failed message
      setOptimisticMessages((prev) =>
        prev.filter((msg) => msg.tempId !== tempId)
      );
      // Optionally show error toast
    }
  };

  const allMessages = [
    ...(messages ?? []),
    ...optimisticMessages.map((msg) => ({
      _id: msg.tempId as Id<"messages">,
      content: msg.content,
      _creationTime: Date.now(),
      pending: true,
    })),
  ];

  return (
    <div>
      {allMessages.map((msg) => (
        <div
          key={msg._id}
          className={msg.pending ? "opacity-50" : ""}
        >
          {msg.content}
        </div>
      ))}
    </div>
  );
}
```

## File Upload Pattern

Complete file upload flow: generate URL, upload file, save reference, retrieve URL.

### Backend Functions

```typescript
// convex/files.ts
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// Step 1: Generate upload URL
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

// Step 3: Save file reference after upload
export const saveFile = mutation({
  args: {
    storageId: v.id("_storage"),
    fileName: v.string(),
    fileType: v.string(),
    fileSize: v.number(),
  },
  returns: v.id("files"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("files", {
      storageId: args.storageId,
      fileName: args.fileName,
      fileType: args.fileType,
      fileSize: args.fileSize,
      uploadedAt: Date.now(),
    });
  },
});

// Step 4: Get file URL for display
export const getFileUrl = query({
  args: { storageId: v.id("_storage") },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});

// Get file with URL
export const getFile = query({
  args: { fileId: v.id("files") },
  returns: v.union(
    v.object({
      _id: v.id("files"),
      fileName: v.string(),
      fileType: v.string(),
      fileSize: v.number(),
      url: v.union(v.string(), v.null()),
    }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const file = await ctx.db.get(args.fileId);
    if (!file) return null;

    const url = await ctx.storage.getUrl(file.storageId);
    return {
      _id: file._id,
      fileName: file.fileName,
      fileType: file.fileType,
      fileSize: file.fileSize,
      url,
    };
  },
});

// Delete file
export const deleteFile = mutation({
  args: { fileId: v.id("files") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const file = await ctx.db.get(args.fileId);
    if (file) {
      await ctx.storage.delete(file.storageId);
      await ctx.db.delete(args.fileId);
    }
    return null;
  },
});
```

### Frontend Upload Component

```typescript
// components/FileUpload.tsx
import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";

interface FileUploadProps {
  onUploadComplete?: (fileId: Id<"files">) => void;
  accept?: string;
  maxSizeMB?: number;
}

export function FileUpload({
  onUploadComplete,
  accept = "*",
  maxSizeMB = 10,
}: FileUploadProps) {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size
    const maxBytes = maxSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(`File too large. Maximum size is ${maxSizeMB}MB`);
      return;
    }

    setUploading(true);
    setProgress(0);
    setError(null);

    try {
      // Step 1: Get upload URL from Convex
      const uploadUrl = await generateUploadUrl();

      // Step 2: Upload file directly to Convex storage
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      const { storageId } = await response.json();

      // Step 3: Save file reference in database
      const fileId = await saveFile({
        storageId,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      });

      setProgress(100);
      onUploadComplete?.(fileId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block">
        <input
          type="file"
          accept={accept}
          onChange={handleFileChange}
          disabled={uploading}
          className="hidden"
        />
        <span className="cursor-pointer px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50">
          {uploading ? `Uploading... ${progress}%` : "Select File"}
        </span>
      </label>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
```

### Image Display with File URL

```typescript
// components/ImageDisplay.tsx
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";

function ImageDisplay({ storageId }: { storageId: Id<"_storage"> }) {
  const url = useQuery(api.files.getFileUrl, { storageId });

  if (url === undefined) return <div>Loading...</div>;
  if (url === null) return <div>Image not found</div>;

  return <img src={url} alt="Uploaded image" className="max-w-full h-auto" />;
}
```

## Webhook Handler Pattern

Using httpRouter in `convex/http.ts` for external service webhooks.

### Basic Webhook Setup

```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

// Generic webhook endpoint
http.route({
  path: "/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();

    // Process webhook data via internal mutation
    await ctx.runMutation(internal.webhooks.process, {
      payload: body,
      source: "generic",
    });

    return new Response("OK", { status: 200 });
  }),
});

export default http;
```

### Stripe Webhook with Signature Verification

```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

http.route({
  path: "/stripe/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return new Response("Missing signature", { status: 400 });
    }

    const body = await request.text();

    // Verify and process via action (needs Node.js for crypto)
    try {
      await ctx.runAction(internal.stripe.verifyAndProcessWebhook, {
        payload: body,
        signature,
      });
      return new Response("OK", { status: 200 });
    } catch (error) {
      console.error("Webhook error:", error);
      return new Response("Webhook error", { status: 400 });
    }
  }),
});

export default http;
```

```typescript
// convex/stripe.ts
"use node";
import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export const verifyAndProcessWebhook = internalAction({
  args: {
    payload: v.string(),
    signature: v.string(),
  },
  handler: async (ctx, args) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

    // Verify webhook signature
    const event = stripe.webhooks.constructEvent(
      args.payload,
      args.signature,
      webhookSecret
    );

    // Handle different event types
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        await ctx.runMutation(internal.orders.markPaid, {
          sessionId: session.id,
          customerId: session.customer as string,
        });
        break;
      }
      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        await ctx.runMutation(internal.subscriptions.update, {
          subscriptionId: subscription.id,
          status: subscription.status,
        });
        break;
      }
    }
  },
});
```

### GitHub Webhook Handler

```typescript
// convex/http.ts
http.route({
  path: "/github/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const event = request.headers.get("x-github-event");
    const signature = request.headers.get("x-hub-signature-256");

    if (!event || !signature) {
      return new Response("Missing headers", { status: 400 });
    }

    const body = await request.json();

    // Process based on event type
    switch (event) {
      case "push":
        await ctx.runMutation(internal.github.handlePush, {
          repository: body.repository.full_name,
          ref: body.ref,
          commits: body.commits.map((c: { id: string; message: string }) => ({
            id: c.id,
            message: c.message,
          })),
        });
        break;
      case "pull_request":
        await ctx.runMutation(internal.github.handlePullRequest, {
          action: body.action,
          number: body.number,
          title: body.pull_request.title,
        });
        break;
    }

    return new Response("OK", { status: 200 });
  }),
});
```

### REST API Endpoint Pattern

```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

const http = httpRouter();

// GET /api/users/:id
http.route({
  path: "/api/users/{id}",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const id = url.pathname.split("/").pop();

    if (!id) {
      return Response.json({ error: "Missing user ID" }, { status: 400 });
    }

    const user = await ctx.runQuery(api.users.get, { userId: id as Id<"users"> });

    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    return Response.json(user);
  }),
});

// POST /api/users
http.route({
  path: "/api/users",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();

    // Validate required fields
    if (!body.name || !body.email) {
      return Response.json(
        { error: "Name and email are required" },
        { status: 400 }
      );
    }

    const userId = await ctx.runMutation(api.users.create, {
      name: body.name,
      email: body.email,
    });

    return Response.json({ id: userId }, { status: 201 });
  }),
});

export default http;
```

## Conditional Query Pattern

Using "skip" to conditionally skip queries, with proper loading state handling.

### Basic Conditional Query

```typescript
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";

function UserProfile({ userId }: { userId: Id<"users"> | null }) {
  // Skip query when userId is null
  const user = useQuery(
    api.users.get,
    userId ? { userId } : "skip"
  );

  // user is undefined when:
  // 1. Query is skipped (userId is null)
  // 2. Query is loading

  if (userId === null) {
    return <div>No user selected</div>;
  }

  if (user === undefined) {
    return <div>Loading...</div>;
  }

  if (user === null) {
    return <div>User not found</div>;
  }

  return (
    <div>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
    </div>
  );
}
```

### Conditional Query with Authentication

```typescript
import { useQuery } from "convex/react";
import { useConvexAuth } from "convex/react";
import { api } from "../convex/_generated/api";

function Dashboard() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();

  // Only fetch user data when authenticated
  const userData = useQuery(
    api.users.getCurrentUser,
    isAuthenticated ? {} : "skip"
  );

  if (authLoading) {
    return <div>Checking authentication...</div>;
  }

  if (!isAuthenticated) {
    return <div>Please log in to view dashboard</div>;
  }

  // Now we know we're authenticated, so undefined means loading
  if (userData === undefined) {
    return <div>Loading user data...</div>;
  }

  return (
    <div>
      <h1>Welcome, {userData.name}</h1>
      {/* Dashboard content */}
    </div>
  );
}
```

### Dependent Queries Pattern

```typescript
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

function ProjectTasks({ projectId }: { projectId: string | undefined }) {
  // First query: get project
  const project = useQuery(
    api.projects.get,
    projectId ? { projectId } : "skip"
  );

  // Second query: depends on first query result
  const tasks = useQuery(
    api.tasks.listByProject,
    project?._id ? { projectId: project._id } : "skip"
  );

  // Loading states
  // undefined = loading, null = not found

  if (!projectId) {
    return <div>Select a project</div>;
  }

  if (project === undefined) {
    return <div>Loading project...</div>;
  }

  if (project === null) {
    return <div>Project not found</div>;
  }

  if (tasks === undefined) {
    return <div>Loading tasks...</div>;
  }

  return (
    <div>
      <h1>{project.name}</h1>
      <ul>
        {tasks.map((task) => (
          <li key={task._id}>{task.title}</li>
        ))}
      </ul>
    </div>
  );
}
```

### Loading State Summary

```typescript
// Understanding Convex query return values:
//
// 1. undefined = Query is loading OR query is skipped
//    - Check skip condition first to differentiate
//
// 2. null = Query completed, but returned null
//    - Document not found
//    - Explicit null return from handler
//
// 3. value = Query completed successfully with data

function LoadingStateDemo({ id }: { id: string | null }) {
  const data = useQuery(api.items.get, id ? { id } : "skip");

  // Pattern for handling all states:

  // Case 1: Query is skipped
  if (id === null) {
    return <div>No item selected</div>;
  }

  // Case 2: Query is loading (id exists but data is undefined)
  if (data === undefined) {
    return <Skeleton />;
  }

  // Case 3: Query returned null (item not found)
  if (data === null) {
    return <div>Item not found</div>;
  }

  // Case 4: Query returned data
  return <ItemDisplay item={data} />;
}
```

### Multiple Conditional Queries

```typescript
function SearchResults({
  searchTerm,
  categoryId,
  authorId,
}: {
  searchTerm: string;
  categoryId: string | null;
  authorId: string | null;
}) {
  // All queries can be conditionally skipped
  const searchResults = useQuery(
    api.posts.search,
    searchTerm.length >= 3 ? { term: searchTerm } : "skip"
  );

  const categoryPosts = useQuery(
    api.posts.byCategory,
    categoryId ? { categoryId } : "skip"
  );

  const authorPosts = useQuery(
    api.posts.byAuthor,
    authorId ? { authorId } : "skip"
  );

  // Combine results based on which queries are active
  const isLoading =
    (searchTerm.length >= 3 && searchResults === undefined) ||
    (categoryId && categoryPosts === undefined) ||
    (authorId && authorPosts === undefined);

  if (isLoading) {
    return <div>Loading...</div>;
  }

  // Merge and deduplicate results
  const allResults = [
    ...(searchResults ?? []),
    ...(categoryPosts ?? []),
    ...(authorPosts ?? []),
  ];

  const uniqueResults = Array.from(
    new Map(allResults.map((r) => [r._id, r])).values()
  );

  return (
    <div>
      {uniqueResults.map((post) => (
        <PostCard key={post._id} post={post} />
      ))}
    </div>
  );
}
```
