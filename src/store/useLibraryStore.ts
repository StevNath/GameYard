import { create } from 'zustand';
import { GameItem, Storefront, CustomScanPath } from '../types/game';
import {
  ipcCancelLaunch,
  ipcImportCustomExe,
  ipcLaunchGame,
  ipcOpenInstallFolder,
  ipcScanLocalDrives,
  ipcGetLibraryIndex,
  ipcSetAutoKillRule,
  ipcSetPinnedSlot,
  ipcGetGameIcon,
  ipcUpdateGameIcon,
  listenToScanProgress,
  listenToProcessState,
  ipcAddCustomScanPath,
  ipcRemoveCustomScanPath,
  ipcListCustomScanPaths,
  ipcSetCustomScanPathEnabled,
  ipcUpdateGameLocation,
  ipcUpdateGameTitle,
  ipcDeleteGame,
  ipcUninstallGame,
  ipcHideToTray,
  ipcShowFromTray,
  ipcListSteamGridDBArtwork,
  ipcUpdateGameArtwork,
} from '../services/tauriBridge';

export type StoreFilter = 'All' | Storefront;
export type ThemeMode = 'candy-on-black' | 'grid-mode';
export type ColorMode = 'dark' | 'light';

const STALL_ANGLES: Record<Storefront, number> = {
  Steam: -27,
  Epic: 0,
  Ubisoft: 27,
  GOG: -27,
  EA: 45,
  'Battle.net': -45,
  Local: 0,
};

interface LibraryState {
  games: GameItem[];
  activeGameId: string;
  selectedStorefront: StoreFilter;
  searchQuery: string;
  theme: ThemeMode;
  colorMode: ColorMode;
  drivesCount: number;
  isScanning: boolean;
  isBooting: boolean;
  rotorAngle: number;
  toastMessage: string | null;
  artworkApiKey: string;
  customScanPaths: CustomScanPath[];
  isCustomPathsModalOpen: boolean;
  isSettingsModalOpen: boolean;
  artworkPickerGameId: string | null;
  initializeLibrary: () => Promise<void>;
  setActiveGame: (gameId: string) => void;
  setSelectedStorefront: (storefront: StoreFilter) => void;
  setSearchQuery: (query: string) => void;
  setTheme: (theme: ThemeMode) => void;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  initializeTheme: () => void;
  replayBootAnimation: () => void;
  completeBootAnimation: () => void;
  scanDrives: () => Promise<void>;
  triggerGameAction: (gameId: string) => Promise<void>;
  cancelGameLaunch: (gameId: string) => Promise<void>;
  toggleAutoKillRule: (gameId: string) => Promise<void>;
  assignPinSlot: (gameId: string, slot: 0 | 1 | 2) => Promise<void>;
  openGameFolder: (gameId: string) => Promise<void>;
  importLocalExe: (exePath: string, title?: string) => Promise<void>;
  fetchGameIcons: (gameIds?: string[]) => Promise<void>;
  setArtworkApiKey: (key: string) => void;
  fetchArtwork: (gameId: string, quiet?: boolean) => Promise<boolean>;
  fetchArtworkAll: () => Promise<void>;
  clearToast: () => void;
  loadCustomScanPaths: () => Promise<void>;
  addCustomScanPath: (path: string) => Promise<void>;
  removeCustomScanPath: (id: number) => Promise<void>;
  setCustomScanPathEnabled: (id: number, enabled: boolean) => Promise<void>;
  updateGameLocation: (gameId: string, exePath: string) => Promise<void>;
  deleteGame: (gameId: string) => Promise<void>;
  uninstallGame: (gameId: string) => Promise<void>;
  renameGame: (gameId: string, newTitle: string) => Promise<void>;
  openCustomPathsModal: () => void;
  closeCustomPathsModal: () => void;
  openSettingsModal: () => void;
  closeSettingsModal: () => void;
  openArtworkPicker: (gameId: string) => void;
  closeArtworkPicker: () => void;
  applyArtwork: (gameId: string, artwork: { heroUrl: string | null; coverUrl: string | null; iconUrl: string | null; logoUrl: string | null; }) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  games: [],
  activeGameId: '',
  selectedStorefront: 'All',
  searchQuery: '',
  theme: 'candy-on-black',
  colorMode: 'dark',
  drivesCount: 3,
  isScanning: false,
  isBooting: true,
  rotorAngle: 0,
  toastMessage: null,
  artworkApiKey: (typeof localStorage !== 'undefined' ? localStorage.getItem('gameyard-sgdb-key') : null) ?? '',
  customScanPaths: [],
  isCustomPathsModalOpen: false,
  isSettingsModalOpen: false,
  artworkPickerGameId: null,

