import {record,saveRecord} from "./operations-store";

type Brand={name:string;logoUrl:string|null;primaryColor:string;image?:string};
const demoAcademy="local-enrollment-demo";
const brandKey="brand:local";

export function localBrandEnabled() {
  return process.env.NODE_ENV==="development" && process.env.TT_LOCAL_DEMO==="1" && !process.env.DATABASE_URL;
}
export async function getLocalBrand() {
  const state=await record(demoAcademy,brandKey);
  const value=(state?.value as Brand|undefined) ?? {name:"SpinAcademy Miraflores",logoUrl:null,primaryColor:"#0b50c8"};
  return {value,revision:state?.revision??0};
}
export function saveLocalBrand(revision:number,value:Brand) {
  return saveRecord(demoAcademy,brandKey,revision,value);
}
export function publicLocalBrand({name,logoUrl,primaryColor}:Brand) {
  return {name,logoUrl,primaryColor,slug:"demo"};
}
