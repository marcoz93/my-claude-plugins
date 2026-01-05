---
name: convex-components
description: "Use when implementing real-time presence, collaborative editing, or email functionality with official Convex components."
---

# Convex Components

## @convex-dev/presence - Real-time User Presence

### Installation
```bash
npm install @convex-dev/presence
```

### Setup
```typescript
// convex/convex.config.ts
import { defineApp } from "convex/server";
import presence from "@convex-dev/presence/convex.config";

const app = defineApp();
app.use(presence);
export default app;
```

### Backend Functions
```typescript
// convex/presence.ts
import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const update = mutation({
  args: { room: v.string(), data: v.any() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    await ctx.runMutation(components.presence.public.update, {
      room: args.room,
      user: userId,
      data: args.data,
    });
  },
});

export const list = query({
  args: { room: v.string() },
  handler: async (ctx, args) => {
    return await ctx.runQuery(components.presence.public.list, {
      room: args.room,
    });
  },
});
```

### React Hook
```typescript
import { useQuery, useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import { useEffect } from "react";

function usePresence(room: string, myData: any) {
  const updatePresence = useMutation(api.presence.update);
  const presenceList = useQuery(api.presence.list, { room });

  useEffect(() => {
    const interval = setInterval(() => {
      updatePresence({ room, data: myData });
    }, 5000);
    return () => clearInterval(interval);
  }, [room, myData]);

  return presenceList ?? [];
}
```

## @convex-dev/prosemirror-sync - Collaborative Editing

### Installation
```bash
npm install @convex-dev/prosemirror-sync @tiptap/react @tiptap/starter-kit
```

### Setup
```typescript
// convex/convex.config.ts
import { defineApp } from "convex/server";
import prosemirrorSync from "@convex-dev/prosemirror-sync/convex.config";

const app = defineApp();
app.use(prosemirrorSync);
export default app;
```

### React Component
```typescript
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useSyncedEditor } from "@convex-dev/prosemirror-sync/react";

function CollaborativeEditor({ documentId }: { documentId: string }) {
  const editor = useEditor({
    extensions: [StarterKit],
  });

  useSyncedEditor({
    editor,
    documentId,
  });

  return <EditorContent editor={editor} />;
}
```

## @convex-dev/resend - Email Delivery

### Installation
```bash
npm install @convex-dev/resend
```

### Setup
```typescript
// convex/convex.config.ts
import { defineApp } from "convex/server";
import resend from "@convex-dev/resend/convex.config";

const app = defineApp();
app.use(resend);
export default app;
```

### Send Email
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
      html: `<h1>Welcome to our app, ${args.name}!</h1>`,
    });
  },
});
```

### Environment Variable Required
Set `RESEND_API_KEY` in Convex Dashboard.

---

# Advanced Component Configuration

## @convex-dev/presence - Advanced Usage

### Heartbeat Interval Configuration
The default heartbeat interval is 10 seconds (10000ms). Configure it via the `usePresence` hook:

```typescript
// Custom 5 second heartbeat interval
const presenceState = usePresence(api.presence, "my-room", userId, 5000);
```

**Function signature:**
```typescript
function usePresence(
  presence: PresenceAPI,
  roomId: string,
  userId: string,
  interval: number = 10000,  // Default 10 seconds
  convexUrl?: string
): PresenceState[] | undefined
```

### FacePile Component Pattern
ALWAYS use the built-in `FacePile` component unless custom UI is explicitly requested:

```tsx
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import usePresence from "@convex-dev/presence/react";
import FacePile from "@convex-dev/presence/facepile";

function PresenceIndicator({ userId }: { userId: string }) {
  const presenceState = usePresence(api.presence, "my-chat-room", userId);
  return <FacePile presenceState={presenceState ?? []} />;
}
```

### Session Tracking with Disconnect Detection
The presence component uses scheduled functions for efficient disconnect detection without polling:

```typescript
// convex/presence.ts
import { mutation, query } from "./_generated/server";
import { components } from "./_generated/api";
import { v } from "convex/values";
import { Presence } from "@convex-dev/presence";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";

export const presence = new Presence(components.presence);

export const heartbeat = mutation({
  args: {
    roomId: v.string(),
    userId: v.string(),
    sessionId: v.string(),
    interval: v.number()
  },
  handler: async (ctx, { roomId, userId, sessionId, interval }) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) {
      throw new Error("Not authenticated");
    }
    return await presence.heartbeat(ctx, roomId, authUserId, sessionId, interval);
  },
});

