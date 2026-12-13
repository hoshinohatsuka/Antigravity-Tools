'use strict';

/**
 * @file Contained asset loader for Antigravity-Hakimi3D-Pet.
 * Reads `Hakimi.glb`, 4 audio clips & 6 prop PNGs cleanly via containment checks.
 * Zero Base64 string cache retention: supplies binary `Buffer` on demand.
 */

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { FRAME_SEQUENCE, EXTENDED_SEQUENCES, createDefaultManifest } = require('./manifest.cjs');

const DEFAULT_AUDIO_FILES = Object.freeze({
  meowSoft: 'audio/meow-soft.wav',
  meowShort: 'audio/meow-short.wav',
  meowCurious: 'audio/meow-curious.wav',
  doneYay: 'audio/done-yay.wav',
});

const DEFAULT_PROP_FILES = Object.freeze(['writing.png', 'resting.png', 'keys.png', 'lid.png', 'sleeve.png', 'hem.png']);
const DEFAULT_GLB_MODEL_FILE = 'model/Hakimi.glb';

function isInsideDir(rootDir, targetPath) {
  const rel = path.relative(rootDir, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function constrainPathToRoot(rootDir, relativePath) {
  if (typeof rootDir !== 'string' || rootDir.trim() === '') {
    return { ok: false, reason: 'invalid-root', path: null, url: null, exists: false };
  }
  if (typeof relativePath !== 'string' || relativePath.trim() === '' || relativePath.includes('\0')) {
    return { ok: false, reason: 'invalid-relative-path', path: null, url: null, exists: false };
  }
  if (
    path.isAbsolute(relativePath) ||
    /^[a-zA-Z]:/.test(relativePath) ||
    relativePath.startsWith('\\') ||
    relativePath.startsWith('/')
  ) {
    return { ok: false, reason: 'path-must-be-relative', path: null, url: null, exists: false };
  }

  const resolvedRoot = path.resolve(rootDir);
  const candidate = path.resolve(resolvedRoot, relativePath);
  if (!isInsideDir(resolvedRoot, candidate)) {
    return { ok: false, reason: 'path-escapes-root', path: null, url: null, exists: false };
  }

  let realRoot = resolvedRoot;
  try {
    if (fs.existsSync(resolvedRoot)) realRoot = fs.realpathSync(resolvedRoot);
  } catch {
    return { ok: false, reason: 'root-unreadable', path: null, url: null, exists: false };
  }

  if (fs.existsSync(candidate)) {
    try {
      const realCandidate = fs.realpathSync(candidate);
      if (!isInsideDir(realRoot, realCandidate)) {
        return { ok: false, reason: 'symlink-escapes-root', path: null, url: null, exists: false };
      }
      return { ok: true, reason: null, path: realCandidate, url: pathToFileURL(realCandidate).href, exists: true };
    } catch {
      return { ok: false, reason: 'file-unreadable', path: null, url: null, exists: false };
    }
  }
  return { ok: true, reason: 'file-missing', path: candidate, url: null, exists: false };
}

function loadArtAssets(assetsDir, manifestPathOverride = null) {
  const resolvedRoot = assetsDir
    ? path.resolve(assetsDir)
    : path.resolve(__dirname, '../assets');

  if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    return {
      enabled: true,
      mode: 'placeholder',
      rootDir: resolvedRoot,
      manifestPath: path.resolve(resolvedRoot, '../manifest.json'),
      manifest: createDefaultManifest({ assetFallbackReason: 'assets-dir-missing' }),
      audio: {},
      props: {},
      glbModel: { relativePath: DEFAULT_GLB_MODEL_FILE, path: null, url: null, exists: false },
      availableSequences: [],
      missingSequences: [...FRAME_SEQUENCE, ...EXTENDED_SEQUENCES],
      warnings: [`assets directory missing: ${resolvedRoot}`],
    };
  }

  const manifestCandidate = manifestPathOverride || path.resolve(resolvedRoot, '../manifest.json');
  let rawManifest = null;
  const warnings = [];
  if (fs.existsSync(manifestCandidate)) {
    try {
      rawManifest = JSON.parse(fs.readFileSync(manifestCandidate, 'utf8'));
    } catch (err) {
      warnings.push(`manifest parse error: ${err.message}`);
    }
  }

  const audio = {};
  const audioSpec = (rawManifest && rawManifest.audio) || DEFAULT_AUDIO_FILES;
  for (const [k, rel] of Object.entries(audioSpec)) {
    const check = constrainPathToRoot(resolvedRoot, rel);
    audio[k] = { key: k, relativePath: rel, path: check.path, url: check.url, exists: Boolean(check.exists) };
  }

  const props = {};
  for (const fname of DEFAULT_PROP_FILES) {
    const rel = `props/${fname}`;
    const check = constrainPathToRoot(resolvedRoot, rel);
    props[fname.replace('.png', '')] = { key: fname, relativePath: rel, path: check.path, url: check.url, exists: Boolean(check.exists) };
  }

  const glbRel = (rawManifest && rawManifest.glbModel) || DEFAULT_GLB_MODEL_FILE;
  const glbCheck = constrainPathToRoot(resolvedRoot, glbRel);
  const glbModel = {
    relativePath: glbRel,
    path: glbCheck.path,
    url: glbCheck.url,
    exists: Boolean(glbCheck.ok && glbCheck.exists),
    reason: glbCheck.reason || null,
  };

  return {
    enabled: true,
    mode: glbModel.exists ? 'four-state-3d' : 'placeholder',
    rootDir: resolvedRoot,
    manifestPath: manifestCandidate,
    manifest: createDefaultManifest({
      sourceMeta: { version: rawManifest?.version || 2, engine: 'four-state-3d', rootDir: resolvedRoot },
      assetFallbackReason: glbModel.exists ? null : 'glb-model-missing',
    }),
    audio,
    props,
    glbModel,
    availableSequences: glbModel.exists ? ['idle', 'think', 'type', 'lift'] : [],
    missingSequences: glbModel.exists ? [] : ['idle', 'think', 'type', 'lift'],
    warnings,
  };
}

/**
 * Read binary Hakimi.glb directly into a Buffer on demand without retaining Base64 duplicates in memory.
 */
function readGlbModelBuffer(assetBundle) {
  const modelPath = assetBundle?.glbModel?.path;
  if (!assetBundle?.glbModel?.exists || !modelPath || !fs.existsSync(modelPath)) return null;
  return fs.readFileSync(modelPath);
}

module.exports = {
  DEFAULT_AUDIO_FILES,
  DEFAULT_PROP_FILES,
  DEFAULT_GLB_MODEL_FILE,
  constrainPathToRoot,
  loadArtAssets,
  readGlbModelBuffer,
};
