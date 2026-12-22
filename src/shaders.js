// One studio, described once: the clear pass samples it directly, the solid parts through a prefiltered copy.
export const STUDIO = /* glsl */ `
float card(vec3 d, vec3 c, vec3 u, vec2 s, float soft){
  float t = dot(d, c); if (t <= 0.02) return 0.;
  vec3 v = cross(c, u); vec2 q = vec2(dot(d,u), dot(d,v)) / t, p = abs(q) - s;
  return (1. - smoothstep(-soft, soft, max(p.x, p.y))) * mix(.62, 1., exp(-dot(q / s, q / s) * .9)); // hot centre, like cloth over a bulb
}
vec3 studio(vec3 d){
  // a dim room: pale table below, dark walls, a little ceiling
  vec3 c = mix(vec3(.62,.60,.58), vec3(.075,.08,.09), smoothstep(-.34, -.20, d.y));
  c = mix(c, vec3(.24,.25,.27), smoothstep(.1, .9, d.y));
  c += 4.6 * card(d, normalize(vec3(-.62,.62,.60)), normalize(vec3(.70,.0,.72)), vec2(.42,.30), .035);
  c += 2.6 * card(d, normalize(vec3(.92,.18,-.05)), vec3(0.,1.,0.), vec2(.85,.12), .03);
  c += 2.0 * card(d, normalize(vec3(.05,.86,-.5)), vec3(1.,0.,0.), vec2(.8,.3), .05);
  return c;
}`
export const NEUTRAL = /* glsl */ `
vec3 neutral(vec3 c){ // Khronos PBR Neutral: keeps product colours honest
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25*x*x : .04; c -= o;
  float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
  float d = .24, n = 1. - d*d / (p + d - .76); c *= n / p; float g = 1. - 1. / (.15 * (p - n) + 1.);
  return mix(c, vec3(n), g);
}`
// What the gloss coat sees. Real lamps at real distances (mm), so their edges slide from piece to piece as in a product photo.
export const SET = /* glsl */ `
float lit(vec3 P, vec3 R, vec3 C, vec3 U, vec3 W, vec2 h, float s){
  vec3 N = cross(U, W); float d = dot(R, N); d = abs(d) < 1e-4 ? 1e-4 : d; float t = dot(C - P, N) / d; if (t <= 0.) return 0.;
  vec3 q = P + R * t - C; vec2 k = vec2(dot(q, U), dot(q, W)), e = abs(k) - h; k /= h;
  return (1. - smoothstep(-s, s, e.x)) * (1. - smoothstep(-s, s, e.y)) * mix(.7, 1., exp(-dot(k, k)));
}
vec3 photo(vec3 P, vec3 R, vec3 lamp, vec3 page, float s){
  vec3 L = vec3(0.);
  if (R.y < -.01 && P.y > -74.) { float t = (-74. - P.y) / R.y; vec2 q = P.xz + R.xz * t; L += (page * .4 + .10) * (1. - smoothstep(158. - s * 3., 158. + s * 3., length(q * vec2(1., .8)))); }
  L += vec3(2.2,2.6,2.75) * lit(P, R, vec3(6.,165.,-52.), vec3(1.,0.,0.), vec3(0.,0.,1.), vec2(125.,52.), s);
  L += vec3(3.3,3.2,3.1) * lit(P, R, vec3(178.,20.,-92.), vec3(0.,1.,0.), vec3(0.,0.,1.), vec2(150.,20.), s);
  vec3 u = normalize(cross(lamp, vec3(0.,0.,1.))), w = cross(lamp, u);
  L += vec3(9.,8.8,8.3) * lit(P, R, lamp * 175., u, w, vec2(120., 5.), s * .8) + vec3(.8,.78,.72) * lit(P, R, lamp * 175., u, w, vec2(130., 26.), 18.);
  return L;
}`

export const envMat = {
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `varying vec3 vD; ${STUDIO} void main(){ gl_FragColor = vec4(studio(normalize(vD)), 1.); }`,
}

export const LENS = `float lensOf(float z){ float d = z - 300.; return clamp(sign(d) * max(abs(d) - 5., 0.) / z * 95., -15., 15.); }`

export const panoMat = {
  depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `varying vec2 vUv; ${STUDIO} void main(){ float a = (vUv.x - .5) * 6.2831853, b = (vUv.y - .5) * 3.14159265; gl_FragColor = vec4(studio(vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b))), 1.); }`,
}

