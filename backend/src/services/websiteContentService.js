const crypto = require('crypto');
const { query } = require('../config/db');
const { env } = require('../config/env');
const { AppError } = require('../utils/AppError');
const { writeAudit } = require('./auditService');
const { hasPermission } = require('../middleware/auth');
const { presets: cachePresets } = require('./cacheInvalidationService');
const { WEBSITE_CONTENT_DEFAULTS } = require('./websiteContentDefaults');
const {
  SECTIONS,
  assertSection,
  validateSectionPayload,
} = require('./websiteContentValidation');

const SETTING_PREFIX = 'website.';
const PREVIEW_TTL_MS = 15 * 60 * 1000;

const settingKey = (section) => `${SETTING_PREFIX}${section}`;

function canManageWebsite(actor) {
  const roles = new Set(actor?.roles || []);
  if (roles.has('super_admin')) return true;
  return (
    hasPermission(actor, 'settings.manage') ||
    hasPermission(actor, 'documents.manage')
  );
}

function assertCanManage(actor) {
  if (!canManageWebsite(actor)) {
    throw new AppError(403, 'FORBIDDEN', 'Cannot manage website content');
  }
}

function previewSecret() {
  return (
    process.env.WEBSITE_PREVIEW_SECRET ||
    env.revalidateSecret ||
    process.env.REVALIDATE_SECRET ||
    ''
  ).trim();
}

function parseStored(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (typeof value === 'object') return value;
  return null;
}

function emptyRecord(section) {
  return {
    status: 'unpublished',
    draft: mergeSectionValue(section, {}),
    published: null,
    updatedAt: null,
    publishedAt: null,
    usingDefaults: true,
  };
}

function mergeSectionValue(section, value) {
  const defaults = WEBSITE_CONTENT_DEFAULTS[section] || {};
  const merged = { ...defaults, ...(value || {}) };
  if (section === 'seo') {
    merged.pages = {
      ...(defaults.pages || {}),
      ...((value && value.pages) || {}),
    };
  }
  return merged;
}

function normalizeRecord(section, stored) {
  if (!stored || typeof stored !== 'object') return emptyRecord(section);
  const status = ['draft', 'published', 'unpublished'].includes(stored.status)
    ? stored.status
    : stored.published
      ? 'published'
      : 'draft';
  return {
    status,
    draft: mergeSectionValue(section, stored.draft || stored.published || {}),
    published: stored.published ? mergeSectionValue(section, stored.published) : null,
    updatedAt: stored.updatedAt || null,
    publishedAt: stored.publishedAt || null,
    usingDefaults: false,
  };
}

async function readSetting(section) {
  const res = await query(`SELECT value, updated_at FROM app_settings WHERE key = $1 LIMIT 1`, [
    settingKey(section),
  ]);
  if (!res.rows[0]) return emptyRecord(section);
  const record = normalizeRecord(section, parseStored(res.rows[0].value));
  if (!record.updatedAt && res.rows[0].updated_at) {
    record.updatedAt = res.rows[0].updated_at;
  }
  return record;
}

async function writeSetting(section, record, actor) {
  const payload = {
    status: record.status,
    draft: record.draft,
    published: record.published,
    updatedAt: record.updatedAt,
    publishedAt: record.publishedAt,
  };
  const res = await query(
    `INSERT INTO app_settings (key, value, description, updated_by)
     VALUES ($1, $2::jsonb, $3, $4)
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
     RETURNING id`,
    [
      settingKey(section),
      JSON.stringify(payload),
      `Website CMS section: ${section}`,
      actor.id,
    ],
  );
  return res.rows[0]?.id || null;
}

async function listAdminSections(actor) {
  assertCanManage(actor);
  const items = [];
  for (const section of SECTIONS) {
    const record = await readSetting(section);
    items.push({
      section,
      status: record.status,
      usingDefaults: record.usingDefaults,
      updatedAt: record.updatedAt,
      publishedAt: record.publishedAt,
    });
  }
  return { items, defaults: WEBSITE_CONTENT_DEFAULTS };
}

async function getAdminSection(section, actor) {
  assertCanManage(actor);
  const key = assertSection(section);
  const record = await readSetting(key);
  return {
    section: key,
    ...record,
    defaults: WEBSITE_CONTENT_DEFAULTS[key],
  };
}