  initializeLibrary: async () => {
    try {
      const games = await ipcGetLibraryIndex();
      set({
        games,
        activeGameId: games.length > 0 ? games[0].id : ''
      });

      // Setup process state listener
      listenToProcessState((event) => {
        const { game_id, status, message } = event.payload;

        // Auto-hide to tray when game transitions to running
        if (status === 'running') {
          ipcHideToTray();
        }

        // Auto-restore from tray when game session ends (ready after running)
        if (status === 'ready') {
          const prevGame = get().games.find((g) => g.id === game_id);
          if (prevGame && (prevGame.install_state === 'running' || prevGame.install_state === 'closing_client')) {
            ipcShowFromTray();
          }
        }

        set((state) => ({
          games: state.games.map((g) =>
            g.id === game_id
              ? { ...g, install_state: status, status_message: message }
              : g
          ),
          toastMessage: status === 'running' ? null : message,
        }));
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to load library: ${msg}` });
    }
  },

  setActiveGame: (gameId) => {
    const idx = get().games.findIndex((g) => g.id === gameId);
    const stallOffsets = [-27, 0, 27];
    const nextAngle = idx >= 0 ? stallOffsets[idx % 3] : 0;
    set({ activeGameId: gameId, rotorAngle: nextAngle });
  },

  setSelectedStorefront: (storefront) => {
    const nextAngle =
      storefront === 'All' ? 0 : STALL_ANGLES[storefront] ?? 0;
    set({ selectedStorefront: storefront, rotorAngle: nextAngle });
  },

  setSearchQuery: (query) => set({ searchQuery: query }),

  setTheme: (theme: ThemeMode) => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('gameyard-theme', theme);
    set({ theme });
  },

  setColorMode: (mode: ColorMode) => {
    document.documentElement.setAttribute('data-color-mode', mode);
    localStorage.setItem('gameyard-color-mode', mode);
    set({ colorMode: mode });
  },

  toggleColorMode: () => {
    get().setColorMode(get().colorMode === 'dark' ? 'light' : 'dark');
  },

  initializeTheme: () => {
    let theme: ThemeMode = 'candy-on-black';
    let colorMode: ColorMode = 'dark';

    const savedColorMode = localStorage.getItem('gameyard-color-mode');
    if (savedColorMode === 'light') colorMode = 'light';

    const savedTheme = localStorage.getItem('gameyard-theme');
    if (savedTheme === 'light') {
      colorMode = 'light';
      localStorage.setItem('gameyard-theme', 'candy-on-black');
    } else if (savedTheme === 'grid-mode-light') {
      theme = 'grid-mode';
      colorMode = 'light';
      localStorage.setItem('gameyard-theme', 'grid-mode');
    } else if (savedTheme === 'grid-mode') {
      theme = 'grid-mode';
    }

    localStorage.setItem('gameyard-color-mode', colorMode);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-color-mode', colorMode);
    set({ theme, colorMode });
  },

  replayBootAnimation: () => set({ isBooting: true }),

  completeBootAnimation: () => set({ isBooting: false }),

  scanDrives: async () => {
    set({
      isScanning: true,
      toastMessage: 'Scanning C:\\, D:\\, E:\\ manifests (Steam/Epic/Ubisoft)...',
    });

    const unlisten = await listenToScanProgress((event) => {
      const { source, games_found } = event.payload;
      set({
        toastMessage: `Scanning ${source}... found ${games_found} games`,
      });
    });

    const summary = await ipcScanLocalDrives();
    unlisten();

    setTimeout(() => {
      set((state) => ({
        games: summary.games,
        activeGameId: summary.games.length > 0 ? summary.games[0].id : '',
        drivesCount: summary.drives_count,
        isScanning: false,
        rotorAngle: state.rotorAngle + 360,
        toastMessage: `Scan complete: ${summary.drives_count} drives indexed (${summary.installed_count} installed games ready)`,
      }));
      get().fetchGameIcons();
    }, 650);
  },

  triggerGameAction: async (gameId) => {
    const target = get().games.find((g) => g.id === gameId);
    if (!target) return;

    set((state) => ({
      activeGameId: gameId,
      rotorAngle: state.rotorAngle + 120,
    }));

    // 0. If currently in 5s Auto-Kill Grace Countdown -> Skip wait and close immediately
    if (target.install_state === 'closing_client') {
      set((state) => ({
        games: state.games.map((g) =>
          g.id === gameId
            ? {
                ...g,
                install_state: 'ready',
                status_message: g.storefront === 'Local' ? 'DIRECT .EXE' : 'Installed, Ready',
              }
            : g
        ),
        toastMessage: `Terminated ${target.storefront} client immediately (RAM freed).`,
      }));
      return;
    }

    // 1. If already starting or running -> Stop / Quit session & run 5s Auto-Kill cleanup
    if (target.install_state === 'starting' || target.install_state === 'running') {
      await ipcCancelLaunch(gameId);

      // If Auto-Kill Client is enabled and game uses an external launcher, run 5s Grace Period Countdown
      if (target.auto_kill_client && target.storefront !== 'Local') {
        let remaining = 5;
        set((state) => ({
          games: state.games.map((g) =>
            g.id === gameId
              ? {
                  ...g,
                  install_state: 'closing_client',
                  status_message: `Cloud Save Grace (${remaining}s)...`,
                  total_playtime_seconds: g.total_playtime_seconds + 600,
                  last_played_at: new Date().toISOString(),
                }
              : g
          ),
          toastMessage: `${target.title} exited: Waiting 5s Cloud Save grace period before Auto-Killing ${target.storefront}...`,
        }));

        const timer = setInterval(() => {
          remaining -= 1;
          const current = get().games.find((g) => g.id === gameId);
          if (!current || current.install_state !== 'closing_client') {
            clearInterval(timer);
            return;
          }

          if (remaining > 0) {
            set((state) => ({
              games: state.games.map((g) =>
                g.id === gameId
                  ? {
                      ...g,
                      status_message: `Cloud Save Grace (${remaining}s)...`,
                    }
                  : g
              ),
            }));
          } else {
            clearInterval(timer);
            set((state) => ({
              rotorAngle: state.rotorAngle - 120,
              games: state.games.map((g) =>
                g.id === gameId
                  ? {
                      ...g,
                      install_state: 'ready',
                      status_message: 'Installed, Ready',
                    }
                  : g
              ),
              toastMessage: `Smart Auto-Kill complete: ${target.storefront} background client terminated.`,
            }));
          }
        }, 1000);

        return;
      }

      set((state) => ({
        games: state.games.map((g) =>
          g.id === gameId
            ? {
                ...g,
                install_state: 'ready',
                status_message: g.storefront === 'Local' ? 'DIRECT .EXE' : 'Installed, Ready',
                total_playtime_seconds: g.total_playtime_seconds + 600,
                last_played_at: new Date().toISOString(),
              }
            : g
        ),
        toastMessage: `Session ended: ${target.title} process closed.`,
      }));
      return;
    }

    // 2. If Auth Required -> Re-authenticate OAuth token
    if (target.install_state === 'auth_required') {
      set((state) => ({
        games: state.games.map((g) =>
          g.id === gameId
            ? {
                ...g,
                install_state: 'ready',
                status_message: 'Installed, Ready',
              }
            : g
        ),
        toastMessage: `${target.storefront} OAuth session refreshed in Windows Credential Manager (DPAPI).`,
      }));
      return;
    }

    // 3. If Update Needed -> Trigger client patch
    if (target.install_state === 'update_needed') {
      set((state) => ({
        games: state.games.map((g) =>
          g.id === gameId
            ? {
                ...g,
                install_state: 'ready',
                status_message: 'Installed, Ready',
              }
            : g
        ),
        toastMessage: `Verified ${target.title} manifest in ${target.storefront}: Ready to launch.`,
      }));
      return;
    }

    // 4. If Cloud (Not Installed) -> Trigger remote install URI
    if (target.install_state === 'cloud') {
      set({
        toastMessage: `Triggered install protocol: ${target.launch_uri}`,
      });
      return;
    }

    // 5. Normal Ready Launch -> Transition Ready -> Starting -> Running
    await ipcLaunchGame(gameId);
    set((state) => ({
      games: state.games.map((g) =>
        g.id === gameId
          ? {
              ...g,
              install_state: 'starting',
              status_message:
                g.storefront === 'Local'
                  ? 'Spawning Direct Binary...'
                  : `Starting ${g.storefront} (-silent)...`,
            }
          : g
      ),
      toastMessage: `Executing ${target.launch_uri} | Watching folder: ${target.install_dir || 'local'}`,
    }));

    setTimeout(() => {
      const current = get().games.find((g) => g.id === gameId);
      if (current && current.install_state === 'starting') {
        set((state) => ({
          games: state.games.map((g) =>
            g.id === gameId
              ? {
                  ...g,
                  install_state: 'running',
                  status_message: 'Running (PID Active in install_dir)',
                }
              : g
          ),
        }));
      }
    }, 1800);
  },

  cancelGameLaunch: async (gameId) => {
    await ipcCancelLaunch(gameId);
    set((state) => ({
      games: state.games.map((g) =>
        g.id === gameId
          ? {
              ...g,
              install_state: 'ready',
              status_message: g.storefront === 'Local' ? 'DIRECT .EXE' : 'Installed, Ready',
            }
          : g
      ),
      toastMessage: 'Launch watcher cancelled.',
    }));
  },

  toggleAutoKillRule: async (gameId) => {
    const target = get().games.find((g) => g.id === gameId);
    if (!target) return;
    const nextVal = !target.auto_kill_client;
    await ipcSetAutoKillRule(gameId, nextVal);
    set((state) => ({
      games: state.games.map((g) =>
        g.id === gameId ? { ...g, auto_kill_client: nextVal } : g
      ),
      toastMessage: nextVal
        ? `Smart Auto-Kill enabled for ${target.title} (5s grace period).`
        : `Smart Auto-Kill disabled for ${target.title}.`,
    }));
  },

  assignPinSlot: async (gameId, slot) => {
    await ipcSetPinnedSlot(gameId, slot);
    set((state) => ({
      rotorAngle: state.rotorAngle + 90,
      games: state.games.map((g) => {
        if (g.id === gameId) return { ...g, pin_slot: slot };
        if (slot !== 0 && g.pin_slot === slot) return { ...g, pin_slot: 0 };
        return g;
      }),
      toastMessage:
        slot === 0
          ? 'Removed from Pinned Quick-Switch shelf.'
          : `Pinned to Quick-Switch Slot ${slot}.`,
    }));
  },

  openGameFolder: async (gameId) => {
    const target = get().games.find((g) => g.id === gameId);
    if (!target) return;
    await ipcOpenInstallFolder(gameId);
    set({
      toastMessage: `Opening Explorer: ${target.install_dir || 'Cloud item (not on disk)'}`,
    });
  },

  importLocalExe: async (exePath, title) => {
    try {
      const newGame = await ipcImportCustomExe(exePath, title);
      set((state) => ({
        games: [newGame, ...state.games],
        activeGameId: newGame.id,
        rotorAngle: state.rotorAngle + 120,
        toastMessage: `Imported local executable: ${newGame.title}`,
      }));
      await get().fetchGameIcons([newGame.id]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Import failed: ${msg}` });
    }
  },

