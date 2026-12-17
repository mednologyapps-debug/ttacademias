import {localBrandEnabled,getLocalBrand} from "@/lib/local-brand";
import StudentPortal from "../student-portal";
import { requireRole } from "@/lib/authorization";

export default async function StudentPage() {
  const user=await requireRole(["student"]);
  const demo=localBrandEnabled()?(await getLocalBrand()).value:null;
  return <StudentPortal name={user.name} academy={demo?.name||user.academyName||"TT Academias"} logo={demo?.logoUrl||undefined} email={user.email} />;
}
