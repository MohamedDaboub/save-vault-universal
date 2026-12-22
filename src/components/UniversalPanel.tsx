import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { useTheme } from "@/lib/theme";
import { useI18n } from "@/lib/i18n";
import type { Edit } from "@/lib/api";
import type { EditorProps } from "@/pages/Editor";

type Frame = {
  tex: [number, number, number, [number, number] | null, string][];
  draws: [number, number[], number, string][];
  free: number[];
  sections: string[];
  edits: Edit[];
  entry: string | null;
  warning?: string;
  again: boolean;
};
const unpack = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Universal emits egui meshes in logical pixels, with premultiplied RGBA colours.
function renderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, alpha: false });
  if (!gl) throw Error("WebGL 2 indisponible");
  const program = gl.createProgram()!;
  const shaders = [
    `#version 300 es
 layout(location=0) in vec2 position;
 layout(location=1) in vec2 uv;
 layout(location=2) in vec4 color;
 uniform vec2 size;
 out vec2 coords; out vec4 tint;
 void main(){gl_Position=vec4((position/size*2.-1.)*vec2(1.,-1.),0.,1.); coords=uv;tint=color;}`,
    `#version 300 es
 precision highp float;
 in vec2 coords; in vec4 tint;
 uniform sampler2D atlas; out vec4 pixel;
 void main(){pixel=tint*texture(atlas,coords);}`,
  ];
  shaders.forEach((s, i) => {
    const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
    gl.shaderSource(shader, s);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || "WebGL");
  gl.useProgram(program);
  const size = gl.getUniformLocation(program, "size");
  const vertices = gl.createBuffer(),
    indices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 4 : 2, i === 2 ? gl.UNSIGNED_BYTE : gl.FLOAT, true, 20, i * 8);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const textures = new Map<number, WebGLTexture>();
  const release = (id: number) => {
    gl.deleteTexture(textures.get(id) ?? null);
    textures.delete(id);
  };
  return {
    dispose() {
      textures.forEach((_, id) => release(id));
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(indices);
      gl.deleteProgram(program);
    },
    paint(data: Frame, width: number, height: number, scale: number) {
      const w = Math.round(width * scale),
        h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, width, height);
      gl.disable(gl.SCISSOR_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      const target = gl.TEXTURE_2D;
      for (const [id, x, y, pos, encoded] of data.tex) {
        if (!textures.has(id)) textures.set(id, gl.createTexture()!);
        gl.bindTexture(target, textures.get(id)!);
        if (pos) gl.texSubImage2D(target, 0, ...pos, x, y, gl.RGBA, gl.UNSIGNED_BYTE, unpack(encoded));
        else {
          gl.texImage2D(target, 0, gl.RGBA, x, y, 0, gl.RGBA, gl.UNSIGNED_BYTE, unpack(encoded));
          gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        }
      }
      for (const [id, [l, t, r, b], end, buf] of data.draws) {
        const bytes = unpack(buf);
        gl.bindTexture(target, textures.get(id) ?? null);
        gl.bufferData(gl.ARRAY_BUFFER, bytes.subarray(0, end), gl.STREAM_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bytes.subarray(end), gl.STREAM_DRAW);
        gl.scissor(l * scale, h - b * scale, (r - l) * scale, (b - t) * scale);
        gl.drawElements(gl.TRIANGLES, (bytes.length - end) / 4, gl.UNSIGNED_INT, 0);
      }
      data.free.forEach(release);
    },
  };
}
export function UniversalPanel(props: EditorProps) {
  const { resolved, accent } = useTheme(),
    { lang } = useI18n();
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(props);
  latest.current = props;
  const [tabs, setTabs] = useState<string[]>([]),
    [section, select] = useState(""),
    [error, fail] = useState("");
  const wake = useRef(() => {}),
    active = useRef("");
  const revision = props.doc.revision;
  useEffect(() => {
    const canvas = ref.current!;
    let gpu: ReturnType<typeof renderer>;
    try {
      gpu = renderer(canvas);
    } catch (e) {
      fail(String(e));
      return;
    }
    let stopped = false,
      working = false,
      queued = 0,
      frames = 3,
      first = true;
    const events: Record<string, unknown>[] = [];
    function schedule() {
      if (stopped || working || queued) return;
      queued = requestAnimationFrame(draw);
    }
    wake.current = () => {
      frames = 3;
      schedule();
    };
    async function draw() {
      queued = 0;
      const width = canvas.clientWidth,
        height = canvas.clientHeight,
        scale = Math.max(1, Math.min(devicePixelRatio, 2));
      if (!width || !height || stopped) return;
      working = true;
      try {
        const reset = first
          ? Array.from(latest.current.edits.values(), (e) => ({ pointer: e.field.pointer, value: e.value }))
          : null;
        first = false;
        const request = {
          width,
          height,
          scale,
          dark: resolved === "dark",
          accent: getComputedStyle(document.documentElement)
            .getPropertyValue("--accent")
            .trim()
            .split(/\s+/)
            .map(Number),
          section: active.current,
          events: events.splice(0),
          reset,
        };
        const data = await invoke<Frame>("frame", { revision, request });
        if (stopped) return;
        gpu.paint(data, width, height, scale);
        setTabs((old) => (JSON.stringify(old) === JSON.stringify(data.sections) ? old : data.sections));
        for (const edit of data.edits) latest.current.change(edit.field, edit.value);
        if (data.warning) toast.warning(data.warning);
        if (data.entry && !data.edits.length && !latest.current.edits.size) latest.current.entry(data.entry);
        working = false;
        if (--frames > 0 || events.length || data.again) schedule();
      } catch (e) {
        if (!stopped) fail(String(e));
      }
    }
    const controller = new AbortController();
    function on<K extends keyof HTMLElementEventMap>(type: K, handler: (e: HTMLElementEventMap[K]) => void) {
      canvas.addEventListener(type, handler, { signal: controller.signal, passive: false });
    }
    const push = (input: Record<string, unknown>) => {
      events.push(input);
      wake.current();
    };
    on("pointermove", (e) => push({ kind: "move", x: e.offsetX, y: e.offsetY }));
    for (const type of ["pointerdown", "pointerup", "pointercancel"] as const)
      on(type, (e) => {
        const pressed = type === "pointerdown";
        if (pressed) {
          canvas.focus();
          canvas.setPointerCapture(e.pointerId);
        }
        push({
          kind: "button",
          x: e.offsetX,
          y: e.offsetY,
          secondary: e.button === 2,
          pressed,
          shift: e.shiftKey,
          ctrl: e.ctrlKey,
        });
      });
    on("pointerleave", () => push({ kind: "leave" }));
    on("contextmenu", (e) => e.preventDefault());
    on("wheel", (e) => {
      e.preventDefault();
      push({ kind: "wheel", x: e.deltaX, y: e.deltaY });
    });
    for (const type of ["keydown", "keyup"] as const)
      on(type, (e) => {
        if (e.ctrlKey && ["s", "o", "v"].includes(e.key)) return;
        if (e.key !== "Tab") e.preventDefault();
        push({ kind: "key", pressed: type === "keydown", key: e.key, ctrl: e.ctrlKey, shift: e.shiftKey });
        if (type === "keydown" && !e.ctrlKey && !e.altKey && e.key.length === 1)
          push({ kind: "text", key: e.key });
      });
    on("paste", (e) => push({ kind: "paste", key: e.clipboardData?.getData("text") }));
    const resize = new ResizeObserver(() => wake.current());
    resize.observe(canvas);
    schedule();
    return () => {
      stopped = true;
      controller.abort();
      resize.disconnect();
      cancelAnimationFrame(queued);
      gpu.dispose();
    };
  }, [revision, resolved, accent, lang, props.reset]);
  return (
    <>
      {tabs.length > 1 && (
        <div className="sections">
          {tabs.map((t, i) => (
            <button
              key={i}
              aria-pressed={t === (tabs.includes(section) ? section : tabs[0])}
              onClick={() => {
                active.current = t;
                select(t);
                wake.current();
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <canvas
        tabIndex={0}
        aria-label={props.doc.game}
        className="w-full h-[55dvh] rounded-xl touch-none"
        ref={ref}
      />
    </>
  );
}
