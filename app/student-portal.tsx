"use client";
import {useCallback,useEffect,useState} from "react";
import "./student.css";
import Link from "next/link";
import {Home,CalendarDays,Trophy,UserRound,LogOut,ArrowRight,GraduationCap,CheckCircle2,Clock3,Bell,History,ChevronRight} from "lucide-react";
import StudentAccessCard from "@/components/student-access-card";
import MemberWorkspace from "@/components/member-workspace";
import {PublishedGroups,StandingsTable,useStandings} from "@/components/academy-standings";

type Section="Inicio"|"Mis clases"|"Rankings"|"Mi perfil";
type Lesson={id:string;title:string;course:string;teacher:string|null;startsAt:string;status:string;response:string|null};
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

export default function StudentPortal({name,academy,email,logo}:{name:string;academy:string;email:string;logo?:string}){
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
  const [historyView,setHistoryView]=useState(false);
  const ordered=(data?.classes||[]).filter(c=>c.status!=="cancelled").sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  const upcoming=ordered.filter(c=>c.status!=="completed" && Date.parse(c.startsAt)+7200000>now);
  const history=ordered.filter(c=>!upcoming.includes(c)).reverse();
  const next=upcoming[0];
  const pending=upcoming.filter(c=>Date.parse(c.startsAt)>now && !c.response).length;
  const showAgenda=()=>{setHistoryView(false);setTab("Mis clases");};
  const attendance=(c:Lesson)=>!c.teacher ? <span className="learner-status">Profesor por asignar</span> : c.status!=="completed" && Date.parse(c.startsAt)>now
    ? c.response==="yes"
      ? <div className="student-confirmed"><CheckCircle2 size={17}/> Asistencia confirmada</div>
      : <div className="learner-actions"><button className="teacher-accept" disabled={busy} onClick={()=>reply(c.id,"yes")}>Sí, asistiré</button><button className="teacher-reschedule-trigger" disabled={busy||c.response==="no"} onClick={()=>reply(c.id,"no")}>{c.response==="no"?"Ausencia comunicada":"No asistiré"}</button></div>
    : <span className="learner-status">{c.response==="present"?"Presente":c.response==="absent"?"Ausente":upcoming.includes(c)?"Clase en curso":c.response==="yes"?"Asistencia confirmada por ti":c.response==="no"?"Ausencia comunicada":"Asistencia sin registrar"}</span>;
  return <MemberWorkspace academy={academy} logo={logo} roleLabel="Alumno" active={tab} destinations={[...destinations]} onSelect={setTab} onLogout={logout}
    headerAction={<button className="member-header-button" onClick={logout}><LogOut size={16}/> Salir</button>}>
    <section className="learner-work teacher-work">
    <header className="learner-heading"><div><span className="learner-kicker">{academy}</span><h1>{tab==="Inicio"?"Hola, "+name.split(" ")[0]:tab}</h1><p>{({Inicio:"Revisa tu próxima clase y confirma tu asistencia.", "Mis clases":"Consulta tus próximas sesiones y el historial.", Rankings:"Consulta las competencias y tus inscripciones.", "Mi perfil":"Consulta tu membresía y tus pagos."})[tab]}</p></div><span className="learner-avatar" aria-hidden="true">{name.split(" ").map(n=>n[0]).slice(0,2).join("")}</span></header>
    {message&&<p className="learner-alert" role="alert">{message} <button onClick={load}>Reintentar</button></p>}
    {!data&&!message&&<p className="student-block" role="status">Cargando tu información…</p>}
    {tab==="Inicio"&&data&&<>
      <div className="learner-metrics">
        <button onClick={showAgenda}><span><CalendarDays size={22}/></span><div><small>Próximas clases</small><strong>{upcoming.length}</strong></div><ChevronRight size={16}/></button>
        <button onClick={showAgenda}><span><CheckCircle2 size={22}/></span><div><small>Por confirmar</small><strong>{pending}</strong></div><ChevronRight size={16}/></button>
        <button onClick={()=>setTab("Rankings")}><span><Trophy size={22}/></span><div><small>Mis inscripciones</small><strong>{data.entries.length}</strong></div><ChevronRight size={16}/></button>
      </div>
      <div className="learner-overview">
        <section className="student-next learner-hero"><span className="student-label"><CalendarDays size={18}/> {next && Date.parse(next.startsAt)<=now?"Clase en curso":"Próxima clase"}</span>
          <h2>{next?.title||"Sin clases programadas"}</h2>
          {next?<><p className="learner-meta"><Clock3 size={16}/> {date(next.startsAt)}</p><p className="learner-meta"><UserRound size={16}/> {next.teacher || "Profesor por asignar"} · {next.course}</p>{attendance(next)}</>:<p>Tu academia publicará aquí tus próximas sesiones.</p>}
          <button className="learner-agenda" onClick={showAgenda}>Ver mi agenda <ArrowRight size={16}/></button>
        </section>
        <section className="student-block learner-courses"><h2><GraduationCap size={21}/> Mis cursos</h2>{data.courses.length?data.courses.map((c,i)=><div className="learner-course" key={i}><GraduationCap size={17}/><strong>{c.name}</strong></div>):<p>Aún no tienes cursos asignados.</p>}</section>
        <section className="student-block learner-notices"><h2><Bell size={21}/> Avisos de la academia</h2>{data.announcements.length?data.announcements.map(([title,body],i)=><article key={i}><h3>{title}</h3><p>{body}</p></article>):<p>Por ahora no tienes avisos nuevos.</p>}</section>
      </div>
    </>}
    {tab==="Mis clases"&&data&&<>
      <div className="learner-filters" aria-label="Filtrar clases"><button aria-pressed={!historyView} onClick={()=>setHistoryView(false)}><CalendarDays size={17}/> Próximas · {upcoming.length}</button><button aria-pressed={historyView} onClick={()=>setHistoryView(true)}><History size={17}/> Historial · {history.length}</button></div>
      <div className="learner-lessons">{(historyView?history:upcoming).map(c=><article key={c.id} className="student-block learner-lesson"><span className="learner-date">{new Date(c.startsAt).toLocaleDateString("es-PE",{day:"numeric",month:"short",timeZone:"America/Lima"})}</span><div><span className="learner-kicker">{c.course}</span><h2>{c.title}</h2><p>{date(c.startsAt)} · {c.teacher || "Profesor por asignar"}</p>{attendance(c)}</div></article>)}
      {!(historyView?history:upcoming).length&&<div className="student-block learner-empty">{historyView?"Todavía no hay sesiones en tu historial.":"Tu academia aún no ha programado nuevas clases."}</div>}</div>
    </>}
    {tab==="Rankings"&&<div className="student-home"><section className="student-block"><h2><Trophy size={20}/> Rankings abiertos</h2>
      {board.result?.open.map(r=><article className="student-event" key={r.id}><strong>{r.title}</strong><p>{r.date.split("-").reverse().join("/")} · {r.time} · {r.venue}</p>
      {data?.entries.some(e=>e.id===r.id)?<span>Ya estás inscrito</span>:r.entries>=r.capacity?<span>Cupos agotados</span>:<Link href={"/ranking/"+encodeURIComponent(r.id)}>Ver inscripción <ArrowRight size={15}/></Link>}</article>)}
      {!board.result&&!board.error&&<p role="status">Consultando competencias…</p>}{board.error&&<p>No se pudieron actualizar las competencias.</p>}
      {board.result&&!board.result.open.length&&<p>La academia aún no ha abierto una competencia.</p>}</section>
      <section className="student-block"><h2>Mis inscripciones</h2>{data?.entries.map(e=><p key={e.id}>{e.title} · {e.paid?"Confirmada":"Pendiente de pago"}</p>)}{data&&!data.entries.length&&<p>Todavía no tienes inscripciones.</p>}</section>
      <PublishedGroups events={board.result?.competitions}/><StandingsTable rows={board.result?.table} error={board.error}/></div>}
    {tab==="Mi perfil" && <div className="student-profile">
      <section className="student-block"><h2>{name}</h2><p>{email}</p></section>
      <StudentAccessCard/>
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
