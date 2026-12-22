import React, { useEffect } from 'react';
import { HeaderCommandBar } from './components/HeaderCommandBar';
import { ActiveLaunchStage } from './components/ActiveLaunchStage';
import { AsymmetricPinnedShelf } from './components/AsymmetricPinnedShelf';
import { LibraryIndexTable } from './components/LibraryIndexTable';
import { StartupSplash } from './components/StartupSplash';
import { CustomScanPathManager } from './components/CustomScanPathManager';
import { SettingsModal } from './components/SettingsModal';
import { ArtworkPickerModal } from './components/ArtworkPickerModal';
import { ConsoleGridMode } from './components/ConsoleGridMode';
import { useLibraryStore } from './store/useLibraryStore';
import { Terminal } from 'lucide-react';

export const App: React.FC = () => {
  const {
    activeGameId,
    isBooting,
    theme,
    toastMessage,
    triggerGameAction,
    completeBootAnimation,
    clearToast,
    setSearchQuery,
    initializeLibrary,
    initializeTheme,
    isCustomPathsModalOpen,
    closeCustomPathsModal,
    isSettingsModalOpen,
    closeSettingsModal,
  } = useLibraryStore();

  useEffect(() => {
    initializeLibrary();
    initializeTheme();
  }, [initializeLibrary, initializeTheme]);

  const isGridTheme = theme === 'grid-mode';

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isBooting) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isInputFocused = tag === 'input' || tag === 'textarea';

      if (e.key === 'Enter' && !isInputFocused) {
        e.preventDefault();
        triggerGameAction(activeGameId);
      } else if (e.key === 'Escape') {
        setSearchQuery('');
        clearToast();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [activeGameId, isBooting, triggerGameAction, clearToast, setSearchQuery]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-gy-bg text-gy-ink flex flex-col">
      {/* Startup Turntable Boot Animation Overlay */}
      {isBooting && <StartupSplash onComplete={completeBootAnimation} />}

      {/* Zona 1: Top Command Header (64px) - hidden in Grid Mode */}
      {!isGridTheme && <HeaderCommandBar />}

      {/* Main Workspace: Adapt layout according to active theme */}
      {isGridTheme ? (
        <ConsoleGridMode />
      ) : (
        /* Standard 2-Column 3-Zone Workspace below Header */
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Zona 2: Left Active Launch Stage (440px fixed on desktop) */}
          <ActiveLaunchStage />

          {/* Zona 3: Right Library Workspace (Pinned Shelf + Execution Table) */}
          <main className="flex-1 min-w-0 overflow-y-auto p-6 space-y-6 bg-gy-bg">
            <AsymmetricPinnedShelf />
            <LibraryIndexTable />
          </main>
        </div>
      )}

      {/* Bottom Telemetry Status Toast Bar */}
      {toastMessage && (
        <div
          key={toastMessage}
          className="fixed bottom-4 right-6 z-50 bg-gy-surface border border-gy-accent rounded-gySm px-4 py-2.5 flex items-center gap-3 font-mono text-xs text-gy-ink animate-gy-toast-enter"
        >
          <Terminal className="w-3.5 h-3.5 text-gy-accent shrink-0" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={clearToast}
            className="text-gy-muted hover:text-gy-ink ml-2 cursor-pointer"
          >
            [ESC]
          </button>
        </div>
      )}

      {/* Custom Scan Paths Modal */}
      <CustomScanPathManager
        isOpen={isCustomPathsModalOpen}
        onClose={closeCustomPathsModal}
        onPathsChanged={() => {}}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={closeSettingsModal}
        onPathsChanged={() => {}}
      />

      {/* Artwork Picker Modal */}
      <ArtworkPickerModal />
    </div>
  );
};

export default App;
