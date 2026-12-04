import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import {
  ATLAS_CODED_FALLBACK_TEXTURE_URL,
  ATLAS_DETAIL_CREDIT,
  ATLAS_DETAIL_LEVELS,
  ATLAS_DETAIL_SOURCE_PAGE,
  ATLAS_FALLBACK_TEXTURE_URL,
  ATLAS_HOME_ANCHOR,
  ATLAS_LIMB_LIGHT,
  ATLAS_MIN_CHANNEL,
  ATLAS_RELIEF_TEXTURE_FALLBACK_URL,
  ATLAS_RELIEF_TEXTURE_URL,
  ATLAS_TEXTURE_CREDIT,
  ATLAS_TEXTURE_SHA1,
  ATLAS_TEXTURE_SOURCE_PAGE,
  ATLAS_TEXTURE_URL,
  atlasDetailBounds,
  atlasDetailLevel,
  atlasDetailStrength,
  quantizeAtlasDetailCenter,
} from '../src/atlas-map.js';

assert.equal(ATLAS_TEXTURE_URL, 'assets/atlas-base.svg', 'rendered base atlas must remain bundled with the app');
assert.equal(ATLAS_FALLBACK_TEXTURE_URL, 'assets/atlas-base-fallback.svg', 'the prior neutral atlas must remain available as an explicit fallback asset');
assert.equal(ATLAS_CODED_FALLBACK_TEXTURE_URL, 'assets/atlas-base-coded-fallback.svg', 'the v0.4.20 coded fictional atlas must be preserved as a separate fallback');
assert.equal(ATLAS_RELIEF_TEXTURE_URL, 'assets/atlas-relief-neutral.svg', 'rendered artwork should not be decoded and uploaded twice as a relief texture');
assert.equal(ATLAS_RELIEF_TEXTURE_FALLBACK_URL, ATLAS_RELIEF_TEXTURE_URL, 'all devices should use the same tiny neutral relief texture');
assert.equal(ATLAS_DETAIL_LEVELS.length, 0, 'modern regional WMS overlays must remain disabled');
assert.equal(atlasDetailLevel(7), null);
assert.equal(atlasDetailLevel(100), null);
assert.equal(atlasDetailStrength(7), 0);
assert.equal(atlasDetailStrength(100), 0);
assert.equal(quantizeAtlasDetailCenter(ATLAS_HOME_ANCHOR, atlasDetailLevel(7)), null);
assert.equal(atlasDetailBounds(ATLAS_HOME_ANCHOR, atlasDetailLevel(7)), null);

const localAtlas = fs.readFileSync(new URL(`../${ATLAS_TEXTURE_URL}`, import.meta.url), 'utf8');
assert.match(localAtlas, /^<svg[^>]*width="4096"[^>]*height="2048"/i, 'the atlas fits a 4K GPU without loading a redundant 8K texture');
assert.match(localAtlas, /Natural Earth 1:50m/);
assert.match(localAtlas, /id="landmasses"/);
assert.match(localAtlas, /id="lakes"/);
assert.doesNotMatch(localAtlas, /<image\b/, 'the atlas is valid vector art rather than a potentially blank image wrapper');
assert.equal(createHash('sha1').update(localAtlas).digest('hex'), ATLAS_TEXTURE_SHA1);
assert.ok(localAtlas.length < 600000, 'keep the canonical vector atlas small enough for phone loading');
assert.ok(ATLAS_MIN_CHANNEL * 0.92 >= 128, 'even a pure black 8% page vignette must not darken map pixels beyond 50% black');
assert.ok(ATLAS_LIMB_LIGHT >= 0.95, 'limb shading must remain subdued');

const neutralRelief = fs.readFileSync(new URL(`../${ATLAS_RELIEF_TEXTURE_URL}`, import.meta.url), 'utf8');
assert.match(neutralRelief, /^<svg[^>]*width="2"[^>]*height="2"/i, 'neutral relief must remain tiny instead of duplicating the 8K atlas in GPU memory');
assert.match(neutralRelief, /#808080/i, 'neutral relief should be mid-gray so it adds no artificial terrain contrast');
assert.ok(neutralRelief.length < 300, 'neutral relief should remain an intentionally trivial texture');

const codedFallback = fs.readFileSync(new URL(`../${ATLAS_CODED_FALLBACK_TEXTURE_URL}`, import.meta.url), 'utf8');
assert.match(codedFallback, /fill="url\(#land\)"/, 'coded fictional atlas must remain preserved as a fallback asset');
assert.match(codedFallback, /OCEANVS FAMILIAE/, 'coded fallback should retain its identifying cartographic label');

const fallbackAtlas = fs.readFileSync(new URL(`../${ATLAS_FALLBACK_TEXTURE_URL}`, import.meta.url), 'utf8');
assert.match(fallbackAtlas, /^<svg[^>]*width="2048"[^>]*height="1024"/i, 'neutral fallback must preserve its previous dimensions');

assert.equal(ATLAS_DETAIL_SOURCE_PAGE, '', 'bundled atlas mode must not claim a live NASA regional source');
assert.match(ATLAS_DETAIL_CREDIT, /disabled for bundled antique atlas mode/i, 'disabled modern regional detail must be documented truthfully');
assert.equal(ATLAS_TEXTURE_SOURCE_PAGE, 'https://www.naturalearthdata.com/');
assert.match(ATLAS_TEXTURE_CREDIT, /public-domain Natural Earth/);
assert.equal(ATLAS_HOME_ANCHOR.label, 'Central Upper Peninsula home orientation');
assert.ok(Number.isFinite(ATLAS_HOME_ANCHOR.latitude) && Math.abs(ATLAS_HOME_ANCHOR.latitude) <= 90);
assert.ok(Number.isFinite(ATLAS_HOME_ANCHOR.longitude) && Math.abs(ATLAS_HOME_ANCHOR.longitude) <= 180);

console.log('rendered antique atlas is bundled once, uses lightweight neutral relief, and preserves both prior fallback treatments');