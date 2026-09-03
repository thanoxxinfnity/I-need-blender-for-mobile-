import { useState } from 'react';
import Toolbar from './components/Toolbar';
import Viewer from './components/Viewer';
import BoneTree from './components/BoneTree';
import Inspector from './components/Inspector';
import FacePanel from './components/FacePanel';

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <Toolbar onToggleSidebar={() => setSidebarOpen((v) => !v)} />
      <div className="app-body">
        <div className="viewport">
          <Viewer />
        </div>
        <div className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
          <div className="sidebar-scroll">
            <BoneTree />
            <Inspector />
            <FacePanel />
          </div>
          <button className="icon-btn mobile-only sidebar-close" onClick={() => setSidebarOpen(false)}>
            Close ✕
          </button>
        </div>
      </div>
    </div>
  );
}
