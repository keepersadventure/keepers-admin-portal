"use client";

import { FormEvent, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useAdminQuery } from "@/lib/useAdminQuery";
import { queryKeys, stale } from "@/lib/queryKeys";
import { afterWebsiteMutation } from "@/lib/invalidate";
import { useToast } from "@/lib/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyBlock, ErrorBlock } from "@/components/ui/StateBlock";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FormField } from "@/components/ui/FormField";
import { MediaPicker } from "@/components/ui/MediaPicker";

type SectionSummary = {
  section: string;
  status: "draft" | "published" | "unpublished";
  usingDefaults: boolean;
  updatedAt: string | null;
  publishedAt: string | null;
};

type WebsiteList = {
  items: SectionSummary[];
};

type WebsiteSection = {
  section: string;
  status: "draft" | "published" | "unpublished";
  draft: Record<string, unknown>;
  published: Record<string, unknown> | null;
  usingDefaults: boolean;
};

const SECTION_LABELS: Record<string, string> = {
  hero: "Homepage hero",
  philosophy: "Brand philosophy",
  community: "Community",
  experience: "Experience",
  garage: "Garage",
  about: "About",
  contact: "Contact",
  navigation: "Navigation",
  footer: "Footer",
  seo: "SEO",
  final: "Homepage closing CTA",
};

const asString = (value: unknown) => (typeof value === "string" ? value : "");