// Clear plastic. Everything it writes is additive, so draw order never matters and every layer shows.
// What gives it body: each point knows how many millimetres of plastic lie under it, and walls count for less the further back they are, within the piece and within the cube.
// Buffers: colour | refraction x y, lens blur x coverage, coverage | gloss, thickness. The number of layers is the coverage the colour buffer does not explain.
// It shares the solids' multisampled depth, so its edges are exactly as clean as theirs.
export const clearMat = {
  vertexShader: /* glsl */ `
  centroid varying vec3 vN, vV, vCube, vP, vPN; centroid varying vec3 vD; // read inside the triangle, or its edges sparkle
  #ifdef CAP
  attribute vec3 aA, aB, aC; varying vec3 vA, vB, vC;
  #else
  attribute float _thick;
  #endif
  void main(){
    vP = position; vPN = normal;
    vec4 c = instanceMatrix * vec4(position,1.); vCube = c.xyz;
    vec4 v = viewMatrix * modelMatrix * c; float s = length(modelMatrix[0].xyz);
    #ifdef CAP
    vA = aA; vB = aB; vC = aC; vD = vec3(0.);
    #else
    vD = vec3(_thick * 7.97, (v.z - (viewMatrix * modelMatrix * instanceMatrix * vec4(MID, 1.)).z) / (s * 13.), (v.z - (viewMatrix * modelMatrix)[3].z) / (s * 46.)); // plastic under this point; how near, in the piece and in the cube
    #endif
    vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vV = -v.xyz; gl_Position = projectionMatrix * v;
  }`,
  fragmentShader: /* glsl */ `
  layout(location=0) out vec4 oSolid; layout(location=1) out vec4 oBend; layout(location=2) out vec4 oSpec;
  centroid varying vec3 vN, vV, vCube, vP, vPN; centroid varying vec3 vD;
  #ifdef CAP
  varying vec3 vA, vB, vC;
  #endif
  uniform float uXray, uClosed, uAmt; uniform sampler2D tStudio; uniform mat3 uViewInv;
  vec3 studioAt(vec3 d, float lod){ return textureLod(tStudio, vec2(atan(d.z, d.x) * .15915494 + .5, asin(clamp(d.y, -1., 1.)) * .31830989 + .5), lod).rgb; }
  ${LENS}
  // fish scales engraved in the sliding faces: rows of shallow crescents, each cut deepest in the middle and running out at both ends. In mm
  float scales(vec2 p, float px){
    float row = floor(p.y / 1.7), h = 0.;
    for (float k = 0.; k < 2.; k++) {
      float r = row - k; vec2 q = vec2(fract(p.x / 3.1 + mod(r, 2.) * .5) - .5, p.y - r * 1.7);
      float x = q.x / .47, y = .35 + 1.25 * x * x, d = abs(q.y - y) / sqrt(1. + 2.9 * x * x), w = max(.17, px * 1.1);
      h = max(h, smoothstep(w, 0., d) * (1. - smoothstep(.45, 1., abs(x))) * .17 / w);
    }
    return h;
  }
  void main(){
    oSolid = vec4(0.);
    #ifdef CAP
    float scan = vCube.x - vCube.z * .3 - uXray; if (scan > 0.) discard;
    #else
    if (uAmt < .01) discard;
    #endif
    vec3 V = normalize(vV), N = normalize(vN); float side = gl_FrontFacing ? 1. : -1.; N *= side; float cut = 0.;
    #ifdef SCALES
    vec3 in3 = -vPN; float hi = max(in3.x, max(in3.y, in3.z)); vec3 q3 = in3.x >= hi ? vP.xyz : in3.y >= hi ? vP.yzx : vP.zxy; vec2 sp = q3.yz;
    float on = smoothstep(.96, .995, hi) * smoothstep(9.9, 9.7, q3.x) * smoothstep(3., 3.5, length(sp - 22.6)) * smoothstep(12.2, 13., min(sp.x, sp.y)) * smoothstep(26.3, 25.7, max(sp.x, sp.y));
    float mm = max(length(dFdx(sp)), length(dFdy(sp))); on *= 1. - smoothstep(.25, .7, mm);
    if (on > .01) {
      vec3 dx = dFdx(vV), dy = dFdy(vV); vec2 dpx = dFdx(sp), dpy = dFdy(sp); float h = scales(sp, mm); cut = h * on;
      vec2 gh = (vec2(scales(sp + vec2(.04, 0.), mm), scales(sp + vec2(0., .04), mm)) - h) / .04 * on;
      vec3 r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); N = normalize(abs(det) * N + sign(det) * (dot(gh, dpx) * r1 + dot(gh, dpy) * r2) * .10);
    }
    #endif
    float nv = clamp(dot(N, V), 0., 1.), g = 1. - nv, g2 = g*g, g5 = g2*g2*g;
    // widen the reflection where the surface curves faster than the pixels can follow
    float lod = clamp(log2(max(length(fwidth(N)) * 90., 1.)), .3, 6.);
    vec3 Nw = uViewInv * N, s = min(studioAt(uViewInv * reflect(-V, N), lod), vec3(4.6)) * (.045 + .95 * g5);
    float depth = 27.75 - max(abs(vCube.x), max(abs(vCube.y), abs(vCube.z)));
    float ao = mix(1., exp(-max(depth, 0.) * .13), uClosed) * uAmt, dim = uClosed * (1. - exp(-max(depth, 0.) * .3));
    float lens = lensOf(vV.z); const vec3 HAZE = vec3(.43,.44,.47); // light every wall scatters
    #ifndef CAP
    float near = smoothstep(-1., .9, vD.y), front = near * (side > 0. ? 1. : .55), w = mix(.22, 1., front) * mix(.24, 1., smoothstep(-.85, .2, vD.z));
    float path = min(vD.x, 6.) * .5 / sqrt(1. - (1. - nv * nv) / 2.25), rim = g2 * g; // half the wall on the way in, half on the way out, bent as plastic bends light
    float lit = .5 + .5 * dot(Nw, vec3(-.45, .8, .4)); // lit from above, like everything else on the table
    oBend = vec4(N.xy * (.16 + .85 * g) * side * mix(.35, 1.25, front), lens * .2, .2) * uAmt;
    // a clear edge shows as a dark line with a bright one inside it: light that comes in there never makes it to the eye, and light from the side does
    float line = smoothstep(.45, .8, g) * smoothstep(1., .84, g);
    oSpec = vec4(s * ao * w * (side > 0. ? 2.6 : .7) + HAZE * ((.012 + .040 * path) * (.25 + 1.1 * lit) + .46 * line * (.3 + lit) + .10 * rim + .30 * cut) * ao * w, (path * .13 + g5 * g * 2.4 * w + rim * .5 * w + .03 + cut * .2 * w + .6 * dim) * uAmt);
    #else
    vec3 lp = vP; vec3 tint = CAP == 1 ? vA : (lp.x >= lp.y && (CAP == 2 || lp.x >= lp.z)) ? vA : (CAP == 2 || lp.y >= lp.z) ? vB : vC;
    oBend = vec4(N.xy * .30 * g * side, lens * .08, .08);
    oSpec = vec4((s * 1.3 + tint * (.035 + .42 * g2) + vec3(.8,.93,1.) * exp(-scan * scan * .35) * .8) * .8 + HAZE * (.006 + .05 * g2), g2 * g * .5 + .03);
    #endif
  }`,
}

