// Original procedural sky, not an Apple asset. Low-resolution GPU volume, composited under text.
// Each cloud bank has its own world scale, advection and light extinction.
// Motion rates are art-directed, not meteorological wind measurements.
const fragment = `precision highp float;
uniform sampler2D noiseLut;uniform vec2 size;uniform float time;uniform float night;uniform float kind;uniform float samples;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 uv=i.xy+vec2(37.,17.)*i.z+f.xy;vec2 rg=texture2D(noiseLut,(uv+.5)/256.).rg;return mix(rg.r,rg.g,f.z);}
float fbm(vec3 p){return noise(p)*.53+noise(p*2.07+5.)*.27+noise(p*4.21+11.)*.13+noise(p*8.4+17.)*.07;}
float density(vec3 p,float cover){float shape=fbm(p);return smoothstep(.56-cover*.10,.65-cover*.10,shape);}
vec4 cloudBank(vec2 uv,float aspect,float layer,float cover){
 float scale=mix(6.0,2.5,layer),speed=mix(.006,.024,layer);
 float center=mix(.82,.08,layer),spread=mix(.13,.25,layer);
 float band=exp(-pow((uv.y-center)/spread,2.));
 vec3 base=vec3((uv.x-.5)*aspect*scale-time*speed,uv.y*scale*1.8,layer*19.);
 base.xy+=vec2(layer*8.7,layer*13.1);vec4 sum=vec4(0.);
 for(int i=0;i<7;i++){
  if(float(i)>=samples)break;
  vec3 p=base+vec3(.035,-.018,.14)*float(i)*(7./samples);float d=density(p,cover)*band;
  float shadow=density(p+vec3(-.24,.30,-.13),cover)*.85+density(p+vec3(-.48,.60,-.26),cover)*.5;
  float transmission=exp(-shadow*2.9);
  vec3 dark=mix(vec3(.32,.43,.57),vec3(.12,.17,.28),night);
  vec3 light=mix(vec3(1.,.97,.91),vec3(.48,.58,.74),night);
  vec3 c=mix(dark,light,.17+transmission*.83);
  c+=mix(vec3(.10,.08,.04),vec3(.02,.04,.08),night)*pow(1.-d,3.)*transmission;
  if(kind>2.5&&kind<4.5)c*=.71;
  float alpha=min(.96,d*mix(.46,.64,layer)*(7./samples));sum.rgb+=(1.-sum.a)*c*alpha;sum.a+=(1.-sum.a)*alpha;
 }
 vec3 haze=mix(vec3(.58,.73,.86),vec3(.12,.20,.34),night);
 sum.rgb=mix(sum.rgb,haze*sum.a,(1.-layer)*.48);sum*=mix(.68,.97,layer);return sum;
}
float stars(vec2 uv,float aspect,float resolution,float threshold){vec2 grid=uv*vec2(resolution*aspect,resolution),cell=floor(grid);float seed=hash(vec3(cell,resolution));vec2 point=vec2(hash(vec3(cell,2.)),hash(vec3(cell,7.)))*.7+.15;float r=length(fract(grid)-point);return (1.-smoothstep(.015,.17,r))*step(threshold,seed)*(.6+.4*sin(time*.18+seed*83.));}
void main(){vec2 uv=gl_FragCoord.xy/size;float aspect=size.x/size.y;
 vec2 lightPos=mix(vec2(.23,1.02),vec2(.81,.73),night);vec2 q=(uv-lightPos)*vec2(aspect,1.);float r=length(q);
 vec3 day=mix(vec3(.53,.75,.87),vec3(.07,.30,.61),pow(uv.y,.72));
 day+=vec3(.50,.40,.25)*exp(-r*r*5.)*.55;
 float shafts=pow(max(0.,cos(atan(q.y,q.x)*9.+.4)),18.);
 day+=vec3(.14,.12,.08)*shafts*exp(-r*3.)*.18;
 day+=vec3(1.,.88,.64)*exp(-r*r*100.)*.65;
 day+=vec3(1.,.96,.86)*exp(-pow(r/.014,2.))*.6;
 vec3 dark=mix(vec3(.10,.21,.32),vec3(.008,.019,.060),pow(uv.y,.6));
 dark+=vec3(.06,.10,.20)*exp(-r*r*9.);
 float moon=(1.-smoothstep(.019,.022,r));vec2 mq=q/.022;float normal=sqrt(max(0.,1.-dot(mq,mq)));float lit=clamp(dot(vec3(mq,normal),normalize(vec3(-.4,.25,.75))),.0,1.);
 dark+=vec3(.60,.70,.87)*moon*(.3+.7*lit)*( .90+.10*noise(vec3(mq*8.,5.)));
 dark+=vec3(.5,.63,.81)*(stars(uv,aspect,87.,.988)+stars(uv,aspect,43.,.987)*.7)*smoothstep(.10,.5,uv.y);
 vec3 sky=mix(day,dark,night);
 if(kind<.5){
  // Fine high-altitude veils, not cumulus or a photo overlay, keep clear skies open.
  float veil=fbm(vec3(uv.x*3.3+time*.010,uv.y*19.+sin(uv.x*5.)*.8,9.));
  veil=smoothstep(.59,.73,veil)*smoothstep(.3,.95,uv.y)*.24;
  sky=mix(sky,mix(vec3(.88,.94,1.),vec3(.25,.34,.48),night),veil);
 }
 if(kind>.5&&kind<5.5){
  float cover=kind<1.5?.36:kind<2.5?.85:1.;
  if(kind>1.5)sky=mix(sky,mix(vec3(.36,.47,.59),vec3(.035,.065,.12),night),.72);
  for(int bank=0;bank<3;bank++){vec4 cloud=cloudBank(uv,aspect,float(bank)*.5,cover);sky=sky*(1.-cloud.a)+cloud.rgb;}
 }
 if(kind>5.5&&kind<6.5){float mist=fbm(vec3(uv*vec2(2.,5.)+vec2(time*.0018,0.),.7));sky=mix(sky,mix(vec3(.60,.69,.75),vec3(.17,.24,.32),night),.65+mist*.2);}
 if(kind>6.5)sky=mix(vec3(.15,.23,.31),vec3(.07,.11,.18),uv.y);
 sky*=1.-.12*pow(abs(uv.x-.5)*2.,2.);sky+=vec3((hash(vec3(gl_FragCoord.xy,1.))-.5)/255.);
 gl_FragColor=vec4(sky,1.);}`;
