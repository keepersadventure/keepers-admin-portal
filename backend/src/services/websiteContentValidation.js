const { AppError } = require('../utils/AppError');

const SECTIONS = [
  'hero',
  'philosophy',
  'community',
  'experience',
  'garage',
  'about',
  'contact',
  'navigation',
  'footer',
  'seo',
  'final',
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RELATIVE_HREF_RE = /^\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]*$/;
const HTTPS_RE = /^https:\/\/[^\s]+$/i;
const LOCAL_MEDIA_RE = /^\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]*$/;

const stripTags = (value) =>
  String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const stripTagsKeepBreaks = (value) =>
  String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\r\n/g, '\n')
    .trim();

const requireString = (value, field, { max = 500, required = true, breaks = false } = {}) => {
  const text = breaks ? stripTagsKeepBreaks(value) : stripTags(value);
  if (!text) {
    if (required) {
      throw new AppError(400, 'VALIDATION_ERROR', `${field} is required`);
    }
    return '';
  }
  if (text.length > max) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be ${max} characters or fewer`);
  }
  return text;
};

const optionalString = (value, field, opts = {}) =>
  requireString(value, field, { ...opts, required: false });

const assertHref = (value, field) => {
  const href = requireString(value, field, { max: 300 });
  if (RELATIVE_HREF_RE.test(href) || HTTPS_RE.test(href) || href.startsWith('mailto:')) {
    return href;
  }
  throw new AppError(
    400,
    'VALIDATION_ERROR',
    `${field} must be a site path, https URL, or mailto link`,
  );
};

const optionalHref = (value, field) => {
  const href = optionalString(value, field, { max: 300 });
  if (!href) return '';
  return assertHref(href, field);
};

const assertMediaUrl = (value, field, { required = false } = {}) => {
  const url = required
    ? requireString(value, field, { max: 800 })
    : optionalString(value, field, { max: 800 });
  if (!url) return '';
  if (LOCAL_MEDIA_RE.test(url) || HTTPS_RE.test(url)) return url;
  throw new AppError(
    400,
    'VALIDATION_ERROR',
    `${field} must be a local path or https URL`,
  );
};

const assertEmail = (value, field) => {
  const email = requireString(value, field, { max: 180 }).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a valid email`);
  }
  return email;
};

const assertNavItems = (items, field) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} needs at least one link`);
  }
  if (items.length > 12) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} can have at most 12 links`);
  }
  return items.map((item, index) => ({
    href: assertHref(item?.href, `${field}[${index}].href`),
    label: requireString(item?.label, `${field}[${index}].label`, { max: 40 }),
  }));
};

const assertExperienceItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Experience items are required');
  }
  if (items.length > 12) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Experience can have at most 12 items');
  }
  return items.map((item, index) => ({
    title: requireString(item?.title, `items[${index}].title`, { max: 80 }),
    text: requireString(item?.text, `items[${index}].text`, { max: 400, breaks: true }),
  }));
};

