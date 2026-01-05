---
name: convex-actions
description: "Use when implementing external API calls, background jobs, scheduled tasks, file uploads, or HTTP endpoints in Convex."
---

# Convex Actions & Scheduling

## Actions (External APIs)

**IMPORTANT:** Actions that use Node.js APIs MUST have "use node" pragma.

```typescript
"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";

export const fetchExternalData = action({
  args: { url: v.string() },
  returns: v.any(),
  handler: async (ctx, args) => {
    const response = await fetch(args.url);
    return await response.json();
  },
});
```

### Action Calling Mutation
```typescript
"use node";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

export const processAndSave = action({
  args: { data: v.string() },
  handler: async (ctx, args) => {
    // Process externally
    const processed = await externalProcess(args.data);

    // Save via mutation
    await ctx.runMutation(internal.data.save, { processed });
  },
});
```

## Scheduling

### One-time Scheduled Job
```typescript
export const scheduleReminder = mutation({
  args: { userId: v.id("users"), message: v.string(), delayMs: v.number() },
  handler: async (ctx, args) => {
    await ctx.scheduler.runAfter(
      args.delayMs,
      internal.notifications.send,
      { userId: args.userId, message: args.message }
    );
  },
});
```

### Cron Jobs
```typescript
// convex/crons.ts
import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Every hour
crons.interval("cleanup", { hours: 1 }, internal.cleanup.run, {});

// Daily at midnight UTC
crons.daily("daily-report", { hourUTC: 0, minuteUTC: 0 }, internal.reports.generate, {});

// Every Monday at 9am UTC
crons.weekly("weekly-digest", { dayOfWeek: "monday", hourUTC: 9 }, internal.digest.send, {});

export default crons;
```

## File Storage

### Upload URL Generation
```typescript
export const generateUploadUrl = mutation({
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});
```

### Store File Reference
```typescript
export const saveFile = mutation({
  args: { storageId: v.id("_storage"), name: v.string() },
  returns: v.id("files"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("files", {
      storageId: args.storageId,
      name: args.name,
    });
  },
});
```

### Get File URL
```typescript
export const getFileUrl = query({
  args: { storageId: v.id("_storage") },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});
```

### Client-Side Upload
```typescript
async function uploadFile(file: File) {
  const uploadUrl = await generateUploadUrl();

  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });

  const { storageId } = await response.json();
  await saveFile({ storageId, name: file.name });
}
```

## HTTP Endpoints

```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";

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
  path: "/api/users/:id",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const id = url.pathname.split("/").pop();
    const user = await ctx.runQuery(api.users.get, { id });
    return Response.json(user);
  }),
});

export default http;
```

## Environment Variables

### Access in Actions
```typescript
"use node";
export const callApi = action({
  handler: async (ctx) => {
    const apiKey = process.env.API_KEY;
    if (!apiKey) throw new Error("API_KEY not set");
    // Use apiKey...
  },
});
```

### Set via Dashboard
1. Go to Dashboard → Settings → Environment Variables
2. Add variable name and value
3. Redeploy to apply changes
