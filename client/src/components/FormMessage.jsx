export default function FormMessage({ message, tone = 'info' }) {
  if (!message) {
    return null;
  }

  return (
    <p className={`form-message form-message-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {message}
    </p>
  );
}
