import { adminAcademy } from "@/lib/enrollment";
import { deleteAcademyMembers } from "@/lib/delete-academy-members";
import { operationsFailure } from "@/lib/operations-store";

export async function DELETE(request: Request) {
  try {
    const academy = await adminAcademy();
    const { email } = await request.json();
    const count = await deleteAcademyMembers(academy, "teacher", [email]);
    return Response.json({ count });
  } catch (error) {
    return operationsFailure(error);
  }
}
