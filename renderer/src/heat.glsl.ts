// Paper Shaders "heat" fragment shader (Apache-2.0, paper.design), as exported from Form.
export const HEAT = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform sampler2D u_image;
uniform vec2 u_res;
uniform float u_time;
uniform vec4 u_colors[6];
uniform float u_colorsCount;
uniform float u_angle;
uniform float u_innerGlow;
uniform float u_contour;
uniform float u_fx; // 1 while the theme's own motion plays, easing to 0 = plain heat
uniform float u_mode; // 0 Pithos calm, 1 Hephaestus forge, 2 Elpis rising, 3 Aphrodite shimmer
#define TWO_PI 6.28318530718
#define PI 3.14159265358979323846
float getImgFrame(vec2 uv, float th) {
  float f = 1.;
  f *= smoothstep(0., th, uv.y); f *= 1. - smoothstep(1. - th, 1., uv.y);
  f *= smoothstep(0., th, uv.x); f *= 1. - smoothstep(1. - th, 1., uv.x);
  return f;
}
float circle(vec2 uv, vec2 c, vec2 r) { return 1. - smoothstep(r[0], r[1], length(uv - c)); }
float lst(float e0, float e1, float x) { return clamp((x - e0) / (e1 - e0), 0.0, 1.0); }
float sst(float e0, float e1, float x) { return smoothstep(e0, e1, x); }
float shadowShape(vec2 uv, float t, float contour) {
  vec2 sUV = uv;
  float posY = mix(-1., 2., t);
  sUV.y -= .5;
  float mcs = sst(0., .8, posY) * lst(1.4, .9, posY);
  sUV *= vec2(1., 1. + 1.5 * mcs);
  sUV.y += .5;
  float outerR = 1. - .3 * (sst(.1, .2, t) * (1. - sst(.2, .5, t)));
  float s = circle(sUV, vec2(.5, posY - .2), vec2(.4, outerR));
  s = pow(s, 1.4) * 1.2;
  {
    float pos = posY - uv.y;
    float top = lst(-.4, 0., pos) * (1. - sst(.0, 1.2, pos));
    top = pow(top, 3.);
    s = mix(top, s, 1. - sst(.0, .3, pos));
  }
  {
    float vis = sst(.6, .7, t) * (1. - sst(.8, .9, t));
    float a = -2. - t * TWO_PI;
    s = mix(s, 0., vis * circle(uv, vec2(.95 - .2 * cos(a), .4 - .1 * sin(a)), vec2(.15, .3)));
  }
  {
    float tc = circle(uv, vec2(.5, .19), vec2(.05, .25));
    tc += 2. * contour * circle(uv, vec2(.5, .19), vec2(.2, .5));
    tc *= .55 * sst(.2, .3, t) * (1. - sst(.3, .45, t));
    s = mix(s, 0., tc);
  }
  float leaf = circle(uv, vec2(.53, .13), vec2(.08, .19));
  leaf = mix(leaf, 0., 1. - sst(.4, .54, uv.x));
  leaf = mix(0., leaf, sst(.0, .2, uv.y));
  leaf *= sst(.5, 1.1, posY) * sst(1.5, 1.3, posY);
  s += leaf;
  {
    float vis = sst(.0, .4, t) * (1. - sst(.6, .8, t));
    s = mix(s, 0., vis * circle(uv, vec2(.52, .92), vec2(.09, .25)));
  }
  {
    float pos = sst(.0, .6, t) * (1. - sst(.6, 1., t));
    s = mix(s, .5, circle(uv, vec2(.0, 1.2 - .5 * pos), vec2(.1, .3)));
    s = mix(s, .0, circle(uv, vec2(1., .5 + .5 * pos), vec2(.1, .3)));
    s = mix(s, 1., circle(uv, vec2(.95, .2 + .2 * sst(.3, .4, t) * sst(.7, .5, t)), vec2(.07, .22)));
    s = mix(s, 1., circle(uv, vec2(.95, .2 + .2 * sst(.3, .4, t) * (1. - sst(.5, .7, t))), vec2(.07, .22)));
    s /= max(1e-4, sst(1., .85, uv.y));
  }
  return clamp(s, 0., 1.);
}
float blurEdge3x3(vec2 uv, vec2 dx, vec2 dy, float radius, float c) {
  vec2 r = radius / vec2(textureSize(u_image, 0));
  float sum = 4. * c;
  sum += 2. * textureGrad(u_image, uv + vec2(0., -r.y), dx, dy).g;
  sum += 2. * textureGrad(u_image, uv + vec2(0., r.y), dx, dy).g;
  sum += 2. * textureGrad(u_image, uv + vec2(-r.x, 0.), dx, dy).g;
  sum += 2. * textureGrad(u_image, uv + vec2(r.x, 0.), dx, dy).g;
  sum += textureGrad(u_image, uv + vec2(-r.x, -r.y), dx, dy).g;
  sum += textureGrad(u_image, uv + vec2(r.x, -r.y), dx, dy).g;
  sum += textureGrad(u_image, uv + vec2(-r.x, r.y), dx, dy).g;
  sum += textureGrad(u_image, uv + vec2(r.x, r.y), dx, dy).g;
  return sum / 16.;
}
void main() {
  vec2 imgUV = vec2(gl_FragCoord.x / u_res.x, 1. - gl_FragCoord.y / u_res.y);
  imgUV = (imgUV - .5) * 0.5714285714285714 + .5;
  float softFrame = getImgFrame(imgUV, .03);
  vec4 img = texture(u_image, imgUV);
  vec2 dx = dFdx(imgUV), dy = dFdy(imgUV);
  if (img.a == 0.) { fragColor = vec4(0.); return; }
  float t = .1 * u_time - .3;
  float t2 = mod(t + 1. / 3., 1.), t3 = mod(t + 2. / 3., 1.);
  t = mod(t, 1.);
  vec2 aUV = imgUV - .5;
  float ang = -u_angle * PI / 180.;
  float ca = cos(ang), sa = sin(ang);
  aUV = vec2(aUV.x * ca - aUV.y * sa, aUV.x * sa + aUV.y * ca) + .5;
  float shape = img.r;
  img.g = blurEdge3x3(imgUV, dx, dy, 8., img.g);
  float innerBlur = mix(img.g, 0., shape);
  float contour = mix(img.b, 0., shape);
  float inner = .8 + .8 * innerBlur;
  inner = mix(inner, 0., shadowShape(aUV, t, innerBlur));
  inner = mix(inner, 0., shadowShape(aUV, t2, innerBlur));
  inner = mix(inner, 0., shadowShape(aUV, t3, innerBlur));
  inner *= mix(0., 2., u_innerGlow);
  inner += (u_contour * 2.) * contour;
  inner = min(1., inner);
  inner *= (1. - shape);
  inner = pow(max(inner, 0.), 1.2);
  // Each theme's own character, layered on the shared heat, then fading into it.
  float base = inner;
  float lit = 1. - shape;
  if (u_mode > .5 && u_mode < 1.5) {
    // forge: an uneven flicker, and sparks that climb the strokes
    float fl = .82 + .1 * sin(u_time * 9.1) + .08 * sin(u_time * 23.7 + imgUV.y * 7.);
    inner *= fl;
    // embers: one soft dot per column drifting up, each on its own clock
    vec2 g = vec2(imgUV.x * 9., imgUV.y);
    float col = floor(g.x);
    float rnd = fract(sin(col * 12.9898) * 43758.5453);
    float y = 1. - fract(rnd + u_time * (.25 + .2 * rnd));
    vec2 d = vec2((fract(g.x) - .5) / 9., imgUV.y - y);
    float ember = smoothstep(.022, .0, length(d)) * smoothstep(.0, .3, y);
    inner += .9 * lit * ember;
  } else if (u_mode > 1.5 && u_mode < 2.5) {
    // rising: a band of light grows up from the bottom, like something sprouting
    float h = fract(u_time * .22);
    float band = smoothstep(h - .35, h, 1. - imgUV.y) * (1. - smoothstep(h, h + .05, 1. - imgUV.y));
    inner = mix(inner, max(inner, .95), .6 * band * lit);
  } else if (u_mode > 2.5) {
    // shimmer: a soft sheen sweeps across on a slant every few seconds
    float x = imgUV.x + imgUV.y * .6;
    float c = fract(u_time * .16) * 2.6 - .5;
    float sheen = exp(-pow((x - c) * 5., 2.));
    inner = mix(inner, 1., .9 * sheen * lit);
  } else {
    // calm: the jar breathes, very slowly
    inner *= .92 + .08 * sin(u_time * .9);
  }
  inner = clamp(mix(base, inner, u_fx), 0., 1.);
  float mixer = clamp(inner, 0., 1.) * u_colorsCount;
  vec4 grad = u_colors[0];
  float outer = 0.;
  for (int i = 1; i < 7; i++) {
    if (i > int(u_colorsCount)) break;
    float m = clamp(mixer - float(i - 1), 0., 1.);
    if (i == 1) outer = m;
    grad = mix(grad, u_colors[i - 1], m);
  }
  fragColor = vec4(grad.rgb * outer, grad.a * outer);
}
`;
