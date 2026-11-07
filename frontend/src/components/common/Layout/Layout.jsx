import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Header from '../Header/Header';
import Footer from '../Footer/Footer';
import Toasts from '../Toasts/Toasts';
import LibraryDrawer from '../../../features/session/LibraryDrawer';
import CrashRecoveryManager from '../../../features/session/CrashRecoveryManager';
import LiveKeyboardShortcuts from '../../../features/session/LiveKeyboardShortcuts';
import ProjectorMiniPreview from '../../../features/projector/ProjectorMiniPreview';
import './Layout.css';

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const operational = /^\/(kirtan|katha|shabad|ang|bani)(\/|$)/.test(pathname);
  const reader = /^\/(shabad|ang|bani)(\/|$)/.test(pathname);
  const [previewExpanded, setPreviewExpanded] = useState(true);
  return (
    <>
      <Header />
      <main className={`site-main${reader && previewExpanded ? ' site-main-presenter' : ''}`}>
        {children}
      </main>
      {operational && <ProjectorMiniPreview docked={reader} onExpandedChange={setPreviewExpanded} />}
      <Footer />
      <Toasts />
      <LibraryDrawer />
      <CrashRecoveryManager />
      <LiveKeyboardShortcuts />
    </>
  );
}
