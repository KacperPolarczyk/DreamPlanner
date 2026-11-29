import { useEffect, useState } from 'react';

/** Baner widoczny, gdy przeglądarka straci połączenie z internetem. */
export default function OfflineBanner() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="alert"
      data-testid="offline-banner"
      style={{
        background: '#fef3c7',
        color: '#92400e',
        border: '1px solid #f59e0b',
        borderRadius: 8,
        padding: '10px 14px',
        margin: '8px 0',
      }}
    >
      Jesteś offline. Sprawdź połączenie z internetem – zmiany nie zostaną zapisane, dopóki sieć nie wróci.
    </div>
  );
}