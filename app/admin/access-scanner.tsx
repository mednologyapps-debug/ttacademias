"use client";

import {useEffect,useRef,useState} from "react";
import {Camera,FileImage,ScanLine} from "lucide-react";
import type {checkStudentAccess} from "@/lib/student-access";

type Result=Awaited<ReturnType<typeof checkStudentAccess>>;

const dateDisplay=new Intl.DateTimeFormat("es-PE",{dateStyle:"medium",timeZone:"America/Lima"});
const formatDate=(date:string)=>dateDisplay.format(new Date(date+"T12:00:00-05:00"));

export default function AccessScanner() {
  const video=useRef<HTMLVideoElement>(null);
  const media=useRef<MediaStream|null>(null);
  const frame=useRef(0);
  const generation=useRef(0);
  const lookup=useRef<AbortController|null>(null);
  const [camera,setCamera]=useState<"off"|"starting"|"on">("off");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [result,setResult]=useState<Result|null>(null);

  function releaseCamera() {
    generation.current++;
    cancelAnimationFrame(frame.current);
    media.current?.getTracks().forEach(track=>track.stop());
    media.current=null;
    if (video.current) video.current.srcObject=null;
  }

  useEffect(()=>()=>{releaseCamera();lookup.current?.abort();},[]);

  async function verify(code:string) {
    releaseCamera();
    setCamera("off");
    setBusy(true);
    setMessage("");
    setResult(null);
    const controller=new AbortController();
    lookup.current=controller;
    try {
      const response=await fetch("/api/academy/access-check",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code}),signal:controller.signal
      });
      const data=await response.json();
      if (!response.ok) throw new Error(data.error||"No se pudo validar el QR.");
      setResult(data);
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error?error.message:"No se pudo validar el QR.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function stop() {
    releaseCamera();
    setCamera("off");
  }

  async function start() {
    setResult(null);
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("La cámara necesita una conexión HTTPS. También puedes cargar una foto del QR.");
      return;
    }
    setCamera("starting");
    const current=++generation.current;
    try {
      const {default:decode}=await import("jsqr");
      if (current!==generation.current) return;
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if (current!==generation.current || !video.current) {
        stream.getTracks().forEach(track=>track.stop());
        return;
      }
      media.current=stream;
      const preview=video.current;
      preview.srcObject=stream;
      await preview.play();
      if (current!==generation.current) return;
      setCamera("on");
      const canvas=document.createElement("canvas");
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      if (!ctx) throw new Error("No se pudo leer la cámara.");
      let last=0;
      function scan(time:number) {
        if (current!==generation.current || !ctx) return;
        if (time-last>180 && preview.readyState>=2 && preview.videoWidth>0) {
          last=time;
          const scale=Math.min(1,960/Math.max(preview.videoWidth,preview.videoHeight));
          const width=Math.round(preview.videoWidth*scale),height=Math.round(preview.videoHeight*scale);
          if (canvas.width!==width || canvas.height!==height) {canvas.width=width;canvas.height=height;}
          ctx.drawImage(preview,0,0,width,height);
          const qr=decode(ctx.getImageData(0,0,width,height).data,width,height,{inversionAttempts:"dontInvert"});
          if (qr) {void verify(qr.data);return;}
        }
        frame.current=requestAnimationFrame(scan);
      }
      frame.current=requestAnimationFrame(scan);
    } catch {
      if (current===generation.current) {
        stop();
        setMessage("No pudimos abrir la cámara. Revisa el permiso del navegador o carga una foto del QR.");
      }
    }
  }

  async function readImage(file:File) {
    setMessage("");
    setResult(null);
    if (!file.type.startsWith("image/") || file.size>12*1024*1024) {
      setMessage("Selecciona una imagen de hasta 12 MB.");
      return;
    }
    stop();
    setBusy(true);
    const current=generation.current;
    const url=URL.createObjectURL(file);
    try {
      const [{default:decode},image]=await Promise.all([
        import("jsqr"),
        new Promise<HTMLImageElement>((resolve,reject)=>{
          const image=new Image();
          image.onload=()=>resolve(image);
          image.onerror=()=>reject(new Error("No pudimos abrir la imagen."));
          image.src=url;
        })
      ]);
      if (current!==generation.current) return;
      const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement("canvas");
      canvas.width=Math.round(image.naturalWidth*scale);
      canvas.height=Math.round(image.naturalHeight*scale);
      const ctx=canvas.getContext("2d");
      if (!ctx) throw new Error("No pudimos leer la imagen.");
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const qr=decode(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
      if (!qr) throw new Error("No encontramos un QR legible. Prueba con una foto más nítida.");
      await verify(qr.data);
    } catch (error) {
      if (current===generation.current) setMessage(error instanceof Error?error.message:"No pudimos leer la imagen.");
    } finally {
      URL.revokeObjectURL(url);
      if (current===generation.current) setBusy(false);
    }
  }

  return <>
    <div className="admin-page-heading"><div><h1>Control de acceso</h1><p>Escanea el QR del alumno para consultar su matrícula.</p></div></div>
    <div className="access-grid">
      <section className="admin-panel-card access-panel">
        <div className="access-camera" data-camera={camera}>
          <video ref={video} autoPlay playsInline muted aria-label="Vista de la cámara"/>
          {camera!=="on" && <div><ScanLine size={38}/><span>{camera==="starting"?"Solicitando cámara…":"Listo para escanear"}</span></div>}
        </div>
        <div className="access-actions">
          {camera==="off"?<button type="button" className="admin-primary-button" disabled={busy} onClick={()=>void start()}><Camera size={17}/> Abrir cámara</button>:<button type="button" className="admin-secondary-button" onClick={stop}>Cerrar cámara</button>}
          <label className="admin-secondary-button access-upload"><FileImage size={17}/> Cargar imagen<input type="file" accept="image/*" aria-label="Cargar imagen del QR" disabled={busy} onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void readImage(file);}}/></label>
        </div>
        {busy && <p role="status">Validando código…</p>}
        {message && <p className="access-error" role="alert">{message}</p>}
      </section>
      <section className="admin-panel-card access-panel" aria-live="polite">
        <h2>Resultado de la consulta</h2>
        {result ? <>
          <div className="access-result"><div><h3>{result.student.name}</h3><p>{result.student.email}</p></div><span className="access-badge" data-status={result.status}>{result.status}</span></div>
          {result.enrollments.length ? <ul className="access-periods">{result.enrollments.map((period,i)=><li key={i}><div><strong>{period.name}</strong><small>{period.type} · {formatDate(period.starts)} – {formatDate(period.ends)}</small></div><span className="access-badge" data-status={period.access}>{period.access}</span></li>)}</ul> : <p>El alumno todavía no tiene una matrícula registrada.</p>}
        </> : <p>La ficha aparecerá aquí cuando se valide un QR.</p>}
      </section>
    </div>
  </>;
}
