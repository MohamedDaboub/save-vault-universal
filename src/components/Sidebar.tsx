import { useApp } from "@/vault/store";
import { motion, AnimatePresence } from "framer-motion";
import {
  Archive,
  BookOpen,
  Map,
  LibraryBig,
  Images,
  FolderTree,
  FolderArchive,
  Clock3,
  File,
  Gamepad2,
  PencilLine,
  Settings,
  Star,
  X,
} from "lucide-react";
import { fileName, native } from "@/lib/api";
import { cn } from "@/lib/utils";
import { L } from "@/lib/i18n";
export const pages = {
  catalog: "Jeux compatibles",
  archives: "Archives ZIP",
  media: "Galerie",
  paths: "Chemins",
  guide: "Guide d’utilisation",
  roadmap: "Feuille de route",
  library: "Bibliothèque",
  favorites: "Favoris",
  editor: "Éditeur",
  backups: "Copies de sécurité",
  settings: "Paramètres",
};
export type Page = keyof typeof pages;
const english: Record<Page, string> = {
  library: "Library",
  catalog: "Supported games",
  favorites: "Favorites",
  backups: "File backups",
  editor: "Editor",
  archives: "ZIP archives",
  media: "Gallery",
  paths: "Paths",
  guide: "User guide",
  roadmap: "Roadmap",
  settings: "Settings",
};
export const title = (p: Page) => L(pages[p], english[p]);
const items = [
  ["library", Gamepad2],
  ["catalog", LibraryBig],
  ["favorites", Star],
  ["editor", PencilLine],
  ["backups", Archive],
  ["archives", FolderArchive],
  ["media", Images],
  ["paths", FolderTree],
  ["guide", BookOpen],
  ["roadmap", Map],
  ["settings", Settings],
] as const;
type Props = {
  page: Page;
  go: (p: Page) => void;
  recent: string[];
  openRecent: (p: string) => void;
  favorites: number;
  dirty: boolean;
  mobileOpen: boolean;
  close: () => void;
};
export function Sidebar({ page, go, recent, openRecent, favorites, dirty, mobileOpen, close }: Props) {
  const { settings } = useApp();
  const navContent = (mobile: boolean) => (
    <>
      <div className="brand">
        <img src="/vault.svg" width="36" alt="" />
        <span className="nav-text">SaveVault</span>
        {mobile && (
          <button className="icon ml-auto" onClick={close} aria-label={L("Fermer", "Close")}>
            <X />
          </button>
        )}
      </div>
      <nav aria-label={L("Navigation principale", "Main navigation")}>
        <p className="caption">Menu</p>
        {items
          .filter(([id]) => id !== "paths" || settings.showPaths)
          .map(([id, Icon]) => (
            <button
              key={id}
              title={title(id)}
              aria-label={title(id) + (id === "favorites" && favorites ? " " + favorites : "")}
              onClick={() => go(id)}
              aria-current={page === id ? "page" : undefined}
              className={cn("nav-item", page === id && "active")}
            >
              {page === id && (
                <motion.span
                  layoutId={mobile ? "mobile-pill" : "nav-pill"}
                  className="pill"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <Icon size={19} />
              <span className="nav-text">{title(id)}</span>
              {id === "favorites" && favorites > 0 && <small className="ml-auto">{favorites}</small>}
              {id === "editor" && dirty && <span className="ml-auto text-accent-soft">●</span>}
            </button>
          ))}
      </nav>
      {settings.showRecent && (
        <section className="recent">
          <p className="caption">{L("Fichiers récents", "Recent files")}</p>
          {recent.length ? (
            recent.map((path) => (
              <button
                key={path}
                className="nav-item"
                title={path}
                onClick={() => {
                  close();
                  openRecent(path);
                }}
              >
                <File size={16} />
                <span className="truncate">{fileName(path)}</span>
              </button>
            ))
          ) : (
            <div className="flex items-center gap-2 text-[13px] px-3 text-fg-muted">
              <Clock3 size={16} />
              {L("Aucun fichier récent", "No recent files")}
            </div>
          )}
        </section>
      )}
      <div className="mt-auto">
        <div className="engine">
          <i />
          {native ? L("Moteur Universal", "Universal engine") : L("Mode navigateur", "Browser mode")}
          <span>v0.2.5.1</span>
        </div>
      </div>
    </>
  );
  return (
    <>
      <aside className="sidebar hidden md:flex">{navContent(false)}</aside>
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-30 md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60"
              onClick={close}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.2 }}
              className="sidebar relative flex h-full"
            >
              {navContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
