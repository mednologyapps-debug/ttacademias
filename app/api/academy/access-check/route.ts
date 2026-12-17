import { getCurrentUser } from "@/lib/auth";
import { operationsFailure } from "@/lib/operations-store";
import { accessAcademy,checkStudentAccess } from "@/lib/student-access";

export async function POST(request:Request) {
  try {
    const academy=accessAcademy(await getCurrentUser(),"academy_admin");
    const body=await request.json().catch(()=>null);
    return Response.json(await checkStudentAccess(academy,body?.code),{headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {return operationsFailure(error);}
}
