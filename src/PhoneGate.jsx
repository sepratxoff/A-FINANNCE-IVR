import React,{useState} from 'react';
import {LockKeyhole,Phone} from 'lucide-react';
// UI preview only. Do not accept customer details until abuse controls are in place.
export default function PhoneGate({t}){
 const [option,setOption]=useState('');
 return <section className="panel gate"><div className="round-icon"><LockKeyhole size={24}/></div>
 <h2>{t('Entrar a su cuenta','Sign in to your account')}</h2>
 <button className="button" type="button" onClick={()=>setOption('phone')}>{t('Entrar con teléfono y apellido','Sign in with phone and last name')}</button>
 <button className="button secondary" type="button" onClick={()=>setOption('magic')}>{t('Enlace mágico','Magic link')}</button>
 {option==='phone'&&<p role="status">{t('El acceso por teléfono y apellido aún no está disponible. Llame a la oficina para recibir ayuda.','Phone and last name sign-in is not available yet. Please call the office for help.')}</p>}
 {option==='magic'&&<p role="status">{t('Si recibió un enlace de Greenlite, ábralo para entrar. Para recibir ayuda, llame a la oficina.','If you received a Greenlite link, open it to sign in. Call the office for help.')}</p>}
 <a className="button secondary" href="tel:+19039385626"><Phone size={18}/>{t('Llamar a la oficina','Call the office')}</a></section>;
}