export function skyRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      throw Error("sky shader unavailable");
    }
    return s;
  };
  let vertex: WebGLShader, frag: WebGLShader;
  try {
    vertex = shader(
      gl.VERTEX_SHADER,
      "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}",
    );
    frag = shader(gl.FRAGMENT_SHADER, fragment);
  } catch {
    return null;
  }
  const program = gl.createProgram()!;
  gl.attachShader(program, vertex);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const p = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const data = new Uint8Array(256 * 256 * 4),
    values = new Uint8Array(256 * 256);
  let seed = 13579;
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    values[i] = (seed >>> 24) & 255;
  }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const k = (y * 256 + x) * 4;
      data[k] = values[y * 256 + x];
      data[k + 1] = values[((y + 17) % 256) * 256 + ((x + 37) % 256)];
      data[k + 3] = 255;
    }
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    256,
    256,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    data,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.uniform1i(gl.getUniformLocation(program, "noiseLut"), 0);
  gl.uniform1f(
    gl.getUniformLocation(program, "samples"),
    matchMedia("(pointer:coarse)").matches ? 5 : 7,
  );
  const locations = Object.fromEntries(
    ["size", "time", "night", "kind"].map((n) => [
      n,
      gl.getUniformLocation(program, n),
    ]),
  );
  return {
    draw(w: number, h: number, t: number, night: boolean, kind: number) {
      gl.viewport(0, 0, w, h);
      gl.uniform2f(locations.size, w, h);
      gl.uniform1f(locations.time, t);
      gl.uniform1f(locations.night, night ? 1 : 0);
      gl.uniform1f(locations.kind, kind);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    destroy() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(frag);
    },
  };
}
