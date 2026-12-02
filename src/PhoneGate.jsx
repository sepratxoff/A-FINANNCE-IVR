import React,{useState} from 'react';
import {LockKeyhole,Phone,Link2,ChevronRight,ShieldCheck} from 'lucide-react';

// Design preview only: do not collect customer details until login is ready.
export default function PhoneGate({t}){
 const [option,setOption]=useState('');
 return <section className="login-panel" aria-labelledby="login-title">
  <div className="login-intro">
   <span className="login-shield" aria-hidden="true"><ShieldCheck size={25}/></span>
   <div><div className="eyebrow">{t('SU CUENTA GREENLITE','YOUR GREENLITE ACCOUNT')}</div>
    <h2 id="login-title">{t('Bienvenido a su cuenta','Welcome to your account')}</h2>
    <p>{t('Elija cómo desea entrar. Estamos aquí para ayudarle.','Choose how you would like to sign in. We are here to help.')}</p>
   </div>
  </div>
  <div className="login-options" aria-label={t('Opciones para entrar','Sign-in options')}>
   <button type="button" className="login-option" aria-expanded={option==='phone'} aria-controls="login-option-detail" onClick={()=>setOption(option==='phone'?'':'phone')}>
    <span className="tile green" aria-hidden="true"><Phone size={22}/></span><span className="login-option-copy"><strong>{t('Entrar con teléfono y apellido','Sign in with phone and last name')}</strong><small>{t('Use los datos que tiene con nosotros','Use the information you have on file with us')}</small></span><ChevronRight className="login-chevron" size={20} aria-hidden="true"/>
   </button>
   <button type="button" className="login-option" aria-expanded={option==='magic'} aria-controls="login-option-detail" onClick={()=>setOption(option==='magic'?'':'magic')}>
    <span className="tile amber" aria-hidden="true"><Link2 size={22}/></span><span className="login-option-copy"><strong>{t('Enlace mágico','Magic link')}</strong><small>{t('Entre con el enlace que recibió','Sign in with the link you received')}</small></span><ChevronRight className="login-chevron" size={20} aria-hidden="true"/>
   </button>
  </div>
  <div id="login-option-detail" aria-live="polite">{option&&<div className="login-detail">
   <strong>{option==='phone'?t('Próximamente','Coming soon'):t('¿Ya tiene su enlace?','Have your link?')}</strong>
   <p>{option==='phone'?t('El acceso con teléfono y apellido aún no está disponible. Llame a la oficina y con gusto le ayudamos.','Phone and last name sign-in is not available yet. Call the office and we will be happy to help.'):t('Si recibió un enlace de Greenlite, ábralo para entrar. Para recibir ayuda, llame a la oficina.','If you received a Greenlite link, open it to sign in. Call the office for help.')}</p>
  </div>}</div>
  <div className="login-help"><span><LockKeyhole size={15} aria-hidden="true"/>{t('¿Necesita ayuda para entrar?','Need help signing in?')}</span><a href="tel:+19039385626">{t('Llamar a la oficina','Call the office')} <span aria-hidden="true">→</span></a></div>
 </section>;
}