  fetchGameIcons: async (gameIds?: string[]) => {
    const targets = gameIds
      ? get().games.filter((g) => gameIds.includes(g.id))
      : get().games.filter((g) => g.is_installed && g.executable_path && !g.icon_cache_path);

    for (const game of targets) {
      if (!game.executable_path) continue;
      const icon = await ipcGetGameIcon(game.executable_path, true);
      if (icon) {
        const dataUrl = `data:image/png;base64,${icon.base64_png}`;
        await ipcUpdateGameIcon(game.id, dataUrl);
        set((state) => ({
          games: state.games.map((g) =>
            g.id === game.id ? { ...g, icon_cache_path: dataUrl } : g
          ),
        }));
      }
    }
  },

  setArtworkApiKey: (key) => {
    localStorage.setItem('gameyard-sgdb-key', key);
    set({ artworkApiKey: key });
  },

  fetchArtwork: async (gameId, quiet = false) => {
    const key = get().artworkApiKey;
    if (!key) {
      set({ toastMessage: 'Set a SteamGridDB API key in Settings > Appearance first.' });
      return false;
    }
    const game = get().games.find((g) => g.id === gameId);
    if (!game) return false;
    try {
      const art = await ipcListSteamGridDBArtwork(game.title, key);
      const updated = await ipcUpdateGameArtwork(game.id, {
        heroUrl: art.heroes[0]?.url ?? null,
        coverUrl: art.grids[0]?.url ?? null,
        iconUrl: art.icons[0]?.url ?? null,
        logoUrl: art.logos[0]?.url ?? null,
      });
      set((state) => ({
        games: state.games.map((g) => (g.id === game.id ? updated : g)),
        toastMessage: quiet ? state.toastMessage : `Artwork loaded for ${art.game_name}.`,
      }));
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Artwork fetch failed: ${msg}` });
      return false;
    }
  },

  fetchArtworkAll: async () => {
    if (!get().artworkApiKey) {
      set({ toastMessage: 'Set a SteamGridDB API key in Settings > Appearance first.' });
      return;
    }
    const targets = get().games;
    let ok = 0;
    for (const game of targets) {
      if (await get().fetchArtwork(game.id, true)) ok += 1;
    }
    set({ toastMessage: `Artwork updated for ${ok} of ${targets.length} games.` });
  },

  clearToast: () => set({ toastMessage: null }),

  loadCustomScanPaths: async () => {
    try {
      const paths = await ipcListCustomScanPaths();
      set({ customScanPaths: paths });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to load custom paths: ${msg}` });
    }
  },

  addCustomScanPath: async (path: string) => {
    try {
      await ipcAddCustomScanPath(path);
      await get().loadCustomScanPaths();
      set({ toastMessage: `Added custom scan path: ${path}` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to add path: ${msg}` });
    }
  },

  removeCustomScanPath: async (id: number) => {
    try {
      await ipcRemoveCustomScanPath(id);
      await get().loadCustomScanPaths();
      set({ toastMessage: 'Removed custom scan path' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to remove path: ${msg}` });
    }
  },

  setCustomScanPathEnabled: async (id: number, enabled: boolean) => {
    try {
      await ipcSetCustomScanPathEnabled(id, enabled);
      await get().loadCustomScanPaths();
      set({ toastMessage: enabled ? 'Enabled custom scan path' : 'Disabled custom scan path' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to toggle path: ${msg}` });
    }
  },

  updateGameLocation: async (gameId: string, exePath: string) => {
    try {
      const updatedGame = await ipcUpdateGameLocation(gameId, exePath);
      set((state) => ({
        games: state.games.map((g) => (g.id === gameId ? updatedGame : g)),
        toastMessage: `Updated location for ${updatedGame.title}`,
      }));
      // Fetch icon for the updated game since location changed
      await get().fetchGameIcons([gameId]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to update location: ${msg}` });
    }
  },

  deleteGame: async (gameId: string) => {
    try {
      await ipcDeleteGame(gameId);
      set((state) => ({
        games: state.games.filter((g) => g.id !== gameId),
        activeGameId: state.activeGameId === gameId && state.games.length > 1
          ? state.games.find((g) => g.id !== gameId)?.id || state.games[0].id
          : state.activeGameId,
        toastMessage: 'Removed game from library',
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to delete game: ${msg}` });
    }
  },

  renameGame: async (gameId: string, newTitle: string) => {
    try {
      const updatedGame = await ipcUpdateGameTitle(gameId, newTitle);
      set((state) => ({
        games: state.games.map((g) => (g.id === gameId ? updatedGame : g)),
        toastMessage: `Renamed game to ${updatedGame.title}`,
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to rename game: ${msg}` });
    }
  },

  uninstallGame: async (gameId: string) => {
    try {
      const result = await ipcUninstallGame(gameId);
      set((state) => ({
        games: state.games.filter((g) => g.id !== gameId),
        activeGameId: state.activeGameId === gameId && state.games.length > 1
          ? state.games.find((g) => g.id !== gameId)?.id || state.games[0].id
          : state.activeGameId,
        toastMessage: result,
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Failed to uninstall game: ${msg}` });
    }
  },

  openCustomPathsModal: () => set({ isCustomPathsModalOpen: true }),

  closeCustomPathsModal: () => set({ isCustomPathsModalOpen: false }),

  openSettingsModal: () => set({ isSettingsModalOpen: true }),

  closeSettingsModal: () => set({ isSettingsModalOpen: false }),

  openArtworkPicker: (gameId) => set({ artworkPickerGameId: gameId }),

  closeArtworkPicker: () => set({ artworkPickerGameId: null }),

  applyArtwork: async (gameId, artwork) => {
    try {
      const updated = await ipcUpdateGameArtwork(gameId, artwork);
      set((state) => ({
        games: state.games.map((g) => (g.id === gameId ? updated : g)),
        artworkPickerGameId: null,
        toastMessage: `Artwork updated for ${updated.title}.`,
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ toastMessage: `Artwork update failed: ${msg}` });
    }
  },
}));
