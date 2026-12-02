import React,{useState} from 'react';
import {LockKeyhole,ShieldCheck} from 'lucide-react';

export default function PhoneGate({t,onSignedIn}){
 const [phone,setPhone]=useState(''),[lastName,setLastName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(event){event.preventDefault();if(busy)return;setBusy(true);setError('');
  try{const response=await fetch('/api/auth/phone-login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,lastName})});
   if(!response.ok){setError(response.status===400?'invalid':'unavailable');return}
   const current=await fetch('/api/session/me',{credentials:'same-origin',cache:'no-store'});if(!current.ok)throw Error();const session=await current.json();if(!session.authenticated)throw Error();setPhone('');setLastName('');onSignedIn?.(session);
  }catch{setError('unavailable')}finally{setBusy(false)}
 }
 return <section className="login-panel" aria-labelledby="login-title">
  <div className="login-intro">
   <span className="login-shield" aria-hidden="true"><ShieldCheck size={25}/></span>
   <div><div className="eyebrow">{t('SU CUENTA GREENLITE','YOUR GREENLITE ACCOUNT')}</div>
    <h2 id="login-title">{t('Bienvenido a su cuenta','Welcome to your account')}</h2>
    <p>{t('Ingrese su teléfono y apellido para entrar.','Enter your phone number and last name to sign in.')}</p>
   </div>
  </div>
  <form className="login-form" onSubmit={submit}>
   <label htmlFor="login-phone">{t('Teléfono','Phone number')}</label><input className="input" id="login-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={32} required value={phone} onChange={e=>{setPhone(e.target.value);setError('')}} disabled={busy} placeholder="(903) 555-1234"/>
   <label htmlFor="login-last-name">{t('Apellido','Last name')}</label><input className="input" id="login-last-name" autoComplete="family-name" maxLength={128} required value={lastName} onChange={e=>{setLastName(e.target.value);setError('')}} disabled={busy}/>
   {error&&<div className="form-error" role="alert">{error==='invalid'?t('No pudimos verificar sus datos. Revise su teléfono y apellido o llame a la oficina.','We could not verify your details. Check your phone number and last name or call the office.'):t('El acceso no está disponible en este momento. Llame a la oficina para recibir ayuda.','Sign-in is currently unavailable. Call the office for help.')}</div>}
   <button className="button" disabled={busy}>{busy?t('Un momento...','Please wait...'):t('Entrar a mi cuenta','Sign in to my account')}</button>
  </form>
  <div className="login-help"><span><LockKeyhole size={15} aria-hidden="true"/>{t('¿Necesita ayuda para entrar?','Need help signing in?')}</span><a href="tel:+19039385626">{t('Llamar a la oficina','Call the office')} <span aria-hidden="true">→</span></a></div>
 </section>;
}
