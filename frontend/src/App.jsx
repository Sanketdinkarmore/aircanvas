import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import DrawingCanvas from './components/DrawingCanvas';
import FloatingToolbar from './components/FloatingToolbar';
import PropertiesInspector from './components/PropertiesInspector';
import ConfirmDialog from './components/ConfirmDialog';
import ArtworkNameDialog from './components/ArtworkNameDialog';
import GalleryPanel from './components/GalleryPanel';
import Toast from './components/Toast';
import { useCamera } from './hooks/useCamera';
import { useWebSocket } from './hooks/useWebSocket';
import { useDrawingEngine } from './hooks/useDrawingEngine';
import { exportArtworkPng, renderArtworkThumbnail } from './utils/drawing';
import { smoothStrokes } from './utils/smoothing';
import { getDoodleName } from './utils/doodles';
import { ZOOM_LIMITS, APP_META } from './data/mockData';
import {
  deleteArtwork,
  getArtwork,
  listArtworks,
  newArtworkId,
  renameArtwork,
  saveArtwork,
} from './services/artworkStore';
import './App.css';

const DEFAULT_BG = '#17171D';

const NAME_DIALOG_COPY = {
  save: {
    title: 'Save artwork',
    description: 'Give this artwork a name. It is saved in your browser Gallery, not downloaded.',
    confirmLabel: 'Save to Gallery',
  },
  saveAs: {
    title: 'Save a copy',
    description: 'Save the current canvas as a new artwork in your Gallery.',
    confirmLabel: 'Save copy',
  },
  renameCurrent: {
    title: 'Rename artwork',
    description: 'Change the name shown in the workspace and in Gallery.',
    confirmLabel: 'Rename',
  },
  renameGallery: {
    title: 'Rename artwork',
    description: 'Change the name of this saved artwork.',
    confirmLabel: 'Rename',
  },
};

