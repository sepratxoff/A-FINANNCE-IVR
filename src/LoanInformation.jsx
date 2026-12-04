import React from 'react';
import { Banknote, MessageCircle, Phone } from 'lucide-react';

export default function LoanInformation({ t, wa }) {
  return (
    <section className="panel loan-info" aria-labelledby="loan-info-title">
      <div className="loan-info-heading">
        <span className="loan-info-icon" aria-hidden="true">
          <Banknote size={22} />
        </span>
        <h2 id="loan-info-title">{t('Hablemos de sus opciones', 'Let’s discuss your options')}</h2>
      </div>
      <p>
        {t(
          'La solicitud de préstamo en línea no está disponible aquí. Llámenos para conocer las opciones. Esta página no recopila datos personales ni fotos.',
          'Online loan applications are not available here. Call to discuss your options. This page does not collect personal details or photos.'
        )}
      </p>
      <div className="loan-info-actions">
        <a className="button" href="tel:+19039385626">
          <Phone size={18} aria-hidden="true" />
          {t('Llamar a la oficina', 'Call the office')}
        </a>
        <a className="button secondary" href={wa} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18} aria-hidden="true" />
          WhatsApp
        </a>
      </div>
    </section>
  );
}