export const disconnect = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => {
    return await presence.disconnect(ctx, sessionToken);
  },
});

export const list = query({
  args: { roomToken: v.string() },
  handler: async (ctx, { roomToken }) => {
    const presenceList = await presence.list(ctx, roomToken);
    // Enrich with user info
    const listWithUserInfo = await Promise.all(
      presenceList.map(async (entry) => {
        const user = await ctx.db.get(entry.userId as Id<"users">);
        return {
          ...entry,
          name: user?.name,
          image: user?.image,
        };
      })
    );
    return listWithUserInfo;
  },
});
```

### Room-based Presence Grouping
Organize users by "rooms" for different contexts (documents, channels, etc.):

```tsx
// Different rooms for different contexts
function DocumentPresence({ documentId }: { documentId: string }) {
  const userId = useQuery(api.presence.getUserId);
  const presenceState = usePresence(api.presence, `doc:${documentId}`, userId ?? "");
  return <FacePile presenceState={presenceState ?? []} />;
}

function ChannelPresence({ channelId }: { channelId: string }) {
  const userId = useQuery(api.presence.getUserId);
  const presenceState = usePresence(api.presence, `channel:${channelId}`, userId ?? "");
  return <FacePile presenceState={presenceState ?? []} />;
}
```

---

## @convex-dev/prosemirror-sync - Advanced Usage

### Permission Callbacks (canEdit, canView)
Control read and write access with permission callbacks:

```typescript
// convex/prosemirrorSync.ts
import { components } from './_generated/api';
import { ProsemirrorSync } from '@convex-dev/prosemirror-sync';
import { DataModel } from "./_generated/dataModel";
import { GenericQueryCtx, GenericMutationCtx } from 'convex/server';
import { getAuthUserId } from "@convex-dev/auth/server";

const prosemirrorSync = new ProsemirrorSync(components.prosemirrorSync);

// Helper to check document access
async function checkDocumentAccess(ctx: GenericQueryCtx<DataModel>, id: string) {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw new Error("Not authenticated");
  }
  // Add your access control logic here
  const doc = await ctx.db.query("documents")
    .filter(q => q.eq(q.field("syncId"), id))
    .unique();
  if (!doc || doc.ownerId !== userId) {
    throw new Error("Unauthorized");
  }
}

export const { getSnapshot, submitSnapshot, latestVersion, getSteps, submitSteps } =
  prosemirrorSync.syncApi<DataModel>({
    // Check read permissions - throw error if unauthorized
    checkRead: async (ctx, id) => {
      await checkDocumentAccess(ctx, id);
    },
    // Check write permissions - throw error if unauthorized
    checkWrite: async (ctx, id) => {
      await checkDocumentAccess(ctx, id);
    },
    // Callback when new snapshots are available
    onSnapshot: async (ctx, id, snapshot, version) => {
      console.log(`Document ${id} updated to version ${version}`);
      // Optionally store snapshot metadata in your tables
    },
  });
```

### Snapshot Debounce Configuration
Configure the snapshot debounce interval (default: 1 second):

```tsx
import { useBlockNoteSync } from '@convex-dev/prosemirror-sync/blocknote';

function MyEditor({ id }: { id: string }) {
  const sync = useBlockNoteSync<BlockNoteEditor>(api.prosemirrorSync, id, {
    snapshotDebounceMs: 2000,  // Wait 2 seconds of idle before saving snapshot
  });
  // ... render editor
}
```

**Snapshot behavior:**
- Snapshots are sent when the document is idle for the debounce interval
- Only the last user to make a change submits the snapshot
- Safe from race conditions - each client submits for their own changes

### JSONContent Type Handling
The `sync.create()` method requires `JSONContent` type, NOT a string:

```typescript
// JSONContent type definition
export type JSONContent = {
  type?: string;
  attrs?: Record<string, any>;
  content?: JSONContent[];
  marks?: {
    type: string;
    attrs?: Record<string, any>;
    [key: string]: any;
  }[];
  text?: string;
  [key: string]: any;
};

// CORRECT - pass JSONContent object
sync.create({ type: 'doc', content: [] });

// WRONG - do not pass strings
// sync.create("some text");  // This will fail!
```

### Conflict Resolution Behavior
The component handles conflicts automatically:
- Multiple clients can edit simultaneously
- Changes are synced via operational transforms
- If two clients create the same document with different content, the second will throw an exception
- Use consistent initial content across clients to avoid conflicts

```tsx
// Best practice: Use consistent empty document
const EMPTY_DOC: JSONContent = { type: 'doc', content: [] };