export default function App() {
  const [activeTool, setActiveTool] = useState('brush');
  const [sidebarActive, setSidebarActive] = useState('brush');
  const [gestureMode, setGestureMode] = useState('point');

  const [color, setColor] = useState('#8B5CF6');
  const [brushSize, setBrushSize] = useState(8);
  const [eraserSize, setEraserSize] = useState(24);
  const [smoothing, setSmoothing] = useState({ algorithm: 'ema', strength: 65 });

  const [canvasBg, setCanvasBg] = useState(DEFAULT_BG);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(ZOOM_LIMITS.default);
  const [debugMode, setDebugMode] = useState(false);
  const [doodlesEnabled, setDoodlesEnabled] = useState(false);

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState(null);
  const [focusRequest, setFocusRequest] = useState({ section: null, tick: 0 });

  const [artworkName, setArtworkName] = useState(APP_META.workspace);
  const [currentArtworkId, setCurrentArtworkId] = useState(null);
  const [savedSignature, setSavedSignature] = useState(null);
  const [saving, setSaving] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryItems, setGalleryItems] = useState([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [nameDialog, setNameDialog] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmNew, setConfirmNew] = useState(false);

  const camera = useCamera();
  const backend = useWebSocket({
    stream: camera.stream,
    enabled: camera.isOn,
    mode: gestureMode,
  });
  const {
    strokes,
    isEmpty,
    canUndo,
    canRedo,
    commitStroke,
    commitStrokes,
    replaceStrokes,
    clear: clearCanvas,
    undo,
    redo,
    load: loadStrokes,
  } = useDrawingEngine();

  const draftSignature = useMemo(
    () => JSON.stringify({ name: artworkName, canvasBg, showGrid, strokes }),
    [artworkName, canvasBg, showGrid, strokes]
  );
  const isDirty = savedSignature !== draftSignature;
  const savedStatus = useMemo(() => {
    if (isEmpty && !currentArtworkId) return { text: 'New canvas', tone: 'dot--accent' };
    if (isDirty) return { text: 'Unsaved changes', tone: 'dot--warning' };
    return { text: 'Saved', tone: 'dot--success' };
  }, [isEmpty, currentArtworkId, isDirty]);

  const notify = useCallback((message) => {
    setToast({ id: Date.now(), message });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const refreshGallery = useCallback(async () => {
    setGalleryLoading(true);
    try {
      const items = await listArtworks();
      setGalleryItems(items);
    } catch (error) {
      notify(`Could not load Gallery. ${error?.message || 'Local storage is not available.'}`);
    } finally {
      setGalleryLoading(false);
    }
  }, [notify]);

  const openGallery = useCallback(() => {
    setSidebarActive('gallery');
    setGalleryOpen(true);
    setWorkspaceMenuOpen(false);
    void refreshGallery();
  }, [refreshGallery]);

  const closeGallery = useCallback(() => {
    setGalleryOpen(false);
    setSidebarActive('studio');
  }, []);

  const selectTool = useCallback((tool) => {
    setActiveTool(tool);
    setSidebarActive(tool);
  }, []);

  const selectGesture = useCallback((mode) => {
    setGestureMode(mode);
  }, []);

  const openSection = useCallback((section) => {
    setFocusRequest((prev) => ({ section, tick: prev.tick + 1 }));
    setInspectorOpen(true);
  }, []);

  const requestClear = useCallback(() => {
    if (isEmpty) {
      notify('The canvas is already empty.');
      return;
    }
    setConfirmClear(true);
  }, [isEmpty, notify]);

  const confirmClearCanvas = useCallback(() => {
    clearCanvas();
    setConfirmClear(false);
    notify('Canvas cleared. Use Undo to restore your artwork.');
  }, [clearCanvas, notify]);

  const toggleDebug = useCallback(() => {
    setDebugMode((prev) => {
      const next = !prev;
      if (next) openSection('debug');
      return next;
    });
  }, [openSection]);

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(ZOOM_LIMITS.max, z + ZOOM_LIMITS.step));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(ZOOM_LIMITS.min, z - ZOOM_LIMITS.step));
  }, []);

  const resetZoom = useCallback(() => setZoom(ZOOM_LIMITS.default), []);

  const handleNavigate = useCallback(
    (key) => {
      if (key === 'studio') {
        setSidebarActive('studio');
        setGalleryOpen(false);
        setInspectorOpen(false);
      } else if (key === 'gallery') {
        openGallery();
      }
    },
    [openGallery]
  );

  const persistArtwork = useCallback(
    async ({ id = null, name, copy = false }) => {
      const trimmed = (name ?? artworkName).trim() || 'Untitled Canvas';
      try {
        setSaving(true);
        const recordId = id || newArtworkId();
        const thumbnail = renderArtworkThumbnail({ background: canvasBg, strokes });
        const saved = await saveArtwork({
          id: recordId,
          name: trimmed,
          strokes,
          canvasBg,
          showGrid,
          thumbnail,
        });
        setCurrentArtworkId(saved.id);
        setArtworkName(saved.name);
        setSavedSignature(JSON.stringify({ name: saved.name, canvasBg, showGrid, strokes }));
        notify(copy ? `Saved a copy: “${saved.name}”.` : `Saved “${saved.name}”.`);
        void refreshGallery();
        return true;
      } catch (error) {
        notify(`Save failed. ${error?.message || 'Local storage is not available.'}`);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [artworkName, canvasBg, strokes, showGrid, notify, refreshGallery]
  );

  const handleSaveClick = useCallback(() => {
    setWorkspaceMenuOpen(false);
    if (saving) return;
    if (currentArtworkId) {
      void persistArtwork({ id: currentArtworkId, name: artworkName });
      return;
    }
    setNameDialog({ mode: 'save', initial: artworkName || 'Untitled Canvas' });
  }, [artworkName, currentArtworkId, persistArtwork, saving]);

  const handleSaveAsClick = useCallback(() => {
    setWorkspaceMenuOpen(false);
    setNameDialog({
      mode: 'saveAs',
      initial: `${artworkName || 'Untitled Canvas'} copy`,
    });
  }, [artworkName]);

  const handleRenameClick = useCallback(() => {
    setWorkspaceMenuOpen(false);
    setNameDialog({ mode: 'renameCurrent', initial: artworkName });
  }, [artworkName]);

  const handleGalleryRename = useCallback((item) => {
    setNameDialog({ mode: 'renameGallery', initial: item.name, artworkId: item.id });
  }, []);

  const renameInSavedSignature = useCallback((name) => {
    setSavedSignature((prev) => {
      if (!prev) return prev;
      try {
        const saved = JSON.parse(prev);
        saved.name = name;
        return JSON.stringify(saved);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleNameSubmit = useCallback(
    async (rawName) => {
      const name = rawName.trim();
      if (!name) return;
      const dialog = nameDialog;
      setNameDialog(null);
      if (!dialog) return;

      if (dialog.mode === 'save') {
        await persistArtwork({ name });
        return;
      }
      if (dialog.mode === 'saveAs') {
        await persistArtwork({ name, copy: true });
        return;
      }
      if (dialog.mode === 'renameCurrent') {
        setArtworkName(name);
        renameInSavedSignature(name);
        if (currentArtworkId) {
          try {
            await renameArtwork(currentArtworkId, name);
            notify(`Renamed to “${name}”.`);
            void refreshGallery();
          } catch (error) {
            notify(`Could not rename the saved artwork. ${error?.message || ''}`.trim());
          }
        }
        return;
      }
      if (dialog.mode === 'renameGallery' && dialog.artworkId) {
        try {
          const updated = await renameArtwork(dialog.artworkId, name);
          if (dialog.artworkId === currentArtworkId) {
            setArtworkName(updated.name);
            renameInSavedSignature(updated.name);
          }
          notify(`Renamed to “${updated.name}”.`);
          await refreshGallery();
        } catch (error) {
          notify(`Could not rename. ${error?.message || ''}`.trim());
        }
      }
    },
    [nameDialog, persistArtwork, currentArtworkId, refreshGallery, renameInSavedSignature, notify]
  );

  const handleOpenArtwork = useCallback(
    async (id) => {
      try {
        const artwork = await getArtwork(id);
        if (!artwork) {
          notify('This artwork is no longer in the Gallery.');
          await refreshGallery();
          return;
        }
        const loadedStrokes = Array.isArray(artwork.strokes) ? artwork.strokes : [];
        const bg = artwork.canvasBg || DEFAULT_BG;
        const grid = artwork.showGrid ?? true;
        const name = artwork.name || 'Untitled Canvas';
        loadStrokes(loadedStrokes);
        setCanvasBg(bg);
        setShowGrid(grid);
        setArtworkName(name);
        setCurrentArtworkId(artwork.id);
        setSavedSignature(
          JSON.stringify({ name, canvasBg: bg, showGrid: grid, strokes: loadedStrokes })
        );
        setGalleryOpen(false);
        setSidebarActive('studio');
        notify(`Opened “${name}”.`);
      } catch (error) {
        notify(`Could not open the artwork. ${error?.message || ''}`.trim());
      }
    },
    [loadStrokes, notify, refreshGallery]
  );

  const applyNewCanvas = useCallback(() => {
    loadStrokes([]);
    setArtworkName('Untitled Canvas');
    setCurrentArtworkId(null);
    setSavedSignature(null);
    setCanvasBg(DEFAULT_BG);
    setShowGrid(true);
    setGalleryOpen(false);
    setSidebarActive('studio');
    notify('New canvas is ready.');
  }, [loadStrokes, notify]);

  const handleNewArtwork = useCallback(() => {
    if (isDirty && (!isEmpty || currentArtworkId)) {
      setConfirmNew(true);
      return;
    }
    applyNewCanvas();
  }, [isDirty, isEmpty, currentArtworkId, applyNewCanvas]);

  const confirmDeleteArtwork = useCallback(async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (!target) return;
    try {
      await deleteArtwork(target.id);
      if (target.id === currentArtworkId) {
        setCurrentArtworkId(null);
        setSavedSignature(null);
        notify(`Deleted “${target.name}” from Gallery. The canvas is now unsaved.`);
      } else {
        notify(`Deleted “${target.name}”.`);
      }
      await refreshGallery();
    } catch (error) {
      notify(`Could not delete. ${error?.message || ''}`.trim());
    }
  }, [confirmDelete, currentArtworkId, notify, refreshGallery]);

  const handleDoodle = useCallback(
    (doodleId, batch) => {
      if (!batch || batch.length === 0) return;
      commitStrokes(batch);
      const name = getDoodleName(doodleId) || 'Doodle';
      notify(`${name} added. Use Undo to remove it.`);
    },
    [commitStrokes, notify]
  );

  const handleSmooth = useCallback(() => {
    if (isEmpty) {
      notify('Nothing to smooth yet.');
      return;
    }
    const next = smoothStrokes(strokes);
    if (!next.changed) {
      notify('Strokes are already smooth.');
      return;
    }
    replaceStrokes(next.strokes);
    notify('Strokes smoothed. Use Undo to restore them.');
  }, [isEmpty, notify, replaceStrokes, strokes]);

  const handleOpenGesture = useCallback(() => {
    setSidebarActive('gesture');
    openSection('gesture');
  }, [openSection]);

  const handleOpenSettings = useCallback(() => {
    openSection('canvas');
  }, [openSection]);

  const handleOpenHelp = useCallback(() => {
    notify('Shortcuts: B brush · E eraser · D debug · Ctrl+S save · Ctrl+Z undo · Ctrl+Shift+Z redo.');
  }, [notify]);

  const handleExport = useCallback(async () => {
    try {
      const result = await exportArtworkPng({ background: canvasBg, strokes });
      notify(`PNG export started: ${result.filename} (${result.width} × ${result.height}).`);
    } catch (error) {
      notify(`PNG export failed. ${error?.message || 'Please try again.'}`);
    }
  }, [canvasBg, strokes, notify]);

  const handleBackendClick = useCallback(() => {
    if (backend.isConnected) {
      notify('Backend connected. Hold the Point or Pinch draw gesture to draw with your hand.');
      return;
    }
    if (!camera.isOn || backend.status === 'offline') {
      notify('Start the camera to connect the backend for hand tracking.');
      return;
    }
    notify(backend.error?.message || 'Connecting to the backend for hand tracking…');
  }, [backend, camera.isOn, notify]);

  const handleOpenCamera = useCallback(() => {
    openSection('camera');
  }, [openSection]);

  const toggleWorkspaceMenu = useCallback(() => {
    setWorkspaceMenuOpen((open) => !open);
  }, []);

  const closeWorkspaceMenu = useCallback(() => setWorkspaceMenuOpen(false), []);

  /* Keyboard shortcuts */
  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;

      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;

      if (mod && key === 's') {
        event.preventDefault();
        if (event.shiftKey) handleSaveAsClick();
        else handleSaveClick();
        return;
      }
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (mod) return;

      if (key === 'b') selectTool('brush');
      else if (key === 'e') selectTool('eraser');
      else if (key === 'd') toggleDebug();
      else if (key === 'escape') {
        setConfirmClear(false);
        setConfirmDelete(null);
        setConfirmNew(false);
        setGalleryOpen(false);
        setWorkspaceMenuOpen(false);
        setInspectorOpen(false);
        setSidebarActive((prev) => (prev === 'gallery' ? 'studio' : prev));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, undo, selectTool, toggleDebug, handleSaveClick, handleSaveAsClick]);

  const dialogCopy = nameDialog ? NAME_DIALOG_COPY[nameDialog.mode] : null;

  return (
    <div className="app">
      <div className="shell">
        <Sidebar
          activeKey={sidebarActive}
          onNavigate={handleNavigate}
          onSelectTool={selectTool}
          onOpenGesture={handleOpenGesture}
          onOpenSettings={handleOpenSettings}
          onOpenHelp={handleOpenHelp}
        />

        <div className="main">
          <Topbar
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            backend={backend}
            camera={camera}
            debugMode={debugMode}
            onToggleDebug={toggleDebug}
            onExport={handleExport}
            onSave={handleSaveClick}
            onSaveAs={handleSaveAsClick}
            saving={saving}
            workspaceName={artworkName}
            workspaceMenuOpen={workspaceMenuOpen}
            onToggleWorkspaceMenu={toggleWorkspaceMenu}
            onCloseWorkspaceMenu={closeWorkspaceMenu}
            onRenameWorkspace={handleRenameClick}
            onOpenGallery={openGallery}
            savedStatus={savedStatus}
            inspectorOpen={inspectorOpen}
            onToggleInspector={() => setInspectorOpen((v) => !v)}
            onBackendClick={handleBackendClick}
            onCameraClick={handleOpenCamera}
          />

          <div className="workbench">
            <main className="workspace">
              <DrawingCanvas
                activeTool={activeTool}
                color={color}
                brushSize={brushSize}
                eraserSize={eraserSize}
                smoothing={smoothing}
                canvasBg={canvasBg}
                showGrid={showGrid}
                zoom={zoom}
                strokes={strokes}
                isEmpty={isEmpty}
                canUndo={canUndo}
                cameraOn={camera.isOn}
                gestureMode={gestureMode}
                doodlesEnabled={doodlesEnabled}
                onStrokeComplete={commitStroke}
                onDoodle={handleDoodle}
              />

              <FloatingToolbar
                activeTool={activeTool}
                onToolChange={selectTool}
                canUndo={canUndo}
                canRedo={canRedo}
                onUndo={undo}
                onRedo={redo}
                onSmooth={handleSmooth}
                canSmooth={!isEmpty}
                onClear={requestClear}
                zoom={zoom}
                onZoomIn={zoomIn}
                onZoomOut={zoomOut}
                onResetZoom={resetZoom}
              />
            </main>

            {inspectorOpen && (
              <button
                type="button"
                className="inspector-scrim"
                aria-label="Close inspector"
                onClick={() => setInspectorOpen(false)}
              />
            )}

            <PropertiesInspector
              open={inspectorOpen}
              onClose={() => setInspectorOpen(false)}
              focusRequest={focusRequest}
              gestureMode={gestureMode}
              onGestureModeChange={selectGesture}
              activeTool={activeTool}
              onToolChange={selectTool}
              color={color}
              onColorChange={setColor}
              brushSize={brushSize}
              onBrushSizeChange={setBrushSize}
              eraserSize={eraserSize}
              onEraserSizeChange={setEraserSize}
              smoothing={smoothing}
              onSmoothingChange={setSmoothing}
              canvasBg={canvasBg}
              onCanvasBgChange={setCanvasBg}
              showGrid={showGrid}
              onShowGridChange={setShowGrid}
              camera={camera}
              debugMode={debugMode}
              onToggleDebug={toggleDebug}
              backend={backend}
              doodlesEnabled={doodlesEnabled}
              onDoodlesEnabledChange={setDoodlesEnabled}
            />
          </div>
        </div>
      </div>

      <GalleryPanel
        open={galleryOpen}
        items={galleryItems}
        loading={galleryLoading}
        currentId={currentArtworkId}
        onClose={closeGallery}
        onOpenArtwork={handleOpenArtwork}
        onNewArtwork={handleNewArtwork}
        onRename={handleGalleryRename}
        onDelete={setConfirmDelete}
      />

      {nameDialog && dialogCopy && (
        <ArtworkNameDialog
          key={`${nameDialog.mode}-${nameDialog.artworkId || ''}-${nameDialog.initial}`}
          title={dialogCopy.title}
          description={dialogCopy.description}
          initialValue={nameDialog.initial}
          confirmLabel={dialogCopy.confirmLabel}
          onConfirm={handleNameSubmit}
          onCancel={() => setNameDialog(null)}
        />
      )}

      {confirmClear && (
        <ConfirmDialog
          title="Clear the canvas?"
          message="This removes all artwork from the canvas. You can undo this action."
          confirmLabel="Clear canvas"
          cancelLabel="Cancel"
          onConfirm={confirmClearCanvas}
          onCancel={() => setConfirmClear(false)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete “${confirmDelete.name}”?`}
          message="This removes the artwork from your browser Gallery. This cannot be undone."
          confirmLabel="Delete artwork"
          cancelLabel="Cancel"
          onConfirm={confirmDeleteArtwork}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {confirmNew && (
        <ConfirmDialog
          title="Start a new canvas?"
          message="Your current canvas has unsaved changes. Start a new canvas anyway?"
          confirmLabel="New canvas"
          cancelLabel="Cancel"
          icon={Plus}
          tone="accent"
          onConfirm={() => {
            setConfirmNew(false);
            applyNewCanvas();
          }}
          onCancel={() => setConfirmNew(false)}
        />
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
