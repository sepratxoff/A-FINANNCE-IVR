import React,{useState} from 'react';
export default function ServiceRequest({type,policy,t,lang,sample=false}){
 const [choice,setChoice]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reference,setReference]=useState('');
 const isChange=type==='change_insurance',isRenew=type==='renew_loan';
 const choices=isChange?[['car',t('Agregar o quitar carro','Add or remove a car')],['driver',t('Agregar o quitar conductor','Add or remove a driver')],['address',t('Cambiar dirección','Change address')],['coverage_other',t('Cobertura u otro cambio','Coverage or another change')]]:isRenew?[['same',t('Mismo monto','Same amount')],['more',t('Un poco más','Request more')]]:[];
 async function send(e){e.preventDefault();if(busy)return;setError('');if(choices.length&&!choice){setError('choose');return}if(sample){setReference('TEST');return}setBusy(true);
  try{const response=await fetch('/api/requests',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_type:type,language:lang,policy_number:policy,...(isChange?{change_type:choice,note}:isRenew?{renewal_type:choice,note}:{})})});
   const data=await response.json();if(!response.ok||data.ok!==true||typeof data.referenceCode!=='string')throw Error();setReference(data.referenceCode);
  }catch{setError('unavailable')}finally{setBusy(false)}}
 if(sample&&reference)return <div className="panel" role="status"><h2>{t('Prueba completada','Test completed')}</h2><p>{t('Es una simulación. No se envió ni guardó ninguna solicitud.','This is a simulation. No request was sent or saved.')}</p></div>;
 if(reference)return <div className="panel" role="status"><h2>{t('Recibimos su solicitud','We received your request')}</h2><p>{t('Nuestra oficina se comunicará con usted.','Our office will contact you.')}</p><div className="data-row"><span>{t('Número de referencia','Reference number')}<strong>{reference}</strong></span></div>{isChange&&<p>{t('Su cambio estará activo cuando un agente se lo confirme.','Your change is active only after an agent confirms it.')}</p>}</div>;
 return <form className="panel" onSubmit={send}><h2>{isChange?t('¿Qué necesita cambiar?','What do you need to change?'):isRenew?t('¿Qué renovación necesita?','Which renewal do you need?'):t('Pedir mi tarjeta de seguro','Request my insurance card')}</h2>
 {choices.length>0&&<div className="choices">{choices.map(([value,label])=><button type="button" key={value} className={'choice '+(choice===value?'chosen':'')} aria-pressed={choice===value} onClick={()=>{setChoice(value);setError('')}}>{label}</button>)}</div>}
 {(isChange||isRenew)&&<><label htmlFor={'request-note-'+type}>{t('Detalles (opcional)','Details (optional)')}</label><textarea id={'request-note-'+type} className="input" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></>}
 {error&&<div className="form-error" role="alert">{error==='choose'?t('Seleccione una opción.','Please choose an option.'):t('No se envió su solicitud. Inténtelo más tarde o llame a la oficina.','Your request was not sent. Try again later or call the office.')}</div>}
 <button className="button" disabled={busy}>{busy?t('Enviando...','Sending...'):t('Enviar solicitud','Submit request')}</button></form>;
}
