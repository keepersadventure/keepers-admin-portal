const { query } = require('../config/db');
const { AppError } = require('../utils/AppError');
const contentService = require('./contentService');
const {
  occupiedSeatCount,
  registrationIsOpen,
  tripStartPassed,
} = require('./tripLifecycle');

const PUBLIC_LEGAL_SLUGS = new Set(['terms', 'privacy', 'brochure', 'protocols', 'safety-briefing']);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DUBAI_TODAY_SQL = `(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::date`;

function toDateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  try {
    return String(value).slice(0, 10);
  } catch {
    return null;
  }
}

function isUuid(value) {
  return UUID_RE.test(String(value || ''));
}

function normalizeTripScope(scope) {
  const value = String(scope || 'published').trim().toLowerCase();
  if (value === 'upcoming' || value === 'past' || value === 'published') {
    return value;
  }
  return 'published';
}

function registrationAvailability(row, occupiedCount, maxParticipants) {
  if (row.status !== 'published') return 'unavailable';
  if (!registrationIsOpen(row) || tripStartPassed(row)) return 'unavailable';
  if (maxParticipants != null && occupiedCount >= maxParticipants) return 'full';
  return 'open';
}

function mapPublicTrip(row) {
  const registeredCount = Number(row.registered_count || 0);
  const pendingCount = Number(row.pending_count || 0);
  const occupiedCount = occupiedSeatCount(registeredCount, pendingCount);
  const maxParticipants =
    row.max_participants == null ? null : Number(row.max_participants);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    destination: row.destination,
    meetingPoint: row.meeting_point,
    date: toDateOnly(row.trip_date),
    time: row.trip_time,
    difficulty: row.difficulty,
    category: row.category || null,
    coverImage: row.cover_image_url || null,
    maxParticipants,
    registeredCount,
    occupiedCount,
    registrationAvailability: registrationAvailability(row, occupiedCount, maxParticipants),
    vehicleRequirements: row.vehicle_requirements || null,
    instructions: row.instructions || null,
    routeSummary: row.route_summary || null,
    locationLabel: row.location_label || row.destination || null,
    status: row.status,
  };
}

