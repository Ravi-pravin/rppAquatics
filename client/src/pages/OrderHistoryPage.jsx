import OrderHistorySection from '../components/OrderHistorySection.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import './orders.css';

export default function OrderHistoryPage() {
  useDocumentTitle(`Your orders | ${APP_NAME}`);

  return (
    <div className="container order-page">
      <PageIntro
        eyebrow="Account"
        title="Your orders"
        description="Track orders in process before arrival, delivered orders, and cancelled orders."
      />
      <OrderHistorySection limit={10} />
    </div>
  );
}
