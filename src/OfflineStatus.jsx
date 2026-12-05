import React from 'react';
import { WifiOff } from 'lucide-react';

export default function OfflineStatus({ t, online }) {
  if (online) return null;

  return (
    <aside className="offline-status" role="status" aria-live="polite">
      <WifiOff size={18} aria-hidden="true" />
      <span>
        <strong>{t('Conexión limitada', 'Limited connection')}</strong>
        {' · '}
        {t(
          'Puede consultar la ayuda guardada. No se enviarán solicitudes hasta que vuelva la conexión.',
          'Saved help is available. Requests will not be sent until your connection returns.'
        )}
      </span>
    </aside>
  );
}
