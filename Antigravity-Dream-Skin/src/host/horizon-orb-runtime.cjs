/**
 * @file Experimental Horizon Orb & Procedural Web Audio Synthesizer (Offline-First CommonJS).
 * Reproduces BetterGravity/Willow Code's WebGL2 fractal watercolor orb with up to 16x DPR
 * supersampling, procedural offline multi-octave FBM texture generation (zero base64 blobs),
 * rising/falling fifth-chord Web Audio synthesis (zero API keys required), optional local BYOK
 * live indicator, Performance Guard + hidden-tab throttling, and clean teardown.
 */

const HORIZON_ORB_PALETTES = Object.freeze([
  { id: "default", index: 0, label: "Horizon Blue", swatch: "#6384ff" },
  { id: "blue", index: 1, label: "Sapphire", swatch: "#3b82f6" },
  { id: "green", index: 2, label: "Emerald", swatch: "#22c55e" },
  { id: "yellow", index: 3, label: "Amber Gold", swatch: "#eab308" },
  { id: "pink", index: 4, label: "Sakura Rose", swatch: "#ec4899" },
  { id: "orange", index: 5, label: "Solar Flame", swatch: "#f97316" },
  { id: "purple", index: 6, label: "Starlight Purple", swatch: "#8b5cf6" },
  { id: "workspace-green", index: 7, label: "Willow Green", swatch: "#4b8b77" },
  { id: "workspace-pink", index: 8, label: "Willow Pink", swatch: "#fc5777" },
  { id: "workspace-yellow", index: 9, label: "Willow Yellow", swatch: "#d3c736" },
  { id: "workspace-orange", index: 10, label: "Willow Orange", swatch: "#ec9100" },
  { id: "workspace-purple", index: 11, label: "Willow Purple", swatch: "#b75de9" },
  { id: "workspace-lilac", index: 12, label: "Willow Lilac", swatch: "#e284ea" },
  { id: "workspace-coral", index: 13, label: "Willow Coral", swatch: "#fe592c" },
  { id: "workspace-teal", index: 14, label: "Willow Teal", swatch: "#21bfc8" },
]);

const HORIZON_INTERIOR_VERTEX_SRC =
  "#version 300 es\nin vec2 aPosition;\nin vec3 aGenerated;\nout vec3 vGenerated;\n\nvoid main() {\n  vGenerated = aGenerated;\n  gl_Position = vec4(aPosition, 0.0, 1.0);\n}";

