import {
  Brush,
  Eraser,
  FolderOpen,
  Hand,
  HelpCircle,
  LayoutGrid,
  Settings,
} from 'lucide-react';
import Logo from './Logo';

function SideButton({ icon: Icon, label, tip, active, onClick }) {
  return (
    <button
      type="button"
      className={`side-btn tip-right ${active ? 'is-active' : ''}`}
      data-tip={tip}
      aria-label={label}
      aria-pressed={active || undefined}
      onClick={onClick}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}

export default function Sidebar({
  activeKey,
  onNavigate,
  onSelectTool,
  onOpenGesture,
  onOpenSettings,
  onOpenHelp,
}) {
  return (
    <aside className="sidebar" aria-label="AirCanvas navigation">
      <div className="sidebar-logo">
        <button
          type="button"
          className="logo-btn tip-right"
          data-tip="AirCanvas Studio"
          aria-label="AirCanvas Studio"
          onClick={() => onNavigate('studio')}
        >
          <Logo size={32} />
        </button>
      </div>

      <nav className="sidebar-group" aria-label="Workspace">
        <SideButton
          icon={LayoutGrid}
          label="Studio"
          tip="Studio · canvas"
          active={activeKey === 'studio'}
          onClick={() => onNavigate('studio')}
        />
        <SideButton
          icon={FolderOpen}
          label="Gallery"
          tip="Gallery · saved artworks"
          active={activeKey === 'gallery'}
          onClick={() => onNavigate('gallery')}
        />
      </nav>

      <span className="sidebar-divider" aria-hidden="true" />

      <nav className="sidebar-group" aria-label="Drawing tools">
        <SideButton
          icon={Brush}
          label="Brush tool"
          tip="Brush · B"
          active={activeKey === 'brush'}
          onClick={() => onSelectTool('brush')}
        />
        <SideButton
          icon={Eraser}
          label="Eraser tool"
          tip="Eraser · E"
          active={activeKey === 'eraser'}
          onClick={() => onSelectTool('eraser')}
        />
      </nav>

      <span className="sidebar-divider" aria-hidden="true" />

      <nav className="sidebar-group" aria-label="Tracking">
        <SideButton
          icon={Hand}
          label="Gesture mode"
          tip="Gesture mode"
          active={activeKey === 'gesture'}
          onClick={onOpenGesture}
        />
      </nav>

      <div className="sidebar-spacer" />

      <nav className="sidebar-group" aria-label="Support">
        <SideButton icon={HelpCircle} label="Help" tip="Help" onClick={onOpenHelp} />
        <SideButton
          icon={Settings}
          label="Canvas settings"
          tip="Canvas settings"
          onClick={onOpenSettings}
        />
      </nav>
    </aside>
  );
}