export const compositeMat = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tA, tB, tSolid, tBend, tSpec, tShade; uniform vec2 uShade;
  uniform vec3 bgA, toneA, accA, bgB, toneB, accB;
  uniform vec2 uRes, uOrg, uSize, uMag, uHub; uniform float uT, uVert, uField, uFieldB, uTime, uFade, uDpr, uCalm, uShadow, uFlash, uLampOn, uClosed; uniform vec2 uShift;
  uniform vec3 uRow, uCol, uSlice;
  float needles(vec2 frag, out float hot){
    float cell = 46. * uDpr; vec2 id = floor(frag / cell), p = (fract(frag / cell) - .5) * cell, c = (id + .5) * cell;
    vec2 r = (c - uMag) / (190. * uDpr); float l = length(r) + .12; vec2 rn = r / l, m = vec2(0., 1.);
    vec2 B = (3. * dot(m, rn) * rn - m) / (l*l*l);
    vec2 h = (c - uHub) / (430. * uDpr); float hl = length(h) + .2; vec2 hn = h / hl, hm = vec2(sin(uTime*.35), cos(uTime*.35));
    B += (3. * dot(hm, hn) * hn - hm) / (hl*hl*hl);
    vec2 d = normalize(B); float w = 1.9 * uDpr, len = cell * .33;
    vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));
    float taper = w * (1. - .55 * abs(q.x) / len);
    float s = max(abs(q.x) - len, abs(q.y) - taper);
    hot = step(0., q.x) * smoothstep(1.7, .25, length(r));
    return 1. - smoothstep(-.7, .7, s);
  }
  vec3 board(vec2 uv, float which){
    vec2 q = uv;
    int ci = int(clamp(floor(uv.x * 3.), 0., 2.)), ri = int(clamp(floor((1. - uv.y) * 3.), 0., 2.));
    q.y = fract(q.y + uCol[ci]); q.x = fract(q.x + uRow[ri]);
    vec4 k = which < .5 ? textureLod(tA, q, 0.) : textureLod(tB, q, 0.);
    vec3 bg = which < .5 ? bgA : bgB, tone = which < .5 ? toneA : toneB, acc = which < .5 ? accA : accB;
    vec3 c = mix(mix(bg, tone, k.r), acc, k.g);
    float f = which < .5 ? uField : uFieldB;
    if (f > .001) { float hot; float n = needles(uv * uRes, hot); c = mix(c, mix(tone * .82, vec3(1.), hot), n * f); }
    return c;
  }
  // The page is itself a cube: thirds of the screen turn like layers, in true orthographic projection.
  vec3 page(vec2 uv){
    float a = uVert > .5 ? uv.x : 1. - uv.y;
    int i = int(clamp(floor(a * 3.), 0., 2.)); float t = uSlice[i];
    if (t <= .0005) return board(uv, 0.); if (t >= .9995) return board(uv, 1.);
    if (uCalm > .5) return mix(board(uv, 0.), board(uv, 1.), t);
    float th = t * 1.5707963, c = cos(th), s = sin(th);
    float x = (uVert > .5 ? uv.y : uv.x) * 2. - 1., e = c - s;
    bool first = x < e; float u = first ? (x + s) / c : (x - c) / s; u = u * .5 + .5;
    vec2 q = uVert > .5 ? vec2(uv.x, u) : vec2(u, uv.y);
    float shade = first ? mix(1., .62, s) : mix(1., .62, c);
    float edge = abs(x - e) * uRes.x * .5 / uDpr; shade *= mix(.8, 1., smoothstep(0., 5., edge));
    float g = fract(a * 3.); float seam = min(g, 1. - g) * (uVert > .5 ? uRes.x : uRes.y) / 3. / uDpr;
    shade *= mix(1., mix(.72, 1., smoothstep(0., 7., seam)), sin(t * 3.14159));
    return board(clamp(q, 0., 1.), first ? 0. : 1.) * shade;
  }
  void main(){
    // the cube's buffers cover a window of the screen; far enough from it there is only page
    vec2 at = (gl_FragCoord.xy - uOrg) / uSize, k = uRes / uSize, lr = (gl_FragCoord.xy - uMag) / uRes.y; float lamp = 1. + .20 * uLampOn * exp(-dot(lr, lr) * 6.);
    vec2 out2 = abs(at - .5); if (any(greaterThan(out2, .5 + (.09 * uRes.y + 256.) / uSize))) { gl_FragColor = vec4(mix(page(vUv) * lamp, vec3(1.), uFlash), 1.);
      #include <colorspace_fragment>
      return; }
    vec4 bend = vec4(0.), spec = bend, here = bend; if (max(out2.x, out2.y) < .5) { bend = textureLod(tBend, at, 0.); spec = textureLod(tSpec, at, 0.); here = textureLod(tSolid, at, 0.); }
    vec2 px = vec2(uRes.y / uRes.x, 1.);
    vec2 off = -bend.xy / (1. + .30 * length(bend.xy)) * .019 * px;
    float layers = max(bend.a - here.a, 0.) * 5., cover = smoothstep(0., .5, layers);
    // light scatters a little in every wall it crosses, so what sits behind several of them softens
    float fog = clamp(layers * .34 - .1, 0., 2.4) * (1. - uClosed); off *= 1. - .85 * uClosed; // shut, you only see slivers: keep them crisp and dark
    vec4 sR = here, sG = sR, sB = sR; vec3 bd;
    if (cover > .001) {
      sR = textureLod(tSolid, at + off * k * .35, fog); sG = textureLod(tSolid, at + off * k * .385, fog); sB = textureLod(tSolid, at + off * k * .42, fog);
      bd = vec3(page(vUv + off).r, page(vUv + off * 1.07).g, page(vUv + off * 1.14).b);
    } else bd = page(vUv);
    // the lamp in your hand lights the page as well, and pushes the shadow away from itself
    bd *= lamp;
    vec2 z = uRes / uShade, so = (vUv + (vec2(-.012, .034) - uShift) * px) * z;
    float sh = textureLod(tShade, so, .5).r * .3 + textureLod(tShade, so + vec2(-.006,.014) * z, 2.).r * .4 + textureLod(tShade, so + vec2(-.01,.026) * z, 3.).r * .3;
    bd *= 1. - .46 * sh * uShadow;
    vec3 c = bd * (1. - sG.a) + vec3(sR.r, sG.g, sB.b);
    float thick = spec.a; c *= exp(-thick * vec3(.50, .47, .43)); // a faint smoke, deeper where there is more of it
    vec3 haze = mix(vec3(.52,.53,.56), bgA, .25); c = mix(c, haze * mix(1., .16, uClosed), .22 * (1. - exp(-thick * .5)));
    // roll the stacked highlights off so dense areas keep their shape instead of burning out
    vec3 gl = spec.rgb / (1. + max(layers - 6., 0.) * .075); gl = 1. - exp(-gl);
    c = c + gl * (1. - .55 * c);
    c = mix(c, vec3(1.), uFlash);
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`,
}

// Lens blur. Pieces spread over what is behind them by their own circle of confusion; the flat page stays sharp.
export const dofMat = {
  vertexShader: compositeMat.vertexShader,
  fragmentShader: /* glsl */ `
  layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
  varying vec2 vUv; uniform sampler2D tSolid, tBend, tSpec; uniform vec2 uOrg, uSize; uniform float uDof, uDpr;
  // signed blur radius in pixels (minus = nearer than focus), averaged with the same coverage as the colour; w = how much is there at all
  vec2 lens(vec4 b){ vec2 l = b.ba; return vec2(l.r / max(l.g, .001) * uDof * uDpr, clamp(l.g * 2.5, 0., 1.)); }
  void main(){
    vec4 c1 = textureLod(tBend, vUv, 0.); vec2 me = lens(c1), px = 1. / uSize; float R = abs(me.x) * me.y;
    for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 d = vec2(cos(a), sin(a)); for (float q = 4.; q < 14.; q += 4.5) { vec2 l = lens(textureLod(tBend, vUv + d * px * q * uDpr, 0.)); R = max(R, abs(l.x) * l.y); } }
    vec4 c0 = textureLod(tSolid, vUv, 0.), c2 = textureLod(tSpec, vUv, 0.);
    if (R < .75) { o0 = c0; o1 = c1; o2 = c2; return; }
    vec4 a0 = c0, a1 = c1, a2 = c2; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uOrg, vec2(.06711056, .00583715)))) * 6.283 / 6.;
    float mine = mix(1e3, abs(me.x), me.y), deep = mix(1e3, me.x, me.y);
    for (int i = 0; i < TAPS; i++) {
      float r = sqrt((float(i) + .5) / float(TAPS)) * R, a = float(i) * 2.39996 + j; vec2 uv = vUv + vec2(cos(a), sin(a)) * r * px; vec4 b = textureLod(tBend, uv, 0.); vec2 l = lens(b);
      // a tap reaches this pixel if it is blurred that far, or if this pixel is itself blurred enough to see round
      float behind = smoothstep(.0, 1.5, mix(1e3, l.x, l.y) - deep), reach = mix(abs(l.x) * l.y, min(mine, mix(1e3, abs(l.x), l.y)), behind);
      if (me.y < .01 && l.y < .01) reach = 0.;
      float k = smoothstep(r - 1.2 * uDpr, r + .8 * uDpr, reach);
      if (k > 0.) { a0 += mix(c0, textureLod(tSolid, uv, 0.), k); a1 += mix(c1, b, k); a2 += mix(c2, min(textureLod(tSpec, uv, 0.), vec4(4., 4., 4., 99.)), k); } else { a0 += c0; a1 += c1; a2 += c2; }
    }
    float w = float(TAPS) + 1.; o0 = a0 / w; o1 = a1 / w; o2 = a2 / w;
  }`,
}

// The cube's silhouette over the whole screen at 1/16 size: its own mipmaps make the soft shadow, so the big buffers need no empty border.
export const shadeMat = {
  vertexShader: `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `uniform sampler2D tSolid; uniform vec2 uOrg; layout(location=0) out vec4 o;
  void main(){ ivec2 p = ivec2(gl_FragCoord.xy) - ivec2(uOrg / 16. + .5), s = textureSize(tSolid, 4); bool on = all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, s)); o = vec4(on ? texelFetch(tSolid, p, 4).a : 0.); }`,
}