const HORIZON_INTERIOR_FRAGMENT_SRC = `#version 300 es

precision highp float;
precision highp int;
precision highp sampler2D;

in vec3 vGenerated;

uniform sampler2D uImage_0;

struct HorizonPalette {
  vec4 shadowColor;
  vec4 midLowColor;
  vec4 midHighColor;
  vec4 highlightColor;
};

const HorizonPalette materialDefaultPalette = HorizonPalette(
  vec4(0.48958295583724976, 0.5062166452407837, 1.0, 1.0),
  vec4(0.5075743198394775, 0.6806396245956421, 1.0, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.8022463321685791, 0.8336243629455566, 1.0, 1.0)
);
const HorizonPalette materialBluePalette = HorizonPalette(
  vec4(0.0, 0.182326898, 0.776186228, 1.0),
  vec4(0.401119828, 0.753617108, 1.0, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.643137276, 0.80392158, 0.984313786, 1.0)
);
const HorizonPalette materialGreenPalette = HorizonPalette(
  vec4(0.0, 0.627581179, 0.131065607, 1.0),
  vec4(0.482586682, 0.819607854, 0.646261632, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.760784388, 0.917647064, 0.807843208, 1.0)
);
const HorizonPalette materialYellowPalette = HorizonPalette(
  vec4(1.0, 0.615798414, 0.0, 1.0),
  vec4(1.0, 0.896790802, 0.285905391, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.992156863, 0.894745171, 0.617015302, 1.0)
);
const HorizonPalette materialPinkPalette = HorizonPalette(
  vec4(0.941176474, 0.466666669, 0.686274529, 1.0),
  vec4(0.984313726, 0.749019623, 0.843137264, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.988235295, 0.896634519, 0.934801519, 1.0)
);
const HorizonPalette materialOrangePalette = HorizonPalette(
  vec4(0.933333337, 0.42786175, 0.12191844, 1.0),
  vec4(1.0, 0.727038801, 0.307055056, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(1.0, 0.913937926, 0.745554626, 1.0)
);
const HorizonPalette materialPurplePalette = HorizonPalette(
  vec4(0.53725493, 0.321568638, 0.933333337, 1.0),
  vec4(0.663499951, 0.613026738, 1.0, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.920169115, 0.883867264, 0.988235295, 1.0)
);
const HorizonPalette workspaceGreenPalette = HorizonPalette(
  vec4(0.28638262624566163, 0.5452024905933573, 0.46599409914208917, 1.0),
  vec4(0.5180876142161649, 0.6568346316256439, 0.5618436134281265, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.753035277458444, 0.8320069719704309, 0.800192378940683, 1.0)
);
const HorizonPalette workspacePinkPalette = HorizonPalette(
  vec4(1.0, 0.34118997869513573, 0.46490911260985607, 1.0),
  vec4(0.9894626511975045, 0.5484021369271269, 0.7181493103651085, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(1.0, 0.7976432194972878, 0.8190122496394945, 1.0)
);
const HorizonPalette workspaceYellowPalette = HorizonPalette(
  vec4(0.8257334152406405, 0.7824177324060113, 0.2107328467274618, 1.0),
  vec4(0.9423333685781136, 0.811038081720388, 0.4831518462450169, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.9375869169168376, 0.9234424515355211, 0.7710733152303008, 1.0)
);
const HorizonPalette workspaceOrangePalette = HorizonPalette(
  vec4(0.9262761638777691, 0.5681750450947537, 0.0, 1.0),
  vec4(1.0, 0.6552118258681787, 0.46018287887375603, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.9889729582824206, 0.8489665066945756, 0.7205450785523978, 1.0)
);
const HorizonPalette workspacePurplePalette = HorizonPalette(
  vec4(0.7196054069325533, 0.3632455040647451, 0.9163991507508644, 1.0),
  vec4(0.6977767641009187, 0.5878281681832342, 0.9952978845592088, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.8909079836643332, 0.7904725582124975, 0.973713010803969, 1.0)
);
const HorizonPalette workspaceLilacPalette = HorizonPalette(
  vec4(0.8876727230372945, 0.5182491301218135, 0.9174574986141382, 1.0),
  vec4(0.8472612203644406, 0.6816029206763131, 1.0, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.9567864473242079, 0.838921333467344, 0.9719168371471404, 1.0)
);
const HorizonPalette workspaceCoralPalette = HorizonPalette(
  vec4(0.9984320835473576, 0.34693146079469045, 0.17437480233212393, 1.0),
  vec4(1.0, 0.5483523673638507, 0.5642604959007717, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(1.0, 0.7995084655182267, 0.7528405704071731, 1.0)
);
const HorizonPalette workspaceTealPalette = HorizonPalette(
  vec4(0.12881005098425105, 0.7479501148400178, 0.7846491470211528, 1.0),
  vec4(0.4923119973758692, 0.8197610584583386, 0.7754935604080178, 1.0),
  vec4(1.0, 1.0, 1.0, 1.0),
  vec4(0.7643785956140282, 0.9101353145419375, 0.9158445091913796, 1.0)
);

HorizonPalette materialPaletteForIndex(uint paletteIndex) {
  switch (paletteIndex) {
    case 7u: return workspaceGreenPalette;
    case 8u: return workspacePinkPalette;
    case 9u: return workspaceYellowPalette;
    case 10u: return workspaceOrangePalette;
    case 11u: return workspacePurplePalette;
    case 12u: return workspaceLilacPalette;
    case 13u: return workspaceCoralPalette;
    case 14u: return workspaceTealPalette;
    case 1u: return materialBluePalette;
    case 2u: return materialGreenPalette;
    case 3u: return materialYellowPalette;
    case 4u: return materialPinkPalette;
    case 5u: return materialOrangePalette;
    case 6u: return materialPurplePalette;
    default: return materialDefaultPalette;
  }
}

const float materialMidLowRampStart = 0.3363637626171112;
const float materialMidLowRampEnd = 0.6286364793777466;
const float materialMidHighRampStart = 0.37727272510528564;
const float materialMidHighRampEnd = 0.5586364269256592;
const float materialHighlightRampStart = 0.1272730678319931;
const float materialHighlightRampEnd = 0.6200000047683716;

layout(std140) uniform HorizonUniformsObject {
  float waveFrame;
  float baseShaderFrame;
  float waveAmplitude;
  float textureFlowFrame;
  float textureEdgeWarp;
  float listeningTextureNoiseScale;
  vec2 speakingWatercolorOffset0;
  vec2 speakingWatercolorOffset1;
  vec2 speakingWatercolorOffset2;
  uint paletteIndex;
} ubo;

out vec4 fragColor;

vec3 rotateEulerXYZ(vec3 value, vec3 rotation) {
  float cx = cos(rotation.x), sx = sin(rotation.x);
  vec3 v = vec3(value.x, cx * value.y - sx * value.z, sx * value.y + cx * value.z);
  float cy = cos(rotation.y), sy = sin(rotation.y);
  v = vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);
  float cz = cos(rotation.z), sz = sin(rotation.z);
  return vec3(cz * v.x - sz * v.y, sz * v.x + cz * v.y, v.z);
}

vec3 mappingPoint(vec3 value, vec3 location, vec3 rotation, vec3 scale) {
  return rotateEulerXYZ(value * scale, rotation) + location;
}

float hash2ToFloat(vec2 value) {
  return fract(sin(dot(value, vec2(127.1, 311.7))) * 43758.5453);
}

float valueNoise2(vec2 value) {
  vec2 cell = floor(value);
  vec2 fraction = fract(value);
  vec2 curve = fraction * fraction * (3.0 - 2.0 * fraction);
  float lower = mix(hash2ToFloat(cell), hash2ToFloat(cell + vec2(1.0, 0.0)), curve.x);
  float upper = mix(hash2ToFloat(cell + vec2(0.0, 1.0)), hash2ToFloat(cell + vec2(1.0, 1.0)), curve.x);
  return mix(lower, upper, curve.y);
}

float noiseFbm2(vec2 value, float roughness, float lacunarity) {
  float f0 = valueNoise2(value);
  float f1 = valueNoise2(value * lacunarity + vec2(17.17, 31.31));
  float f2 = valueNoise2(value * lacunarity * lacunarity + vec2(47.47, 11.11));
  float a1 = roughness, a2 = roughness * roughness;
  return (f0 + f1 * a1 + f2 * a2) / (1.0 + a1 + a2);
}

vec3 noiseColor4Detail2Normalized(vec3 coordinate, float w, float scale, float roughness, float lacunarity) {
  vec2 point = coordinate.xy * scale;
  float time = w * scale;
  return vec3(
    noiseFbm2(point + vec2(time * 0.17, time * 0.11), roughness, lacunarity),
    noiseFbm2(point + vec2(41.41 - time * 0.13, 17.17 + time * 0.19), roughness, lacunarity),
    noiseFbm2(point + vec2(23.23 + time * 0.07, 59.59 - time * 0.23), roughness, lacunarity)
  );
}

vec3 animatedColorRampWarp(vec3 coordinate, float frame) {
  float animationPhase = frame * 2.0 * 3.14159265 / 240.0;
  vec2 n = vec2(sin(animationPhase + coordinate.y * 5.0), cos(animationPhase + coordinate.x * 5.0)) * 0.045;
  return (coordinate - vec3(0.5)) * 0.26 + vec3(n, 0.0);
}

float rampBand(float fac, float s, float e) {
  if (fac <= s) return 1.0;
  if (fac >= e) return 0.0;
  float t = clamp((fac - s) / max(e - s, 1e-6), 0.0, 1.0);
  return 1.0 - t * t * (3.0 - 2.0 * t);
}

void main() {
  HorizonPalette pal = materialPaletteForIndex(ubo.paletteIndex);
  float frame = ubo.baseShaderFrame;
  float waveFrame = ubo.waveFrame;
  float flowFrame = ubo.textureFlowFrame;
  vec3 mapVec = mappingPoint(vGenerated, vec3(0.0, -0.14, 0.0), vec3(0.0), vec3(1.0));
  vec2 edgeCentered = vGenerated.xy - vec2(0.5);
  float edgeRad = length(edgeCentered);
  float edgeWeight = smoothstep(0.015, 0.44, edgeRad);
  vec2 edgeDir = edgeRad > 1e-6 ? edgeCentered / edgeRad : vec2(0.0);
  mapVec.xy += edgeDir * edgeWeight * ubo.textureEdgeWarp;

  vec3 n0 = noiseColor4Detail2Normalized(mapVec, waveFrame / 100.0, 1.0, 0.4, 2.0);
  vec3 flowVec = mapVec + (n0 - vec3(0.5)) * (0.8 * ubo.waveAmplitude);
  vec3 detailNoise = noiseColor4Detail2Normalized(flowVec, flowFrame / 10.0, 16.0, 0.5, 2.0);
  vec3 jitter = (detailNoise - vec3(0.5)) * ubo.listeningTextureNoiseScale * 0.06;

  vec2 uv0 = fract((flowVec * 0.8 + jitter).xy + ubo.speakingWatercolorOffset0);
  vec2 uv1 = fract((flowVec * 0.8 + jitter).xy + ubo.speakingWatercolorOffset1 + vec2(0.04, 0.02));
  vec2 uv2 = fract((flowVec * 0.8 + jitter).xy + ubo.speakingWatercolorOffset2 - vec2(0.08, 0.04));

  float blend120 = clamp(0.5 - 0.5 * cos(frame * 2.0 * 3.14159265 / 120.0), 0.0, 1.0);
  float s0 = mix(texture(uImage_0, uv0).r - 0.5, texture(uImage_0, vec2(uv0.x, 1.0 - uv0.y)).g - 0.5, blend120) * 0.2;
  float s1 = mix(texture(uImage_0, uv1).r - 0.5, texture(uImage_0, vec2(uv1.x, 1.0 - uv1.y)).g - 0.5, blend120) * 0.2;
  float s2 = mix(texture(uImage_0, uv2).r - 0.5, texture(uImage_0, vec2(uv2.x, 1.0 - uv2.y)).g - 0.5, blend120) * 0.14;

  vec3 warp = animatedColorRampWarp(flowVec, frame);
  vec3 mHigh = mappingPoint(flowVec + warp + vec3(s0, s0, 0.0), vec3(0.0, 0.56, 0.0), vec3(0.0, 0.785398, 0.0), vec3(1.0));
  vec3 mMidHigh = mappingPoint(flowVec + warp + vec3(s1, s1, 0.0), vec3(0.0, 0.26, 0.0), vec3(0.0, 0.785398, 0.0), vec3(1.0));
  vec3 mMidLow = mappingPoint(flowVec + warp + vec3(s2, s2, 0.0), vec3(0.0, 0.12, 0.0), vec3(0.0, 0.785398, 0.0), vec3(1.0));

  float wHigh = rampBand((mHigh.x + mHigh.y + mHigh.z) / 3.0, materialHighlightRampStart, materialHighlightRampEnd);
  float wMidHigh = rampBand((mMidHigh.x + mMidHigh.y + mMidHigh.z) / 3.0, materialMidHighRampStart, materialMidHighRampEnd);
  float wMidLow = rampBand((mMidLow.x + mMidLow.y + mMidLow.z) / 3.0, materialMidLowRampStart, materialMidLowRampEnd);

  vec4 col = mix(pal.shadowColor, pal.midLowColor, clamp(wMidLow, 0.0, 1.0));
  col = mix(col, pal.midHighColor, clamp(wMidHigh, 0.0, 1.0));
  col = mix(col, pal.highlightColor, clamp(wHigh, 0.0, 1.0));
  fragColor = vec4(col.rgb, 1.0);
}`;