async function listPublishedTrips({
  q = null,
  difficulty = null,
  limit = 12,
  offset = 0,
  scope = 'published',
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const tripScope = normalizeTripScope(scope);
  const params = [];
  const where = [`t.deleted_at IS NULL`];

  if (tripScope === 'upcoming') {
    where.push(`t.status = 'published'`);
    where.push(
      `(t.trip_date IS NULL OR t.trip_date >= ${DUBAI_TODAY_SQL})`,
    );
  } else if (tripScope === 'past') {
    where.push(`t.status = 'completed'`);
  } else {
    where.push(`t.status = 'published'`);
  }

  if (q && String(q).trim()) {
    params.push(`%${String(q).trim().toLowerCase()}%`);
    where.push(
      `(LOWER(t.title) LIKE $${params.length} OR LOWER(COALESCE(t.destination, '')) LIKE $${params.length} OR LOWER(COALESCE(t.description, '')) LIKE $${params.length})`,
    );
  }

  if (difficulty && String(difficulty).trim()) {
    params.push(String(difficulty).trim().toLowerCase());
    where.push(`LOWER(COALESCE(t.difficulty, '')) = $${params.length}`);
  }

  params.push(safeLimit);
  const limitIdx = params.length;
  params.push(safeOffset);
  const offsetIdx = params.length;

  const res = await query(
    `SELECT t.id, t.title, t.description, t.destination, t.meeting_point,
            TO_CHAR(t.trip_date, 'YYYY-MM-DD') AS trip_date, t.trip_time, t.difficulty, t.category, t.cover_image_url,
            t.max_participants, t.vehicle_requirements, t.instructions,
            t.route_summary, t.location_label, t.status,
            (
              SELECT COUNT(*)::int FROM trip_registrations tr
              WHERE tr.trip_id = t.id AND tr.status = 'registered'
            ) AS registered_count,
            (
              SELECT COUNT(*)::int FROM trip_registrations tr
              WHERE tr.trip_id = t.id AND tr.status = 'pending'
            ) AS pending_count
     FROM trips t
     WHERE ${where.join(' AND ')}
     ORDER BY ${
       tripScope === 'past'
         ? 't.trip_date DESC NULLS LAST, t.created_at DESC'
         : 't.trip_date ASC NULLS LAST, t.created_at DESC'
     }
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params,
  );

  return {
    items: res.rows.map(mapPublicTrip),
    limit: safeLimit,
    offset: safeOffset,
  };
}

async function getPublishedTrip(id) {
  if (!isUuid(id)) {
    throw new AppError(404, 'NOT_FOUND', 'Adventure not found');
  }

  const res = await query(
    `SELECT t.id, t.title, t.description, t.destination, t.meeting_point,
            TO_CHAR(t.trip_date, 'YYYY-MM-DD') AS trip_date, t.trip_time, t.difficulty, t.category, t.cover_image_url,
            t.max_participants, t.vehicle_requirements, t.instructions,
            t.route_summary, t.location_label, t.status,
            (
              SELECT COUNT(*)::int FROM trip_registrations tr
              WHERE tr.trip_id = t.id AND tr.status = 'registered'
            ) AS registered_count,
            (
              SELECT COUNT(*)::int FROM trip_registrations tr
              WHERE tr.trip_id = t.id AND tr.status = 'pending'
            ) AS pending_count
     FROM trips t
     WHERE t.id = $1
       AND t.deleted_at IS NULL
       AND t.status IN ('published', 'completed')`,
    [id],
  );
  if (!res.rows[0]) throw new AppError(404, 'NOT_FOUND', 'Adventure not found');

  const trip = mapPublicTrip(res.rows[0]);
  const media = await query(
    `SELECT public_url, caption, display_order
     FROM trip_media
     WHERE trip_id = $1 AND deleted_at IS NULL AND media_type = 'image'
     ORDER BY display_order, created_at`,
    [id],
  );

  return {
    ...trip,
    gallery: media.rows.map((m) => ({
      url: m.public_url,
      caption: m.caption || null,
    })),
  };
}

async function listPublicSponsors({ placement = null } = {}) {
  return contentService.listSponsors({ activeOnly: true, placement });
}

async function listPublicGallery({ limit = 24 } = {}) {
  const items = await contentService.listGallery({ activeOnly: true });
  return items.slice(0, Math.min(Math.max(Number(limit) || 24, 1), 48));
}

async function listPublicHeroSlides() {
  return contentService.listHeroSlides({ activeOnly: true });
}

async function getPublicDocument(slug) {
  const normalized = String(slug || '')
    .trim()
    .toLowerCase();
  if (!PUBLIC_LEGAL_SLUGS.has(normalized)) {
    throw new AppError(404, 'NOT_FOUND', 'Document not found');
  }
  const doc = await contentService.getDocumentBySlug(normalized);
  if (!doc.is_published) {
    throw new AppError(404, 'NOT_FOUND', 'Document not found');
  }
  return {
    slug: doc.slug,
    title: doc.title,
    content: doc.content,
    documentType: doc.document_type,
    fileUrl: doc.file_url,
    version: doc.version,
    updatedAt: doc.updated_at,
  };
}

async function listPublicAcademyManuals() {
  try {
    const res = await query(
      `SELECT id, slug, title, subtitle, volume_label, tagline, lesson_count,
              display_order, published_at
       FROM academy_manuals
       WHERE is_published = TRUE
       ORDER BY display_order, title`,
    );
    return res.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      subtitle: row.subtitle,
      volumeLabel: row.volume_label,
      tagline: row.tagline,
      lessonCount: row.lesson_count,
      publishedAt: row.published_at,
    }));
  } catch {
    // Academy tables may be absent on older databases.
    return [];
  }
}

async function getPublicSiteSettings() {
  let supportEmail = 'support@keepers.ae';
  let contactEmail = 'hello@keepersadventures.ae';
  let instagramUrl = 'https://www.instagram.com/keepersadventure/';
  try {
    const res = await query(
      `SELECT value FROM app_settings WHERE key = 'support_email' LIMIT 1`,
    );
    if (res.rows[0]?.value) {
      const raw = res.rows[0].value;
      supportEmail =
        typeof raw === 'string'
          ? raw.replace(/^"|"$/g, '')
          : String(raw);
    }
  } catch {
    // keep default
  }
  try {
    const websiteContentService = require('./websiteContentService');
    const published = await websiteContentService.getPublishedWebsiteContent();
    const contact = published.sections?.contact;
    if (contact?.supportEmail) supportEmail = contact.supportEmail;
    if (contact?.helloEmail) contactEmail = contact.helloEmail;
    if (contact?.instagramUrl) instagramUrl = contact.instagramUrl;
  } catch {
    // website CMS keys are optional
  }
  return {
    supportEmail,
    contactEmail,
    instagramUrl,
  };
}

module.exports = {
  listPublishedTrips,
  getPublishedTrip,
  listPublicSponsors,
  listPublicGallery,
  listPublicHeroSlides,
  getPublicDocument,
  listPublicAcademyManuals,
  getPublicSiteSettings,
};
