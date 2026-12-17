import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { Finance } from "./course-finance";
import { getDb } from "./db";
import { EnrollmentError } from "./enrollment";
import type { Tournament } from "./tournament";

type MemberRole = "student" | "teacher";
type Member = RowDataPacket & { id: string; email: string; full_name: string; dni: string | null };

const deletedStudent = "Alumno eliminado";

async function detachFinance(db: PoolConnection, academy: string, role: MemberRole, members: Member[]) {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT CAST(payload AS CHAR CHARACTER SET utf8mb4) AS payload FROM academy_operations WHERE academy_id=? AND record_key='finance' FOR UPDATE",
    [academy],
  );
  if (!rows.length) return;
  const finance: Finance = JSON.parse(rows[0].payload);
  if (role === "student") {
    const assignments = new Map<string, Set<string>>();
    for (const member of members) {
      const [courses] = await db.execute<RowDataPacket[]>(
        "SELECT cs.course_id FROM course_students cs JOIN courses c ON c.id=cs.course_id WHERE c.academy_id=? AND cs.student_id=?",
        [academy, member.id],
      );
      for (const { course_id } of courses) {
        const names = assignments.get(course_id) ?? new Set<string>();
        names.add(member.full_name);
        assignments.set(course_id, names);
      }
    }
    for (const course of finance.courses) {
      const names = assignments.get(course.id);
      if (names) course.students = course.students.filter(name => !names.has(name));
    }
    const ids = new Set(members.map(member => member.id));
    finance.receipts = finance.receipts.map(receipt => receipt.studentId && ids.has(receipt.studentId)
      ? { ...receipt, student: deletedStudent, studentId: null }
      : receipt);
  } else {
    const emails = new Set(members.map(member => member.email.toLowerCase()));
    const names = new Set(members.map(member => member.full_name));
    finance.teachers = finance.teachers.filter(teacher => !emails.has(teacher[3].trim().toLowerCase()));
    for (const course of finance.courses) course.teachers = course.teachers.filter(name => !names.has(name));
    finance.contracts = finance.contracts.filter(contract => !names.has(contract.teacher));
    if (finance.attendance) finance.attendance = finance.attendance.filter(mark => !names.has(mark.teacher));
    if (finance.lessons) finance.lessons = finance.lessons.map(lesson =>
      lesson.teacher && names.has(lesson.teacher) ? { ...lesson, teacher: null } : lesson);
  }
  await db.execute("UPDATE academy_operations SET payload=?,revision=revision+1 WHERE academy_id=? AND record_key='finance'",
    [JSON.stringify(finance), academy]);
}

async function detachStudentHistory(db: PoolConnection, academy: string, students: Member[]) {
  const ids = new Set(students.map(student => student.id));
  const documents = new Set(students.map(student => student.dni).filter(Boolean));
  const [events] = await db.execute<RowDataPacket[]>(
    "SELECT record_key,CAST(payload AS CHAR CHARACTER SET utf8mb4) AS payload FROM academy_operations WHERE academy_id=? AND record_key LIKE 'event:%' FOR UPDATE",
    [academy],
  );
  for (const row of events) {
    const tournament: Tournament = JSON.parse(row.payload);
    const participants = tournament.event.participants.filter(player =>
      ids.has(player.id) || (player.kind === "Alumno" && player.dni && documents.has(player.dni)));
    if (!participants.length) continue;
    for (const player of participants) {
      player.name = deletedStudent;
      delete player.dni;
    }
    await db.execute("UPDATE academy_operations SET payload=?,revision=revision+1 WHERE academy_id=? AND record_key=?",
      [JSON.stringify(tournament), academy, row.record_key]);
  }
  for (const student of students) {
    await db.execute("DELETE FROM memberships WHERE academy_id=? AND student_id=?", [academy, student.id]);
    await db.execute("DELETE FROM enrollment_requests WHERE academy_id=? AND (email=? OR dni=?)", [academy, student.email, student.dni]);
    await db.execute("UPDATE ranking_entries SET participant_name=?,dni=NULL WHERE academy_id=? AND student_id=?",
      [deletedStudent, academy, student.id]);
    await db.execute("DELETE FROM academy_operations WHERE academy_id=? AND record_key=?", [academy, "level:" + student.id]);
  }
}

export async function deleteAcademyMembers(academy: string, role: MemberRole, emails: unknown) {
  if (!Array.isArray(emails) || !emails.length || !emails.every(email => typeof email === "string" && email.trim() && email.trim().length <= 254))
    throw new EnrollmentError("Selecciona las cuentas que deseas eliminar.", 400);
  const selected = [...new Set(emails.map((email: string) => email.trim().toLowerCase()))];
  const placeholders = selected.map(() => "?").join(",");
  const db = await getDb().getConnection();
  try {
    await db.beginTransaction();
    await db.execute("SELECT id FROM academies WHERE id=? FOR UPDATE", [academy]);
    const [members] = await db.execute<Member[]>(
      `SELECT id,email,full_name,dni FROM users WHERE academy_id=? AND role=? AND email IN (${placeholders}) FOR UPDATE`,
      [academy, role, ...selected],
    );
    if (!members.length) {
      await db.commit();
      return 0;
    }
    await detachFinance(db, academy, role, members);
    if (role === "student") await detachStudentHistory(db, academy, members);
    else await db.execute(
      `UPDATE classes SET status='scheduled' WHERE academy_id=? AND teacher_id IN (${members.map(() => "?").join(",")}) AND starts_at>NOW() AND status IN ('accepted','rescheduled')`,
      [academy, ...members.map(member => member.id)],
    );

    for (const member of members)
      await db.execute("DELETE FROM users WHERE academy_id=? AND id=? AND role=?", [academy, member.id, role]);
    await db.commit();
    return members.length;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}
