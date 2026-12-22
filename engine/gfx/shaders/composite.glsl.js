// @ts-check
// Streamlined D3D11-friendly Composite / shade shader for Starship Cat City.
// Preserves full pixelcore WebGL2 deferred 2D lighting: albedo + Sobel normals + sun + GI +
// shafts + analytic point lights with 2D occluder shadow raymarching + Bayer dither + toe + emissive + debug views.

import { HEADER, SRGB, DEPTH, BAYER, NOISE, SCROLL_CLASS, HOME_VIEW } from './common.glsl.js';

export const MAX_POINTS = 12;
export const MAX_AREAS = 2;

export const COMPOSITE_FS = /* glsl */`${HEADER}
#define MAX_POINTS ${MAX_POINTS}
#define MAX_AREAS ${MAX_AREAS}
#define PT_TAPS 20
${SRGB}
${DEPTH}
${BAYER}
${NOISE}
float parallaxOf(float z) { return PARALLAX_OF(z); }
${SCROLL_CLASS}
${HOME_VIEW}
uniform ivec2 u_clsScroll[MAX_CLS];
uniform vec2 u_clsPar[MAX_CLS];
uniform vec2 u_camRange;
uniform vec2 u_farPar;
uniform vec4 u_frz;
uniform vec4 u_frzBand[MAX_CLS];
uniform int u_frzCls;
uniform vec4 u_giFar;
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform sampler2D u_sunTex;
uniform sampler2D u_giTex;
uniform sampler2D u_giDir;
uniform sampler2D u_shaftsTex;
uniform sampler2D u_scene;
uniform vec2 u_invBuf;
uniform vec2 u_camera;
uniform float u_time;
uniform vec3 u_ambNear;
uniform vec3 u_ambFar;
uniform vec3 u_sunColor;
uniform vec3 u_ambNearF;
uniform vec3 u_ambFarF;
uniform vec3 u_sunColorF;
uniform vec4 u_sun;
uniform vec4 u_gi;
uniform vec4 u_light;
uniform vec3 u_fogNear;
uniform vec3 u_fogFar;
uniform vec4 u_fog;
uniform vec4 u_fog2;
uniform vec3 u_shaft;
uniform vec4 u_shaftCol;
uniform vec4 u_shaftQ;
uniform vec4 u_far;
uniform vec4 u_warm;
uniform vec4 u_beamA;
uniform vec4 u_beamB;
uniform vec4 u_beamC;
uniform vec4 u_frame;
uniform vec4 u_far2;
uniform vec4 u_misc;
uniform int u_ptCount;
uniform vec4 u_ptPos[MAX_POINTS];
uniform vec4 u_ptCol[MAX_POINTS];
uniform vec4 u_ptExt[MAX_POINTS];
uniform vec3 u_ptT;
uniform vec3 u_ptV;
uniform vec4 u_ptOpt;
uniform vec2 u_ptN;
uniform vec3 u_ptNear;
uniform vec4 u_ptQ;
uniform vec4 u_actor;
uniform vec4 u_toe;
uniform int u_areaCount;
uniform vec4 u_area[MAX_AREAS];
uniform vec4 u_areaCol[MAX_AREAS];
uniform vec4 u_areaK[MAX_AREAS];
uniform vec3 u_areaLv;
uniform vec4 u_rim;
uniform vec4 u_rimCol;
uniform vec4 u_rimK;
uniform vec4 u_rimP;
uniform ivec4 u_rimExt;
uniform vec4 u_fogL[3];
uniform vec4 u_fogLK[3];
uniform sampler2D u_darkMap;
uniform vec4 u_darkRect;
uniform vec4 u_dark;
uniform vec3 u_giSky;
uniform vec4 u_ptDith;
uniform vec4 u_ptW;
uniform vec4 u_poolQ;
uniform vec4 u_skyA;
uniform vec4 u_skyB;
uniform vec4 u_skyG;
uniform vec4 u_skyP;
uniform vec4 u_skyQ;
uniform vec3 u_skyRamp[4];
uniform vec4 u_toe2;
uniform vec4 u_ambL[3];
uniform sampler2D u_mat;
uniform sampler2D u_matTab;
uniform vec4 u_matK;
uniform vec4 u_unlit;
uniform int u_mode;
uniform float u_giRange;
out vec4 o;

vec3 giFetch(vec2 uv) {
  vec3 g = textureLod(u_giTex, uv, 0.0).rgb;
  return u_giRange > 0.0 ? g * g * u_giRange : g;
}

float pointVis(vec2 p, vec2 lp, float dist, bool solid, ivec2 hi) {
  float stepLen = max(u_ptN.y, 4.0);
  float n = clamp(ceil(dist / stepLen), 1.0, float(PT_TAPS));
  vec2 dv = (lp - p) / n;
  float s = dist / n;
  float own = 0.0, other = 0.0;
  float inOwn = solid ? 1.0 : 0.0;
  for (int i = 0; i < PT_TAPS; i++) {
    if (float(i) >= n - 0.5) break;
    float c = texelFetch(u_scene, clamp(ivec2(p + dv * (float(i) + 0.75)), ivec2(0), hi), 0).a;
    float hit = step(0.5, c);
    float isOwn = inOwn * hit;
    own += s * isOwn;
    inOwn = isOwn;
    other += s * (hit - isOwn);
  }
  return exp(-own / u_ptOpt.y) * max(exp(-max(other - u_ptOpt.w, 0.0) / u_ptOpt.z), u_ptOpt.x);
}

float pointValue(float u) {
  float end = u_ptT.z * u_ptQ.y;
  float v = u >= u_ptT.x ? u_ptV.x
          : u >= u_ptT.y ? mix(u_ptV.y, u_ptV.x, (u - u_ptT.y) / (u_ptT.x - u_ptT.y))
          : u >= u_ptT.z ? mix(u_ptV.z, u_ptV.y, (u - u_ptT.z) / (u_ptT.y - u_ptT.z))
          : u_ptV.z * clamp((u - end) / max(u_ptT.z - end, 1.0e-4), 0.0, 1.0);
  return v;
}

vec3 pointLight(vec2 p, vec2 n, bool solid, float dith, float wob) {
  vec3 sum = vec3(0.0);
  float uMin = u_ptT.z * u_ptQ.y;
  ivec2 hi = textureSize(u_scene, 0) - 1;
  float nnBase = dot(n, n);
  for (int i = 0; i < MAX_POINTS; i++) {
    if (i >= u_ptCount) break;
    vec4 lp = u_ptPos[i];
    vec2 d = lp.xy - p;
    float dist = length(d);
    if (dist >= lp.w) continue;
    vec4 ex = u_ptExt[i];
    float u = ex.y > 0.5
      ? u_ptT.y * pow(1.0 + (dist * dist) / max(lp.z * lp.z * 2.2, 1.0), -1.5)
      : exp(-dist / max(lp.z, 1.0));
    if (u < uMin) continue;
    float nn = (nnBase > 0.001 && dist > 1.0)
      ? clamp(1.0 + u_ptN.x * dot(n, d / dist), 0.45, 1.55)
      : 1.0;
    u *= nn;
    if (u < uMin) continue;
    u *= pointVis(p, lp.xy, dist, solid, hi);
    float v = pointValue(u) * (1.0 + (dith - 0.5) * u_ptDith.x + wob * u_ptW.x);
    sum += u_ptCol[i].rgb * max(v, 0.0);
  }
  return sum;
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy * u_invBuf;
  vec4 alb = texelFetch(u_albedo, px, 0);
  vec4 aux = texelFetch(u_aux, px, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  vec3 albedo = srgbToLinear(alb.rgb);

  vec4 sh = textureLod(u_shaftsTex, uv, 0.0);
  vec3 shafts = sh.rgb * u_shaft.z;

  if (zb > 254.5) {
    vec3 air = shafts * u_misc.x;
    vec3 c = albedo * u_light.w + air;
    o = vec4(u_mode == 1 ? vec3(0.0) : u_mode == 2 ? vec3(1.0) : u_mode == 3 ? air : c, 0.0);
    return;
  }
  if (zb < 0.5) { o = vec4(0.0); return; }

  float z = zb / 255.0;
  vec2 n = (aux.ba * 255.0 - 128.0) / 127.0;
  float nl = dot(n, n);
  vec2 world = u_camera + gl_FragCoord.xy - 1.5;
  bool behind = z > Z_BEHIND;
  float dith = bayer4(ivec2(world));

  float fgW = mix(u_light.x, 1.0, smoothstep(Z_FRAME, Z_FULL_FG, z));
  vec3 L = mix(behind ? u_ambNearF : u_ambNear, behind ? u_ambFarF : u_ambFar, clamp((z - Z_FRONT) / (Z_FAR - Z_FRONT), 0.0, 1.0));

  float sunVis = textureLod(u_sunTex, uv, 0.0).r;
  float face = u_sun.w < 0.999 ? mix(1.0, sqrt(max(1.0 - nl, 0.0)), 1.0 - u_sun.w) * u_sun.w : 1.0;
  float sunN = clamp(face + u_sun.z * dot(n, u_sun.xy), 0.0, 2.0);
  L += (behind ? u_sunColorF : u_sunColor) * (sunVis * fgW * sunN);

  vec3 gi = giFetch(uv);
  float giD = z <= Z_WALL ? 1.0 : exp(-(z - Z_WALL) * u_gi.y * 3.0);
  float giN = 1.0;
  if (nl > 0.001 && u_gi.z > 0.0 && u_gi.w != 0.0) {
    vec2 dir = textureLod(u_giDir, uv, 0.0).rg * u_gi.w;
    float dl = length(dir);
    float conf = clamp(dl * 4.0, 0.0, 1.0);
    dir = dl > 1e-5 ? dir / dl : vec2(0.0);
    giN = clamp(1.0 + u_gi.z * conf * dot(n, dir), 0.0, 2.0);
  }
  L += gi * (u_gi.x * giD * giN * fgW);

  bool actor = zb >= ZB_ACTOR_MIN && zb <= ZB_ACTOR_MAX;
  if (u_actor.a > 0.5 && actor) L = max(L, u_actor.rgb);

  vec3 ptL = vec3(0.0);
  if (u_ptCount > 0 && !behind) {
    float wob = 0.0;
    if (u_ptW.x > 0.0) {
      vec2 wq = world * u_ptW.w;
      wob = vnoise(wq) - 0.5;
    }
    bool solid = z >= PLAY_Z_MIN - 0.004 && alb.a >= 0.5;
    ptL = pointLight(gl_FragCoord.xy, n, solid, dith, wob) * fgW;
  }

  vec3 lit = albedo * (L + ptL);
  float m = max(max(lit.r, lit.g), lit.b);
  if (m > u_far.y) lit *= u_far.y / m;

  if (u_toe.a > 0.5) {
    float tl = max(max(u_toe.r, u_toe.g), u_toe.b), ml = max(max(lit.r, lit.g), lit.b);
    lit += u_toe.rgb * (u_toe.a > 1.5 ? exp(-ml / ((u_toe.a - 1.0) * max(tl, 1.0e-5))) : (sqrt(ml * ml + tl * tl) - ml) / max(tl, 1.0e-5));
  }
  lit += albedo * (aux.g * 4.0 * u_light.y);

  vec3 air = shafts * smoothstep(u_shaft.x, u_shaft.y, z);
  vec3 c = lit + air;

  if (u_mode == 1) c = vec3(0.0);
  else if (u_mode == 2) c = L + ptL;
  else if (u_mode == 3) c = air;

  // Allow LUT ordered Bayer dithering in 1-Bit mode (high u_ptDith.x), keep Mono-8 point pools clean
  float noLutDither = (u_ptDith.x <= 0.12 && max(max(ptL.r, ptL.g), ptL.b) > 0.02) ? 1.0 : 0.0;
  o = vec4(c, noLutDither);
}
`;
