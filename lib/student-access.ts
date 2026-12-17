import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getDb } from "./db";
import { EnrollmentError } from "./enrollment";
import { record, saveRecord } from "./operations-store";
import type { Finance } from "./course-finance";

const key = "access:signing-key";
const demoAcademy = "local-enrollment-demo";
const demoStudent = "local-demo-student";
const identifier = /^(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|local-demo-student)$/;
const limaDate = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Lima"});

export function accessAcademy(user: {id:string;academyId:string|null;role:string} | null, role: "student" | "academy_admin") {
  if (!user || user.role !== role) throw new EnrollmentError("No tienes acceso a esta función.", 403);
  if (user.academyId) return user.academyId;
  if (process.env.NODE_ENV === "development" && !process.env.DATABASE_URL &&
      user.id === (role==="student" ? demoStudent : "local-demo-admin")) return demoAcademy;
  throw new EnrollmentError("Tu cuenta no está vinculada a una academia.", 403);
}

async function signingKey(academy: string, create = false) {
  const existing = (await record(academy,key))?.value;
  if (typeof existing === "string") return existing;
  if (!create) return null;
  const secret = randomBytes(32).toString("hex");
  try {
    await saveRecord(academy,key,0,secret);
    return secret;
  } catch (error) {
    if (!(error instanceof EnrollmentError) || error.status !== 409) throw error;
    const winner = (await record(academy,key))?.value;
    if (typeof winner !== "string") throw error;
    return winner;
  }
}

function signature(secret: string, academy: string, student: string) {
  return createHmac("sha256",Buffer.from(secret,"hex")).update(JSON.stringify(["tt1",academy,student])).digest("base64url");
}

export async function studentAccessCode(academy: string, student: string) {
  const secret = await signingKey(academy,true);
  if (!secret) throw new Error("Falta la clave del acceso.");
  return ["tt1",student,signature(secret,academy,student)].join(":");
}

type Period = {name:string; starts:string; ends:string; status:string; type:"Curso"|"Membresía"};
export type AccessStatus = "Vigente" | "Vencida" | "Por iniciar" | "Sin matrícula vigente" | "Sin matrícula" | "Cuenta inactiva";

export function periodStatus(period: Period, today: string): AccessStatus {
  if (period.status==="cancelled") return "Sin matrícula vigente";
  if (period.status==="expired" || period.ends<today) return "Vencida";
  if (period.status!=="active") return "Sin matrícula vigente";
  if (period.starts>today) return "Por iniciar";
  return "Vigente";
}

async function enrollmentDetails(academy:string, studentId:string) {
  if (academy===demoAcademy && studentId===demoStudent) {
    const finance=(await record(academy,"finance"))?.value as Finance | undefined;
    const periods:Period[]=(finance?.courses||[]).filter(course=>course.students.includes("Mateo Gonzales"))
      .map(course=>({name:course.name,starts:course.starts,ends:course.ends,status:"active",type:"Curso"}));
    return {student:{name:"Mateo Gonzales",email:"testuser",status:"active"},periods};
  }
  const db=getDb();
  const [rows]=await db.execute<RowDataPacket[]>(
    "SELECT full_name AS name,email,status FROM users WHERE id=? AND academy_id=? AND role='student'",
    [studentId,academy]
  );
  if (!rows[0]) throw new EnrollmentError("No se encontró al alumno en esta academia.",404);
  const [periods]=await db.execute<(Period & RowDataPacket)[]>(`
    SELECT c.name, DATE_FORMAT(c.starts_on,'%Y-%m-%d') AS starts, DATE_FORMAT(c.ends_on,'%Y-%m-%d') AS ends, c.status, 'Curso' AS type
    FROM course_students cs JOIN courses c ON c.id=cs.course_id WHERE cs.student_id=? AND c.academy_id=?
    UNION ALL
    SELECT p.name, DATE_FORMAT(m.starts_on,'%Y-%m-%d'), DATE_FORMAT(m.ends_on,'%Y-%m-%d'), m.status, 'Membresía'
    FROM memberships m JOIN plans p ON p.id=m.plan_id AND p.academy_id=m.academy_id
    WHERE m.student_id=? AND m.academy_id=?
    ORDER BY ends DESC
  `,[studentId,academy,studentId,academy]);
  return {student:{name:String(rows[0].name),email:String(rows[0].email),status:String(rows[0].status)},periods};
}

export async function checkStudentAccess(academy:string, code: unknown) {
  if (typeof code!=="string" || code.length>96) throw new EnrollmentError("Escanea un QR de TT Academias.",400);
  const parts=code.trim().split(":");
  const [version,studentId,received]=parts;
  if (parts.length!==3 || version!=="tt1" || !identifier.test(studentId) || !/^[A-Za-z0-9_-]{43}$/.test(received)) {
    throw new EnrollmentError("El código escaneado no es un QR de acceso válido.",400);
  }
  const secret=await signingKey(academy);
  if (!secret || !timingSafeEqual(Buffer.from(received),Buffer.from(signature(secret,academy,studentId)))) {
    throw new EnrollmentError("El QR no corresponde a esta academia o ya no está disponible.",404);
  }

  const {student,periods}=await enrollmentDetails(academy,studentId);
  const today=limaDate.format(new Date());
  const enrollments=periods.map(period=>({...period,access:periodStatus(period,today)}));
  let status:AccessStatus="Sin matrícula";
  if (student.status!=="active") status="Cuenta inactiva";
  else if (enrollments.some(period=>period.access==="Vigente")) status="Vigente";
  else if (enrollments.some(period=>period.access==="Por iniciar")) status="Por iniciar";
  else if (enrollments.some(period=>period.access==="Vencida")) status="Vencida";
  else if (enrollments.length) status="Sin matrícula vigente";
  return {student:{name:student.name,email:student.email},status,enrollments};
}
