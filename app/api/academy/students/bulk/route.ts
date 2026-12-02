import type {RowDataPacket} from "mysql2";
import {getDb} from "@/lib/db";
import {adminAcademy, EnrollmentError} from "@/lib/enrollment";
import type {Finance} from "@/lib/course-finance";
import {operationsFailure} from "@/lib/operations-store";

export async function POST(request: Request) {
  try {
    const academy = await adminAcademy();
    const {emails} = await request.json();
    if (!Array.isArray(emails) || !emails.length || !emails.every(email => typeof email === "string" && email.length <= 254))
      throw new EnrollmentError("Selecciona los alumnos que deseas eliminar.", 400);
    const selected = new Set(emails);
    const db = await getDb().getConnection();
    try {
      await db.beginTransaction();
      await db.execute("SELECT id FROM academies WHERE id=? FOR UPDATE", [academy]);
      const [active] = await db.execute<RowDataPacket[]>("SELECT id,email,full_name FROM users WHERE academy_id=? AND role='student' AND status='active' FOR UPDATE", [academy]);
      const students = active.filter(s => selected.has(s.email));
      if (students.length !== selected.size) throw new EnrollmentError("La lista de alumnos cambió. Actualízala y vuelve a seleccionar.", 409);
      const [stored] = await db.execute<RowDataPacket[]>("SELECT CAST(payload AS CHAR CHARACTER SET utf8mb4) AS payload FROM academy_operations WHERE academy_id=? AND record_key='finance' FOR UPDATE", [academy]);
      const finance: Finance | undefined = stored.length ? JSON.parse(stored[0].payload) : undefined;
      for (const student of students) {
        const [assigned] = await db.execute<RowDataPacket[]>("SELECT course_id FROM course_students WHERE student_id=?", [student.id]);
        const courseIds = new Set(assigned.map(row => row.course_id));
        for (const course of finance?.courses || []) {
          if (courseIds.has(course.id)) course.students = course.students.filter(name => name !== student.full_name);
        }
        await db.execute("DELETE FROM course_students WHERE student_id=?", [student.id]);
        await db.execute("DELETE FROM sessions WHERE user_id=?", [student.id]);
        await db.execute("UPDATE users SET status='suspended' WHERE id=? AND academy_id=?", [student.id, academy]);
      }
      if (finance) await db.execute("UPDATE academy_operations SET revision=revision+1,payload=? WHERE academy_id=? AND record_key='finance'", [JSON.stringify(finance), academy]);
      await db.commit();
      return Response.json({count: students.length});
    } catch (error) {
      await db.rollback();
      throw error;
    } finally { db.release(); }
  } catch (error) { return operationsFailure(error); }
}
