import { adminAcademy } from "@/lib/enrollment";
import { deleteAcademyMembers } from "@/lib/delete-academy-members";
import { operationsFailure } from "@/lib/operations-store";

export async function POST(request: Request) {
  try {
    const academy = await adminAcademy();
    const { emails } = await request.json();
    const count = await deleteAcademyMembers(academy, "student", emails);
    return Response.json({ count });
  } catch (error) {
    return operationsFailure(error);
  }
}