const validators = {
  hero: (payload) => ({
    eyebrow: requireString(payload.eyebrow, 'eyebrow', { max: 60 }),
    headlineLine1: requireString(payload.headlineLine1, 'headlineLine1', { max: 80 }),
    headlineLine2: requireString(payload.headlineLine2, 'headlineLine2', { max: 80 }),
    support: requireString(payload.support, 'support', { max: 500, breaks: true }),
    imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
    videoUrl: assertMediaUrl(payload.videoUrl, 'videoUrl'),
    imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
    useCarousel: payload.useCarousel !== false,
    primaryCtaLabel: requireString(payload.primaryCtaLabel, 'primaryCtaLabel', { max: 40 }),
    primaryCtaHref: assertHref(payload.primaryCtaHref, 'primaryCtaHref'),
    secondaryCtaLabel: requireString(payload.secondaryCtaLabel, 'secondaryCtaLabel', { max: 40 }),
    secondaryCtaHref: assertHref(payload.secondaryCtaHref, 'secondaryCtaHref'),
  }),
  philosophy: (payload) => ({
    headline: requireString(payload.headline, 'headline', { max: 120 }),
    body: Array.isArray(payload.body)
      ? payload.body
          .map((paragraph, index) =>
            requireString(paragraph, `body[${index}]`, { max: 800, breaks: true }),
          )
          .filter(Boolean)
      : [
          requireString(payload.body, 'body', { max: 1600, breaks: true }),
        ],
    imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
    imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
    closing: optionalString(payload.closing, 'closing', { max: 80, breaks: true }),
  }),
  community: (payload) => ({
    headline: requireString(payload.headline, 'headline', { max: 120 }),
    body: requireString(payload.body, 'body', { max: 800, breaks: true }),
    imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
    imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
    pageIntro: optionalString(payload.pageIntro, 'pageIntro', { max: 800, breaks: true }),
    privacyNote: optionalString(payload.privacyNote, 'privacyNote', { max: 400, breaks: true }),
  }),
  experience: (payload) => ({
    headline: requireString(payload.headline, 'headline', { max: 120 }),
    support: optionalString(payload.support, 'support', { max: 400, breaks: true }),
    items: assertExperienceItems(payload.items),
  }),
  garage: (payload) => ({
    headline: requireString(payload.headline, 'headline', { max: 120 }),
    body: requireString(payload.body, 'body', { max: 800, breaks: true }),
    imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
    imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
    pageBody: optionalString(payload.pageBody, 'pageBody', { max: 800, breaks: true }),
    secondaryImageUrl: assertMediaUrl(payload.secondaryImageUrl, 'secondaryImageUrl'),
  }),
  about: (payload) => ({
    title: requireString(payload.title, 'title', { max: 120, breaks: true }),
    mission: requireString(payload.mission, 'mission', { max: 800, breaks: true }),
    philosophy: requireString(payload.philosophy, 'philosophy', { max: 800, breaks: true }),
    region: requireString(payload.region, 'region', { max: 400, breaks: true }),
    closing: optionalString(payload.closing, 'closing', { max: 80 }),
    imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
    imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
  }),
  contact: (payload) => ({
    headline: requireString(payload.headline, 'headline', { max: 80 }),
    intro: requireString(payload.intro, 'intro', { max: 500, breaks: true }),
    supportEmail: assertEmail(payload.supportEmail, 'supportEmail'),
    helloEmail: assertEmail(payload.helloEmail, 'helloEmail'),
    instagramUrl: assertHref(payload.instagramUrl, 'instagramUrl'),
    instagramHandle: requireString(payload.instagramHandle, 'instagramHandle', { max: 40 }),
    membershipTitle: optionalString(payload.membershipTitle, 'membershipTitle', { max: 120 }),
    membershipBody: optionalString(payload.membershipBody, 'membershipBody', { max: 500, breaks: true }),
  }),
  navigation: (payload) => ({
    primary: assertNavItems(payload.primary, 'primary'),
    footer: assertNavItems(payload.footer, 'footer'),
    ctaLabel: requireString(payload.ctaLabel, 'ctaLabel', { max: 40 }),
    ctaHref: assertHref(payload.ctaHref, 'ctaHref'),
  }),
  footer: (payload) => ({
    tagline: requireString(payload.tagline, 'tagline', { max: 120 }),
    closing: requireString(payload.closing, 'closing', { max: 80 }),
    appNote: optionalString(payload.appNote, 'appNote', { max: 300, breaks: true }),
    copyright: requireString(payload.copyright, 'copyright', { max: 120 }),
  }),
  seo: (payload) => {
    const pages = payload.pages && typeof payload.pages === 'object' ? payload.pages : {};
    const pageKeys = [
      'home',
      'about',
      'contact',
      'adventures',
      'community',
      'academy',
      'garage',
      'sponsors',
    ];
    const nextPages = {};
    for (const key of pageKeys) {
      const page = pages[key] || {};
      nextPages[key] = {
        title: optionalString(page.title, `pages.${key}.title`, { max: 70 }),
        description: optionalString(page.description, `pages.${key}.description`, {
          max: 180,
          breaks: true,
        }),
      };
    }
    return {
      siteName: requireString(payload.siteName, 'siteName', { max: 60 }),
      defaultDescription: requireString(payload.defaultDescription, 'defaultDescription', {
        max: 180,
        breaks: true,
      }),
      ogImageUrl: assertMediaUrl(payload.ogImageUrl, 'ogImageUrl'),
      pages: nextPages,
    };
  },
  final: (payload) => ({
    headline: requireString(payload.headline, 'headline', { max: 120 }),
    body: requireString(payload.body, 'body', { max: 400, breaks: true }),
    primaryCtaLabel: requireString(payload.primaryCtaLabel, 'primaryCtaLabel', { max: 40 }),
    primaryCtaHref: assertHref(payload.primaryCtaHref, 'primaryCtaHref'),
    secondaryCtaLabel: requireString(payload.secondaryCtaLabel, 'secondaryCtaLabel', { max: 40 }),
    secondaryCtaHref: assertHref(payload.secondaryCtaHref, 'secondaryCtaHref'),
  }),
};

function assertSection(section) {
  const key = String(section || '').trim().toLowerCase();
  if (!SECTIONS.includes(key)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Unknown website section');
  }
  return key;
}

function validateSectionPayload(section, payload) {
  const key = assertSection(section);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Section payload must be an object');
  }
  const validated = validators[key](payload);
  if (key === 'philosophy' && validated.body.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Philosophy body is required');
  }
  return validated;
}

module.exports = {
  SECTIONS,
  assertSection,
  validateSectionPayload,
  stripTags,
};
