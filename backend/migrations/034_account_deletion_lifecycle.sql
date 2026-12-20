-- ============================================================================
-- Keepers Adventures 4x4 — Migration 034: Account deletion lifecycle
-- Additive / repair. Safe to re-run.
-- DO NOT apply to production without explicit approval.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.account_deletion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.member_profiles(id),
  requested_by UUID,
  source TEXT NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  stage TEXT NOT NULL DEFAULT 'started',
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT account_deletion_jobs_member_unique UNIQUE (member_id)
);

CREATE INDEX IF NOT EXISTS idx_account_deletion_jobs_status
  ON public.account_deletion_jobs (status, updated_at DESC);

ALTER TABLE public.account_deletion_jobs ENABLE ROW LEVEL SECURITY;

-- Historical community / marketplace rows must survive profile retention.
-- Profiles are never hard-deleted; RESTRICT blocks accidental hard delete.
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT con.conname, rel.relname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND con.contype = 'f'
      AND rel.relname IN ('community_posts', 'community_comments', 'marketplace_listings')
      AND pg_get_constraintdef(con.oid) ILIKE '%member_profiles%'
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', rec.relname, rec.conname);
  END LOOP;
END $$;

ALTER TABLE public.community_posts
  DROP CONSTRAINT IF EXISTS community_posts_author_id_fkey;
ALTER TABLE public.community_posts
  ADD CONSTRAINT community_posts_author_id_fkey
  FOREIGN KEY (author_id) REFERENCES public.member_profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.community_comments
  DROP CONSTRAINT IF EXISTS community_comments_author_id_fkey;
ALTER TABLE public.community_comments
  ADD CONSTRAINT community_comments_author_id_fkey
  FOREIGN KEY (author_id) REFERENCES public.member_profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.marketplace_listings
  DROP CONSTRAINT IF EXISTS marketplace_listings_seller_id_fkey;
ALTER TABLE public.marketplace_listings
  ADD CONSTRAINT marketplace_listings_seller_id_fkey
  FOREIGN KEY (seller_id) REFERENCES public.member_profiles(id) ON DELETE RESTRICT;

-- Repair already-deleted profiles that still expose personal data.
UPDATE public.member_profiles
SET
  first_name = 'Deleted',
  last_name = 'Member',
  username = 'deleted_' || substr(id::text, 1, 8),
  email = 'deleted+' || id::text || '@keepers.invalid',
  phone = NULL,
  avatar_url = NULL,
  bio = NULL,
  nationality = NULL,
  gender = NULL,
  interests = '{}'::text[],
  homepage_preferences = '{}'::jsonb,
  membership_number = NULL,
  privacy_show_vehicle = FALSE,
  privacy_show_social = FALSE,
  status = 'suspended',
  updated_at = NOW()
WHERE deleted_at IS NOT NULL;

DELETE FROM public.social_links sl
USING public.member_profiles mp
WHERE sl.user_id = mp.id AND mp.deleted_at IS NOT NULL;

DELETE FROM public.emergency_contacts ec
USING public.member_profiles mp
WHERE ec.user_id = mp.id AND mp.deleted_at IS NOT NULL;

DELETE FROM public.notification_preferences np
USING public.member_profiles mp
WHERE np.user_id = mp.id AND mp.deleted_at IS NOT NULL;

DELETE FROM public.device_tokens dt
USING public.member_profiles mp
WHERE dt.user_id = mp.id AND mp.deleted_at IS NOT NULL;

DELETE FROM public.user_roles ur
USING public.member_profiles mp
WHERE ur.user_id = mp.id AND mp.deleted_at IS NOT NULL;

UPDATE public.vehicles v
SET deleted_at = COALESCE(v.deleted_at, NOW()), image_url = NULL, vin = NULL, notes = NULL
FROM public.member_profiles mp
WHERE v.user_id = mp.id AND mp.deleted_at IS NOT NULL;

DELETE FROM public.member_follows f
USING public.member_profiles mp
WHERE mp.deleted_at IS NOT NULL
  AND (f.follower_id = mp.id OR f.following_id = mp.id);

DELETE FROM public.community_bookmarks b
USING public.member_profiles mp
WHERE b.user_id = mp.id AND mp.deleted_at IS NOT NULL;

DELETE FROM public.community_reactions r
USING public.member_profiles mp
WHERE r.user_id = mp.id AND mp.deleted_at IS NOT NULL;

UPDATE public.community_posts p
SET like_count = (
  SELECT COUNT(*)::int FROM public.community_reactions r
  WHERE r.post_id = p.id AND r.reaction = 'like'
)
WHERE p.deleted_at IS NULL;

UPDATE public.marketplace_listings l
SET
  status = CASE
    WHEN l.status IN ('draft', 'pending_review', 'published', 'rejected') THEN 'archived'
    ELSE l.status
  END,
  contact_phone = NULL,
  show_contact_phone = FALSE,
  is_featured = FALSE,
  deleted_at = CASE WHEN l.status = 'draft' THEN COALESCE(l.deleted_at, NOW()) ELSE l.deleted_at END,
  updated_at = NOW()
FROM public.member_profiles mp
WHERE l.seller_id = mp.id AND mp.deleted_at IS NOT NULL;

UPDATE public.trip_registrations tr
SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW()
FROM public.member_profiles mp, public.trips t
WHERE tr.user_id = mp.id
  AND t.id = tr.trip_id
  AND mp.deleted_at IS NOT NULL
  AND tr.status IN ('registered', 'waitlist', 'pending')
  AND t.deleted_at IS NULL
  AND t.trip_date >= CURRENT_DATE
  AND t.status NOT IN ('completed', 'cancelled');

UPDATE public.conversation_participants cp
SET is_active = FALSE, left_at = COALESCE(cp.left_at, NOW())
FROM public.member_profiles mp
WHERE cp.user_id = mp.id
  AND mp.deleted_at IS NOT NULL
  AND cp.is_active = TRUE;

UPDATE public.account_deletion_requests r
SET email = 'deleted+' || r.member_id::text || '@keepers.invalid',
    updated_at = NOW()
FROM public.member_profiles mp
WHERE r.member_id = mp.id AND mp.deleted_at IS NOT NULL;

INSERT INTO public.schema_migrations (id, notes)
VALUES (
  '034_account_deletion_lifecycle',
  'Central deletion jobs, historical FK restrict, and backfill anonymization for existing deleted accounts'
)
ON CONFLICT (id) DO NOTHING;
