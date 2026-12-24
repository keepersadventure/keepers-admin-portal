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
  adventures: "Adventures",
  past: "Past adventures",
  community: "Community",
  experience: "Experience",
  academy: "Academy",
  garage: "Garage",
  sponsors: "Sponsors",
  about: "About",
  contact: "Contact",
  join: "Join adventure",
  legal: "Legal pages",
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

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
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
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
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
    const roles = Array.isArray(value.roles)
      ? (value.roles as Array<{ title?: string; text?: string }>)
      : [];
    return (
      <>
        <TextField label="Homepage eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Homepage body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <MediaPicker label="Homepage image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
        <TextField label="Homepage CTA label" value={asString(value.ctaLabel)} onChange={(v) => onChange("ctaLabel", v)} />
        <TextField label="Homepage CTA link" value={asString(value.ctaHref)} onChange={(v) => onChange("ctaHref", v)} />
        <MediaPicker label="Fallback collage image 1" bucket="gallery" value={asString(value.collageImage1Url)} onChange={(v) => onChange("collageImage1Url", v)} />
        <TextField label="Collage image 1 alt text" value={asString(value.collageImage1Alt)} onChange={(v) => onChange("collageImage1Alt", v)} />
        <MediaPicker label="Fallback collage image 2" bucket="gallery" value={asString(value.collageImage2Url)} onChange={(v) => onChange("collageImage2Url", v)} />
        <TextField label="Collage image 2 alt text" value={asString(value.collageImage2Alt)} onChange={(v) => onChange("collageImage2Alt", v)} />
        <TextField label="Collage eyebrow" value={asString(value.collageEyebrow)} onChange={(v) => onChange("collageEyebrow", v)} />
        <AreaField label="Collage headline" value={asString(value.collageHeadline)} onChange={(v) => onChange("collageHeadline", v)} />
        <TextField label="Community page eyebrow" value={asString(value.pageEyebrow)} onChange={(v) => onChange("pageEyebrow", v)} />
        <AreaField label="Community page intro" value={asString(value.pageIntro)} onChange={(v) => onChange("pageIntro", v)} />
        <AreaField label="Privacy note" value={asString(value.privacyNote)} onChange={(v) => onChange("privacyNote", v)} />
        {roles.map((item, index) => (
          <div key={`role-${index}`} className="rounded-lg border border-white/10 p-4 space-y-3">
            <TextField
              label={`Role ${index + 1} title`}
              value={item.title || ""}
              onChange={(v) => {
                const next = roles.map((row, i) => (i === index ? { ...row, title: v } : row));
                onChange("roles", next);
              }}
            />
            <AreaField
              label={`Role ${index + 1} text`}
              value={item.text || ""}
              onChange={(v) => {
                const next = roles.map((row, i) => (i === index ? { ...row, text: v } : row));
                onChange("roles", next);
              }}
            />
          </div>
        ))}
        <TextField label="Gallery heading" value={asString(value.galleryHeadline)} onChange={(v) => onChange("galleryHeadline", v)} />
        <AreaField label="Gallery unavailable message" value={asString(value.galleryUnavailable)} onChange={(v) => onChange("galleryUnavailable", v)} />
        <AreaField label="Gallery empty message" value={asString(value.galleryEmpty)} onChange={(v) => onChange("galleryEmpty", v)} />
        <MediaPicker label="Community page app image" bucket="gallery" value={asString(value.appImageUrl)} onChange={(v) => onChange("appImageUrl", v)} />
        <TextField label="App image alt text" value={asString(value.appImageAlt)} onChange={(v) => onChange("appImageAlt", v)} />
        <TextField label="App panel headline" value={asString(value.appHeadline)} onChange={(v) => onChange("appHeadline", v)} />
        <AreaField label="App panel body" value={asString(value.appBody)} onChange={(v) => onChange("appBody", v)} />
      </>
    );
  }

  if (section === "experience") {
    const items = Array.isArray(value.items)
      ? (value.items as Array<{ title?: string; text?: string }>)
      : [];
    return (
      <>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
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
        <TextField label="Homepage eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Homepage body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <TextField label="Homepage CTA label" value={asString(value.ctaLabel)} onChange={(v) => onChange("ctaLabel", v)} />
        <TextField label="Homepage CTA link" value={asString(value.ctaHref)} onChange={(v) => onChange("ctaHref", v)} />
        <TextField label="Image overlay eyebrow" value={asString(value.overlayEyebrow)} onChange={(v) => onChange("overlayEyebrow", v)} />
        <AreaField label="Image overlay headline" value={asString(value.overlayHeadline)} onChange={(v) => onChange("overlayHeadline", v)} />
        <TextField label="Garage page eyebrow" value={asString(value.pageEyebrow)} onChange={(v) => onChange("pageEyebrow", v)} />
        <TextField label="Garage page heading" value={asString(value.pageHeading)} onChange={(v) => onChange("pageHeading", v)} />
        <AreaField label="Garage page body" value={asString(value.pageBody)} onChange={(v) => onChange("pageBody", v)} />
        <MediaPicker label="Primary image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <TextField label="Image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
        <MediaPicker label="Secondary image" bucket="gallery" value={asString(value.secondaryImageUrl)} onChange={(v) => onChange("secondaryImageUrl", v)} />
        <TextField label="Secondary image alt text" value={asString(value.secondaryImageAlt)} onChange={(v) => onChange("secondaryImageAlt", v)} />
      </>
    );
  }

  if (section === "about") {
    return (
      <>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <AreaField label="Title" value={asString(value.title)} onChange={(v) => onChange("title", v)} />
        <AreaField label="Mission" value={asString(value.mission)} onChange={(v) => onChange("mission", v)} />
        <TextField label="Philosophy label" value={asString(value.philosophyLabel)} onChange={(v) => onChange("philosophyLabel", v)} />
        <AreaField label="Philosophy" value={asString(value.philosophy)} onChange={(v) => onChange("philosophy", v)} />
        <TextField label="Region label" value={asString(value.regionLabel)} onChange={(v) => onChange("regionLabel", v)} />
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
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Intro" value={asString(value.intro)} onChange={(v) => onChange("intro", v)} />
        <TextField label="Form heading" value={asString(value.formHeading)} onChange={(v) => onChange("formHeading", v)} />
        <TextField label="Name field label" value={asString(value.nameLabel)} onChange={(v) => onChange("nameLabel", v)} />
        <TextField label="Email field label" value={asString(value.emailLabel)} onChange={(v) => onChange("emailLabel", v)} />
        <TextField label="Topic field label" value={asString(value.topicLabel)} onChange={(v) => onChange("topicLabel", v)} />
        <TextField label="Message field label" value={asString(value.messageLabel)} onChange={(v) => onChange("messageLabel", v)} />
        <TextField label="Submit button label" value={asString(value.submitLabel)} onChange={(v) => onChange("submitLabel", v)} />
        <AreaField label="Email draft note" value={asString(value.successNote)} onChange={(v) => onChange("successNote", v)} />
        <TextField label="Support email" value={asString(value.supportEmail)} onChange={(v) => onChange("supportEmail", v)} />
        <TextField label="Hello email" value={asString(value.helloEmail)} onChange={(v) => onChange("helloEmail", v)} />
        <TextField label="Instagram URL" value={asString(value.instagramUrl)} onChange={(v) => onChange("instagramUrl", v)} />
        <TextField label="Instagram handle" value={asString(value.instagramHandle)} onChange={(v) => onChange("instagramHandle", v)} />
        <TextField label="Membership eyebrow" value={asString(value.membershipEyebrow)} onChange={(v) => onChange("membershipEyebrow", v)} />
        <TextField label="Membership title" value={asString(value.membershipTitle)} onChange={(v) => onChange("membershipTitle", v)} />
        <AreaField label="Membership body" value={asString(value.membershipBody)} onChange={(v) => onChange("membershipBody", v)} />
        <TextField label="Support label" value={asString(value.supportLabel)} onChange={(v) => onChange("supportLabel", v)} />
        <TextField label="General label" value={asString(value.generalLabel)} onChange={(v) => onChange("generalLabel", v)} />
        <TextField label="Instagram label" value={asString(value.instagramLabel)} onChange={(v) => onChange("instagramLabel", v)} />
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
        <TextField label="Mobile menu label" value={asString(value.menuLabel)} onChange={(v) => onChange("menuLabel", v)} />
        <TextField label="Skip to content label" value={asString(value.skipLabel)} onChange={(v) => onChange("skipLabel", v)} />
      </>
    );
  }

  if (section === "footer") {
    return (
      <>
        <TextField label="Tagline" value={asString(value.tagline)} onChange={(v) => onChange("tagline", v)} />
        <TextField label="Closing" value={asString(value.closing)} onChange={(v) => onChange("closing", v)} />
        <TextField label="Explore column label" value={asString(value.exploreLabel)} onChange={(v) => onChange("exploreLabel", v)} />
        <TextField label="Connect column label" value={asString(value.connectLabel)} onChange={(v) => onChange("connectLabel", v)} />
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
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <TextField label="Primary CTA label" value={asString(value.primaryCtaLabel)} onChange={(v) => onChange("primaryCtaLabel", v)} />
        <TextField label="Primary CTA link" value={asString(value.primaryCtaHref)} onChange={(v) => onChange("primaryCtaHref", v)} />
        <TextField label="Secondary CTA label" value={asString(value.secondaryCtaLabel)} onChange={(v) => onChange("secondaryCtaLabel", v)} />
        <TextField label="Secondary CTA link" value={asString(value.secondaryCtaHref)} onChange={(v) => onChange("secondaryCtaHref", v)} />
        <TextField label="App store note" value={asString(value.appNote)} onChange={(v) => onChange("appNote", v)} />
      </>
    );
  }

  if (section === "adventures") {
    return (
      <>
        <TextField label="Homepage eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Adventures page eyebrow" value={asString(value.pageEyebrow)} onChange={(v) => onChange("pageEyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Support text" value={asString(value.support)} onChange={(v) => onChange("support", v)} />
        <AreaField label="Adventures page note" value={asString(value.pageNote)} onChange={(v) => onChange("pageNote", v)} />
        <TextField label="Empty title" value={asString(value.emptyTitle)} onChange={(v) => onChange("emptyTitle", v)} />
        <AreaField label="Empty message" value={asString(value.empty)} onChange={(v) => onChange("empty", v)} />
        <TextField label="Filter empty title" value={asString(value.emptyFilterTitle)} onChange={(v) => onChange("emptyFilterTitle", v)} />
        <AreaField label="Filter empty message" value={asString(value.emptyFilterMessage)} onChange={(v) => onChange("emptyFilterMessage", v)} />
        <TextField label="Error title" value={asString(value.errorTitle)} onChange={(v) => onChange("errorTitle", v)} />
        <AreaField label="Error message" value={asString(value.errorMessage)} onChange={(v) => onChange("errorMessage", v)} />
        <TextField label="View all label" value={asString(value.viewAll)} onChange={(v) => onChange("viewAll", v)} />
        <TextField label="View adventure label" value={asString(value.viewAdventure)} onChange={(v) => onChange("viewAdventure", v)} />
        <TextField label="Join adventure label" value={asString(value.joinAdventure)} onChange={(v) => onChange("joinAdventure", v)} />
        <TextField label="Search placeholder" value={asString(value.searchPlaceholder)} onChange={(v) => onChange("searchPlaceholder", v)} />
        <TextField label="Filter button label" value={asString(value.filterLabel)} onChange={(v) => onChange("filterLabel", v)} />
        <TextField label="Searching label" value={asString(value.searchingLabel)} onChange={(v) => onChange("searchingLabel", v)} />
        <TextField label="All difficulties label" value={asString(value.allDifficultiesLabel)} onChange={(v) => onChange("allDifficultiesLabel", v)} />
        <TextField label="Date TBA label" value={asString(value.dateTba)} onChange={(v) => onChange("dateTba", v)} />
        <TextField label="Location TBA label" value={asString(value.locationTba)} onChange={(v) => onChange("locationTba", v)} />
        <TextField label="Registration open label" value={asString(value.registrationOpen)} onChange={(v) => onChange("registrationOpen", v)} />
        <TextField label="Registration full label" value={asString(value.registrationFull)} onChange={(v) => onChange("registrationFull", v)} />
        <TextField label="Registration unavailable label" value={asString(value.registrationUnavailable)} onChange={(v) => onChange("registrationUnavailable", v)} />
        <TextField label="Detail unavailable title" value={asString(value.detailUnavailableTitle)} onChange={(v) => onChange("detailUnavailableTitle", v)} />
        <AreaField label="Detail unavailable body" value={asString(value.detailUnavailableBody)} onChange={(v) => onChange("detailUnavailableBody", v)} />
        <TextField label="Back to adventures label" value={asString(value.backToAdventures)} onChange={(v) => onChange("backToAdventures", v)} />
        <TextField label="About heading" value={asString(value.aboutHeading)} onChange={(v) => onChange("aboutHeading", v)} />
        <TextField label="Route heading" value={asString(value.routeHeading)} onChange={(v) => onChange("routeHeading", v)} />
        <TextField label="Requirements heading" value={asString(value.requirementsHeading)} onChange={(v) => onChange("requirementsHeading", v)} />
        <TextField label="Safety heading" value={asString(value.safetyHeading)} onChange={(v) => onChange("safetyHeading", v)} />
        <TextField label="Gallery heading" value={asString(value.galleryHeading)} onChange={(v) => onChange("galleryHeading", v)} />
        <TextField label="Registration eyebrow" value={asString(value.registrationEyebrow)} onChange={(v) => onChange("registrationEyebrow", v)} />
        <TextField label="Archive eyebrow" value={asString(value.archiveEyebrow)} onChange={(v) => onChange("archiveEyebrow", v)} />
        <TextField label="Spaces available label" value={asString(value.spacesAvailable)} onChange={(v) => onChange("spacesAvailable", v)} />
        <TextField label="Currently full label" value={asString(value.currentlyFull)} onChange={(v) => onChange("currentlyFull", v)} />
        <TextField label="Not open label" value={asString(value.notOpen)} onChange={(v) => onChange("notOpen", v)} />
        <TextField label="Already taken place label" value={asString(value.alreadyTakenPlace)} onChange={(v) => onChange("alreadyTakenPlace", v)} />
        <AreaField label="Registration note" value={asString(value.registrationNote)} onChange={(v) => onChange("registrationNote", v)} />
        <AreaField label="Archive note" value={asString(value.archiveNote)} onChange={(v) => onChange("archiveNote", v)} />
        <TextField label="Become a Keeper label" value={asString(value.becomeKeeperLabel)} onChange={(v) => onChange("becomeKeeperLabel", v)} />
        <TextField label="All adventures label" value={asString(value.allAdventuresLabel)} onChange={(v) => onChange("allAdventuresLabel", v)} />
        <TextField label="Contact support label" value={asString(value.contactSupportLabel)} onChange={(v) => onChange("contactSupportLabel", v)} />
        <TextField label="Contact support note" value={asString(value.contactSupportNote)} onChange={(v) => onChange("contactSupportNote", v)} />
        <MediaPicker label="Fallback adventure cover" bucket="trips" value={asString(value.fallbackCoverUrl)} onChange={(v) => onChange("fallbackCoverUrl", v)} />
      </>
    );
  }

  if (section === "past") {
    return (
      <>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Support text" value={asString(value.support)} onChange={(v) => onChange("support", v)} />
        <AreaField label="Empty message" value={asString(value.empty)} onChange={(v) => onChange("empty", v)} />
        <TextField label="Error title" value={asString(value.errorTitle)} onChange={(v) => onChange("errorTitle", v)} />
        <AreaField label="Error message" value={asString(value.errorMessage)} onChange={(v) => onChange("errorMessage", v)} />
        <TextField label="View adventure label" value={asString(value.viewAdventure)} onChange={(v) => onChange("viewAdventure", v)} />
        <AreaField label="Fallback description" value={asString(value.fallbackDescription)} onChange={(v) => onChange("fallbackDescription", v)} />
      </>
    );
  }

  if (section === "academy") {
    return (
      <>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <AreaField label="Body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <MediaPicker label="Homepage left image" bucket="gallery" value={asString(value.imageUrl)} onChange={(v) => onChange("imageUrl", v)} />
        <TextField label="Homepage image alt text" value={asString(value.imageAlt)} onChange={(v) => onChange("imageAlt", v)} />
        <MediaPicker label="Academy page image" bucket="gallery" value={asString(value.pageImageUrl)} onChange={(v) => onChange("pageImageUrl", v)} />
        <TextField label="Academy page image alt text" value={asString(value.pageImageAlt)} onChange={(v) => onChange("pageImageAlt", v)} />
        <TextField label="Image badge eyebrow" value={asString(value.badgeEyebrow)} onChange={(v) => onChange("badgeEyebrow", v)} />
        <AreaField label="Image badge body" value={asString(value.badgeBody)} onChange={(v) => onChange("badgeBody", v)} />
        <TextField label="Explore Academy label" value={asString(value.exploreLabel)} onChange={(v) => onChange("exploreLabel", v)} />
        <TextField label="Homepage empty title" value={asString(value.emptyTitle)} onChange={(v) => onChange("emptyTitle", v)} />
        <AreaField label="Empty message" value={asString(value.empty)} onChange={(v) => onChange("empty", v)} />
        <TextField label="Academy page empty title" value={asString(value.pageEmptyTitle)} onChange={(v) => onChange("pageEmptyTitle", v)} />
        <TextField label="Error title" value={asString(value.errorTitle)} onChange={(v) => onChange("errorTitle", v)} />
        <AreaField label="Error message" value={asString(value.errorMessage)} onChange={(v) => onChange("errorMessage", v)} />
        <TextField label="Lessons note" value={asString(value.lessonsNote)} onChange={(v) => onChange("lessonsNote", v)} />
        <TextField label="Manual fallback label" value={asString(value.manualFallbackLabel)} onChange={(v) => onChange("manualFallbackLabel", v)} />
      </>
    );
  }

  if (section === "sponsors") {
    return (
      <>
        <TextField label="Homepage eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Headline" value={asString(value.headline)} onChange={(v) => onChange("headline", v)} />
        <TextField label="View all label" value={asString(value.viewAllLabel)} onChange={(v) => onChange("viewAllLabel", v)} />
        <TextField label="Homepage empty title" value={asString(value.emptyTitle)} onChange={(v) => onChange("emptyTitle", v)} />
        <AreaField label="Empty message" value={asString(value.empty)} onChange={(v) => onChange("empty", v)} />
        <TextField label="Sponsors page eyebrow" value={asString(value.pageEyebrow)} onChange={(v) => onChange("pageEyebrow", v)} />
        <AreaField label="Sponsors page intro" value={asString(value.pageIntro)} onChange={(v) => onChange("pageIntro", v)} />
        <TextField label="Sponsors page empty title" value={asString(value.pageEmptyTitle)} onChange={(v) => onChange("pageEmptyTitle", v)} />
        <TextField label="Error title" value={asString(value.errorTitle)} onChange={(v) => onChange("errorTitle", v)} />
        <AreaField label="Error message" value={asString(value.errorMessage)} onChange={(v) => onChange("errorMessage", v)} />
        <TextField label="Visit partner label" value={asString(value.visitLabel)} onChange={(v) => onChange("visitLabel", v)} />
        <p className="m-0 text-sm text-[var(--keepers-muted)]">
          Partner logos and names are managed on the Sponsors page.
        </p>
      </>
    );
  }

  if (section === "join") {
    return (
      <>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Title" value={asString(value.title)} onChange={(v) => onChange("title", v)} />
        <AreaField label="Body" value={asString(value.body)} onChange={(v) => onChange("body", v)} />
        <TextField label="Open app label" value={asString(value.openApp)} onChange={(v) => onChange("openApp", v)} />
        <TextField label="App Store label" value={asString(value.appStore)} onChange={(v) => onChange("appStore", v)} />
        <TextField label="Play Store label" value={asString(value.playStore)} onChange={(v) => onChange("playStore", v)} />
        <AreaField label="Desktop body" value={asString(value.desktopBody)} onChange={(v) => onChange("desktopBody", v)} />
        <TextField label="Mobile opening message" value={asString(value.mobileOpening)} onChange={(v) => onChange("mobileOpening", v)} />
        <AreaField label="Mobile fallback message" value={asString(value.mobileFallback)} onChange={(v) => onChange("mobileFallback", v)} />
        <AreaField label="Deferred install note" value={asString(value.deferredUnavailable)} onChange={(v) => onChange("deferredUnavailable", v)} />
        <AreaField label="Auth note" value={asString(value.authNote)} onChange={(v) => onChange("authNote", v)} />
        <TextField label="Adventure ID label" value={asString(value.tripIdLabel)} onChange={(v) => onChange("tripIdLabel", v)} />
        <TextField label="Past adventure title" value={asString(value.pastTitle)} onChange={(v) => onChange("pastTitle", v)} />
        <AreaField label="Past adventure body" value={asString(value.pastBody)} onChange={(v) => onChange("pastBody", v)} />
        <TextField label="Missing adventure title" value={asString(value.missingTitle)} onChange={(v) => onChange("missingTitle", v)} />
        <AreaField label="Missing adventure body" value={asString(value.missingBody)} onChange={(v) => onChange("missingBody", v)} />
        <TextField label="Back to adventures label" value={asString(value.backToAdventures)} onChange={(v) => onChange("backToAdventures", v)} />
        <TextField label="View adventure label" value={asString(value.viewAdventure)} onChange={(v) => onChange("viewAdventure", v)} />
        <AreaField label="Play Store unpublished note" value={asString(value.playStoreNote)} onChange={(v) => onChange("playStoreNote", v)} />
      </>
    );
  }

  if (section === "legal") {
    return (
      <>
        <p className="m-0 text-sm text-[var(--keepers-muted)]">
          Privacy Policy and Terms text are edited on the Documents page. These fields control the public legal page labels.
        </p>
        <TextField label="Eyebrow" value={asString(value.eyebrow)} onChange={(v) => onChange("eyebrow", v)} />
        <TextField label="Privacy label" value={asString(value.privacyLabel)} onChange={(v) => onChange("privacyLabel", v)} />
        <TextField label="Terms label" value={asString(value.termsLabel)} onChange={(v) => onChange("termsLabel", v)} />
        <TextField label="Last updated label" value={asString(value.lastUpdatedLabel)} onChange={(v) => onChange("lastUpdatedLabel", v)} />
        <TextField label="On this page label" value={asString(value.onThisPageLabel)} onChange={(v) => onChange("onThisPageLabel", v)} />
        <TextField label="Privacy contact label" value={asString(value.privacyContactLabel)} onChange={(v) => onChange("privacyContactLabel", v)} />
        <TextField label="Terms contact label" value={asString(value.termsContactLabel)} onChange={(v) => onChange("termsContactLabel", v)} />
        <AreaField label="Unavailable message" value={asString(value.unavailableMessage)} onChange={(v) => onChange("unavailableMessage", v)} />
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
