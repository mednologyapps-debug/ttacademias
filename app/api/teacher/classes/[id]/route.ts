import {classWindows} from "@/lib/teaching-ledger";
import type {RowDataPacket} from "mysql2";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const { id } = await context.params; const body = await request.json(); const action = String(body.action || "");
  if (process.env.NODE_ENV !== "production" && user.id === "local-demo-teacher" && ["demo-class-1", "demo-class-2"].includes(id)) {
    const start = new Date(); start.setDate(start.getDate() + (id === "demo-class-2" ? 2 : 0)); start.setHours(id === "demo-class-2" ? 19 : 18, 0, 0, 0);
    const window = classWindows(start);
    if ((action === "accept" && !window.accept) || (action === "reschedule" && !window.reschedule))
      return NextResponse.json({error:"Fuera del plazo permitido."},{status:409});
    if (action === "attendance") {
      if (Date.now() < start.getTime()) return NextResponse.json({ error: `La asistencia estará disponible desde las ${start.toLocaleTimeString("es-PE", { hour:"numeric", minute:"2-digit" })}.` }, { status: 409 });
    }
    return NextResponse.json({ ok: true, status: action === "accept" ? "accepted" : "rescheduled", startsAt: action === "reschedule" ? body.startsAt : undefined, response: action === "attendance" ? body.response : undefined });
  }
  if (!user.academyId) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  if (action === "attendance") {
    if (!body.studentId || !["yes", "no", "present", "absent"].includes(body.response)) return NextResponse.json({ error: "Asistencia inválida." }, { status: 400 });
    const [scheduled] = await getDb().query<{ startsAt: Date }[] & import("mysql2").RowDataPacket[]>("SELECT starts_at AS startsAt FROM classes WHERE id=? AND academy_id=? AND teacher_id=? LIMIT 1", [id, user.academyId, user.id]);
    if (!scheduled.length) return NextResponse.json({ error: "Clase no encontrada o no asignada a este profesor." }, { status: 404 });
    if (new Date(scheduled[0].startsAt).getTime() > Date.now()) return NextResponse.json({ error: "La asistencia solo puede tomarse desde la hora de inicio de la clase." }, { status: 409 });
    const [result] = await getDb().execute("INSERT INTO attendance (class_id,student_id,response) SELECT c.id,?,? FROM classes c JOIN course_students cs ON cs.course_id=c.course_id AND cs.student_id=? WHERE c.id=? AND c.academy_id=? AND c.teacher_id=? ON DUPLICATE KEY UPDATE response=VALUES(response)", [body.studentId, body.response, body.studentId, id, user.academyId, user.id]);
    if (!(result as { affectedRows: number }).affectedRows) return NextResponse.json({ error: "Clase o alumno no válido para este profesor." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (!["accept", "reschedule"].includes(action)) return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  const proposed = action === "reschedule" ? new Date(body.startsAt) : null;
  if (proposed && (!Number.isFinite(proposed.getTime()) || proposed.getTime() <= Date.now()))
    return NextResponse.json({error:"Elige una fecha y hora futura."},{status:400});
  const db=await getDb().getConnection();
  try {
    await db.beginTransaction();
    await db.execute("SELECT id FROM academies WHERE id=? FOR UPDATE",[user.academyId]);
    const [classes]=await db.execute<RowDataPacket[]>("SELECT starts_at,course_id,status FROM classes WHERE id=? AND academy_id=? AND teacher_id=? FOR UPDATE",[id,user.academyId,user.id]);
    const item=classes[0];
    const reject=async (error:string,status=409)=>{await db.rollback();return NextResponse.json({error},{status});};
    if(!item) return await reject("Clase no encontrada.",404);
    if(!["scheduled","rescheduled","accepted"].includes(item.status)) return await reject("Esta clase ya no se puede modificar.");
    const window=classWindows(item.starts_at);
    if(action==="accept" && !window.accept) return await reject("Puedes aceptar desde 24 horas antes y hasta el inicio.");
    if(proposed) {
      if (proposed.getTime() === new Date(item.starts_at).getTime()) return await reject("Elige un horario distinto al actual.");
      if(!window.reschedule) return await reject("Puedes reprogramar hasta 10 horas antes del inicio.");
      const [clashes]=await db.execute<RowDataPacket[]>("SELECT id FROM classes WHERE academy_id=? AND teacher_id=? AND id<>? AND status<>'cancelled' AND starts_at>DATE_SUB(?,INTERVAL 120 MINUTE) AND starts_at<DATE_ADD(?,INTERVAL 120 MINUTE) LIMIT 1",[user.academyId,user.id,id,proposed,proposed]);
      if(clashes.length) return await reject("Ese horario se cruza con otra clase.");
      const lima=new Date(proposed.getTime()-5*3600000);
      const [reserved]=await db.execute<RowDataPacket[]>(`SELECT co.id FROM course_teachers ct JOIN courses co ON co.id=ct.course_id JOIN course_slots s ON s.course_id=co.id WHERE ct.teacher_id=? AND co.academy_id=? AND co.id<>? AND co.status='active' AND ? BETWEEN co.starts_on AND co.ends_on AND s.weekday=? AND ABS(TIME_TO_SEC(s.starts_at)-?)<7200 LIMIT 1`,
        [user.id,user.academyId,item.course_id,lima.toISOString().slice(0,10),lima.getUTCDay(),lima.getUTCHours()*3600+lima.getUTCMinutes()*60]);
      if(reserved.length) return await reject("Ese bloque está reservado por otro curso.");
    }
    const status=proposed?"rescheduled":"accepted";
    await db.execute("UPDATE classes SET status=?,starts_at=COALESCE(?,starts_at) WHERE id=? AND academy_id=? AND teacher_id=?",[status,proposed,id,user.academyId,user.id]);
    await db.commit();
    return NextResponse.json({ok:true,status,startsAt:proposed?.toISOString()});
  } catch(error) {await db.rollback();throw error;} finally {db.release();}
}
