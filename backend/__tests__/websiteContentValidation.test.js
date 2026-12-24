const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { AppError } = require('../src/utils/AppError');
const {
  validateSectionPayload,
  assertSection,
} = require('../src/services/websiteContentValidation');
const { WEBSITE_CONTENT_DEFAULTS } = require('../src/services/websiteContentDefaults');

describe('websiteContentValidation', () => {
  it('accepts default hero payload', () => {
    const result = validateSectionPayload('hero', WEBSITE_CONTENT_DEFAULTS.hero);
    assert.equal(result.headlineLine1, 'NOT JUST OFF-ROAD.');
    assert.equal(result.primaryCtaHref, '/adventures');
  });

  it('rejects unknown sections', () => {
    assert.throws(() => assertSection('passwords'), (err) => {
      assert.equal(err instanceof AppError, true);
      assert.equal(err.status, 400);
      return true;
    });
  });

  it('strips HTML from headings', () => {
    const result = validateSectionPayload('hero', {
      ...WEBSITE_CONTENT_DEFAULTS.hero,
      headlineLine1: '<script>alert(1)</script>KEEP MOVING',
    });
    assert.equal(result.headlineLine1.includes('<'), false);
    assert.equal(result.headlineLine1.includes('KEEP MOVING'), true);
  });

  it('rejects javascript hrefs', () => {
    assert.throws(
      () =>
        validateSectionPayload('hero', {
          ...WEBSITE_CONTENT_DEFAULTS.hero,
          primaryCtaHref: 'javascript:alert(1)',
        }),
      (err) => err instanceof AppError && err.status === 400,
    );
  });

  it('rejects invalid contact emails', () => {
    assert.throws(
      () =>
        validateSectionPayload('contact', {
          ...WEBSITE_CONTENT_DEFAULTS.contact,
          supportEmail: 'not-an-email',
        }),
      (err) => err instanceof AppError && err.status === 400,
    );
  });

  it('rejects http media URLs', () => {
    assert.throws(
      () =>
        validateSectionPayload('hero', {
          ...WEBSITE_CONTENT_DEFAULTS.hero,
          imageUrl: 'http://example.com/hero.jpg',
        }),
      (err) => err instanceof AppError && err.status === 400,
    );
  });

  it('accepts default academy payload including homepage image', () => {
    const result = validateSectionPayload('academy', WEBSITE_CONTENT_DEFAULTS.academy);
    assert.equal(result.imageUrl, '/media/events/workshop.jpg');
    assert.equal(result.headline, 'LEARN THE TERRAIN. MASTER THE ADVENTURE.');
  });

  it('accepts every default section payload', () => {
    const { SECTIONS } = require('../src/services/websiteContentValidation');
    for (const section of SECTIONS) {
      const result = validateSectionPayload(section, WEBSITE_CONTENT_DEFAULTS[section]);
      assert.equal(typeof result, 'object');
    }
  });

  it('fills missing community collage fields from defaults', () => {
    const result = validateSectionPayload('community', {
      headline: WEBSITE_CONTENT_DEFAULTS.community.headline,
      body: WEBSITE_CONTENT_DEFAULTS.community.body,
      imageUrl: WEBSITE_CONTENT_DEFAULTS.community.imageUrl,
    });
    assert.equal(result.appImageUrl, '/media/gallery/07-fossil.jpg');
    assert.equal(result.roles.length, 3);
  });
});
