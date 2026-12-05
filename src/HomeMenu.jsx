import React from 'react';
import { buildRouteHref } from './navigation.js';
import {
  BadgeDollarSign,
  CalendarClock,
  CarFront,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  HandCoins,
  MessageCircleQuestion,
  ShieldUser,
  ReceiptText,
  WalletCards,
} from 'lucide-react';

// Keep route metadata in one place for the home menu, page headings, and QR kit.
export const items = [
  ['pay-insurance', WalletCards, 'Pagar mi seguro', 'Revise sus opciones de pago', 'Pay insurance', 'Review your payment options', 'green'],
  ['renew-loan', CalendarClock, 'Renovar mi préstamo', 'Solicite renovar su préstamo', 'Renew my loan', 'Request a loan renewal', 'amber'],
  ['pay-loan', ReceiptText, 'Pagar mi préstamo', 'Revise su saldo y opciones de pago', 'Pay my loan', 'Review your balance and payment options', 'amber'],
  ['apply-loan', BadgeDollarSign, 'Conocer opciones de préstamo', 'Comuníquese con nuestra oficina', 'Ask about a loan', 'Contact our office about loan options', 'amber'],
  ['faq', MessageCircleQuestion, 'Preguntas frecuentes', 'Horarios, pagos y ayuda', 'Frequently asked questions', 'Hours, payments and help', 'slate'],
  ['my-requests', ClipboardList, 'Mis solicitudes', 'Revise el estado de sus solicitudes', 'My requests', 'Check the status of your requests', 'slate'],
  ['change-insurance', CarFront, 'Solicitar un cambio', 'Pida actualizar su póliza', 'Request a policy change', 'Ask us to update your policy', 'green'],
  ['insurance-card', ShieldUser, 'Ver mi tarjeta de seguro', 'Vea o solicite una copia', 'View my insurance card', 'View or request a copy', 'green'],
];

const primaryRoutes = ['pay-insurance', 'insurance-card', 'change-insurance'];
const loanRoutes = ['pay-loan', 'renew-loan', 'apply-loan'];
const helpRoutes = ['my-requests', 'faq'];

export function handleMenuNavigation(event, href, onNavigate) {
  if (
    !onNavigate || event.defaultPrevented || (event.button != null && event.button !== 0) ||
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
  ) return false;

  event.preventDefault();
  onNavigate(href);
  return true;
}

function MenuCard({ item, t, onNavigate, search, lang }) {
  const [slug, Icon, spanish, spanishDescription, english, englishDescription, color] = item;
  const href = buildRouteHref('/' + slug, search, lang);
  const navigate = (event) => handleMenuNavigation(event, href, onNavigate);

  return (
    <a
      className="menu-card"
      data-route={slug}
      href={href}
      onClick={navigate}
    >
      <span className={'tile ' + color} aria-hidden="true">
        <Icon size={24} strokeWidth={2} />
      </span>
      <span className="menu-text">
        <strong>{t(spanish, english)}</strong>
        <small>{t(spanishDescription, englishDescription)}</small>
      </span>
      <ChevronRight className="chevron" size={20} aria-hidden="true" />
    </a>
  );
}

function MenuGroup({ icon: Icon, color, title, description, count, items: groupItems, t, onNavigate, search, lang }) {
  return (
    <details className="home-menu-group">
      <summary className="home-menu-summary">
        <span className={'home-group-icon ' + color} aria-hidden="true">
          <Icon size={21} />
        </span>
        <span className="home-group-copy">
          <strong>{t(title[0], title[1])}</strong>
          <small>{t(description[0], description[1])}</small>
        </span>
        <span className="home-group-count">{t(count[0], count[1])}</span>
        <ChevronDown className="home-group-chevron" size={20} aria-hidden="true" />
      </summary>
      <div className="menu home-menu-sublist">
        {groupItems.map((item) => (
          <MenuCard key={item[0]} item={item} t={t} onNavigate={onNavigate} search={search} lang={lang} />
        ))}
      </div>
    </details>
  );
}

export default function HomeMenu({ t, onNavigate, search = '', lang }) {
  const findRoutes = (routes) => routes.map((slug) => items.find((item) => item[0] === slug)).filter(Boolean);
  const primaryItems = findRoutes(primaryRoutes);
  const loanItems = findRoutes(loanRoutes);
  const helpItems = findRoutes(helpRoutes);

  return (
    <div className="home-menu">
      <section className="home-menu-section" aria-labelledby="common-actions-title">
        <div className="section-label">
          <h2 id="common-actions-title" className="section-label-title">
            {t('LO MÁS SOLICITADO', 'POPULAR ACTIONS')}
          </h2>
          <span>{t('3 opciones', '3 actions')}</span>
        </div>
        <div className="menu">
          {primaryItems.map((item) => (
            <MenuCard key={item[0]} item={item} t={t} onNavigate={onNavigate} search={search} lang={lang} />
          ))}
        </div>
      </section>

      <MenuGroup
        icon={HandCoins}
        color="amber"
        title={['Préstamos', 'Loans']}
        description={['Pagos, renovaciones y más', 'Payments, renewals and more']}
        count={['3 opciones', '3 options']}
        items={loanItems}
        t={t}
        onNavigate={onNavigate}
        search={search}
        lang={lang}
      />
      <MenuGroup
        icon={MessageCircleQuestion}
        color="slate"
        title={['Ayuda', 'Help']}
        description={['Preguntas y respuestas', 'Questions and answers']}
        count={['2 opciones', '2 options']}
        items={helpItems}
        t={t}
        onNavigate={onNavigate}
        search={search}
        lang={lang}
      />
    </div>
  );
}
