"use server";
import {currentUserId} from "@/modules/auth/session";
import {saveLegalDocument} from "@/modules/legal/repository";
import {revalidatePath} from "next/cache";
export async function saveLegal(input:unknown){
 const result=await saveLegalDocument(await currentUserId(),input);
 if(result.ok){revalidatePath("/admin/legal");revalidatePath("/legal/"+result.record.kind);}
 return result;
}
