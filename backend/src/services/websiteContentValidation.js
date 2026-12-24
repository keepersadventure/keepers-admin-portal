const { AppError } = require('../utils/AppError');
const { WEBSITE_CONTENT_DEFAULTS } = require('./websiteContentDefaults');

const SECTIONS = [
  'hero',
  'philosophy',
  'adventures',
  'past',
  'community',
  'experience',
  'academy',
  'garage',
  'sponsors',
  'about',
  'contact',
  'join',
  'legal',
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

const textOr = (value, fallback, field, opts = {}) =>
  optionalString(value, field, opts) || fallback;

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

const hrefOr = (value, fallback, field) => {
  const href = optionalString(value, field, { max: 300 });
  if (!href) return fallback;
  return assertHref(href, field);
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

const mediaOr = (value, fallback, field) => assertMediaUrl(value, field) || fallback;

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

const assertTitleTextItems = (items, field, { maxItems = 12 } = {}) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} are required`);
  }
  if (items.length > maxItems) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} can have at most ${maxItems} items`);
  }
  return items.map((item, index) => ({
    title: requireString(item?.title, `${field}[${index}].title`, { max: 80 }),
    text: requireString(item?.text, `${field}[${index}].text`, { max: 400, breaks: true }),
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
  philosophy: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.philosophy;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      body: Array.isArray(payload.body)
        ? payload.body
            .map((paragraph, index) =>
              requireString(paragraph, `body[${index}]`, { max: 800, breaks: true }),
            )
            .filter(Boolean)
        : [requireString(payload.body, 'body', { max: 1600, breaks: true })],
      imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
      imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
      closing: optionalString(payload.closing, 'closing', { max: 80, breaks: true }),
    };
  },
  adventures: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.adventures;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      pageEyebrow: textOr(payload.pageEyebrow, d.pageEyebrow, 'pageEyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      support: requireString(payload.support, 'support', { max: 500, breaks: true }),
      pageNote: textOr(payload.pageNote, d.pageNote, 'pageNote', { max: 300, breaks: true }),
      emptyTitle: textOr(payload.emptyTitle, d.emptyTitle, 'emptyTitle', { max: 80 }),
      empty: requireString(payload.empty, 'empty', { max: 400, breaks: true }),
      emptyFilterTitle: textOr(payload.emptyFilterTitle, d.emptyFilterTitle, 'emptyFilterTitle', {
        max: 80,
      }),
      emptyFilterMessage: textOr(
        payload.emptyFilterMessage,
        d.emptyFilterMessage,
        'emptyFilterMessage',
        { max: 300, breaks: true },
      ),
      errorTitle: requireString(payload.errorTitle, 'errorTitle', { max: 120 }),
      errorMessage: requireString(payload.errorMessage, 'errorMessage', { max: 400, breaks: true }),
      viewAll: requireString(payload.viewAll, 'viewAll', { max: 40 }),
      viewAdventure: requireString(payload.viewAdventure, 'viewAdventure', { max: 40 }),
      joinAdventure: requireString(payload.joinAdventure, 'joinAdventure', { max: 40 }),
      searchPlaceholder: textOr(payload.searchPlaceholder, d.searchPlaceholder, 'searchPlaceholder', {
        max: 80,
      }),
      filterLabel: textOr(payload.filterLabel, d.filterLabel, 'filterLabel', { max: 40 }),
      searchingLabel: textOr(payload.searchingLabel, d.searchingLabel, 'searchingLabel', { max: 40 }),
      allDifficultiesLabel: textOr(
        payload.allDifficultiesLabel,
        d.allDifficultiesLabel,
        'allDifficultiesLabel',
        { max: 40 },
      ),
      dateTba: textOr(payload.dateTba, d.dateTba, 'dateTba', { max: 40 }),
      locationTba: textOr(payload.locationTba, d.locationTba, 'locationTba', { max: 40 }),
      registrationOpen: textOr(payload.registrationOpen, d.registrationOpen, 'registrationOpen', {
        max: 40,
      }),
      registrationFull: textOr(payload.registrationFull, d.registrationFull, 'registrationFull', {
        max: 40,
      }),
      registrationUnavailable: textOr(
        payload.registrationUnavailable,
        d.registrationUnavailable,
        'registrationUnavailable',
        { max: 40 },
      ),
      detailUnavailableTitle: textOr(
        payload.detailUnavailableTitle,
        d.detailUnavailableTitle,
        'detailUnavailableTitle',
        { max: 80 },
      ),
      detailUnavailableBody: textOr(
        payload.detailUnavailableBody,
        d.detailUnavailableBody,
        'detailUnavailableBody',
        { max: 300, breaks: true },
      ),
      backToAdventures: textOr(payload.backToAdventures, d.backToAdventures, 'backToAdventures', {
        max: 40,
      }),
      aboutHeading: textOr(payload.aboutHeading, d.aboutHeading, 'aboutHeading', { max: 60 }),
      routeHeading: textOr(payload.routeHeading, d.routeHeading, 'routeHeading', { max: 60 }),
      requirementsHeading: textOr(
        payload.requirementsHeading,
        d.requirementsHeading,
        'requirementsHeading',
        { max: 60 },
      ),
      safetyHeading: textOr(payload.safetyHeading, d.safetyHeading, 'safetyHeading', { max: 60 }),
      galleryHeading: textOr(payload.galleryHeading, d.galleryHeading, 'galleryHeading', { max: 60 }),
      registrationEyebrow: textOr(
        payload.registrationEyebrow,
        d.registrationEyebrow,
        'registrationEyebrow',
        { max: 40 },
      ),
      archiveEyebrow: textOr(payload.archiveEyebrow, d.archiveEyebrow, 'archiveEyebrow', { max: 40 }),
      spacesAvailable: textOr(payload.spacesAvailable, d.spacesAvailable, 'spacesAvailable', {
        max: 60,
      }),
      currentlyFull: textOr(payload.currentlyFull, d.currentlyFull, 'currentlyFull', { max: 60 }),
      notOpen: textOr(payload.notOpen, d.notOpen, 'notOpen', { max: 60 }),
      alreadyTakenPlace: textOr(
        payload.alreadyTakenPlace,
        d.alreadyTakenPlace,
        'alreadyTakenPlace',
        { max: 80 },
      ),
      registrationNote: textOr(payload.registrationNote, d.registrationNote, 'registrationNote', {
        max: 400,
        breaks: true,
      }),
      archiveNote: textOr(payload.archiveNote, d.archiveNote, 'archiveNote', {
        max: 400,
        breaks: true,
      }),
      becomeKeeperLabel: textOr(payload.becomeKeeperLabel, d.becomeKeeperLabel, 'becomeKeeperLabel', {
        max: 40,
      }),
      allAdventuresLabel: textOr(
        payload.allAdventuresLabel,
        d.allAdventuresLabel,
        'allAdventuresLabel',
        { max: 40 },
      ),
      contactSupportLabel: textOr(
        payload.contactSupportLabel,
        d.contactSupportLabel,
        'contactSupportLabel',
        { max: 40 },
      ),
      contactSupportNote: textOr(
        payload.contactSupportNote,
        d.contactSupportNote,
        'contactSupportNote',
        { max: 160, breaks: true },
      ),
      fallbackCoverUrl: mediaOr(payload.fallbackCoverUrl, d.fallbackCoverUrl, 'fallbackCoverUrl'),
    };
  },
  past: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.past;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      support: requireString(payload.support, 'support', { max: 500, breaks: true }),
      empty: requireString(payload.empty, 'empty', { max: 400, breaks: true }),
      errorTitle: requireString(payload.errorTitle, 'errorTitle', { max: 120 }),
      errorMessage: requireString(payload.errorMessage, 'errorMessage', { max: 400, breaks: true }),
      viewAdventure: requireString(payload.viewAdventure, 'viewAdventure', { max: 40 }),
      fallbackDescription: textOr(
        payload.fallbackDescription,
        d.fallbackDescription,
        'fallbackDescription',
        { max: 240, breaks: true },
      ),
    };
  },
  community: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.community;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      body: requireString(payload.body, 'body', { max: 800, breaks: true }),
      imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
      imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
      ctaLabel: textOr(payload.ctaLabel, d.ctaLabel, 'ctaLabel', { max: 40 }),
      ctaHref: hrefOr(payload.ctaHref, d.ctaHref, 'ctaHref'),
      collageImage1Url: mediaOr(payload.collageImage1Url, d.collageImage1Url, 'collageImage1Url'),
      collageImage1Alt: textOr(payload.collageImage1Alt, d.collageImage1Alt, 'collageImage1Alt', {
        max: 160,
      }),
      collageImage2Url: mediaOr(payload.collageImage2Url, d.collageImage2Url, 'collageImage2Url'),
      collageImage2Alt: textOr(payload.collageImage2Alt, d.collageImage2Alt, 'collageImage2Alt', {
        max: 160,
      }),
      collageEyebrow: textOr(payload.collageEyebrow, d.collageEyebrow, 'collageEyebrow', { max: 80 }),
      collageHeadline: textOr(payload.collageHeadline, d.collageHeadline, 'collageHeadline', {
        max: 120,
        breaks: true,
      }),
      pageEyebrow: textOr(payload.pageEyebrow, d.pageEyebrow, 'pageEyebrow', { max: 60 }),
      pageIntro: optionalString(payload.pageIntro, 'pageIntro', { max: 800, breaks: true }),
      privacyNote: optionalString(payload.privacyNote, 'privacyNote', { max: 400, breaks: true }),
      roles: assertTitleTextItems(
        Array.isArray(payload.roles) && payload.roles.length ? payload.roles : d.roles,
        'roles',
        { maxItems: 8 },
      ),
      galleryHeadline: textOr(payload.galleryHeadline, d.galleryHeadline, 'galleryHeadline', {
        max: 60,
      }),
      galleryUnavailable: textOr(
        payload.galleryUnavailable,
        d.galleryUnavailable,
        'galleryUnavailable',
        { max: 160, breaks: true },
      ),
      galleryEmpty: textOr(payload.galleryEmpty, d.galleryEmpty, 'galleryEmpty', {
        max: 160,
        breaks: true,
      }),
      appImageUrl: mediaOr(payload.appImageUrl, d.appImageUrl, 'appImageUrl'),
      appImageAlt: textOr(payload.appImageAlt, d.appImageAlt, 'appImageAlt', { max: 160 }),
      appHeadline: textOr(payload.appHeadline, d.appHeadline, 'appHeadline', {
        max: 120,
        breaks: true,
      }),
      appBody: textOr(payload.appBody, d.appBody, 'appBody', { max: 500, breaks: true }),
    };
  },
  experience: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.experience;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      support: optionalString(payload.support, 'support', { max: 400, breaks: true }),
      items: assertTitleTextItems(payload.items, 'Experience items'),
    };
  },
  academy: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.academy;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      body: requireString(payload.body, 'body', { max: 800, breaks: true }),
      emptyTitle: textOr(payload.emptyTitle, d.emptyTitle, 'emptyTitle', { max: 80 }),
      empty: requireString(payload.empty, 'empty', { max: 400, breaks: true }),
      imageUrl: mediaOr(payload.imageUrl, d.imageUrl, 'imageUrl'),
      imageAlt: textOr(payload.imageAlt, d.imageAlt, 'imageAlt', { max: 160 }),
      pageImageUrl: mediaOr(payload.pageImageUrl, d.pageImageUrl, 'pageImageUrl'),
      pageImageAlt: textOr(payload.pageImageAlt, d.pageImageAlt, 'pageImageAlt', { max: 160 }),
      badgeEyebrow: textOr(payload.badgeEyebrow, d.badgeEyebrow, 'badgeEyebrow', { max: 40 }),
      badgeBody: textOr(payload.badgeBody, d.badgeBody, 'badgeBody', { max: 200, breaks: true }),
      exploreLabel: textOr(payload.exploreLabel, d.exploreLabel, 'exploreLabel', { max: 40 }),
      pageEmptyTitle: textOr(payload.pageEmptyTitle, d.pageEmptyTitle, 'pageEmptyTitle', { max: 80 }),
      errorTitle: textOr(payload.errorTitle, d.errorTitle, 'errorTitle', { max: 80 }),
      errorMessage: textOr(payload.errorMessage, d.errorMessage, 'errorMessage', {
        max: 300,
        breaks: true,
      }),
      lessonsNote: textOr(payload.lessonsNote, d.lessonsNote, 'lessonsNote', { max: 80 }),
      manualFallbackLabel: textOr(
        payload.manualFallbackLabel,
        d.manualFallbackLabel,
        'manualFallbackLabel',
        { max: 40 },
      ),
    };
  },
  garage: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.garage;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      body: requireString(payload.body, 'body', { max: 800, breaks: true }),
      imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
      imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
      ctaLabel: textOr(payload.ctaLabel, d.ctaLabel, 'ctaLabel', { max: 40 }),
      ctaHref: hrefOr(payload.ctaHref, d.ctaHref, 'ctaHref'),
      overlayEyebrow: textOr(payload.overlayEyebrow, d.overlayEyebrow, 'overlayEyebrow', { max: 60 }),
      overlayHeadline: textOr(payload.overlayHeadline, d.overlayHeadline, 'overlayHeadline', {
        max: 160,
        breaks: true,
      }),
      pageEyebrow: textOr(payload.pageEyebrow, d.pageEyebrow, 'pageEyebrow', { max: 60 }),
      pageHeading: textOr(payload.pageHeading, d.pageHeading, 'pageHeading', { max: 80 }),
      pageBody: optionalString(payload.pageBody, 'pageBody', { max: 800, breaks: true }),
      secondaryImageUrl: assertMediaUrl(payload.secondaryImageUrl, 'secondaryImageUrl'),
      secondaryImageAlt: textOr(payload.secondaryImageAlt, d.secondaryImageAlt, 'secondaryImageAlt', {
        max: 160,
      }),
    };
  },
  sponsors: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.sponsors;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      viewAllLabel: textOr(payload.viewAllLabel, d.viewAllLabel, 'viewAllLabel', { max: 40 }),
      emptyTitle: textOr(payload.emptyTitle, d.emptyTitle, 'emptyTitle', { max: 80 }),
      empty: requireString(payload.empty, 'empty', { max: 400, breaks: true }),
      pageEyebrow: textOr(payload.pageEyebrow, d.pageEyebrow, 'pageEyebrow', { max: 60 }),
      pageIntro: textOr(payload.pageIntro, d.pageIntro, 'pageIntro', { max: 400, breaks: true }),
      pageEmptyTitle: textOr(payload.pageEmptyTitle, d.pageEmptyTitle, 'pageEmptyTitle', { max: 80 }),
      errorTitle: textOr(payload.errorTitle, d.errorTitle, 'errorTitle', { max: 80 }),
      errorMessage: textOr(payload.errorMessage, d.errorMessage, 'errorMessage', {
        max: 300,
        breaks: true,
      }),
      visitLabel: textOr(payload.visitLabel, d.visitLabel, 'visitLabel', { max: 40 }),
    };
  },
  about: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.about;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      title: requireString(payload.title, 'title', { max: 120, breaks: true }),
      mission: requireString(payload.mission, 'mission', { max: 800, breaks: true }),
      philosophyLabel: textOr(payload.philosophyLabel, d.philosophyLabel, 'philosophyLabel', {
        max: 40,
      }),
      philosophy: requireString(payload.philosophy, 'philosophy', { max: 800, breaks: true }),
      regionLabel: textOr(payload.regionLabel, d.regionLabel, 'regionLabel', { max: 40 }),
      region: requireString(payload.region, 'region', { max: 400, breaks: true }),
      closing: optionalString(payload.closing, 'closing', { max: 80 }),
      imageUrl: assertMediaUrl(payload.imageUrl, 'imageUrl'),
      imageAlt: optionalString(payload.imageAlt, 'imageAlt', { max: 160 }),
    };
  },
  contact: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.contact;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 80 }),
      intro: requireString(payload.intro, 'intro', { max: 500, breaks: true }),
      formHeading: textOr(payload.formHeading, d.formHeading, 'formHeading', { max: 80 }),
      nameLabel: textOr(payload.nameLabel, d.nameLabel, 'nameLabel', { max: 40 }),
      emailLabel: textOr(payload.emailLabel, d.emailLabel, 'emailLabel', { max: 40 }),
      topicLabel: textOr(payload.topicLabel, d.topicLabel, 'topicLabel', { max: 40 }),
      messageLabel: textOr(payload.messageLabel, d.messageLabel, 'messageLabel', { max: 40 }),
      submitLabel: textOr(payload.submitLabel, d.submitLabel, 'submitLabel', { max: 40 }),
      successNote: textOr(payload.successNote, d.successNote, 'successNote', {
        max: 300,
        breaks: true,
      }),
      supportEmail: assertEmail(payload.supportEmail, 'supportEmail'),
      helloEmail: assertEmail(payload.helloEmail, 'helloEmail'),
      instagramUrl: assertHref(payload.instagramUrl, 'instagramUrl'),
      instagramHandle: requireString(payload.instagramHandle, 'instagramHandle', { max: 40 }),
      membershipEyebrow: textOr(payload.membershipEyebrow, d.membershipEyebrow, 'membershipEyebrow', {
        max: 60,
      }),
      membershipTitle: optionalString(payload.membershipTitle, 'membershipTitle', { max: 120 }),
      membershipBody: optionalString(payload.membershipBody, 'membershipBody', {
        max: 500,
        breaks: true,
      }),
      supportLabel: textOr(payload.supportLabel, d.supportLabel, 'supportLabel', { max: 40 }),
      generalLabel: textOr(payload.generalLabel, d.generalLabel, 'generalLabel', { max: 40 }),
      instagramLabel: textOr(payload.instagramLabel, d.instagramLabel, 'instagramLabel', { max: 40 }),
    };
  },
  join: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.join;
    return {
      eyebrow: requireString(payload.eyebrow, 'eyebrow', { max: 60 }),
      title: requireString(payload.title, 'title', { max: 120 }),
      body: requireString(payload.body, 'body', { max: 500, breaks: true }),
      openApp: requireString(payload.openApp, 'openApp', { max: 40 }),
      appStore: requireString(payload.appStore, 'appStore', { max: 40 }),
      playStore: requireString(payload.playStore, 'playStore', { max: 40 }),
      desktopBody: requireString(payload.desktopBody, 'desktopBody', { max: 500, breaks: true }),
      mobileOpening: requireString(payload.mobileOpening, 'mobileOpening', { max: 80 }),
      mobileFallback: requireString(payload.mobileFallback, 'mobileFallback', {
        max: 400,
        breaks: true,
      }),
      deferredUnavailable: requireString(payload.deferredUnavailable, 'deferredUnavailable', {
        max: 400,
        breaks: true,
      }),
      authNote: requireString(payload.authNote, 'authNote', { max: 400, breaks: true }),
      tripIdLabel: requireString(payload.tripIdLabel, 'tripIdLabel', { max: 40 }),
      pastTitle: requireString(payload.pastTitle, 'pastTitle', { max: 120 }),
      pastBody: requireString(payload.pastBody, 'pastBody', { max: 300, breaks: true }),
      missingTitle: requireString(payload.missingTitle, 'missingTitle', { max: 80 }),
      missingBody: requireString(payload.missingBody, 'missingBody', { max: 300, breaks: true }),
      backToAdventures: requireString(payload.backToAdventures, 'backToAdventures', { max: 40 }),
      viewAdventure: requireString(payload.viewAdventure, 'viewAdventure', { max: 40 }),
      playStoreNote: textOr(payload.playStoreNote, d.playStoreNote, 'playStoreNote', {
        max: 400,
        breaks: true,
      }),
    };
  },
  legal: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.legal;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 40 }),
      privacyLabel: textOr(payload.privacyLabel, d.privacyLabel, 'privacyLabel', { max: 40 }),
      termsLabel: textOr(payload.termsLabel, d.termsLabel, 'termsLabel', { max: 40 }),
      lastUpdatedLabel: textOr(payload.lastUpdatedLabel, d.lastUpdatedLabel, 'lastUpdatedLabel', {
        max: 40,
      }),
      onThisPageLabel: textOr(payload.onThisPageLabel, d.onThisPageLabel, 'onThisPageLabel', {
        max: 40,
      }),
      privacyContactLabel: textOr(
        payload.privacyContactLabel,
        d.privacyContactLabel,
        'privacyContactLabel',
        { max: 40 },
      ),
      termsContactLabel: textOr(payload.termsContactLabel, d.termsContactLabel, 'termsContactLabel', {
        max: 40,
      }),
      unavailableMessage: textOr(
        payload.unavailableMessage,
        d.unavailableMessage,
        'unavailableMessage',
        { max: 200, breaks: true },
      ),
    };
  },
  navigation: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.navigation;
    return {
      primary: assertNavItems(payload.primary, 'primary'),
      footer: assertNavItems(payload.footer, 'footer'),
      ctaLabel: requireString(payload.ctaLabel, 'ctaLabel', { max: 40 }),
      ctaHref: assertHref(payload.ctaHref, 'ctaHref'),
      menuLabel: textOr(payload.menuLabel, d.menuLabel, 'menuLabel', { max: 40 }),
      skipLabel: textOr(payload.skipLabel, d.skipLabel, 'skipLabel', { max: 40 }),
    };
  },
  footer: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.footer;
    return {
      tagline: requireString(payload.tagline, 'tagline', { max: 120 }),
      closing: requireString(payload.closing, 'closing', { max: 80 }),
      exploreLabel: textOr(payload.exploreLabel, d.exploreLabel, 'exploreLabel', { max: 40 }),
      connectLabel: textOr(payload.connectLabel, d.connectLabel, 'connectLabel', { max: 40 }),
      appNote: optionalString(payload.appNote, 'appNote', { max: 300, breaks: true }),
      copyright: requireString(payload.copyright, 'copyright', { max: 120 }),
    };
  },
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
      'privacy',
      'terms',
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
        max: 220,
        breaks: true,
      }),
      ogImageUrl: assertMediaUrl(payload.ogImageUrl, 'ogImageUrl'),
      pages: nextPages,
    };
  },
  final: (payload) => {
    const d = WEBSITE_CONTENT_DEFAULTS.final;
    return {
      eyebrow: textOr(payload.eyebrow, d.eyebrow, 'eyebrow', { max: 60 }),
      headline: requireString(payload.headline, 'headline', { max: 120 }),
      body: requireString(payload.body, 'body', { max: 400, breaks: true }),
      primaryCtaLabel: requireString(payload.primaryCtaLabel, 'primaryCtaLabel', { max: 40 }),
      primaryCtaHref: assertHref(payload.primaryCtaHref, 'primaryCtaHref'),
      secondaryCtaLabel: requireString(payload.secondaryCtaLabel, 'secondaryCtaLabel', { max: 40 }),
      secondaryCtaHref: assertHref(payload.secondaryCtaHref, 'secondaryCtaHref'),
      appNote: textOr(payload.appNote, d.appNote, 'appNote', { max: 160, breaks: true }),
    };
  },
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