function Editor({ id }: { id: string }) {
  const sync = useBlockNoteSync<BlockNoteEditor>(api.prosemirrorSync, id);

  return sync.isLoading ? (
    <p>Loading...</p>
  ) : sync.editor ? (
    <BlockNoteView editor={sync.editor} />
  ) : (
    <button onClick={() => sync.create(EMPTY_DOC)}>Create document</button>
  );
}
```

### Re-rendering on ID Change
Wrap your editor component to handle ID changes:

```tsx
export function EditorWrapper({ id }: { id: string }) {
  // Key forces re-render when id changes
  return <Editor key={id} id={id} />;
}
```

---

## @convex-dev/resend - Advanced Usage

### Webhook Setup for Tracking
Set up webhooks to track email delivery status:

**1. Create HTTP endpoint:**
```typescript
// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { resend } from "./emails";

const http = httpRouter();

http.route({
  path: "/resend-webhook",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    return await resend.handleResendEventWebhook(ctx, req);
  }),
});

export default http;
```

**2. Configure Resend webhook:**
- Go to Resend dashboard
- Create webhook pointing to: `https://<your-deployment>.convex.site/resend-webhook`
- Enable all `email.*` events (other events are ignored)
- Copy webhook secret and set `RESEND_WEBHOOK_SECRET` environment variable

### Email Status Tracking
Track email status changes with event handlers:

```typescript
// convex/emails.ts
import { components, internal } from "./_generated/api";
import { Resend, vEmailId, vEmailEvent } from "@convex-dev/resend";
import { internalMutation } from "./_generated/server";

export const resend = new Resend(components.resend, {
  onEmailEvent: internal.emails.handleEmailEvent,
});

export const handleEmailEvent = internalMutation({
  args: {
    id: vEmailId,
    event: vEmailEvent,
  },
  handler: async (ctx, args) => {
    console.log("Email event:", args.id, args.event);

    // Handle different statuses
    switch (args.event.type) {
      case "email.sent":
        console.log("Email sent successfully");
        break;
      case "email.delivered":
        console.log("Email delivered");
        break;
      case "email.bounced":
        console.log("Email bounced - handle undeliverable address");
        break;
      case "email.complained":
        console.log("Spam complaint - consider unsubscribing user");
        break;
    }
  },
});
```

**Email statuses:**
- `sent` - Email accepted by Resend
- `delivered` - Email delivered to recipient
- `bounced` - Email bounced (invalid address, full mailbox, etc.)
- `complained` - Recipient marked as spam

### Idempotency Keys for Retry Safety
The component automatically manages idempotency keys:
- Emails are guaranteed to be delivered exactly once
- Safe to retry on failures without duplicate sends
- Prevents accidental spamming from retries

### Rate Limiting Considerations
The component automatically handles Resend API rate limits:
- Large batches are automatically split and sent efficiently
- Respects API limits established by Resend
- Uses Convex workpools for durable execution

### Tracking and Cancelling Emails
```typescript
// Send and track email
const emailId = await resend.sendEmail(
  ctx,
  `Support <support@${process.env.RESEND_DOMAIN}>`,
  userEmail,
  "Welcome!",
  "<h1>Welcome to our app!</h1>"
);

// Check status later
const status = await resend.status(ctx, emailId);

// Cancel if not yet sent
const cancelled = await resend.cancelEmail(ctx, emailId);
// Returns false if already sent to Resend API
```

### Production Configuration
```typescript
export const resend = new Resend(components.resend, {
  // Disable test mode for production
  testMode: false,  // Default is true - only allows test addresses

  // Optional: provide keys directly instead of env vars
  apiKey: process.env.RESEND_API_KEY,
  webhookSecret: process.env.RESEND_WEBHOOK_SECRET,

  // Event handler for status updates
  onEmailEvent: internal.emails.handleEmailEvent,
});
```

### Environment Variables Required
- `RESEND_API_KEY` - Your Resend API key
- `RESEND_DOMAIN` - Your verified domain for sending
- `RESEND_WEBHOOK_SECRET` - Webhook secret (if using webhooks)

### Data Retention
- Finalized emails (delivered, cancelled, bounced) are retained for 7 days
- After 7 days, a background job clears email data to reclaim database space
