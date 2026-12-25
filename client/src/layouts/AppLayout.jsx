import { useLocation } from 'react-router-dom';
import Footer from '../components/Footer.jsx';
import Header from '../components/Header.jsx';
import './AppLayout.css';

export default function AppLayout({ children }) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <div className="app-shell" id="top">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header />
      <main className={isHome ? 'app-main app-main-home' : 'app-main'} id="main-content">
        {children}
      </main>
      <Footer />
    </div>
  );
}
