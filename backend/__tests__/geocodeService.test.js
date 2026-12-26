const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeQuery,
  pickResult,
  matchLandmark,
  expandPlaceQueries,
} = require('../src/services/geocodeService');

describe('geocodeService', () => {
  it('normalizes place queries', () => {
    assert.equal(normalizeQuery('  Al   qudra  '), 'Al qudra');
    assert.equal(normalizeQuery(null), '');
    assert.equal(normalizeQuery('x'), 'x');
  });

  it('matches curated UAE landmarks like Al Qudra', () => {
    const hit = matchLandmark('Al qudra');
    assert.ok(hit);
    assert.equal(hit.source, 'landmark');
    assert.ok(Math.abs(hit.latitude - 24.84982) < 0.01);
    assert.ok(Math.abs(hit.longitude - 55.34503) < 0.01);
  });

  it('matches Jebel Yanas even when the trip uses the Jebel spelling', () => {
    const hit = matchLandmark('Jebel Yanas, Ras Al Khaimah');
    assert.ok(hit);
    assert.equal(hit.source, 'landmark');
    assert.ok(Math.abs(hit.latitude - 25.7373981) < 0.01);
    assert.ok(Math.abs(hit.longitude - 56.1068814) < 0.01);
  });

  it('tries Jabal spelling when the trip stored Jebel', () => {
    const queries = expandPlaceQueries('Jebel Yanas, Ras Al Khaimah');
    assert.ok(queries.includes('Jebel Yanas, Ras Al Khaimah'));
    assert.ok(queries.includes('Jabal Yanas, Ras Al Khaimah'));
    assert.ok(queries.includes('Jabal Yanas'));
  });

  it('falls back to the city or emirate when the trail name is unknown', () => {
    const queries = expandPlaceQueries('Pink Rock, Sharjah');
    assert.ok(queries.includes('Pink Rock, Sharjah'));
    assert.ok(queries.includes('Pink Rock'));
    assert.ok(queries.includes('Sharjah'));
  });

  it('prefers UAE results when available', () => {
    const hit = pickResult(
      [
        {
          name: 'Somewhere Else',
          latitude: 1,
          longitude: 2,
          country_code: 'US',
        },
        {
          name: 'Al Qudra',
          latitude: 24.8,
          longitude: 55.3,
          country_code: 'AE',
          admin1: 'Dubai',
        },
      ],
      'AE',
    );
    assert.equal(hit.latitude, 24.8);
    assert.equal(hit.longitude, 55.3);
    assert.equal(hit.countryCode, 'AE');
    assert.equal(hit.label, 'Al Qudra');
  });

  it('falls back to first valid result', () => {
    const hit = pickResult(
      [{ name: 'Paris', latitude: 48.8, longitude: 2.3, country_code: 'FR' }],
      'AE',
    );
    assert.equal(hit.latitude, 48.8);
    assert.equal(hit.label, 'Paris');
  });

  it('rejects empty or zero coords', () => {
    assert.equal(pickResult([], 'AE'), null);
    assert.equal(
      pickResult([{ name: 'Null Island', latitude: 0, longitude: 0 }], 'AE'),
      null,
    );
  });
});
