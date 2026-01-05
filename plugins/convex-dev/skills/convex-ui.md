---
name: convex-ui
description: "Use when creating React components that integrate with Convex, implementing real-time updates, loading states, and optimistic updates."
---

# Convex UI Patterns

## Provider Setup

```typescript
// src/main.tsx
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <ConvexAuthProvider client={convex}>
    <App />
  </ConvexAuthProvider>
);
```

## Loading States Pattern

```typescript
function UserProfile({ userId }: { userId: Id<"users"> }) {
  const user = useQuery(api.users.get, { userId });

  // undefined = loading
  if (user === undefined) {
    return <Skeleton className="h-20 w-full" />;
  }

  // null = not found
  if (user === null) {
    return <div>User not found</div>;
  }

  // data loaded
  return (
    <div>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
    </div>
  );
}
```

## Optimistic Updates

```typescript
function LikeButton({ postId }: { postId: Id<"posts"> }) {
  const post = useQuery(api.posts.get, { postId });
  const likePost = useMutation(api.posts.like);
  const [optimisticLikes, setOptimisticLikes] = useState<number | null>(null);

  const handleLike = async () => {
    setOptimisticLikes((post?.likes ?? 0) + 1);
    try {
      await likePost({ postId });
    } catch {
      setOptimisticLikes(null); // Rollback on error
    }
  };

  const likes = optimisticLikes ?? post?.likes ?? 0;

  return <button onClick={handleLike}>❤️ {likes}</button>;
}
```

## Real-time List with Auto-scroll

```typescript
function ChatMessages({ chatId }: { chatId: Id<"chats"> }) {
  const messages = useQuery(api.messages.list, { chatId });
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length]);

  if (messages === undefined) return <Loading />;

  return (
    <div className="flex flex-col gap-2 overflow-y-auto">
      {messages.map((msg) => (
        <MessageBubble key={msg._id} message={msg} />
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
```

## Form with Mutation

```typescript
function CreatePostForm() {
  const createPost = useMutation(api.posts.create);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const formData = new FormData(e.currentTarget);
    const title = formData.get("title") as string;
    const content = formData.get("content") as string;

    try {
      await createPost({ title, content });
      e.currentTarget.reset();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input name="title" placeholder="Title" required />
      <textarea name="content" placeholder="Content" required />
      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creating..." : "Create Post"}
      </button>
    </form>
  );
}
```

## File Upload Component

```typescript
function FileUpload({ onUpload }: { onUpload: (storageId: Id<"_storage">) => void }) {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const uploadUrl = await generateUploadUrl();
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const { storageId } = await response.json();
      onUpload(storageId);
    } finally {
      setUploading(false);
    }
  };

  return (
    <label className="cursor-pointer">
      <input type="file" onChange={handleFileChange} className="hidden" />
      <span className="btn">{uploading ? "Uploading..." : "Upload File"}</span>
    </label>
  );
}
```

## Authenticated Routes

```typescript
import { useConvexAuth } from "convex/react";
import { Navigate } from "react-router-dom";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();

  if (isLoading) return <Loading />;
  if (!isAuthenticated) return <Navigate to="/login" />;

  return <>{children}</>;
}
```
