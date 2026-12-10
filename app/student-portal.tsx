"use client";
import {useCallback,useEffect,useState} from "react";
import "./student.css";
import Link from "next/link";
import {Home,CalendarDays,Trophy,UserRound,LogOut,ArrowRight,GraduationCap,CheckCircle2} from "lucide-react";
import MemberWorkspace from "@/components/member-workspace";
import {PublishedGroups,StandingsTable,useStandings} from "@/components/academy-standings";

type Section="Inicio"|"Mis clases"|"Rankings"|"Mi perfil";
type Lesson={id:string;title:string;course:string;teacher:string;startsAt:string;status:string;response:string|null};
type Data={classes:Lesson[];courses:{name:string}[];announcements:string[][];payments:{id:string;purpose:string;amount:number;status:string;date:string}[];memberships:{name:string;ends:string}[];entries:{id:string;title:string;paid:boolean}[]};
const paymentLabels: Record<string,string> = {paid:"Pagado",pending:"Pendiente",failed:"Fallido",refunded:"Reembolsado"};
const purposeLabels: Record<string,string> = {membership:"Membresía",ranking:"Ranking",enrollment:"Matrícula"};
const paymentDay = new Intl.DateTimeFormat("es-PE",{timeZone:"America/Lima",dateStyle:"medium"});
function paymentDate(value:string) {
  const day = new Date(value.length===10 ? value+"T12:00:00-05:00" : value);
  return Number.isFinite(day.getTime()) ? paymentDay.format(day) : "";
}
const destinations=[{key:"Inicio",label:"Inicio",icon:Home},{key:"Mis clases",label:"Mis clases",icon:CalendarDays},{key:"Rankings",label:"Rankings",icon:Trophy},{key:"Mi perfil",label:"Mi perfil",icon:UserRound}] as const;
const date=(value:string)=>new Date(value).toLocaleString("es-PE",{timeZone:"America/Lima",dateStyle:"medium",timeStyle:"short"});

