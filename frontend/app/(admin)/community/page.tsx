"use client";

import { useMemo, useState } from "react";
import { api, ApiError, getApiBase } from "@/lib/api";
import { useAdminQuery } from "@/lib/useAdminQuery";
import { useToast } from "@/lib/toast";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable, type DataColumn } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Drawer } from "@/components/ui/Drawer";
import { RowActions } from "@/components/ui/RowActions";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

type CommunityAuthor = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  deleted?: boolean;
};

type CommunityMedia = {
  id: string;
  mediaUrl: string;
  mediaType: string;
  thumbUrl?: string | null;
};

type CommunityPost = {
  id: string;
  authorId: string;
  author: CommunityAuthor;
  postType: string;
  body: string;
  category?: string | null;
  status: string;
  likeCount: number;
  commentCount: number;
  media: CommunityMedia[];
  publishedAt?: string | null;
  createdAt: string;
};

type CommunityReport = {
  id: string;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  details?: string | null;
  status: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
};

type ReviewStatus = "under_review" | "action_taken" | "rejected" | "closed";
type CommunityTab = "posts" | "reports";

const PAGE_SIZE = 50;

function assetUrl(path?: string | null): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBase().replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function authorName(author?: CommunityAuthor | null): string {
  if (!author) return "Unknown member";
  if (author.deleted) return "Deleted Member";
  const full = [author.firstName, author.lastName].filter(Boolean).join(" ").trim();
  return full || author.username || "Member";
}

