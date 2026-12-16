import Footer from '../components/Footer.jsx';
import Header from '../components/Header.jsx';
import './AppLayout.css';

export default function AppLayout({ children }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header />
      <main className="app-main" id="main-content">
        {children}
      </main>
      <Footer />
    </div>
  );
}
