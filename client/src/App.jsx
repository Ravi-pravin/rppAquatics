import { useMediaProtection } from './hooks/useMediaProtection.js';
import AppLayout from './layouts/AppLayout.jsx';
import AppRoutes from './routes/AppRoutes.jsx';

function App() {
  useMediaProtection();

  return (
    <AppLayout>
      <AppRoutes />
    </AppLayout>
  );
}

export default App;
