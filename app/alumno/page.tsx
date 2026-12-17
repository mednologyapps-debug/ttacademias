import {localBrandEnabled,getLocalBrand} from "@/lib/local-brand";
import { requireRole } from "@/lib/authorization";
import StudentPortal from "../student-portal";

export default async function StudentHomePage() {
  const user=await requireRole(["student"]);
  const demo=localBrandEnabled()?(await getLocalBrand()).value:null;
  return <StudentPortal name={user.name} academy={demo?.name||user.academyName||"TT Academias"} logo={demo?.logoUrl||undefined} email={user.email} />;
}