const HORIZON_COMPOSITE_VERTEX_SRC =
  "#version 300 es\nin vec2 aPosition;\nout vec2 vSdfPosition;\n\nvoid main() {\n  vSdfPosition = aPosition;\n  gl_Position = vec4(aPosition, 0.0, 1.0);\n}";

const HORIZON_COMPOSITE_FRAGMENT_SRC = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vSdfPosition;

uniform sampler2D uInteriorTexture;
uniform float uBaseShaderFrame;
uniform float uMicLevel;
uniform float uSurfaceScale;
uniform float uUserSpeakingScale;
uniform float uConnectionRevealAmount;

out vec4 fragColor;

float horizonOrbScale(float frame) {
  float userSpeaking = clamp(uUserSpeakingScale, 0.0, 1.0);
  float micLevel = clamp(uMicLevel, 0.0, 1.0);
  float baseScale = 1.0 - userSpeaking * 0.14;
  float pulseScale = userSpeaking * micLevel * 0.08;
  float breath = 1.0 + sin(frame * 0.06) * 0.025;
  return max(baseScale + pulseScale, 0.75) * uSurfaceScale * clamp(uConnectionRevealAmount, 0.1, 1.0) * breath;
}

void main() {
  float orbScale = horizonOrbScale(uBaseShaderFrame);
  vec2 scaledSdf = vSdfPosition / orbScale;
  float sdfDist = length(scaledSdf) - 1.0;
  float edgeWidth = max(fwidth(sdfDist), 0.002);
  if (sdfDist >= edgeWidth * 2.0) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 uv = scaledSdf * 0.5 + 0.5;
  vec3 interior = texture(uInteriorTexture, uv).rgb;
  float shape = 1.0 - smoothstep(-edgeWidth, edgeWidth, sdfDist + edgeWidth * 0.5);
  fragColor = vec4(interior * shape, shape);
}`;

const HORIZON_CONNECT_CUE = Object.freeze({
  kind: "connect",
  envelopeStepSeconds: 0.0106667,
  attackFrames: 0.5,
  partials: Object.freeze([
    Object.freeze({
      name: "lead A3->E4",
      startSeconds: 0,
      fromHz: 219.66,
      toHz: 330.89,
      glideSeconds: 0.176,
      peak: 0.1799,
      envelope: [0.2257, 0.4674, 0.69, 1, 0.896, 0.8579, 0.7635, 0.6198, 0.5377, 0.4239, 0.3055, 0.219, 0.1609, 0.118, 0.0784, 0.0554, 0.0426, 0.026, 0.0156, 0.0075, 0.0033, 0],
    }),
    Object.freeze({
      name: "C#4",
      startSeconds: 0.17067,
      fromHz: 277.4,
      toHz: 277.4,
      glideSeconds: 0,
      peak: 0.07467,
      envelope: [0.9024, 1, 0.743, 0.6144, 0.4476, 0.3238, 0.2532, 0.1994, 0.1594, 0.1107, 0.087, 0.0566, 0.0446, 0.0285, 0.0218, 0.0128, 0.0104, 0.0057, 0.0031, 0],
    }),
    Object.freeze({
      name: "C#5",
      startSeconds: 0.128,
      fromHz: 554.28,
      toHz: 554.28,
      glideSeconds: 0,
      peak: 0.1509,
      envelope: [0.1239, 1, 0.748, 0.5471, 0.4205, 0.3171, 0.2401, 0.1825, 0.1408, 0.1129, 0.0851, 0.0586, 0.0397, 0.0261, 0.017, 0.0126, 0.0077, 0.0045, 0],
    }),
  ]),
});

const HORIZON_HANGUP_CUE = Object.freeze({
  kind: "hangup",
  envelopeStepSeconds: 0.0106667,
  attackFrames: 0.5,
  partials: Object.freeze([
    Object.freeze({
      name: "lead E4->A3",
      startSeconds: 0.01067,
      fromHz: 342.88,
      toHz: 219.88,
      glideSeconds: 0.1173,
      peak: 0.18542,
      envelope: [0.0595, 0.2154, 0.4653, 0.8125, 1, 0.8916, 0.7662, 0.6519, 0.5463, 0.436, 0.3505, 0.2795, 0.2171, 0.1626, 0.1214, 0.089, 0.0621, 0.0431, 0.03, 0.0211, 0.0142, 0.0081, 0.0041, 0],
    }),
    Object.freeze({
      name: "A4",
      startSeconds: 0.08533,
      fromHz: 439.75,
      toHz: 439.75,
      glideSeconds: 0,
      peak: 0.20583,
      envelope: [0.0566, 0.9185, 1, 0.746, 0.5733, 0.4551, 0.3678, 0.2855, 0.2235, 0.1582, 0.0952, 0.0716, 0.0508, 0.034, 0.0218, 0.0155, 0.0093, 0.0053, 0],
    }),
    Object.freeze({
      name: "E4",
      startSeconds: 0.05333,
      fromHz: 329.84,
      toHz: 329.84,
      glideSeconds: 0,
      peak: 0.04577,
      envelope: [0.5079, 0.8385, 0.8023, 1, 0.6852, 0.5522, 0.431, 0.3566, 0.2784, 0.1993, 0.142, 0.1025, 0.0724, 0.0545, 0.0424, 0.0277, 0.0155, 0.0101, 0.0052, 0],
    }),
  ]),
});

function generateWatercolorNoisePixels(size = 128) {
  const dim = Math.max(16, Math.min(256, Math.round(Number(size) || 128)));
  const out = new Uint8Array(dim * dim * 4);
  const hash = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vnoise = (px, py) => {
    const ix = Math.floor(px), iy = Math.floor(py);
    const fx = px - ix, fy = py - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  };
  const fbm = (px, py) => (vnoise(px, py) * 0.58 + vnoise(px * 2.07 + 7.3, py * 2.07 + 1.9) * 0.29 + vnoise(px * 4.13 + 19.1, py * 4.13 + 5.7) * 0.13);

  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const u = (x / dim) * 6.0;
      const v = (y / dim) * 6.0;
      const idx = (y * dim + x) * 4;
      out[idx] = Math.round(Math.max(0, Math.min(255, fbm(u, v) * 255)));
      out[idx + 1] = Math.round(Math.max(0, Math.min(255, fbm(u + 13.7, v + 9.2) * 255)));
      out[idx + 2] = Math.round(Math.max(0, Math.min(255, fbm(u + 29.4, v + 17.8) * 255)));
      out[idx + 3] = 255;
    }
  }
  return out;
}

function computeOrbSupersampleSize(cssPx = 64, dpr = 1, perfGuard = false) {
  const basePx = Math.max(24, Math.min(128, Number(cssPx) || 64));
  const cleanDpr = Math.max(1, Math.min(4, Number(dpr) || 1));
  if (perfGuard) {
    return Math.min(256, Math.round(basePx * Math.min(1.5, cleanDpr)));
  }
  return Math.min(1024, Math.round(basePx * cleanDpr * 16));
}

function synthesizeHorizonCueSpec(kind = "connect") {
  return kind === "hangup" ? HORIZON_HANGUP_CUE : HORIZON_CONNECT_CUE;
}

function buildHostHorizonOrbRuntimeSource() {
  return `function createHorizonOrbRuntime(initOpts) {
  const opts = initOpts && typeof initOpts === "object" ? initOpts : {};
  const owner = opts.owner || "agy-tools";
  const ROOT_ID = "agy-horizon-orb-root";
  const STYLE_ID = "agy-horizon-orb-style";
  const PALETTES = ${JSON.stringify(HORIZON_ORB_PALETTES)};
  const CUE_CONNECT = ${JSON.stringify(HORIZON_CONNECT_CUE)};
  const CUE_HANGUP = ${JSON.stringify(HORIZON_HANGUP_CUE)};
  const INT_VERT = ${JSON.stringify(HORIZON_INTERIOR_VERTEX_SRC)};
  const INT_FRAG = ${JSON.stringify(HORIZON_INTERIOR_FRAGMENT_SRC)};
  const CMP_VERT = ${JSON.stringify(HORIZON_COMPOSITE_VERTEX_SRC)};
  const CMP_FRAG = ${JSON.stringify(HORIZON_COMPOSITE_FRAGMENT_SRC)};

  let cfg = {
    enabled: opts.enabled !== false,
    palette: String(opts.palette || "default"),
    audioEnabled: opts.audioEnabled !== false,
    byokEnabled: Boolean(opts.byokEnabled),
    byokHasKey: Boolean(opts.byokHasKey),
    byokVoice: String(opts.byokVoice || "Puck"),
    performanceGuardEnabled: Boolean(opts.performanceGuardEnabled),
  };

  let stopped = false;
  let popoverOpen = false;
  let rafId = 0;
  let audioCtx = null;
  let frameNum = 0;
  let glState = null;
  let posX = null;
  let posY = null;

  function genNoisePixels(dim) {
    const out = new Uint8Array(dim * dim * 4);
    const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
    const vn = (px, py) => {
      const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      return (hash(ix, iy) * (1 - ux) + hash(ix + 1, iy) * ux) * (1 - uy) + (hash(ix, iy + 1) * (1 - ux) + hash(ix + 1, iy + 1) * ux) * uy;
    };
    const fbm = (px, py) => vn(px, py) * 0.58 + vn(px * 2.07 + 7.3, py * 2.07 + 1.9) * 0.29 + vn(px * 4.13 + 19.1, py * 4.13 + 5.7) * 0.13;
    for (let y = 0; y < dim; y++) {
      for (let x = 0; x < dim; x++) {
        const u = (x / dim) * 6, v = (y / dim) * 6, i = (y * dim + x) * 4;
        out[i] = Math.round(Math.max(0, Math.min(255, fbm(u, v) * 255)));
        out[i + 1] = Math.round(Math.max(0, Math.min(255, fbm(u + 13.7, v + 9.2) * 255)));
        out[i + 2] = Math.round(Math.max(0, Math.min(255, fbm(u + 29.4, v + 17.8) * 255)));
        out[i + 3] = 255;
      }
    }
    return out;
  }

  function playCue(kind) {
    if (!cfg.audioEnabled || stopped) return false;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      if (!audioCtx || audioCtx.state === "closed") audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const spec = kind === "hangup" ? CUE_HANGUP : CUE_CONNECT;
      const baseAt = audioCtx.currentTime + 0.02;
      const out = audioCtx.createGain();
      out.gain.value = 0.85;
      out.connect(audioCtx.destination);
      for (const p of spec.partials) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        const startAt = baseAt + p.startSeconds;
        const dur = Math.max(0.06, (p.envelope.length - 1) * spec.envelopeStepSeconds * 3.5);
        osc.type = "sine";
        osc.frequency.setValueAtTime(p.fromHz, startAt);
        if (p.glideSeconds > 0) osc.frequency.exponentialRampToValueAtTime(p.toHz, startAt + p.glideSeconds);
        g.gain.setValueAtTime(0, startAt);
        g.gain.linearRampToValueAtTime(p.peak, startAt + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0005, startAt + dur);
        osc.connect(g).connect(out);
        osc.start(startAt);
        osc.stop(startAt + dur + 0.02);
      }
      return true;
    } catch {
      return false;
    }
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      "#agy-horizon-orb-root{position:fixed;right:24px;bottom:84px;z-index:2147482450;user-select:none;font-family:system-ui,-apple-system,sans-serif;}",
      "#agy-horizon-orb-btn{width:64px;height:64px;border-radius:999px;border:1px solid rgba(167,139,250,0.45);background:radial-gradient(circle at 35% 30%,rgba(255,255,255,0.22),rgba(30,27,75,0.68));padding:0;cursor:grab;overflow:hidden;box-shadow:0 10px 28px rgba(79,70,229,0.42);transition:transform 160ms ease;}",
      "#agy-horizon-orb-btn:hover{transform:scale(1.06);}",
      "#agy-horizon-orb-canvas{width:64px;height:64px;display:block;border-radius:999px;pointer-events:none;}",
      "#agy-horizon-orb-pop{position:absolute;right:0;bottom:74px;width:236px;padding:10px 12px;border-radius:14px;background:rgba(19,16,32,0.94);color:#f3ecff;border:1px solid rgba(167,139,250,0.34);box-shadow:0 16px 36px rgba(0,0,0,0.42);display:none;flex-direction:column;gap:8px;font-size:11.5px;}",
      "#agy-horizon-orb-pop.is-open{display:flex;}",
      ".agy-horb-swatches{display:flex;flex-wrap:wrap;gap:5px;}",
      ".agy-horb-dot{width:16px;height:16px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.4);cursor:pointer;padding:0;}",
      ".agy-horb-dot[aria-pressed='true']{transform:scale(1.22);border-color:#fff;}",
      ".agy-horb-row{display:flex;gap:6px;align-items:center;}",
      ".agy-horb-action{flex:1;border:1px solid rgba(167,139,250,0.35);background:rgba(139,92,246,0.2);color:#e9d5ff;border-radius:8px;padding:4px 6px;font-size:11px;cursor:pointer;}",
    ].join("");
    (document.head || document.documentElement).appendChild(st);
  }

  function resolvePaletteMeta() {
    return PALETTES.find((p) => p.id === cfg.palette) || PALETTES[0];
  }

  function initWebGl2(canvas) {
    const gl = canvas.getContext && canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true });
    if (!gl) return null;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
      return s;
    };
    const mkProg = (vsSrc, fsSrc) => {
      const vs = compile(gl.VERTEX_SHADER, vsSrc), fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
      return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
    };
    const intProg = mkProg(INT_VERT, INT_FRAG);
    const cmpProg = mkProg(CMP_VERT, CMP_FRAG);
    if (!intProg || !cmpProg) return null;

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const noiseTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, noiseTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, genNoisePixels(64));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    const fboTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const ubo = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, 64, gl.DYNAMIC_DRAW);
    const uboIdx = gl.getUniformBlockIndex(intProg, "HorizonUniformsObject");
    if (uboIdx !== gl.INVALID_INDEX) gl.uniformBlockBinding(intProg, uboIdx, 0);

    const locIntPos = gl.getAttribLocation(intProg, "aPosition");
    const locCmpPos = gl.getAttribLocation(cmpProg, "aPosition");
    const cmpLocs = {
      tex: gl.getUniformLocation(cmpProg, "uInteriorTexture"),
      frame: gl.getUniformLocation(cmpProg, "uBaseShaderFrame"),
      mic: gl.getUniformLocation(cmpProg, "uMicLevel"),
      surfScale: gl.getUniformLocation(cmpProg, "uSurfaceScale"),
      speakScale: gl.getUniformLocation(cmpProg, "uUserSpeakingScale"),
      reveal: gl.getUniformLocation(cmpProg, "uConnectionRevealAmount"),
    };
    const uBuf = new ArrayBuffer(64);
    const fv = new Float32Array(uBuf);
    const uv = new Uint32Array(uBuf);

    return { gl, intProg, cmpProg, vbo, noiseTex, fboTex, fbo, ubo, locIntPos, locCmpPos, cmpLocs, uBuf, fv, uv };
  }

  function releaseWebGlResources() {
    if (!glState) return;
    const { gl, intProg, cmpProg, vbo, noiseTex, fboTex, fbo, ubo } = glState;
    try {
      if (intProg) gl.deleteProgram?.(intProg);
      if (cmpProg) gl.deleteProgram?.(cmpProg);
      if (noiseTex) gl.deleteTexture?.(noiseTex);
      if (fboTex) gl.deleteTexture?.(fboTex);
      if (fbo) gl.deleteFramebuffer?.(fbo);
      if (vbo) gl.deleteBuffer?.(vbo);
      if (ubo) gl.deleteBuffer?.(ubo);
      gl.getExtension?.("WEBGL_lose_context")?.loseContext?.();
    } catch {}
    glState = null;
  }

  function renderFrame() {
    if (stopped || !cfg.enabled) return;
    if (document.hidden) {
      rafId = 0;
      return;
    }
    const canvas = document.getElementById("agy-horizon-orb-canvas");
    if (!canvas) { rafId = 0; return; }
    frameNum += cfg.performanceGuardEnabled ? 0.35 : 0.9;
    const pal = resolvePaletteMeta();

    if (glState) {
      const { gl, intProg, cmpProg, vbo, noiseTex, fboTex, fbo, ubo, locIntPos, locCmpPos, cmpLocs, uBuf, fv, uv } = glState;
      fv[0] = frameNum; fv[1] = frameNum; fv[2] = 0.6; fv[3] = frameNum * 0.45; fv[4] = 0.08; fv[5] = 0.25;
      fv[6] = Math.sin(frameNum * 0.01) * 0.04; fv[7] = Math.cos(frameNum * 0.012) * 0.04;
      fv[8] = Math.cos(frameNum * 0.008) * 0.04; fv[9] = Math.sin(frameNum * 0.014) * 0.04;
      fv[10] = Math.sin(frameNum * 0.015) * 0.03; fv[11] = Math.cos(frameNum * 0.009) * 0.03;
      uv[12] = pal.index;

      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, uBuf);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, 128, 128);
      gl.useProgram(intProg);
      if (locIntPos >= 0) { gl.enableVertexAttribArray(locIntPos); gl.vertexAttribPointer(locIntPos, 2, gl.FLOAT, false, 0, 0); }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, noiseTex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(cmpProg);
      if (locCmpPos >= 0) { gl.enableVertexAttribArray(locCmpPos); gl.vertexAttribPointer(locCmpPos, 2, gl.FLOAT, false, 0, 0); }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.uniform1i(cmpLocs.tex, 0);
      gl.uniform1f(cmpLocs.frame, frameNum);
      gl.uniform1f(cmpLocs.mic, 0.2);
      gl.uniform1f(cmpLocs.surfScale, 0.94);
      gl.uniform1f(cmpLocs.speakScale, 0.0);
      gl.uniform1f(cmpLocs.reveal, 1.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (canvas.getContext) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        const grad = ctx.createRadialGradient(w * 0.38, h * 0.35, w * 0.06, w * 0.5, h * 0.5, w * 0.48);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.42, pal.swatch);
        grad.addColorStop(1, "rgba(15,23,42,0.85)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (!cfg.performanceGuardEnabled && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function mountUi() {
    if (stopped || !cfg.enabled || !document.body) return;
    ensureStyle();
    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement("div");
      root.id = ROOT_ID;
      root.setAttribute("data-palette", cfg.palette);

      const btn = document.createElement("button");
      btn.id = "agy-horizon-orb-btn";
      btn.type = "button";
      btn.title = "Horizon Orb (Offline Fractal Aura)";

      const canvas = document.createElement("canvas");
      canvas.id = "agy-horizon-orb-canvas";
      const backingSize = cfg.performanceGuardEnabled ? 96 : Math.min(512, 64 * Math.max(1, Math.min(4, window.devicePixelRatio || 1)) * 4);
      canvas.width = backingSize;
      canvas.height = backingSize;
      btn.appendChild(canvas);

      const pop = document.createElement("div");
      pop.id = "agy-horizon-orb-pop";
      const head = document.createElement("div");
      head.style.fontWeight = "700";
      head.textContent = cfg.byokEnabled && cfg.byokHasKey ? "Horizon Orb · BYOK Ready (" + cfg.byokVoice + ")" : "Horizon Orb · Offline Shader Mode";
      const sw = document.createElement("div");
      sw.className = "agy-horb-swatches";
      for (const p of PALETTES.slice(0, 8)) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "agy-horb-dot";
        d.style.background = p.swatch;
        d.title = p.label;
        d.setAttribute("aria-pressed", String(p.id === cfg.palette));
        d.addEventListener("click", (e) => {
          e.stopPropagation();
          cfg.palette = p.id;
          root.setAttribute("data-palette", p.id);
          sw.querySelectorAll(".agy-horb-dot").forEach((n) => n.setAttribute("aria-pressed", String(n === d)));
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          renderFrame();
        });
        sw.appendChild(d);
      }
      const cues = document.createElement("div");
      cues.className = "agy-horb-row";
      const bConn = document.createElement("button");
      bConn.type = "button"; bConn.className = "agy-horb-action"; bConn.textContent = "Connect Fifth";
      bConn.addEventListener("click", (e) => { e.stopPropagation(); playCue("connect"); });
      const bHang = document.createElement("button");
      bHang.type = "button"; bHang.className = "agy-horb-action"; bHang.textContent = "Hangup Fifth";
      bHang.addEventListener("click", (e) => { e.stopPropagation(); playCue("hangup"); });
      cues.append(bConn, bHang);
      pop.append(head, sw, cues);

      let dragging = false, sx = 0, sy = 0, bx = 0, by = 0, moved = false;
      btn.addEventListener("pointerdown", (e) => {
        dragging = true; moved = false; sx = e.clientX; sy = e.clientY;
        const r = root.getBoundingClientRect(); bx = r.left; by = r.top;
      });
      detachWindowDragListeners();
      pointerMoveHandler = (e) => {
        if (!dragging) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        if (moved) {
          posX = Math.max(8, Math.min((window.innerWidth || 1280) - 72, bx + dx));
          posY = Math.max(8, Math.min((window.innerHeight || 800) - 72, by + dy));
          root.style.left = posX + "px";
          root.style.top = posY + "px";
          root.style.right = "auto";
          root.style.bottom = "auto";
        }
      };
      pointerUpHandler = () => { dragging = false; };
      window.addEventListener("pointermove", pointerMoveHandler);
      window.addEventListener("pointerup", pointerUpHandler);
      btn.addEventListener("click", () => {
        if (moved) return;
        popoverOpen = !popoverOpen;
        pop.classList.toggle("is-open", popoverOpen);
        playCue(popoverOpen ? "connect" : "hangup");
      });

      root.append(pop, btn);
      document.body.appendChild(root);
      glState = initWebGl2(canvas);
    }
    if (rafId) cancelAnimationFrame(rafId);
    renderFrame();
  }

  let pointerMoveHandler = null;
  let pointerUpHandler = null;
  function detachWindowDragListeners() {
    if (pointerMoveHandler) {
      window.removeEventListener("pointermove", pointerMoveHandler);
      pointerMoveHandler = null;
    }
    if (pointerUpHandler) {
      window.removeEventListener("pointerup", pointerUpHandler);
      pointerUpHandler = null;
    }
  }

  function update(nextOpts) {
    if (stopped) return;
    if (nextOpts && typeof nextOpts === "object") {
      cfg = { ...cfg, ...nextOpts };
    }
    const root = document.getElementById(ROOT_ID);
    if (!cfg.enabled) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      detachWindowDragListeners();
      if (root) root.remove();
      return;
    }
    if (root) {
      root.setAttribute("data-palette", cfg.palette);
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      renderFrame();
    } else {
      mountUi();
    }
  }

  function destroy() {
    stopped = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    detachWindowDragListeners();
    if (audioCtx && typeof audioCtx.close === "function") {
      try { audioCtx.close(); } catch {}
    }
    audioCtx = null;
    releaseWebGlResources();
    document.getElementById(ROOT_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    if (window.__agyHorizonOrbV1?.owner === owner) {
      try { delete window.__agyHorizonOrbV1; } catch { window.__agyHorizonOrbV1 = undefined; }
    }
  }

  function status() {
    return {
      installed: !stopped && Boolean(cfg.enabled) && Boolean(document.getElementById(ROOT_ID)),
      owner,
      palette: cfg.palette,
      audioEnabled: cfg.audioEnabled,
      byokReady: Boolean(cfg.byokEnabled && cfg.byokHasKey),
      performanceGuardEnabled: Boolean(cfg.performanceGuardEnabled),
    };
  }

  if (cfg.enabled) mountUi();
  const api = { owner, update, destroy, status, playCue };
  window.__agyHorizonOrbV1 = api;
  return api;
}`;
}

function buildHostHorizonOrbBootstrapScript(payload = {}) {
  const src = buildHostHorizonOrbRuntimeSource();
  const safePayload = {
    owner: payload.owner || "agy-tools",
    enabled: Boolean(payload.enabled),
    palette: String(payload.palette || "default"),
    audioEnabled: payload.audioEnabled !== false,
    byokEnabled: Boolean(payload.byokEnabled),
    byokHasKey: Boolean(payload.byokHasKey),
    byokVoice: String(payload.byokVoice || "Puck"),
    performanceGuardEnabled: Boolean(payload.performanceGuardEnabled),
  };
  return `(() => {
    const own = ${JSON.stringify(safePayload.owner)};
    if (window.__agyHorizonOrbV1 && window.__agyHorizonOrbV1.owner === own) {
      window.__agyHorizonOrbV1.update(${JSON.stringify(safePayload)});
      return window.__agyHorizonOrbV1.status();
    }
    try { window.__agyHorizonOrbV1?.destroy?.(); } catch {}
    ${src}
    return createHorizonOrbRuntime(${JSON.stringify(safePayload)}).status();
  })()`;
}

module.exports = {
  HORIZON_ORB_PALETTES,
  HORIZON_INTERIOR_VERTEX_SRC,
  HORIZON_INTERIOR_FRAGMENT_SRC,
  HORIZON_COMPOSITE_VERTEX_SRC,
  HORIZON_COMPOSITE_FRAGMENT_SRC,
  HORIZON_CONNECT_CUE,
  HORIZON_HANGUP_CUE,
  generateWatercolorNoisePixels,
  computeOrbSupersampleSize,
  synthesizeHorizonCueSpec,
  buildHostHorizonOrbRuntimeSource,
  buildHostHorizonOrbBootstrapScript,
};
