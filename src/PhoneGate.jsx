import React, { useState } from 'react';
import { LockKeyhole, MessageCircle, Phone, ShieldCheck } from 'lucide-react';

const officePhone = '+19039385626';

export default function PhoneGate({ t, onSignedIn }) {
  const [phone, setPhone] = useState('');
  const [lastName, setLastName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const helpWa = 'https://wa.me/19039385626?text=' + encodeURIComponent(
    t('Hola, necesito ayuda para entrar a mi cuenta.', 'Hi, I need help signing in to my account.')
  );

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/phone-login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, lastName }),
      });
      if (!response.ok) {
        setError(response.status === 400 ? 'invalid' : 'unavailable');
        return;
      }

      const current = await fetch('/api/session/me', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!current.ok) throw Error();
      const session = await current.json();
      if (!session.authenticated) throw Error();

      setPhone('');
      setLastName('');
      onSignedIn?.(session);
    } catch {
      setError('unavailable');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-intro">
        <span className="login-shield" aria-hidden="true">
          <ShieldCheck size={25} />
        </span>
        <div>
          <div className="eyebrow">{t('SU CUENTA GREENLITE', 'YOUR GREENLITE ACCOUNT')}</div>
          <h2 id="login-title">{t('Bienvenido a su cuenta', 'Welcome to your account')}</h2>
          <p>
            {t(
              'Use el teléfono y el apellido que aparecen en su póliza.',
              'Use the phone number and last name shown on your policy.'
            )}
          </p>
        </div>
      </div>

      <form className="login-form" onSubmit={submit} aria-busy={busy}>
        <label htmlFor="login-phone">{t('Teléfono en la póliza', 'Phone number on your policy')}</label>
        <input
          className="input"
          id="login-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={32}
          required
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value);
            setError('');
          }}
          disabled={busy}
          placeholder="(903) 555-1234"
        />

        <label htmlFor="login-last-name">{t('Apellido en la póliza', 'Last name on your policy')}</label>
        <input
          className="input"
          id="login-last-name"
          autoComplete="family-name"
          autoCapitalize="words"
          spellCheck="false"
          maxLength={128}
          required
          value={lastName}
          onChange={(event) => {
            setLastName(event.target.value);
            setError('');
          }}
          disabled={busy}
        />

        {error && (
          <div className="form-error" role="alert">
            {error === 'invalid'
              ? t(
                  'No pudimos verificar los datos. Revise el teléfono y el apellido de su póliza, o llámenos o escríbanos por WhatsApp.',
                  'We could not verify those details. Check the phone number and last name on your policy, or call or message us on WhatsApp.'
                )
              : t(
                  'El acceso no está disponible ahora. Llámenos o escríbanos por WhatsApp para recibir ayuda.',
                  'Sign-in is unavailable right now. Call or message us on WhatsApp for help.'
                )}
          </div>
        )}

        <button className="button" disabled={busy} aria-busy={busy}>
          {busy ? t('Un momento...', 'Please wait...') : t('Entrar a mi cuenta', 'Sign in to my account')}
        </button>
      </form>

      <div className="login-help">
        <span className="login-help-label">
          <LockKeyhole size={15} aria-hidden="true" />
          {t('¿Necesita ayuda para entrar?', 'Need help signing in?')}
        </span>
        <div className="login-help-actions">
          <a href={'tel:' + officePhone}>
            <Phone size={15} aria-hidden="true" />
            {t('Llamar', 'Call')}
          </a>
          <a href={helpWa} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}
