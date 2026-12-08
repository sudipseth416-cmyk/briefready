import { useEffect, useRef } from 'react'

interface HeroProps {
  trustBadge?: { text: string; icons?: string[] }
  headline: { line1: string; line2: string }
  subtitle: string
  buttons?: {
    primary?: { text: string; onClick?: () => void }
    secondary?: { text: string; onClick?: () => void }
  }
  className?: string
}

class PointerHandler {
  private active = false
  private pointers = new Map<number, number[]>()
  private lastCoords = [0, 0]
  private moves = [0, 0]
  private readonly element: HTMLCanvasElement
  private scale: number

  constructor(element: HTMLCanvasElement, scale: number) {
    this.element = element
    this.scale = scale
    element.addEventListener('pointerdown', this.handleDown)
    element.addEventListener('pointerup', this.handleUp)
    element.addEventListener('pointerleave', this.handleLeave)
    element.addEventListener('pointermove', this.handleMove)
  }

  private map = (x: number, y: number) => [x * this.scale, this.element.height - y * this.scale]
  private handleDown = (event: PointerEvent) => { this.active = true; this.pointers.set(event.pointerId, this.map(event.clientX, event.clientY)) }
  private handleUp = (event: PointerEvent) => { this.lastCoords = this.first; this.pointers.delete(event.pointerId); this.active = this.pointers.size > 0 }
  private handleLeave = (event: PointerEvent) => { this.lastCoords = this.first; this.pointers.delete(event.pointerId); this.active = this.pointers.size > 0 }
  private handleMove = (event: PointerEvent) => { if (!this.active) return; this.lastCoords = [event.clientX, event.clientY]; this.pointers.set(event.pointerId, this.map(event.clientX, event.clientY)); this.moves = [this.moves[0] + event.movementX, this.moves[1] + event.movementY] }

  get count() { return this.pointers.size }
  get first() { return this.pointers.values().next().value || this.lastCoords }
  get coords() { return this.pointers.size ? Array.from(this.pointers.values()).flat() : [0, 0] }
  get move() { return this.moves }
  destroy() { this.element.removeEventListener('pointerdown', this.handleDown); this.element.removeEventListener('pointerup', this.handleUp); this.element.removeEventListener('pointerleave', this.handleLeave); this.element.removeEventListener('pointermove', this.handleMove) }
}

class WebGLRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private program: WebGLProgram | null = null
  private vertexShader: WebGLShader | null = null
  private fragmentShader: WebGLShader | null = null
  private buffer: WebGLBuffer | null = null
  private readonly vertices = [-1, 1, -1, -1, 1, 1, 1, -1]
  private mouseMove = [0, 0]
  private mouseCoords = [0, 0]
  private pointerCoords = [0, 0]
  private pointerCount = 0

  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.gl = canvas.getContext('webgl2')! }
  private compile(shader: WebGLShader, source: string) { const { gl } = this; gl.shaderSource(shader, source); gl.compileShader(shader); if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader compilation failed') }
  setup() { const { gl } = this; this.vertexShader = gl.createShader(gl.VERTEX_SHADER); this.fragmentShader = gl.createShader(gl.FRAGMENT_SHADER); if (!this.vertexShader || !this.fragmentShader) throw new Error('Unable to create shader'); this.compile(this.vertexShader, '#version 300 es\nprecision highp float;\nin vec4 position;\nvoid main(){gl_Position=position;}'); this.compile(this.fragmentShader, defaultShaderSource); this.program = gl.createProgram(); if (!this.program) throw new Error('Unable to create shader program'); gl.attachShader(this.program, this.vertexShader); gl.attachShader(this.program, this.fragmentShader); gl.linkProgram(this.program); if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) || 'Shader linking failed') }
  init() { const { gl, program } = this; if (!program) return; this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.vertices), gl.STATIC_DRAW); const position = gl.getAttribLocation(program, 'position'); gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0) }
  updateScale() { this.gl.viewport(0, 0, this.canvas.width, this.canvas.height) }
  updateMove(value: number[]) { this.mouseMove = value }
  updateMouse(value: number[]) { this.mouseCoords = value }
  updatePointerCoords(value: number[]) { this.pointerCoords = value }
  updatePointerCount(value: number) { this.pointerCount = value }
  render(now: number) { const { gl, program } = this; if (!program) return; gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); const resolution = gl.getUniformLocation(program, 'resolution'); const time = gl.getUniformLocation(program, 'time'); const move = gl.getUniformLocation(program, 'move'); const touch = gl.getUniformLocation(program, 'touch'); const pointerCount = gl.getUniformLocation(program, 'pointerCount'); const pointers = gl.getUniformLocation(program, 'pointers'); if (resolution) gl.uniform2f(resolution, this.canvas.width, this.canvas.height); if (time) gl.uniform1f(time, now * 1e-3); if (move) gl.uniform2f(move, this.mouseMove[0], this.mouseMove[1]); if (touch) gl.uniform2f(touch, this.mouseCoords[0], this.mouseCoords[1]); if (pointerCount) gl.uniform1i(pointerCount, this.pointerCount); if (pointers) gl.uniform2fv(pointers, new Float32Array(this.pointerCoords)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
  reset() { const { gl } = this; if (this.program) gl.deleteProgram(this.program); if (this.vertexShader) gl.deleteShader(this.vertexShader); if (this.fragmentShader) gl.deleteShader(this.fragmentShader); if (this.buffer) gl.deleteBuffer(this.buffer); this.program = null }
}

function useShaderBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationFrameRef = useRef<number | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !canvas.getContext('webgl2')) return
    const renderer = new WebGLRenderer(canvas)
    const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
    const pointers = new PointerHandler(canvas, scale)
    try { renderer.setup(); renderer.init() } catch { pointers.destroy(); return }
    const resize = () => { canvas.width = Math.max(1, Math.floor(canvas.clientWidth * scale)); canvas.height = Math.max(1, Math.floor(canvas.clientHeight * scale)); renderer.updateScale() }
    const loop = (now: number) => { renderer.updateMouse(pointers.first); renderer.updatePointerCount(pointers.count); renderer.updatePointerCoords(pointers.coords); renderer.updateMove(pointers.move); renderer.render(now); animationFrameRef.current = requestAnimationFrame(loop) }
    resize(); window.addEventListener('resize', resize); animationFrameRef.current = requestAnimationFrame(loop)
    return () => { window.removeEventListener('resize', resize); pointers.destroy(); if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current); renderer.reset() }
  }, [])
  return canvasRef
}

export default function AnimatedShaderHero({ trustBadge, headline, subtitle, buttons, className = '' }: HeroProps) {
  const canvasRef = useShaderBackground()
  return <div className={`shader-hero ${className}`}><canvas ref={canvasRef} className="shader-hero-canvas" aria-hidden="true" /><div className="shader-hero-content">{trustBadge && <div className="shader-trust-badge">{trustBadge.icons?.map((icon) => <span key={icon}>{icon}</span>)} {trustBadge.text}</div>}<div className="shader-copy"><h1>{headline.line1}<br /><em>{headline.line2}</em></h1><p>{subtitle}</p>{buttons && <div className="shader-actions">{buttons.primary && <button className="shader-primary" onClick={buttons.primary.onClick}>{buttons.primary.text}</button>}{buttons.secondary && <button className="shader-secondary" onClick={buttons.secondary.onClick}>{buttons.secondary.text}</button>}</div>}</div></div></div>
}

const defaultShaderSource = `#version 300 es
precision highp float;
out vec4 O;
uniform vec2 resolution;
uniform float time;
uniform vec2 move;
uniform vec2 touch;
uniform int pointerCount;
uniform vec2 pointers[10];
#define FC gl_FragCoord.xy
#define T time
#define R resolution
#define MN min(R.x,R.y)
float rnd(vec2 p){p=fract(p*vec2(12.9898,78.233));p+=dot(p,p+34.56);return fract(p.x*p.y);}
float noise(in vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);float a=rnd(i),b=rnd(i+vec2(1,0)),c=rnd(i+vec2(0,1)),d=rnd(i+1.);return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
float fbm(vec2 p){float t=.0,a=1.;mat2 m=mat2(1.,-.5,.2,1.2);for(int i=0;i<5;i++){t+=a*noise(p);p*=2.*m;a*=.5;}return t;}
float clouds(vec2 p){float d=1.,t=.0;for(float i=.0;i<3.;i++){float a=d*fbm(i*10.+p.x*.2+.2*(1.+i)*p.y+d+i*i+p);t=mix(t,d,a);d=a;p*=2./(i+1.);}return t;}
void main(){vec2 uv=(FC-.5*R)/MN,st=uv*vec2(2,1);vec3 col=vec3(0);float bg=clouds(vec2(st.x+T*.5,-st.y));uv*=1.-.3*(sin(T*.2)*.5+.5);for(float i=1.;i<12.;i++){uv+=.1*cos(i*vec2(.1+.01*i,.8)+i*i+T*.5+.1*uv.x);vec2 p=uv;float d=length(p);col+=.00125/d*(cos(sin(i)*vec3(1,2,3))+1.);float b=noise(i+p+bg*1.731);col+=.002*b/length(max(p,vec2(b*p.x*.02,p.y)));col=mix(col,vec3(bg*.25,bg*.137,bg*.05),d);}O=vec4(col,1);}`
