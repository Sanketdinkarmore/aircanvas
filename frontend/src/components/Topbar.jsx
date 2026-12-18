import { useEffect, useRef } from 'react';
import {
  Bug,
  ChevronDown,
  Copy,
  Download,
  FolderOpen,
  Loader2,
  PanelRight,
  Pencil,
  PenLine,
  Redo2,
  Save,
  Undo2,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
} from 'lucide-react';
import Logo from './Logo';
import { backendInfo } from '../utils/tracking';

export default function Topbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  backend,
  camera,
  debugMode,
  onToggleDebug,
  onExport,
  onSave,
  onSaveAs,
  saving,
  workspaceName,
  workspaceMenuOpen,
  onToggleWorkspaceMenu,
  onCloseWorkspaceMenu,
  onRenameWorkspace,
  onOpenGallery,
  savedStatus,
  inspectorOpen,
  onToggleInspector,
  onBackendClick,
  onCameraClick,
}) {
  const workspaceWrapRef = useRef(null);

  // Close the workspace menu when the user clicks or taps outside it.
  useEffect(() => {
    if (!workspaceMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!workspaceWrapRef.current?.contains(event.target)) onCloseWorkspaceMenu();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [workspaceMenuOpen, onCloseWorkspaceMenu]);

  const backendStatus = backendInfo(backend.status);
  const backendBusy =
    backend.status === 'connecting' ||
    backend.status === 'waking' ||
    backend.status === 'reconnecting';
  const cameraLabel = camera.isOn
    ? 'Camera live'
    : camera.isRequesting
      ? 'Camera starting'
      : camera.status === 'error'
        ? 'Camera error'
        : 'Camera off';
  const cameraDot = camera.isOn
    ? 'dot--success'
    : camera.status === 'error'
      ? 'dot--warning'
      : camera.isRequesting
        ? 'dot--accent'
        : '';

  return (
    <header className={`topbar ${workspaceMenuOpen ? 'has-menu' : ''}`}>
      <div className="topbar-left">
        <span className="mobile-brand" aria-hidden="true">
          <Logo size={24} />
          <span>AirCanvas</span>
        </span>

        <div className="workspace-wrap" ref={workspaceWrapRef}>
          <button
            type="button"
            className="workspace-switch tip-bottom"
            data-tip="Workspace menu · rename or save"
            aria-label={`Artwork: ${workspaceName}. Open workspace menu`}
            aria-haspopup="menu"
            aria-expanded={workspaceMenuOpen}
            onClick={onToggleWorkspaceMenu}
          >
            <PenLine size={14} strokeWidth={1.9} className="workspace-icon" aria-hidden="true" />
            <span className="workspace-name">{workspaceName}</span>
            <ChevronDown size={13} className="workspace-chevron" aria-hidden="true" />
          </button>

          {workspaceMenuOpen && (
            <div className="workspace-menu" role="menu" aria-label="Artwork actions">
                <button
                  type="button"
                  role="menuitem"
                  className="workspace-menu-item"
                  onClick={onRenameWorkspace}
                >
                  <Pencil size={14} strokeWidth={1.9} aria-hidden="true" />
                  <span>Rename artwork</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="workspace-menu-item"
                  disabled={saving}
                  onClick={onSave}
                >
                  <Save size={14} strokeWidth={1.9} aria-hidden="true" />
                  <span>Save artwork</span>
                  <span className="menu-shortcut">Ctrl+S</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="workspace-menu-item"
                  disabled={saving}
                  onClick={onSaveAs}
                >
                  <Copy size={14} strokeWidth={1.9} aria-hidden="true" />
                  <span>Save a copy</span>
                  <span className="menu-shortcut">Ctrl+Shift+S</span>
                </button>
                <span className="workspace-menu-sep" aria-hidden="true" />
                <button
                  type="button"
                  role="menuitem"
                  className="workspace-menu-item"
                  onClick={onOpenGallery}
                >
                  <FolderOpen size={14} strokeWidth={1.9} aria-hidden="true" />
                  <span>Open Gallery</span>
                </button>
            </div>
          )}
        </div>

        <span className="saved-state">
          <span className={`dot ${savedStatus.tone}`} aria-hidden="true" />
          {savedStatus.text}
        </span>
      </div>

      <div className="topbar-center">
        <div className="history-group" role="group" aria-label="History">
          <button
            type="button"
            className="icon-btn tip-bottom"
            data-tip={canUndo ? 'Undo · Ctrl+Z' : 'Nothing to undo'}
            aria-label="Undo"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 size={16} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn tip-bottom"
            data-tip={canRedo ? 'Redo · Ctrl+Shift+Z' : 'Nothing to redo'}
            aria-label="Redo"
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Redo2 size={16} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="chip tip-bottom"
          data-tip={`Backend connection · ${backendStatus.label}`}
          aria-label={`Backend status: ${backendStatus.label}`}
          onClick={onBackendClick}
        >
          {backend.status === 'connected' ? (
            <Wifi size={13} strokeWidth={1.9} aria-hidden="true" />
          ) : backendBusy ? (
            <Loader2 size={13} className="spin-icon" aria-hidden="true" />
          ) : (
            <WifiOff size={13} strokeWidth={1.9} aria-hidden="true" />
          )}
          <span className="chip-label">{backendStatus.chip}</span>
          <span className={`dot ${backendStatus.dot}`} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="chip tip-bottom"
          data-tip="Camera · open camera panel"
          aria-label={`Camera status: ${cameraLabel}`}
          onClick={onCameraClick}
        >
          {camera.isOn ? (
            <Video size={13} strokeWidth={1.9} aria-hidden="true" />
          ) : (
            <VideoOff size={13} strokeWidth={1.9} aria-hidden="true" />
          )}
          <span className="chip-label">{cameraLabel}</span>
          <span className={`dot ${cameraDot}`} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`topbar-btn tip-bottom ${debugMode ? 'is-active' : ''}`}
          data-tip="Toggle debug panel · D"
          aria-label="Toggle debug mode"
          aria-pressed={debugMode}
          onClick={onToggleDebug}
        >
          <Bug size={15} strokeWidth={1.9} aria-hidden="true" />
          <span className="btn-label">Debug</span>
        </button>

        <button
          type="button"
          className={`icon-btn inspector-toggle tip-bottom ${inspectorOpen ? 'is-active' : ''}`}
          data-tip="Inspector"
          aria-label="Toggle inspector"
          aria-pressed={inspectorOpen}
          onClick={onToggleInspector}
        >
          <PanelRight size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>

        <span className="topbar-sep" aria-hidden="true" />

        <button
          type="button"
          className="btn-primary tip-bottom"
          data-tip="Save artwork to Gallery · Ctrl+S"
          onClick={onSave}
          disabled={saving}
        >
          <Save size={14} strokeWidth={2} aria-hidden="true" />
          <span className="btn-label">{saving ? 'Saving…' : 'Save'}</span>
        </button>

        <button
          type="button"
          className="btn-secondary tip-bottom"
          data-tip="Export canvas as PNG · 1280 × 800"
          aria-label="Export PNG"
          onClick={onExport}
        >
          <Download size={14} strokeWidth={2} aria-hidden="true" />
          <span className="btn-label">Export PNG</span>
        </button>
      </div>
    </header>
  );
}
