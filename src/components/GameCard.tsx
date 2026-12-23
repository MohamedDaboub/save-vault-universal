import { L } from "@/lib/i18n";
import { useCover } from "@/vault/steam";
import { useI18n } from "@/lib/i18n";
import { memo } from "react";
import { ChevronRight, Star, SlidersHorizontal, Binary, SquarePen } from "lucide-react";
import { hashString } from "@/lib/utils";
import type { Game } from "@/lib/api";
export const levels = { Screen: "Éditeur dédié", Values: "Valeurs", Hex: "Profil binaire · Hex" };
export const labelLevel = (type: keyof typeof levels) =>
  L(levels[type], { Screen: "Dedicated editor", Values: "Values", Hex: "Binary profile · Hex" }[type]);
export const icons = { Screen: SquarePen, Values: SlidersHorizontal, Hex: Binary };
export function Cover({
  name,
  steamAppId,
  epic,
}: {
  epic?: boolean;
  name: string;
  steamAppId: number | null;
}) {
  const hue = hashString(name) % 360;
  const { src, onError,container } = useCover(name, steamAppId, null, true, epic,true);
  return (
    <div
      ref={container} className="cover"
      style={{
        background: "linear-gradient(135deg,hsl(" + hue + " 40% 32%),hsl(" + (hue + 45) + " 45% 13%))",
      }}
      aria-hidden
    >
      <span>
        {name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
          .toUpperCase()}
      </span>
      {src && (
        <img
          src={src}
          key={src}
          onError={onError}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      )}
    </div>
  );
}
export const GameCard = memo(function GameCard({
  game,
  favorite,
  toggle,
  choose,
}: {
  game: Game;
  favorite: boolean;
  toggle: (id: number) => void;
  choose: (g: Game) => void;
}) {
  useI18n();
  const type = game.level as keyof typeof levels,
    Icon = icons[type];
  const label =
    (favorite
      ? L("Retirer des favoris · ", "Remove from favorites · ")
      : L("Ajouter aux favoris · ", "Add to favorites · ")) + game.name;
  return (
    <article className="game-card">
      <button className="game-open" onClick={() => choose(game)} title={game.name}>
        <Cover name={game.name} steamAppId={game.steam} />
        <div className="card-title">
          <div className="min-w-0">
            <h3>{game.name}</h3>
            <div className={"level " + type}>
              <Icon size={14} />
              {labelLevel(type)}
            </div>
          </div>
          <ChevronRight size={17} />
        </div>
      </button>
      <button
        className="favorite"
        title={label}
        aria-label={label}
        aria-pressed={favorite}
        onClick={() => toggle(game.id)}
      >
        <Star size={16} fill={favorite ? "currentColor" : "none"} />
      </button>
    </article>
  );
});