function postExcerpt(body: string): string {
  const text = body.trim().replace(/\s+/g, " ");
  if (!text) return "Media post";
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

export default function CommunityModerationPage() {
  const toast = useToast();
  const [tab, setTab] = useState<CommunityTab>("posts");
  const [postStatus, setPostStatus] = useState("");
  const [postQuery, setPostQuery] = useState("");
  const [postPage, setPostPage] = useState(1);
  const [activePost, setActivePost] = useState<CommunityPost | null>(null);
  const [deletePost, setDeletePost] = useState<CommunityPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [status, setStatus] = useState("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<CommunityReport | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [hidePost, setHidePost] = useState(false);

  const postsQs = useMemo(() => {
    const params = new URLSearchParams();
    params.set("limit", String(PAGE_SIZE));
    params.set("page", String(postPage));
    if (postStatus) params.set("status", postStatus);
    if (postQuery.trim()) params.set("q", postQuery.trim());
    return params.toString();
  }, [postPage, postQuery, postStatus]);

  const postsQuery = useAdminQuery(
    ["community", "posts", postsQs],
    (signal) =>
      api.get<{ items: CommunityPost[]; page: number; limit: number; total: number }>(
        `/community/posts?${postsQs}`,
        { signal },
      ),
    { staleTime: 8_000, enabled: tab === "posts" },
  );

  const qs = useMemo(() => {
    const params = new URLSearchParams();
    params.set("limit", "100");
    if (status) params.set("status", status);
    return params.toString();
  }, [status]);

  const { data, error, loading, refreshing, reload } = useAdminQuery(
    ["community", "reports", qs],
    (signal) =>
      api.get<{ items: CommunityReport[] }>(`/community/reports?${qs}`, {
        signal,
      }),
    { staleTime: 8_000, enabled: tab === "reports" },
  );

  const posts = postsQuery.data?.items || [];
  const rows = data?.items || [];

  function openReview(report: CommunityReport) {
    setActiveReport(report);
    setResolutionNotes(report.resolutionNotes || "");
    setHidePost(report.targetType === "post");
  }

  async function submitReview(nextStatus: ReviewStatus) {
    if (!activeReport) return;
    setBusyId(activeReport.id);
    try {
      await api.post(`/community/reports/${activeReport.id}/review`, {
        status: nextStatus,
        resolutionNotes: resolutionNotes.trim() || null,
        ...(nextStatus === "action_taken" && hidePost && activeReport.targetType === "post"
          ? { hidePostId: activeReport.targetId }
          : {}),
      });
      toast.success("Report updated");
      setActiveReport(null);
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Review failed");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDeletePost() {
    if (!deletePost) return;
    setDeleting(true);
    try {
      await api.delete(`/community/posts/${deletePost.id}`);
      toast.success("Post deleted");
      if (activePost?.id === deletePost.id) setActivePost(null);
      setDeletePost(null);
      if (posts.length === 1 && postPage > 1) {
        setPostPage((page) => page - 1);
      } else {
        postsQuery.reload();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  const postColumns: DataColumn<CommunityPost>[] = [
    {
      key: "author",
      header: "Author",
      cell: (post) => (
        <div>
          <div className="font-medium">{authorName(post.author)}</div>
          <div className="text-xs text-[var(--keepers-muted)]">
            {post.author?.username ? `@${post.author.username}` : post.postType}
          </div>
        </div>
      ),
    },
    {
      key: "body",
      header: "Post",
      cell: (post) => (
        <div>
          <div>{postExcerpt(post.body)}</div>
          <div className="text-xs capitalize text-[var(--keepers-muted)]">
            {post.postType.replace(/_/g, " ")}
            {post.media.length ? ` · ${post.media.length} media` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (post) => <StatusBadge status={post.status} />,
    },
    {
      key: "engagement",
      header: "Activity",
      cell: (post) => `${post.likeCount} likes · ${post.commentCount} comments`,
    },
    {
      key: "publishedAt",
      header: "Posted",
      cell: (post) => formatDateTime(post.publishedAt || post.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (post) => (
        <RowActions
          actions={[
            {
              label: "View",
              onClick: () => setActivePost(post),
            },
            {
              label: "Delete",
              tone: "danger",
              onClick: () => setDeletePost(post),
              disabled: deleting && deletePost?.id === post.id,
            },
          ]}
        />
      ),
    },
  ];

  const columns: DataColumn<CommunityReport>[] = [
    {
      key: "target",
      header: "Target",
      cell: (r) => (
        <div>
          <div className="font-medium capitalize">{r.targetType}</div>
          <div className="text-xs text-[var(--keepers-muted)]">{r.targetId}</div>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => <span className="capitalize">{r.reason}</span>,
    },
    {
      key: "details",
      header: "Details",
      cell: (r) => r.details || "—",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "createdAt",
      header: "Reported",
      cell: (r) => formatDateTime(r.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (r) => (
        <RowActions
          actions={[
            {
              label: "Review",
              onClick: () => openReview(r),
              disabled: busyId === r.id,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Community"
        subtitle="All community posts, plus member reports. Admins can delete any community post."
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Community sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "posts"}
          className={["btn btn-sm", tab === "posts" ? "btn-primary" : "btn-ghost"].join(" ")}
          onClick={() => setTab("posts")}
        >
          Posts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "reports"}
          className={["btn btn-sm", tab === "reports" ? "btn-primary" : "btn-ghost"].join(" ")}
          onClick={() => setTab("reports")}
        >
          Reports
        </button>
      </div>

      {tab === "posts" ? (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <FormField label="Search posts">
              <input
                className="admin-input max-w-xs"
                value={postQuery}
                onChange={(e) => {
                  setPostQuery(e.target.value);
                  setPostPage(1);
                }}
                placeholder="Author or post text"
                aria-label="Search community posts"
              />
            </FormField>
            <FormField label="Status filter">
              <select
                className="admin-input max-w-xs"
                value={postStatus}
                onChange={(e) => {
                  setPostStatus(e.target.value);
                  setPostPage(1);
                }}
              >
                <option value="">All posts</option>
                {["published", "hidden", "draft"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <DataTable
            columns={postColumns}
            rows={posts}
            loading={postsQuery.loading}
            refreshing={postsQuery.refreshing}
            error={postsQuery.error}
            emptyTitle="No community posts"
            emptyDescription="Posts published on the community page appear here."
            page={postPage}
            limit={PAGE_SIZE}
            total={postsQuery.data?.total}
            onPageChange={setPostPage}
            onRowClick={setActivePost}
          />
        </>
      ) : (
        <>
          <FormField label="Status filter">
            <select
              className="admin-input max-w-xs"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {[
                "pending",
                "under_review",
                "action_taken",
                "rejected",
                "closed",
              ].map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </FormField>

          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            refreshing={refreshing}
            error={error}
            emptyTitle="No reports for this filter"
            emptyDescription="Reports from the community feed appear here when members flag content."
          />
        </>
      )}

      <Drawer
        open={Boolean(activePost)}
        onClose={() => setActivePost(null)}
        title="Community post"
        subtitle={activePost ? authorName(activePost.author) : undefined}
        footer={
          activePost ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setDeletePost(activePost)}
            >
              Delete post
            </button>
          ) : null
        }
      >
        {activePost ? (
          <div className="space-y-4">
            <dl className="m-0 grid gap-2 text-sm">
              <div>
                <dt className="text-[var(--keepers-muted)]">Status</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={activePost.status} />
                </dd>
              </div>
              <div>
                <dt className="text-[var(--keepers-muted)]">Type</dt>
                <dd className="mt-0.5 capitalize">{activePost.postType.replace(/_/g, " ")}</dd>
              </div>
              <div>
                <dt className="text-[var(--keepers-muted)]">Posted</dt>
                <dd className="mt-0.5">
                  {formatDateTime(activePost.publishedAt || activePost.createdAt)}
                </dd>
              </div>
            </dl>
            <p className="m-0 whitespace-pre-wrap text-sm leading-relaxed">
              {activePost.body.trim() || "This post has no text."}
            </p>
            {activePost.media.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {activePost.media.map((media) =>
                  media.mediaType === "video" ? (
                    <video
                      key={media.id}
                      className="w-full rounded-[10px]"
                      src={assetUrl(media.mediaUrl)}
                      poster={media.thumbUrl ? assetUrl(media.thumbUrl) : undefined}
                      controls
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={media.id}
                      src={assetUrl(media.thumbUrl || media.mediaUrl)}
                      alt="Community post media"
                      className="w-full rounded-[10px] object-cover"
                    />
                  ),
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <Drawer
        open={Boolean(activeReport)}
        onClose={() => setActiveReport(null)}
        title="Review report"
      >
        {activeReport ? (
          <div className="space-y-4">
            <dl className="m-0 grid gap-2 text-sm">
              <div>
                <dt className="text-[var(--keepers-muted)]">Target</dt>
                <dd className="mt-0.5 capitalize">
                  {activeReport.targetType} · {activeReport.targetId}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--keepers-muted)]">Reason</dt>
                <dd className="mt-0.5 capitalize">{activeReport.reason}</dd>
              </div>
              {activeReport.details ? (
                <div>
                  <dt className="text-[var(--keepers-muted)]">Member notes</dt>
                  <dd className="mt-0.5">{activeReport.details}</dd>
                </div>
              ) : null}
            </dl>

            <FormField label="Resolution notes">
              <textarea
                className="admin-input min-h-[88px] w-full"
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Optional notes for the audit trail"
              />
            </FormField>

            {activeReport.targetType === "post" ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={hidePost}
                  onChange={(e) => setHidePost(e.target.checked)}
                />
                Hide post when taking action
              </label>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busyId === activeReport.id}
                onClick={() => void submitReview("under_review")}
              >
                Mark under review
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyId === activeReport.id}
                onClick={() => void submitReview("action_taken")}
              >
                Action taken
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busyId === activeReport.id}
                onClick={() => void submitReview("rejected")}
              >
                Reject report
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busyId === activeReport.id}
                onClick={() => void submitReview("closed")}
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deletePost)}
        title="Delete post"
        description="This removes the post from the community page. This cannot be undone from the app."
        confirmLabel="Delete post"
        busy={deleting}
        onConfirm={() => void confirmDeletePost()}
        onClose={() => {
          if (!deleting) setDeletePost(null);
        }}
      />
    </div>
  );
}
