"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {CalendarDays,CheckCircle2,CreditCard,MapPin,Users} from "lucide-react";
import {useStandings} from "@/components/academy-standings";
import "./checkout.css";

type Confirmation={title:string;price:number;demo:boolean};
type Quote={price:number;kind:string;demo:boolean};
const money=(price:number)=>"S/ "+price.toFixed(2);

export default function RankingRegistration({rankingId,embedded=false}:{rankingId:string;embedded?:boolean}){
  const {result,error}=useStandings();
  const ranking=result?.open.find(r=>r.id===rankingId);
  const [dni,setDni]=useState(""),[name,setName]=useState(""),[quote,setQuote]=useState<Quote|null>(null);
  const [done,setDone]=useState<Confirmation|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const [checking,setChecking]=useState(false);
  const attempt=useRef("");
  const storageKey="ranking-confirmation:"+rankingId;
  useEffect(()=>{
    if(!new URLSearchParams(location.search).has("registrada")) return;
    let reference: string | null;
    try { reference = sessionStorage.getItem(storageKey); }
    catch { reference = null; }
    if (!reference) {
      setNotice("El comprobante de esta pestaña no está disponible. Consulta tu inscripción en la academia antes de repetir el pago.");
      return;
    }
    const controller=new AbortController();
    setChecking(true);
    fetch("/api/public/rankings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:rankingId,reference,lookup:true}),signal:controller.signal})
      .then(async res=>{const data=await res.json();if(!res.ok)throw Error(data.error);setDone(data);})
      .catch(e=>{if(!controller.signal.aborted)setNotice(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setChecking(false);});
    return ()=>controller.abort();
  },[rankingId,storageKey]);
  async function submit(e:FormEvent){
    e.preventDefault();if(busy || !ranking)return;setBusy(true);setNotice("");
    try{
      if(!attempt.current)attempt.current=crypto.randomUUID();
      const response=await fetch("/api/public/rankings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:rankingId,dni,name,submit:!!quote,expectedPrice:quote?.price,reference:attempt.current})});
      const body=await response.json();if(!response.ok)throw Error(body.error);
      if(!quote){setQuote(body);return;}
      setDone({title:ranking.title,price:quote.price,demo:quote.price>0&&quote.demo});
      try {sessionStorage.setItem(storageKey,body.reference);}catch{return;}
      location.assign("/ranking/"+encodeURIComponent(rankingId)+"?registrada=1");
    }catch(e){setNotice(e instanceof Error?e.message:"No se pudo registrar la inscripción.");}
    finally{setBusy(false);}
  }
  const Shell=embedded?"div":"main";
  return <Shell className={"tt-checkout"+(embedded?" embedded":"")}>
    {done?<section className="tt-checkout-receipt" role="status"><CheckCircle2 size={44}/><h1>Inscripción registrada</h1><p>Tu cupo en <strong>{done.title}</strong> quedó confirmado.</p><div className="tt-total"><span>{done.demo?"Pago de prueba":"Inscripción gratuita"}</span><strong>{money(done.price)}</strong></div>{done.demo&&<small>Operación simulada. No se realizó ningún cargo.</small>}<Link href="/rankings">Ver rankings</Link></section>
    :checking?<p role="status">Consultando tu inscripción…</p>
    :!ranking?<section><h2>{error?"No se pudo cargar el ranking":result?"Inscripciones cerradas":"Cargando ranking…"}</h2>{notice&&<p role="alert">{notice}</p>}<Link href="/rankings">Ver rankings</Link></section>
    :ranking.entries>=ranking.capacity?<section className="tt-checkout-receipt"><h1>Cupos agotados</h1><p>{ranking.title} alcanzó su capacidad.</p>{notice&&<p role="alert">{notice}</p>}<Link href="/rankings">Ver otros rankings</Link></section>
    :<section className="tt-checkout-panel"><header><h1>{ranking.title}</h1><p><CalendarDays size={16}/>{ranking.date.split("-").reverse().join("/")} · {ranking.time}</p><p><MapPin size={16}/>{ranking.venue} <Users size={16}/>{ranking.capacity-ranking.entries} cupos</p></header>
    <form onSubmit={submit}><h2>{quote?(quote.price?"Pago de inscripción":"Confirma tu inscripción"):"Inscríbete al ranking"}</h2>
    {quote?<><p>{name} · DNI {dni}</p>{quote.price>0&&quote.demo&&<fieldset><legend><CreditCard size={18}/> Tarjeta de prueba</legend><p>Simulación sin cargo. Datos de ejemplo precargados.</p>
      <label>Titular<input readOnly value="JUGADOR DE PRUEBA"/></label><label>Número de tarjeta<input readOnly value="••••  ••••  ••••  4242"/></label>
      <div className="tt-fields"><label>Vencimiento<input readOnly value="12/30"/></label><label>Código de seguridad<input readOnly value="•••"/></label></div></fieldset>}
      {quote.price>0&&!quote.demo&&<p role="status">La academia aún no ha habilitado su pasarela.</p>}
      <div className="tt-total"><span>Tarifa {quote.kind.toLowerCase()}</span><strong>{money(quote.price)}</strong></div></>
    :<><label>Nombre y apellido<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label><label>DNI<input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} value={dni} onChange={e=>setDni(e.target.value.replace(/\D/g,""))}/></label></>}
    {notice&&<p role="alert">{notice}</p>}
    <button className="tt-pay" disabled={busy||ranking.entries>=ranking.capacity||!!(quote?.price&&!quote.demo)}>{busy?"Procesando…":!quote?"Continuar":quote.price?"Pagar "+money(quote.price)+" · prueba":"Confirmar inscripción"}</button>
    {quote&&<button className="tt-edit" type="button" onClick={()=>setQuote(null)}>Editar datos</button>}</form></section>}
  </Shell>;
}
