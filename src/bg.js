// Contour-field background: layered value noise drawn as thin iso-lines in WebGL.
// Colours are read from the CSS palette (--bg, --fg), never typed here.
// Reduced motion: one static frame, no timers, no pointer or scroll listeners.
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const rgb = (name, fallback) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = /^#([0-9a-f]{6})$/i.exec(v);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function startBackground(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl) return false;

  const vs = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const fs = `precision mediump float;
uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uScroll;uniform vec3 uBg;uniform vec3 uFg;
float hash(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.5);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(7.1,3.7);a*=.5;}return v;}
void main(){
  float s=min(uRes.x,uRes.y);
  vec2 p=(gl_FragCoord.xy-.5*uRes)/s;
  p.y+=uScroll*.3;
  vec2 m=(uMouse-.5)*uRes/s;
  float pull=exp(-7.*dot(p-m,p-m));
  float t=uTime*.03;
  float h=fbm(p*1.8+vec2(t,-t*.7)+fbm(p*1.1-t)*1.4)+pull*.06;
  float bands=h*20.;
  float w=1.4*20./s;
  float d=.5-abs(fract(bands)-.5);
  float line=1.-smoothstep(0.,w,d);
  float major=1.-smoothstep(0.,w*1.6,(.5-abs(fract(bands/5.)-.5))*5.);
  float vign=smoothstep(1.3,.2,length(p*vec2(.8,1.)));
  vec3 col=uBg+uFg*(line*.04+major*.07)*vign+uFg*pull*.02;
  gl_FragColor=vec4(col,1.);
}`;
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  } catch { return false; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  const uRes = U("uRes"), uTime = U("uTime"), uMouse = U("uMouse"), uScroll = U("uScroll");
  gl.uniform3fv(U("uBg"), rgb("--bg", [0.075, 0.075, 0.075]));
  gl.uniform3fv(U("uFg"), rgb("--fg", [0.94, 0.94, 0.94]));

  const size = () => {
    const k = Math.min(devicePixelRatio || 1, 1.5) * (innerWidth < 768 ? 0.6 : 0.75);
    canvas.width = Math.round(innerWidth * k);
    canvas.height = Math.round(innerHeight * k);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
  };
  const m = { x: 0.5, y: 0.7, tx: 0.5, ty: 0.7 };
  const t0 = performance.now();
  const draw = (time) => {
    gl.uniform1f(uTime, time);
    gl.uniform2f(uMouse, m.x, m.y);
    gl.uniform1f(uScroll, scrollY / innerHeight);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  size();
  if (reduce) {
    draw(12);
    addEventListener("resize", () => { size(); draw(12); });
    return true;
  }
  addEventListener("resize", size);
  addEventListener("pointermove", (e) => { m.tx = e.clientX / innerWidth; m.ty = 1 - e.clientY / innerHeight; }, { passive: true });
  const loop = () => {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    m.x += (m.tx - m.x) * 0.04;
    m.y += (m.ty - m.y) * 0.04;
    draw((performance.now() - t0) / 1000);
  };
  loop();
  return true;
}