// Last touch: finds the stair-steps multisampling cannot see (edges seen through bent plastic, engraved lines) and walks along each one to smooth it. After FXAA by Timothy Lottes.
export const edgeMat = {
  depthTest: false, depthWrite: false, vertexShader: compositeMat.vertexShader,
  fragmentShader: /* glsl */ `
  varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uRes, uOrg, uSize;
  float lum(vec3 c){ return sqrt(dot(c, vec3(.299, .587, .114))); }
  float at(vec2 p){ return lum(textureLod(tPic, p, 0.).rgb); }
  vec3 smoothed(){
    vec2 px = 1. / uRes; vec3 c = textureLod(tPic, vUv, 0.).rgb; vec2 w = abs((gl_FragCoord.xy - uOrg) / uSize - .5); if (max(w.x, w.y) > .5) return c;
    float m = lum(c), n = at(vUv + vec2(0., px.y)), s = at(vUv - vec2(0., px.y)), e = at(vUv + vec2(px.x, 0.)), o = at(vUv - vec2(px.x, 0.));
    float hi = max(m, max(max(n, s), max(e, o))), lo = min(m, min(min(n, s), min(e, o))), range = hi - lo; if (range < max(.035, hi * .09)) return c;
    float ne = at(vUv + px), sw = at(vUv - px), nw = at(vUv + px * vec2(-1., 1.)), se = at(vUv + px * vec2(1., -1.));
    float eh = abs(nw + sw - 2. * o) + abs(n + s - 2. * m) * 2. + abs(ne + se - 2. * e), ev = abs(nw + ne - 2. * n) + abs(o + e - 2. * m) * 2. + abs(sw + se - 2. * s);
    bool flat_ = ev >= eh; float a = flat_ ? s : o, b = flat_ ? n : e, ga = abs(a - m), gb = abs(b - m); bool low = ga >= gb; float grad = .25 * max(ga, gb), stepLen = flat_ ? px.y : px.x, mid;
    if (low) { stepLen = -stepLen; mid = .5 * (a + m); } else mid = .5 * (b + m);
    vec2 p = vUv, dir = flat_ ? vec2(px.x, 0.) : vec2(0., px.y); if (flat_) p.y += stepLen * .5; else p.x += stepLen * .5;
    vec2 p1 = p - dir, p2 = p + dir; float l1 = at(p1) - mid, l2 = at(p2) - mid; bool d1 = abs(l1) >= grad, d2 = abs(l2) >= grad;
    for (int i = 1; i < 11 && !(d1 && d2); i++) { float q = i < 5 ? 1. : i < 8 ? 2. : 4.; if (!d1) { p1 -= dir * q; l1 = at(p1) - mid; d1 = abs(l1) >= grad; } if (!d2) { p2 += dir * q; l2 = at(p2) - mid; d2 = abs(l2) >= grad; } }
    float r1 = flat_ ? vUv.x - p1.x : vUv.y - p1.y, r2 = flat_ ? p2.x - vUv.x : p2.y - vUv.y; bool one = r1 < r2; float off = .5 - min(r1, r2) / (r1 + r2);
    if (((one ? l1 : l2) < 0.) == (m < mid)) off = 0.;
    float av = (2. * (n + s + e + o) + ne + nw + se + sw) / 12., sub = smoothstep(0., 1., clamp(abs(av - m) / range, 0., 1.)); off = max(off, sub * sub * .6);
    return textureLod(tPic, vUv + (flat_ ? vec2(0., off * stepLen) : vec2(off * stepLen, 0.)), 0.).rgb;
  }
  void main(){ gl_FragColor = vec4(smoothed(), 1.);
    #include <colorspace_fragment>
  }`,
}
