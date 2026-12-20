const express = require('express');
const rateLimit = require('express-rate-limit');
const { asyncHandler } = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const publicContentService = require('../services/publicContentService');
const websiteContentService = require('../services/websiteContentService');

const router = express.Router();

/** Public marketing reads — tighter than global API limit. */
const publicReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(publicReadLimiter);

router.get(
  '/site',
  asyncHandler(async (_req, res) => {
    const data = await publicContentService.getPublicSiteSettings();
    return ok(res, data);
  }),
);

router.get(
  '/adventures',
  asyncHandler(async (req, res) => {
    const data = await publicContentService.listPublishedTrips({
      q: req.query.q || null,
      difficulty: req.query.difficulty || null,
      limit: req.query.limit,
      offset: req.query.offset,
      scope: req.query.scope || 'published',
    });
    return ok(res, data);
  }),
);

router.get(
  '/adventures/:id',
  asyncHandler(async (req, res) => {
    const data = await publicContentService.getPublishedTrip(req.params.id);
    return ok(res, data);
  }),
);

router.get(
  '/sponsors',
  asyncHandler(async (req, res) => {
    const placement = req.query.placement || null;
    const data = await publicContentService.listPublicSponsors({ placement });
    return ok(res, { items: data });
  }),
);

router.get(
  '/gallery',
  asyncHandler(async (req, res) => {
    const data = await publicContentService.listPublicGallery({
      limit: req.query.limit,
    });
    return ok(res, { items: data });
  }),
);

router.get(
  '/hero-slides',
  asyncHandler(async (_req, res) => {
    const data = await publicContentService.listPublicHeroSlides();
    return ok(res, { items: data });
  }),
);

router.get(
  '/academy',
  asyncHandler(async (_req, res) => {
    const data = await publicContentService.listPublicAcademyManuals();
    return ok(res, { items: data });
  }),
);

router.get(
  '/website',
  asyncHandler(async (_req, res) => {
    const data = await websiteContentService.getPublishedWebsiteContent();
    return ok(res, data);
  }),
);

router.get(
  '/website/preview',
  asyncHandler(async (req, res) => {
    const data = await websiteContentService.getPreviewSection(req.query.section, {
      exp: req.query.exp,
      sig: req.query.sig,
    });
    return ok(res, data);
  }),
);

router.get(
  '/documents/:slug',
  asyncHandler(async (req, res) => {
    const data = await publicContentService.getPublicDocument(req.params.slug);
    return ok(res, data);
  }),
);

module.exports = router;
