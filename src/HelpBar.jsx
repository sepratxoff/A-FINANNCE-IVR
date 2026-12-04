import React, { useState } from 'react';
import { ChevronDown, MessageCircle, Phone } from 'lucide-react';

export default function HelpBar({ t, wa, helpbarRef }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <footer className="helpbar" ref={helpbarRef}>
      <div className="help-inner">
        <div className="help-main">
          <button
            type="button"
            className="help-toggle"
            aria-expanded={expanded}
            aria-controls="help-details"
            onClick={() => setExpanded((value) => !value)}
          >
            <MessageCircle className="help-toggle-icon" size={17} aria-hidden="true" />
            <strong>{t('¿Necesita ayuda?', 'Need help?')}</strong>
            <ChevronDown className="help-toggle-chevron" size={17} aria-hidden="true" />
          </button>
          <div className="help-actions">
            <a className="whatsapp" href={wa} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={17} aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
            <a className="call" href="tel:+19039385626">
              <Phone size={17} aria-hidden="true" />
              <span>{t('Llamar', 'Call')}</span>
            </a>
          </div>
        </div>
        <div className="help-details" id="help-details" hidden={!expanded}>
          <strong>{t('Horario de atención', 'Office hours')}</strong>
          <span>{t('Lun–Jue 9–5:30 · Vie 9–6 · Sáb 9–12', 'Mon–Thu 9–5:30 · Fri 9–6 · Sat 9–12')}</span>
        </div>
      </div>
    </footer>
  );
}
