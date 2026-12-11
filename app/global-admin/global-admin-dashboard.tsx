"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Activity, Building2, CheckCircle2, LogOut, Plus, Search, ShieldCheck, Users } from "lucide-react";
import RouteSkeleton from "@/components/route-skeleton";
type Academy = { id:string; name:string; slug:string; logoUrl:string|null; primaryColor:string; status:"active"|"suspended"|"pending"; students:number; staff:number };
export default function GlobalAdminDashboard() {
  const [items,setItems]=useState<Academy[]>([]); const [query,setQuery]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false); const [loading,setLoading]=useState(true);
  const [changing, setChanging] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/global/academies", {cache:"no-store"});
      if (!response.ok) throw Error();
      const data = await response.json();
      setItems(data.academies);
      setLoadFailed(false);
      setError("");
    } catch {
      setLoadFailed(true);
      setError("No se pudo cargar la lista de academias.");
    } finally { setLoading(false); }
  }
  useEffect(()=>{void load()},[]);
  const visible=useMemo(()=>items.filter(x=>`${x.name} ${x.slug}`.toLowerCase().includes(query.toLowerCase())),[items,query]);
  if(loading) return <RouteSkeleton kind="admin"/>;
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = {name:fields.get("name"), slug:fields.get("slug"), primaryColor:fields.get("color"), logoUrl:fields.get("logo"),
      adminName:fields.get("adminName"), adminEmail:fields.get("adminEmail"), adminPassword:fields.get("adminPassword")};
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/global/academies", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(payload)});
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "No se pudo crear la academia.");
      setItems(current => [data.academy, ...current]);
      form.reset();
    } catch (error) {
      setError(error instanceof TypeError ? "Se interrumpió la conexión. Comprueba la lista antes de volver a crear la academia." : error instanceof Error ? error.message : "No se pudo crear la academia.");
    } finally { setBusy(false); }
  }
  async function toggle(academy: Academy) {
    if (changing) return;
    const status = academy.status === "active" ? "suspended" : "active";
    setChanging(academy.id);
    setError("");
    try {
      const response = await fetch(`/api/global/academies/${academy.id}`, {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});
      if (!response.ok) throw Error();
      setItems(current => current.map(item => item.id === academy.id ? {...item,status} : item));
    } catch { setError("No se pudo actualizar el estado de la academia."); }
    finally { setChanging(null); }
  }
  return <main className="global-admin"><header className="global-header"><div className="global-brand"><span><Activity size={20}/></span><b>TT Academias <small>ADMINISTRACIÓN GLOBAL</small></b></div><button onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});location.assign("/login")}}><LogOut size={16}/> Cerrar sesión</button></header><div className="global-content"><div className="global-title"><div><p>PLATAFORMA</p><h1>Academias</h1><span>Gestiona los espacios y su identidad por subdominio.</span></div><div className="global-count"><Building2 size={18}/><b>{items.length}</b><small>academias</small></div></div>{error&&<p className="global-error" role="alert">{error}{loadFailed && <button type="button" onClick={load}>Reintentar</button>}</p>}<div className="global-grid"><section className="global-card global-create"><div className="global-card-title"><div className="global-icon"><Plus size={18}/></div><div><h2>Crear academia</h2><p>Se habilitará en su propio subdominio.</p></div></div><form onSubmit={create}><label>Nombre de academia<input name="name" placeholder="Ej. Spin Academy" minLength={3} required/></label><label>Subdominio<div className="global-slug"><input name="slug" placeholder="spinacademy" maxLength={63} pattern={"[a-z0-9]([a-z0-9\\-]*[a-z0-9])?"} required/><span>.{process.env.NEXT_PUBLIC_BASE_DOMAIN||"ttacademias.com"}</span></div></label><label>Logo (URL pública HTTPS)<input name="logo" type="url" placeholder="https://…"/></label><label>Color principal<div className="global-color"><input name="color" type="color" defaultValue="#1554D1"/><span>Se aplicará al portal de esta academia.</span></div></label><div className="global-form-divider">Administrador inicial</div><label>Nombre completo<input name="adminName" placeholder="Nombre del administrador" minLength={3} required/></label><label>Correo de acceso<input name="adminEmail" type="email" placeholder="admin@academia.com" required/></label><label>Contraseña inicial<input name="adminPassword" type="password" minLength={12} placeholder="Mínimo 12 caracteres" required/></label><button className="global-primary" disabled={busy}><Plus size={17}/>{busy?"Creando…":"Crear academia"}</button></form></section><section className="global-card global-list"><div className="global-list-top"><div><h2>Academias registradas</h2><p>Identidad y estado de cada espacio.</p></div><label className="global-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar academia"/></label></div>{loadFailed && !items.length ? null : visible.length===0?<div className="global-empty"><Building2 size={25}/><b>{items.length?"Sin coincidencias":"Aún no hay academias"}</b><span>Las academias creadas aparecerán aquí.</span></div>:<div className="global-academy-list">{visible.map(a=><article className="global-academy" key={a.id}><div className="global-academy-logo" style={{background:a.primaryColor}}>{a.logoUrl?<img src={a.logoUrl} alt=""/>:<Building2 size={20}/>}</div><div className="global-academy-info"><b>{a.name}</b><a href={`https://${a.slug}.${process.env.NEXT_PUBLIC_BASE_DOMAIN||"ttacademias.com"}`} target="_blank" rel="noreferrer">{a.slug}.{process.env.NEXT_PUBLIC_BASE_DOMAIN||"ttacademias.com"}</a><span><Users size={14}/>{a.students} estudiantes · {a.staff} equipo</span></div><span className={`global-status ${a.status}`}>{a.status==="active"?"Activa":a.status==="suspended"?"Suspendida":"Pendiente"}</span><button className="global-toggle" disabled={changing!==null} onClick={()=>void toggle(a)}>{a.status==="active"?"Suspender":"Activar"}</button></article>)}</div>}</section></div><footer className="global-note"><ShieldCheck size={17}/> Los cambios de identidad y estado se guardan en la base de datos central.</footer></div><style jsx global>{`
    .global-admin{min-height:100vh;background:#f4f7fb;color:#172338;font-family:Inter,system-ui,sans-serif}.global-header{height:70px;background:#fff;border-bottom:1px solid #e6ebf3;display:flex;align-items:center;justify-content:space-between;padding:0 max(24px,calc((100vw - 1260px)/2))}.global-brand{display:flex;align-items:center;gap:11px}.global-brand>span{width:38px;height:38px;display:grid;place-items:center;background:#1554d1;color:#fff;border-radius:12px}.global-brand b{font-size:15px}.global-brand small{display:block;font-size:9px;letter-spacing:1px;color:#8090a8;margin-top:2px}.global-header button{display:flex;align-items:center;gap:8px;border:1px solid #e1e7f0;background:#fff;border-radius:10px;padding:10px 13px;color:#53647c}.global-content{max-width:1260px;margin:auto;padding:34px 24px}.global-title{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px}.global-title p{font-size:10px;letter-spacing:1.4px;color:#1554d1;font-weight:800;margin:0}.global-title h1{font-size:30px;margin:6px 0}.global-title span{color:#71819a}.global-count{background:#fff;border:1px solid #e3e9f1;border-radius:14px;padding:12px 16px;display:grid;grid-template-columns:auto auto;gap:2px 8px;align-items:center}.global-count svg{color:#1554d1;grid-row:span 2}.global-count b{font-size:20px}.global-count small{color:#8291a8}.global-grid{display:grid;grid-template-columns:minmax(280px,.75fr) minmax(0,1.5fr);gap:18px;align-items:start}.global-card{background:#fff;border:1px solid #e4eaf2;border-radius:18px;box-shadow:0 8px 22px #18345408;padding:22px}.global-card-title{display:flex;gap:12px;align-items:center;margin-bottom:20px}.global-icon{width:38px;height:38px;display:grid;place-items:center;background:#edf3ff;color:#1554d1;border-radius:12px}.global-card h2{font-size:17px;margin:0}.global-card p{font-size:12px;color:#8090a6;margin:5px 0 0}.global-create form{display:grid;gap:14px}.global-create label{font-size:12px;font-weight:700;color:#596a83;display:grid;gap:7px}.global-create input:not([type=color]){height:42px;border:1px solid #dce4ef;border-radius:10px;padding:0 12px;outline-color:#1554d1;font:inherit;color:#172338}.global-slug{display:flex;align-items:center;border:1px solid #dce4ef;border-radius:10px;overflow:hidden}.global-slug input{border:0!important;min-width:0;flex:1}.global-slug span{font-size:11px;color:#7e8ea5;padding-right:10px;white-space:nowrap}.global-color{display:flex;align-items:center;gap:10px}.global-color input{width:42px;height:36px;border:0;background:none}.global-color span{font-weight:400;color:#8492a7}.global-form-divider{border-top:1px solid #e9eef5;padding-top:15px;color:#172338;font-weight:800;font-size:12px}.global-primary{height:44px;border:0;border-radius:11px;background:#1554d1;color:#fff;font-weight:700;display:flex;justify-content:center;align-items:center;gap:8px}.global-primary:disabled{opacity:.65}.global-list-top{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}.global-search{height:38px;display:flex;align-items:center;gap:8px;border:1px solid #e1e7f0;border-radius:10px;padding:0 10px;color:#8a99ae}.global-search input{border:0;outline:0;width:160px;font:inherit}.global-academy-list{display:grid}.global-academy{display:flex;align-items:center;gap:13px;padding:14px 0;border-top:1px solid #edf1f6}.global-academy-logo{flex:none;width:42px;height:42px;border-radius:12px;color:white;display:grid;place-items:center;overflow:hidden}.global-academy-logo img{width:100%;height:100%;object-fit:cover}.global-academy-info{flex:1;min-width:0;display:grid;gap:4px}.global-academy-info b{font-size:14px}.global-academy-info a{font-size:12px;color:#1554d1;text-decoration:none}.global-academy-info span{display:flex;align-items:center;gap:5px;font-size:11px;color:#8190a5}.global-status{font-size:11px;font-weight:700;border-radius:20px;padding:6px 9px}.global-status.active{background:#e7faf2;color:#07805c}.global-status.suspended{background:#fff0ef;color:#bd463e}.global-status.pending{background:#fff5df;color:#a56c00}.global-toggle{border:1px solid #dfe6f0;background:#fff;border-radius:9px;padding:8px 10px;color:#5a6a81;font-size:11px}.global-empty{min-height:180px;display:grid;place-content:center;justify-items:center;gap:8px;color:#8190a5}.global-empty b{color:#26354b}.global-error{background:#fff0ef;color:#af3f38;padding:12px 14px;border-radius:10px}.global-note{display:flex;align-items:center;gap:8px;color:#74849a;font-size:12px;margin-top:18px}.global-note svg{color:#118460}@media(max-width:820px){.global-grid{grid-template-columns:1fr}.global-list-top{align-items:flex-start;flex-direction:column}.global-search,.global-search input{width:100%}}@media(max-width:540px){.global-header{padding:0 16px}.global-content{padding:24px 14px}.global-title h1{font-size:26px}.global-academy{flex-wrap:wrap}.global-academy-info{min-width:calc(100% - 60px)}.global-toggle{margin-left:auto}.global-status{margin-left:54px}}
  `}</style></main>;
}
