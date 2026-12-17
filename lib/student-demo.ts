import {records,saveRecord} from "./operations-store";
import type {Finance} from "./course-finance";
import type {Tournament} from "./tournament";

export const studentDemoEnabled = (id?:string) => process.env.NODE_ENV === "development" &&
  process.env.TT_LOCAL_DEMO==="1" && !process.env.DATABASE_URL && id==="local-demo-student";

export async function studentDemo(request?:Request) {
  const academy="local-enrollment-demo";
  const data=await records(academy);
  const finance=data.finance?.value as Finance | undefined;
  const courses=(finance?.courses||[]).filter(c=>c.students.includes("Mateo Gonzales"));
  const classes=(finance?.lessons||[]).filter(l=>l.status!=="cancelled" && courses.some(c=>c.id===l.courseId))
    .map(l=>({...l,course:courses.find(c=>c.id===l.courseId)?.name,response:data["demo-attendance:"+l.id]?.value||null}))
    .sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  if(request) {
    const {id,response}=await request.json();
    const lesson=classes.find(l=>l.id===id);
    if(!lesson || lesson.status==="completed" || Date.parse(lesson.startsAt)<=Date.now() || !["yes","no"].includes(response))
      return Response.json({error:"Revisa la clase y tu respuesta."},{status:400});
    if(lesson.response==="yes" && response==="no")return Response.json({error:"Tu asistencia ya quedó confirmada."},{status:409});
    const key="demo-attendance:"+id;
    await saveRecord(academy,key,data[key]?.revision||0,response);
    return Response.json({ok:true});
  }
  const entries=Object.entries(data).filter(([key])=>key.startsWith("event:")).flatMap(([,state])=>{
    const {event} = state.value as Tournament;
    const entry=event.participants.find(p=>p.id==="local-demo-student" || p.dni==="10000001");
    return entry?[{id:event.id,title:event.title,paid:entry.paid}]:[];
  });
  return Response.json({classes,courses:courses.map(c=>({name:c.name})),announcements:data.announcements?.value||[],entries,payments:[],memberships:[]},{headers:{"Cache-Control":"no-store"}});
}
