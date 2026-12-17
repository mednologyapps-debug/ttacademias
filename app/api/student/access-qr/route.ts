import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth";
import { operationsFailure } from "@/lib/operations-store";
import { accessAcademy,studentAccessCode } from "@/lib/student-access";

export async function GET(request:Request) {
  try {
    const user=await getCurrentUser();
    const academy=accessAcademy(user,"student");
    const code=await studentAccessCode(academy,user!.id);
    const image=await QRCode.toBuffer(code,{width:420,margin:4,errorCorrectionLevel:"M"});
    const headers:Record<string,string>={"Content-Type":"image/png","Cache-Control":"private, no-store"};
    if (new URL(request.url).searchParams.has("download")) headers["Content-Disposition"]='attachment; filename="mi-qr-ttacademias.png"';
    return new Response(new Uint8Array(image),{headers});
  } catch(error) {return operationsFailure(error);}
}