export default function StudentPortal({name,academy,email}:{name:string;academy:string;email:string}){
  const [tab,setTab]=useState<Section>("Inicio"),[data,setData]=useState<Data|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),30000);return ()=>window.clearInterval(timer);},[]);
  const board=useStandings(true, tab==="Rankings");
  const load=useCallback(async()=>{
    try{const res=await fetch("/api/student/portal",{cache:"no-store"});if(!res.ok)throw Error();setData(await res.json());setMessage("");}
    catch{setMessage("No se pudo cargar tu portal.");}
  },[]);
  useEffect(()=>{void load();window.addEventListener("focus",load);return()=>window.removeEventListener("focus",load);},[load]);
  async function reply(id:string,response:string){
    setBusy(true);try{
      const res=await fetch("/api/student/portal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,response})});
      if(!res.ok)throw Error((await res.json()).error);await load();
    }catch(e){setMessage(e instanceof Error?e.message:"No se guardó la asistencia.");}finally{setBusy(false);}
  }
  async function logout(){const res=await fetch("/api/auth/logout",{method:"POST"}).catch(()=>null);if(res?.ok)location.replace("/login");else setMessage("No se pudo cerrar la sesión.");}
  const upcoming=data?.classes.filter(c=>c.status!=="completed" && Date.parse(c.startsAt)+7200000>now)||[];
  const card=(c:Lesson)=><article className="teacher-class-card" key={c.id}><div className="teacher-session-info"><span className="course-chip">{c.course}</span><h2>{c.title}</h2><p>{date(c.startsAt)} · {c.teacher}</p>
    {c.status!=="completed" && Date.parse(c.startsAt)>now?c.response==="yes"?<p className="student-confirmed"><CheckCircle2 size={17}/>Asistencia confirmada</p>:<div className="teacher-actions"><button className="teacher-accept" disabled={busy} onClick={()=>reply(c.id,"yes")}>Sí, asistiré</button><button className="teacher-reschedule-trigger" disabled={busy||c.response==="no"} onClick={()=>reply(c.id,"no")}>{c.response==="no"?"Ausencia comunicada":"No asistiré"}</button></div>:<p>{c.response==="present"?"Presente":c.response==="absent"?"Ausente":Date.parse(c.startsAt)+7200000>now && c.status!=="completed"?"Clase en curso":"Asistencia sin registrar"}</p>}</div></article>;
  return <MemberWorkspace academy={academy} roleLabel="Alumno" active={tab} destinations={[...destinations]} onSelect={setTab} onLogout={logout}
    headerAction={<button className="member-header-button" onClick={logout}><LogOut size={16}/> Salir</button>}>
    <section className="teacher-work"><header className="teacher-page-heading"><h1>{tab==="Inicio"?"Hola, "+name:tab}</h1><p>{academy}</p></header>
    {message&&<p role="alert">{message} <button onClick={load}>Reintentar</button></p>}
    {!data&&!message&&<p>Cargando tu información…</p>}
    {tab==="Inicio"&&data&&<div className="student-home">
      <section className="student-next"><div className="student-label"><CalendarDays size={18}/> {upcoming[0] && Date.parse(upcoming[0].startsAt)<=now?"Clase en curso":"Próxima clase"}</div>
        <h2>{upcoming[0]?.title || "Sin clases programadas"}</h2>
        {upcoming[0]&&<p>{date(upcoming[0].startsAt)} · {upcoming[0].teacher}</p>}
        <button onClick={()=>setTab("Mis clases")}>Ver mi agenda <ArrowRight size={16}/></button></section>
      <section className="student-block"><h2><GraduationCap size={20}/> Mis cursos</h2>{data.courses.length?<ul>{data.courses.map((c,i)=><li key={i}>{c.name}</li>)}</ul>:<p>Aún no tienes cursos asignados.</p>}</section>
      <button className="student-rank-link" onClick={()=>setTab("Rankings")}><Trophy size={22}/><strong>Rankings e inscripciones</strong><ArrowRight size={18}/></button>
      {data.announcements.map(([title,body],i)=><article className="student-block" key={i}><h2>{title}</h2><p>{body}</p></article>)}
    </div>}
    {tab==="Mis clases"&&data&&<div className="teacher-class-grid">{data.classes.length?[...upcoming,...data.classes.filter(c=>!upcoming.includes(c)).reverse()].map(card):<p>La academia todavía no te ha asignado clases.</p>}</div>}
    {tab==="Rankings"&&<div className="student-home"><section className="student-block"><h2><Trophy size={20}/> Rankings abiertos</h2>
      {board.result?.open.map(r=><article className="student-event" key={r.id}><strong>{r.title}</strong><p>{r.date.split("-").reverse().join("/")} · {r.time} · {r.venue}</p>
      {data?.entries.some(e=>e.id===r.id)?<span>Ya estás inscrito</span>:r.entries>=r.capacity?<span>Cupos agotados</span>:<Link href={"/ranking/"+encodeURIComponent(r.id)}>Ver inscripción <ArrowRight size={15}/></Link>}</article>)}
      {board.result&&!board.result.open.length&&<p>La academia aún no ha abierto una competencia.</p>}</section>
      <section className="student-block"><h2>Mis inscripciones</h2>{data?.entries.map(e=><p key={e.id}>{e.title} · {e.paid?"Confirmada":"Pendiente de pago"}</p>)}{data&&!data.entries.length&&<p>Todavía no tienes inscripciones.</p>}</section>
      <PublishedGroups events={board.result?.competitions}/><StandingsTable rows={board.result?.table} error={board.error}/></div>}
    {tab==="Mi perfil" && <div className="student-profile">
      <section className="student-block"><h2>{name}</h2><p>{email}</p></section>
      <section className="student-block"><h2>Membresías</h2>
        {data?.memberships.map((m,i)=><p key={i}>{m.name} · hasta {paymentDate(m.ends)}</p>)}
        {data&&!data.memberships.length&&<p>Sin membresías registradas.</p>}
      </section>
      <section className="student-block"><h2>Mis pagos</h2>
        {data && data.payments.length>0 && <ul className="student-payments">{data.payments.map(p=>
          <li key={p.id}><div><strong>{purposeLabels[p.purpose] || p.purpose}</strong><small>{paymentDate(p.date)}</small></div>
            <div><strong>S/ {Number(p.amount).toFixed(2)}</strong><small>{paymentLabels[p.status] || p.status}</small></div></li>
        )}</ul>}
        {data&&!data.payments.length&&<p>Sin pagos registrados.</p>}
      </section>
    </div>}
    </section></MemberWorkspace>;
}
