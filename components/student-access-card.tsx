"use client";

import {useState} from "react";
import {Download,QrCode} from "lucide-react";

export default function StudentAccessCard() {
  const [state,setState]=useState<"loading"|"ready"|"error">("loading");
  const [attempt,setAttempt]=useState(0);
  const src="/api/student/access-qr?attempt="+attempt;
  return <section className="student-block access-card">
    <h2><QrCode size={21}/> Mi QR de acceso</h2>
    <p>Muéstralo al administrador al llegar a la academia.</p>
    {state==="loading" && <p role="status">Preparando tu QR…</p>}
    {state==="error" && <p role="alert">No se pudo cargar el QR. <button type="button" onClick={()=>{setState("loading");setAttempt(value=>value+1);}}>Reintentar</button></p>}
    <img src={src} width={220} height={220} alt="Tu QR de acceso a la academia" hidden={state!=="ready"} onLoad={()=>setState("ready")} onError={()=>setState("error")}/>
    {state==="ready" && <a href="/api/student/access-qr?download=1"><Download size={17}/> Descargar QR</a>}
  </section>;
}
