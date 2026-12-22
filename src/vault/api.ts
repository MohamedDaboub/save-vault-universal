import { convertFileSrc, invoke } from "@tauri-apps/api/core";
export type GameSource = "known" | "heuristic" | "custom";

export interface DetectedGame {
  id: string;
  name: string;
  savePath: string;
  source: GameSource;
  fileCount: number;
  sizeBytes: number;
  lastModified: number | null;
  editableCount: number;
  /** Vrai si la sauvegarde a été supprimée mais qu'il reste des backups (restaurables). */
  missing?: boolean;
  /** Identifiant d'application Steam pour la jaquette officielle. */
  steamAppId?: number;
  launcher: string;
  engine: string;
}

export interface GlobalGameEntry {
  id: string;
  name: string;
  originalPath: string;
  pathTemplate?: string;
  launcher: string;
  engine: string;
  steamAppId?: number;
  fileCount: number;
  sizeBytes: number;
  zipPrefix: string;
  resolvedTargetPath?: string;
  alreadyExists?: boolean;
}

export interface GlobalBackupManifest {
  version: number;
  createdAt: number;
  appVersion: string;
  totalGames: number;
  totalSizeBytes: number;
  games: GlobalGameEntry[];
}

export interface GlobalImportReport {
  importedGames: number;
  skippedGames: number;
  errors: string[];
}

export interface BackupInfo {
  id: string;
  path: string;
  gameId: string;
  gameName?: string;
  label: string;
  createdAt: number;
  sizeBytes: number;
  pinned?: boolean;
}

export type MediaKind = "image" | "video";
export type MediaSource = "steam" | "nvidia" | "xbox" | "custom";

export interface MediaItem {
  id: string;
  path: string;
  thumbnailPath?: string;
  fileName: string;
  kind: MediaKind;
  ext: string;
  source: MediaSource;
  sizeBytes: number;
  modified: number;
  gameId?: string;
  gameName: string;
}

export interface GameMediaGroup {
  key: string;
  gameId?: string;
  gameName: string;
  steamAppId?: number;
  engine?: string;
  photoCount: number;
  videoCount: number;
  totalSizeBytes: number;
  latestModified: number;
  previewImage?: string;
  items: MediaItem[];
}

export interface MediaLibrary {
  totalPhotos: number;
  totalVideos: number;
  totalSizeBytes: number;
  duplicatesSkipped: number;
  groups: GameMediaGroup[];
}

export interface SaveMatchSuggestion {
  gameId?: string;
  gameName: string;
  targetSavePath: string;
  steamAppId?: number;
  engine: string;
  alreadyDetected: boolean;
  confidence: number;
  reason: string;
}

export interface ExternalSaveInspection {
  detectedGame?: string | null;
  sourcePath: string;
  sourceKind: "zip" | "folder" | "file";
  fileCount: number;
  totalSizeBytes: number;
  detectedEngine?: string;
  sampleFiles: string[];
  suggestions: SaveMatchSuggestion[];
}
const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const call = <T>(cmd: string, args?: Record<string, unknown>) =>
  inTauri ? invoke<T>(cmd, args) : Promise.resolve([] as T);
/** URL locale utilisable dans `<img>` et `<video>` via le protocole `asset://` de Tauri. */
export function mediaUrl(filePath: string): string {
  if (!inTauri) return filePath;
  return convertFileSrc(filePath);
}

// --- Commandes ---
export const scanGames = (extraPaths: string[]) => call<DetectedGame[]>("scan_games", { extraPaths });
export const getBackupsDir = () => call<string>("get_backups_dir");
export const createBackup = (
  game: DetectedGame,
  label: string,
  maxBackups: number,
  cloudMirrorDir?: string,
) =>
  call<BackupInfo>("create_backup", {
    gameId: game.id,
    savePath: game.savePath,
    label,
    maxBackups,
    cloudMirrorDir: cloudMirrorDir ?? null,
  });
export const getRunningProcesses = () => call<string[]>("get_running_processes");
export const isPortableMode = () => call<boolean>("is_portable_mode");
export const listBackups = (gameId: string) => call<BackupInfo[]>("list_backups", { gameId });
export const listAllBackups = () => call<BackupInfo[]>("list_all_backups");
export const deleteBackup = (gameId: string, backupId: string) =>
  call<void>("delete_backup", { gameId, backupId });
export const deleteAllBackups = (gameId: string) => call<number>("delete_all_backups", { gameId });
export const togglePinBackup = (gameId: string, backupId: string) =>
  call<boolean>("toggle_pin_backup", { gameId, backupId });
/** Supprime la sauvegarde complète du jeu. Avec `backupFirst`, un backup « avant suppression » est créé d'abord. */
export const deleteSave = (game: DetectedGame, backupFirst: boolean, maxBackups: number) =>
  call<void>("delete_save", {
    gameId: game.id,
    gameName: game.name,
    source: game.source,
    savePath: game.savePath,
    backupFirst,
    maxBackups,
  });
/** Supprime un ou plusieurs fichiers de sauvegarde spécifiques (ex. vieux slots). */
export const deleteSaveFiles = (
  game: DetectedGame,
  filePaths: string[],
  backupFirst: boolean,
  maxBackups: number,
) =>
  call<number>("delete_save_files", {
    gameId: game.id,
    savePath: game.savePath,
    filePaths,
    backupFirst,
    maxBackups,
  });
export const restoreBackup = (game: DetectedGame, backupId: string, maxBackups: number) =>
  call<void>("restore_backup", { gameId: game.id, backupId, savePath: game.savePath, maxBackups });
export const importSave = (game: DetectedGame, sourcePath: string, maxBackups: number) =>
  call<void>("import_save", { gameId: game.id, sourcePath, savePath: game.savePath, maxBackups });
export const openSaveFolder = (path: string) => call<void>("open_save_folder", { path });
export const scanMedia = (games: DetectedGame[], extraDirs: string[], includeAllMedia = false) =>
  call<MediaLibrary>("scan_media", { games, extraDirs, includeAllMedia });
export const inspectExternalSave = (sourcePath: string, games: DetectedGame[]) =>
  call<ExternalSaveInspection>("inspect_external_save", { sourcePath, games });
export const installExternalSave = (
  sourcePath: string,
  gameId: string | null,
  gameName: string,
  targetSavePath: string,
  maxBackups: number,
) =>
  call<string>("install_external_save", {
    sourcePath,
    gameId,
    gameName,
    targetSavePath,
    maxBackups,
  });
export const openMediaExternal = (path: string) => call<void>("open_media_external", { path });
export const exportAllGames = (games: DetectedGame[], destPath: string) =>
  call<GlobalBackupManifest>("export_all_games", { games, destPath });
export const inspectGlobalBackup = (archivePath: string) =>
  call<GlobalBackupManifest>("inspect_global_backup", { archivePath });
export const restoreGlobalBackup = (archivePath: string, selectedGameIds: string[], maxBackups: number) =>
  call<GlobalImportReport>("restore_global_backup", { archivePath, selectedGameIds, maxBackups });
export const pickPath = (kind: "folder" | "zip" | "file" | "cover") =>
  call<string | null>("pick_path", { kind });
export const pickSavePath = (defaultName: string) =>
  call<string | null>("pick_path", { kind: "save", defaultName });
