import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

if (process.env.DATABASE_URL || [".env",".env.local",".env.development",".env.development.local"].some(existsSync)) {
  throw new Error("Ejecuta la demo en la carpeta recién descomprimida, sin archivos .env personalizados ni DATABASE_URL.");
}
const date = days => new Intl.DateTimeFormat("sv-SE",{ timeZone:"America/Lima" }).format(new Date(Date.now()+days*86400000));
const names = ["Mateo Gonzales","Vanessa Cárdenas","Luis Rodríguez","Nicole Torres"];
const teacher="Carlos Mendoza";
const day = n => ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"][new Date(date(n)+"T12:00:00Z").getUTCDay()];
const courses = ["Fundamentos de juego","Táctica de partido"].map((name,i)=>({
  id:"curso-"+i, name, level:i?"Avanzado":"Intermedio", teachers:[teacher],
  students:i?[names[0],names[3]]:names.slice(0,3), price:"180", starts:date(-7), ends:date(40),
  slots:[day(i+1)+" · "+(6+i)+":00 PM"]
}));
const lessons=courses.map((c,i)=>({id:"clase-"+i,courseId:c.id,teacher,status:"scheduled",title:i?"Táctica de partido y transiciones":"Control de saques y topspin",startsAt:date(i+1)+"T"+(18+i)+":00:00-05:00"}));
const finance={courses,lessons,teachers:[[teacher,"1991-01-09","Intermedio · Avanzado","profesor@example.test","900000009",courses.flatMap(c=>c.slots).join(" | ")]],contracts:courses.map(c=>({courseId:c.id,teacher,role:"Principal",cents:12000})),receipts:[]};
const state=value=>({revision:1,value});
const seed={
  roster:state(names.map((n,i)=>[n,String(10000001+i),"2001-06-15","Sin asignar","alumno"+i+"@example.test",String(900000001+i),"Activo"])),
  finance:state(finance),
  announcements:state([["Entrenamiento del sábado","Nos vemos a las 9 a. m. en la sede Miraflores."]]),
  "event:copa-demo":state({phase:"open",bestOf:5,groupGames:[],rounds:[],event:{id:"copa-demo",title:"Copa Miraflores",date:date(21),time:"6:00 PM",venue:"Miraflores",capacity:20,studentPrice:20,publicPrice:35,participants:[]}})
};
await mkdir(".local-enrollment",{recursive:true,mode:0o700});
try { await writeFile(".local-enrollment/operations.json",JSON.stringify(seed),{flag:"wx",mode:0o600}); }
catch(e) { if(e.code!=="EEXIST") throw e; }
console.log("Demo local de TT Academias. Abre /login en la dirección que muestra Next.js. Usuarios testadmin, testteacher, testuser. Clave test.");