async function saveDraft(section, payload, actor, req) {
  assertCanManage(actor);
  const key = assertSection(section);
  const draft = validateSectionPayload(key, payload);
  const current = await readSetting(key);
  const next = {
    status: current.status === 'published' ? 'published' : 'draft',
    draft,
    published: current.published,
    updatedAt: new Date().toISOString(),
    publishedAt: current.publishedAt,
  };
  const settingId = await writeSetting(key, next, actor);
  await writeAudit({
    actorId: actor.id,
    action: 'website.draft',
    entityType: 'app_settings',
    entityId: settingId,
    metadata: { section: key },
    req,
  });
  return getAdminSection(key, actor);
}

async function publishSection(section, payload, actor, req) {
  assertCanManage(actor);
  const key = assertSection(section);
  const current = await readSetting(key);
  const source = payload && typeof payload === 'object' ? payload : current.draft;
  const published = validateSectionPayload(key, source);
  const now = new Date().toISOString();
  const next = {
    status: 'published',
    draft: published,
    published,
    updatedAt: now,
    publishedAt: now,
  };
  const settingId = await writeSetting(key, next, actor);
  await writeAudit({
    actorId: actor.id,
    action: 'website.publish',
    entityType: 'app_settings',
    entityId: settingId,
    metadata: { section: key },
    req,
  });
  cachePresets.website('website.publish');
  return getAdminSection(key, actor);
}

async function unpublishSection(section, actor, req) {
  assertCanManage(actor);
  const key = assertSection(section);
  const current = await readSetting(key);
  const next = {
    status: 'unpublished',
    draft: current.draft,
    published: current.published,
    updatedAt: new Date().toISOString(),
    publishedAt: current.publishedAt,
  };
  const settingId = await writeSetting(key, next, actor);
  await writeAudit({
    actorId: actor.id,
    action: 'website.unpublish',
    entityType: 'app_settings',
    entityId: settingId,
    metadata: { section: key },
    req,
  });
  cachePresets.website('website.unpublish');
  return getAdminSection(key, actor);
}

async function getPublishedWebsiteContent() {
  const sections = {};
  for (const section of SECTIONS) {
    const record = await readSetting(section);
    if (record.status === 'published' && record.published) {
      sections[section] = record.published;
    }
  }
  return { sections };
}

function signPreview(section, exp) {
  const secret = previewSecret();
  if (!secret) {
    throw new AppError(503, 'MISCONFIGURED', 'Preview secret is not configured');
  }
  return crypto
    .createHmac('sha256', secret)
    .update(`${section}.${exp}`)
    .digest('hex');
}

function verifyPreviewToken({ section, exp, sig }) {
  const key = assertSection(section);
  const expires = Number(exp);
  if (!Number.isFinite(expires) || expires < Date.now()) {
    throw new AppError(401, 'UNAUTHORIZED', 'Preview link expired');
  }
  const expected = signPreview(key, expires);
  const given = String(sig || '');
  const expectedBuf = Buffer.from(expected);
  const givenBuf = Buffer.from(given);
  if (
    expectedBuf.length !== givenBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, givenBuf)
  ) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid preview token');
  }
  return key;
}

async function createPreviewLink(section, actor) {
  assertCanManage(actor);
  const key = assertSection(section);
  const exp = Date.now() + PREVIEW_TTL_MS;
  const sig = signPreview(key, exp);
  const siteUrl = (
    process.env.WEBSITE_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_WEBSITE_URL ||
    (env.nodeEnv === 'production'
      ? 'https://keepers-adventure-website.vercel.app'
      : 'http://localhost:3001')
  ).replace(/\/$/, '');
  return {
    section: key,
    exp,
    sig,
    url: `${siteUrl}/preview/${key}?exp=${exp}&sig=${sig}`,
  };
}

async function getPreviewSection(section, token) {
  const key = verifyPreviewToken({
    section,
    exp: token?.exp,
    sig: token?.sig,
  });
  const record = await readSetting(key);
  return {
    section: key,
    status: record.status,
    content: record.draft || record.published || WEBSITE_CONTENT_DEFAULTS[key],
  };
}

module.exports = {
  SECTIONS,
  listAdminSections,
  getAdminSection,
  saveDraft,
  publishSection,
  unpublishSection,
  getPublishedWebsiteContent,
  createPreviewLink,
  getPreviewSection,
  canManageWebsite,
};
