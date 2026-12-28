import type { EditorProps } from "./Editor";
import { L } from "@/lib/i18n";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const hex = (n: number) => n.toString(16).padStart(2, "0").toUpperCase();
const rgb = (parts: number[], max: number) =>
  "#" + parts.map((v) => hex(Math.round((v * 255) / max))).join("");
const quantize = (s: string, max: number) =>
  [1, 3, 5].map((i) =>
    Math.round((parseInt(s.slice(i, i + 2), 16) * max) / 255),
  );

export function CardArt({ doc, change, edits, busy }: EditorProps) {
  const [frame, setFrame] = useState(0);
  if (!doc.artwork) return null;
  const { system, bytes } = doc.artwork;
  const byte = (pos: number) =>
    parseInt(edits.get("@byte/" + pos)?.value ?? hex(bytes[pos]), 16);
  function set(pos: number, v: number) {
    change(
      {
        pointer: "@byte/" + pos,
        value: hex(bytes[pos]),
        kind: "text",
        locked: false,
      },
      hex(v),
    );
  }
  if (system === 1) {
    const palette = Array.from({ length: 16 }, (_, i) => {
      const at = 96 + i * 2,
        n = byte(at) + 256 * byte(at + 1);
      return { n, at, color: rgb([n & 31, (n >> 5) & 31, (n >> 10) & 31], 31) };
    });
    return (
      <section className="grid gap-4 rounded-xl border border-current/10 p-4">
        <strong>{L("Icône de la carte PS1", "PS1 card icon")} · 16 × 16</strong>
        <div className="flex flex-wrap gap-5 items-center">
          <svg
            aria-label={L("Aperçu de l’icône", "Icon preview")}
            viewBox="0 0 16 16"
            width="160"
            height="160"
            shapeRendering="crispEdges"
            className="rounded-lg bg-black"
          >
            {Array.from({ length: 256 }, (_, i) => {
              const n = byte(128 + frame * 128 + (i >> 1)),
                entry = palette[i % 2 ? n >> 4 : n & 15];
              return (
                <rect
                  key={i}
                  x={i % 16}
                  y={i >> 4}
                  width="1"
                  height="1"
                  fill={entry.n ? entry.color : "transparent"}
                />
              );
            })}
          </svg>
          <div className="grid gap-3">
            <div className="sections">
              {Array.from({ length: bytes[2] - 16 }, (_, i) => (
                <button
                  key={i}
                  aria-pressed={i === frame}
                  onClick={() => setFrame(i)}
                >
                  {L("Image", "Frame")} {i + 1}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-8 gap-2">
              {palette.map(({ n, color, at }, i) => (
                <input
                  type="color"
                  key={at}
                  aria-label={"PS1 · " + i}
                  disabled={busy || n === 0}
                  value={color}
                  className="w-8 h-8 disabled:opacity-20 cursor-pointer"
                  onChange={(e) => {
                    const [r, g, b] = quantize(e.target.value, 31);
                    const value =
                      (n & 32768) | r | (g << 5) | (b << 10) || 32768;
                    set(at, value & 255);
                    set(at + 1, value >> 8);
                  }}
                />
              ))}
            </div>
            <small>
              {L(
                "Palette partagée par toutes les images. Les couleurs transparentes sont verrouillées.",
                "Palette shared by all frames. Transparent colors are locked.",
              )}
            </small>
          </div>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            for (let p = 96; p < 128; p++) set(p, bytes[p]);
          }}
        >
          {L("Rétablir la palette", "Reset palette")}
        </Button>
      </section>
    );
  }
  const corners = [16, 32, 48, 64];
  const colors = corners.map((p) =>
    rgb([byte(p), byte(p + 4), byte(p + 8)], 128),
  );
  const title = new TextDecoder("shift-jis")
    .decode(Uint8Array.from(bytes.slice(192, 260)))
    .split("\0")[0];
  return (
    <section className="grid gap-4 rounded-xl border border-current/10 p-4">
      <strong>PS2 · icon.sys · {title}</strong>
      <div className="overflow-hidden rounded-xl bg-black">
        <div
          role="img"
          aria-label={L("Aperçu du fond", "Background preview")}
          className="h-32"
          style={{
            opacity: byte(12) / 128,
            background:
              "linear-gradient(90deg," + colors[0] + "," + colors[1] + ")",
          }}
        >
          <div
            className="h-full"
            style={{
              background:
                "linear-gradient(90deg," + colors[2] + "," + colors[3] + ")",
              maskImage: "linear-gradient(transparent,black)",
            }}
          />
        </div>
      </div>
      <div className="bar">
        {corners.map((p, i) => (
          <label className="flex items-center gap-2" key={p}>
            {
              [
                L("Haut gauche", "Top left"),
                L("Haut droit", "Top right"),
                L("Bas gauche", "Bottom left"),
                L("Bas droit", "Bottom right"),
              ][i]
            }
            <input
              type="color"
              disabled={busy}
              value={colors[i]}
              onChange={(e) =>
                quantize(e.target.value, 128).forEach((v, j) =>
                  set(p + j * 4, v),
                )
              }
            />
          </label>
        ))}
      </div>
      <label className="flex gap-3 items-center">
        {L("Opacité", "Opacity")}{" "}
        <input
          disabled={busy}
          type="range"
          min="0"
          max="128"
          value={byte(12)}
          onChange={(e) => set(12, +e.target.value)}
        />
        {byte(12)} / 128
      </label>
      <Button
        disabled={busy}
        onClick={() => {
          for (let p = 12; p < 80; p += 4)
            if (p === 12 || p % 16 !== 12) set(p, bytes[p]);
        }}
      >
        {L("Rétablir le fond", "Reset background")}
      </Button>
    </section>
  );
}