export default function WebsiteCmsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const listQuery = useAdminQuery(
    queryKeys.content.website(),
    (signal) => api.get<WebsiteList>("/content/website", { signal }),
    { staleTime: stale.content },
  );
  const [active, setActive] = useState("hero");
  const sectionQuery = useAdminQuery(
    queryKeys.content.websiteSection(active),
    (signal) => api.get<WebsiteSection>(`/content/website/${active}`, { signal }),
    { staleTime: stale.content, enabled: Boolean(active) },
  );
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);

  const current = draft || sectionQuery.data?.draft || null;
  const items = listQuery.data?.items || [];

  const previewText = useMemo(() => {
    if (!current) return "";
    return JSON.stringify(current, null, 2);
  }, [current]);

  function updateField(key: string, value: unknown) {
    setDraft({ ...(current || {}), [key]: value });
  }

  async function saveDraft(e?: FormEvent) {
    e?.preventDefault();
    if (!current) return;
    setBusy(true);
    try {
      const saved = await api.put<WebsiteSection>(`/content/website/${active}`, {
        payload: current,
      });
      setDraft(saved.draft);
      toast.success("Draft saved");
      await afterWebsiteMutation(queryClient);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save draft");
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!current) return;
    setBusy(true);
    try {
      await api.put(`/content/website/${active}`, { payload: current });
      const saved = await api.post<WebsiteSection>(
        `/content/website/${active}/publish`,
        { payload: current },
      );
      setDraft(saved.draft);
      toast.success("Section published");
      await afterWebsiteMutation(queryClient);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to publish");
    } finally {
      setBusy(false);
    }
  }

  async function unpublish() {
    setBusy(true);
    try {
      const saved = await api.post<WebsiteSection>(
        `/content/website/${active}/unpublish`,
        {},
      );
      setDraft(saved.draft);
      toast.success("Section unpublished");
      await afterWebsiteMutation(queryClient);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to unpublish");
    } finally {
      setBusy(false);
    }
  }

  async function preview() {
    try {
      if (current) {
        await api.put(`/content/website/${active}`, { payload: current });
      }
      const link = await api.post<{ url: string }>(
        `/content/website/${active}/preview-link`,
        {},
      );
      window.open(link.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to open preview");
    }
  }

  return (
    <div>
      <PageHeader
        title="Website"
        subtitle="Manage public Keepers Adventures website content. Drafts stay private until published."
      />

      {listQuery.loading && items.length === 0 ? <TableSkeleton rows={4} cols={3} /> : null}
      {listQuery.error && items.length === 0 ? (
        <ErrorBlock message={listQuery.error} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="glass-panel p-4">
          <p className="m-0 mb-3 text-[0.68rem] tracking-[0.14em] uppercase text-[var(--keepers-muted)]">
            Sections
          </p>
          <div className="flex flex-col gap-1">
            {items.map((item) => (
              <button
                key={item.section}
                type="button"
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                  active === item.section
                    ? "bg-white/10 text-keepers-ivory"
                    : "text-[var(--keepers-muted)] hover:bg-white/5"
                }`}
                onClick={() => {
                  setActive(item.section);
                  setDraft(null);
                }}
              >
                <span>{SECTION_LABELS[item.section] || item.section}</span>
                <StatusBadge
                  status={
                    item.status === "published"
                      ? "published"
                      : item.status === "draft"
                        ? "draft"
                        : "draft"
                  }
                />
              </button>
            ))}
          </div>
        </aside>

        <section className="glass-panel p-6">
          {sectionQuery.loading && !current ? <TableSkeleton rows={6} cols={1} /> : null}
          {sectionQuery.error ? <ErrorBlock message={sectionQuery.error} /> : null}
          {!sectionQuery.loading && !current ? (
            <EmptyBlock
              title="No section loaded"
              description="Select a website section to edit."
            />
          ) : null}

          {current ? (
            <form onSubmit={(e) => void saveDraft(e)} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display m-0 text-2xl">
                    {SECTION_LABELS[active] || active}
                  </h2>
                  <p className="mt-1 mb-0 text-sm text-[var(--keepers-muted)]">
                    Status: {sectionQuery.data?.status || "unpublished"}
                    {sectionQuery.data?.usingDefaults
                      ? " · using current website defaults until published"
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className="btn btn-secondary" disabled={busy}>
                    Save draft
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void publish()}
                  >
                    Publish
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => void unpublish()}
                  >
                    Unpublish
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => void preview()}
                  >
                    Preview
                  </button>
                </div>
              </div>

              <SectionFields
                section={active}
                value={current}
                onChange={updateField}
                onReplace={setDraft}
              />

              <details className="rounded-lg border border-white/10 p-3">
                <summary className="cursor-pointer text-sm text-[var(--keepers-muted)]">
                  Draft preview payload
                </summary>
                <pre className="mt-3 overflow-auto text-xs text-[var(--keepers-muted)]">
                  {previewText}
                </pre>
              </details>
            </form>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function SectionFields({
  section,
  value,
  onChange,
  onReplace,
}: {
  section: string;
  value: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  onReplace: (next: Record<string, unknown>) => void;
}) {
  if (section === "hero") {
    return (
      <>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Heading line 1" value={asString(value.headlineLine1)} onChange={(v) => onChange("headlineLine1", v)} />
        <TextField label="Heading line 2" value={asString(value.headlineLine2)} onChange={(v) => onChange("headlineLine2", v)} />
        <AreaField label="Description" value={asString(value.support)} onChange={(v) => onChange("support", v)} />
        <MediaPicker label="Hero image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <MediaPicker label="Hero video" bucket="gallery" value={asString(value.videoUrl)} onChange={(v) => onChange("videoUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.useCarousel !== false}
            onChange={(e) => onChange("useCarousel", e.target.checked)}
          />
          Use published carousel slides when available
        </label>
        <TextField label="Primary CTA label" value={asString(value.primaryCtaLabel)} onChange={(v) => onChange("primaryCtaLabel", v)} />
        <TextField label="Primary CTA link" value={asString(value.primaryCtaHref)} onChange={(v) => onChange("primaryCtaHref", v)} />
        <TextField label="Secondary CTA label" value={asString(value.secondaryCtaLabel)} onChange={(v) => onChange("secondaryCtaLabel", v)} />
        <TextField label="Secondary CTA link" value={asString(value.secondaryCtaHref)} onChange={(v) => onChange("secondaryCtaHref", v)} />
      </>
    );
  }

  if (section === "philosophy") {
    const body = Array.isArray(value.body) ? value.body.map(String) : [asString(value.body)];
    return (
      <>
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField
          label="Body paragraphs (separate with a blank line)"
          value={body.join("\n\n")}
          onChange={(v) =>
            onChange(
              "body",
              v
                .split(/\n\s*\n/)
                .map((part) => part.trim())
                .filter(Boolean),
            )
          }
        />
        <MediaPicker label="Image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
        <AreaField label="Closing line" value={asString(value.closing)} onChange={(v) => onChange("closing", v)} />
      </>
    );
  }

  if (section === "community") {
    return (
      <>
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Homepage body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <AreaField label="Community page intro" value={asString(value.pageIntro)} onChange={(v) => onChange("pageIntro", v)} />
        <AreaField label="Privacy note" value={asString(value.privacyNote)} onChange={(v) => onChange("privacyNote", v)} />
        <MediaPicker label="Image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
      </>
    );
  }

  if (section === "experience") {
    const items = Array.isArray(value.items)
      ? (value.items as Array<{ title?: string; text?: string }>)
      : [];
    return (
      <>
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Supporting text" value={asString(value.support)} onChange={(v) => onChange("support", v)} />
        {items.map((item, index) => (
          <div key={`exp-${index}`} className="rounded-lg border border-white/10 p-4 space-y-3">
            <TextField
              label={`Item ${index + 1} title`}
              value={item.title || ""}
              onChange={(v) => {
                const next = items.map((row, i) => (i === index ? { ...row, title: v } : row));
                onChange("items", next);
              }}
            />
            <AreaField
              label={`Item ${index + 1} text`}
              value={item.text || ""}
              onChange={(v) => {
                const next = items.map((row, i) => (i === index ? { ...row, text: v } : row));
                onChange("items", next);
              }}
            />
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onChange("items", [...items, { title: "", text: "" }])}
        >
          Add experience item
        </button>
      </>
    );
  }

  if (section === "garage") {
    return (
      <>
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Homepage body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <AreaField label="Garage page body" value={asString(value.pageBody)} onChange={(v) => onChange("pageBody", v)} />
        <MediaPicker label="Primary image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <MediaPicker label="Secondary image" bucket="gallery" value={asString(value.secondaryImageUrl)} onChange={(v) => onChange("secondaryImageUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
      </>
    );
  }

  if (section === "about") {
    return (
      <>
        <AreaField label="Title" value={asString(value.title)} onChange={(v) => onChange("title", v)} />
        <AreaField label="Mission" value={asString(value.mission)} onChange={(v) => onChange("mission", v)} />
        <AreaField label="Philosophy" value={asString(value.philosophy)} onChange={(v) => onChange("philosophy", v)} />
        <AreaField label="Region" value={asString(value.region)} onChange={(v) => onChange("region", v)} />
        <TextField label="Closing" value={asString(value.closing)} onChange={(v) => onChange("closing", v)} />
        <MediaPicker label="Image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
      </>
    );
  }

  if (section === "contact") {
    return (
      <>
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Intro" value={asString(value.intro)} onChange={(v) => onChange("intro", v)} />
        <TextField label="Support email" value={asString(value.supportEmail)} onChange={(v) => onChange("supportEmail", v)} />
        <TextField label="Hello email" value={asString(value.helloEmail)} onChange={(v) => onChange("helloEmail", v)} />
        <TextField label="Instagram URL" value={asString(value.instagramUrl)} onChange={(v) => onChange("instagramUrl", v)} />
        <TextField label="Instagram handle" value={asString(value.instagramHandle)} onChange={(v) => onChange("instagramHandle", v)} />
        <TextField label="Membership title" value={asString(value.membershipTitle)} onChange={(v) => onChange("membershipTitle", v)} />
        <AreaField label="Membership body" value={asString(value.membershipBody)} onChange={(v) => onChange("membershipBody", v)} />
      </>
    );
  }

  if (section === "navigation") {
    return (
      <>
        <NavEditor
          label="Primary navigation"
          items={Array.isArray(value.primary) ? (value.primary as Array<{ href: string; label: string }>) : []}
          onChange={(primary) => onChange("primary", primary)}
        />
        <NavEditor
          label="Footer navigation"
          items={Array.isArray(value.footer) ? (value.footer as Array<{ href: string; label: string }>) : []}
          onChange={(footer) => onChange("footer", footer)}
        />
        <TextField label="CTA label" value={asString(value.ctaLabel)} onChange={(v) => onChange("ctaLabel", v)} />
        <TextField label="CTA link" value={asString(value.ctaHref)} onChange={(v) => onChange("ctaHref", v)} />
      </>
    );
  }

  if (section === "footer") {
    return (
      <>
        <TextField label="Tagline" value={asString(value.tagline)} onChange={(v) => onChange("tagline", v)} />
        <TextField label="Closing" value={asString(value.closing)} onChange={(v) => onChange("closing", v)} />
        <AreaField label="App note" value={asString(value.appNote)} onChange={(v) => onChange("appNote", v)} />
        <TextField label="Copyright" value={asString(value.copyright)} onChange={(v) => onChange("copyright", v)} />
      </>
    );
  }

  if (section === "seo") {
    const pages = (value.pages || {}) as Record<string, { title?: string; description?: string }>;
    return (
      <>
        <TextField label="Site name" value={asString(value.siteName)} onChange={(v) => onChange("siteName", v)} />
        <AreaField label="Default description" value={asString(value.defaultDescription)} onChange={(v) => onChange("defaultDescription", v)} />
        <MediaPicker label="Social image" bucket="gallery" value={asString(value.ogImageUrl)} onChange={(v) => onChange("ogImageUrl", v)} />
        {Object.keys(pages).map((key) => (
          <div key={key} className="rounded-lg border border-white/10 p-4 space-y-3">
            <p className="m-0 text-sm uppercase tracking-[0.12em] text-[var(--keepers-muted)]">{key}</p>
            <TextField
              label="Title"
              value={pages[key]?.title || ""}
              onChange={(v) =>
                onReplace({
                  ...value,
                  pages: { ...pages, [key]: { ...pages[key], title: v } },
                })
              }
            />
            <AreaField
              label="Description"
              value={pages[key]?.description || ""}
              onChange={(v) =>
                onReplace({
                  ...value,
                  pages: { ...pages, [key]: { ...pages[key], description: v } },
                })
              }
            />
          </div>
        ))}
      </>
    );
  }

  if (section === "final") {
    return (
      <>
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <TextField label="Primary CTA label" value={asString(value.primaryCtaLabel)} onChange={(v) => onChange("primaryCtaLabel", v)} />
        <TextField label="Primary CTA link" value={asString(value.primaryCtaHref)} onChange={(v) => onChange("primaryCtaHref", v)} />
        <TextField label="Secondary CTA label" value={asString(value.secondaryCtaLabel)} onChange={(v) => onChange("secondaryCtaLabel", v)} />
        <TextField label="Secondary CTA link" value={asString(value.secondaryCtaHref)} onChange={(v) => onChange("secondaryCtaHref", v)} />
      </>
    );
  }

  return null;
}

function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label}>
      <input className="admin-input" value={value} onChange={(e) => onChange(e.target.value)} />
    </FormField>
  );
}

function AreaField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label}>
      <textarea className="admin-textarea" value={value} onChange={(e) => onChange(e.target.value)} />
    </FormField>
  );
}

function NavEditor({
  label,
  items,
  onChange,
}: {
  label: string;
  items: Array<{ href: string; label: string }>;
  onChange: (items: Array<{ href: string; label: string }>) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="m-0 text-sm uppercase tracking-[0.12em] text-[var(--keepers-muted)]">{label}</p>
      {items.map((item, index) => (
        <div key={`${label}-${index}`} className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Label"
            value={item.label}
            onChange={(v) =>
              onChange(items.map((row, i) => (i === index ? { ...row, label: v } : row)))
            }
          />
          <TextField
            label="Link"
            value={item.href}
            onChange={(v) =>
              onChange(items.map((row, i) => (i === index ? { ...row, href: v } : row)))
            }
          />
        </div>
      ))}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...items, { href: "/", label: "New link" }])}
      >
        Add link
      </button>
    </div>
  );
}
