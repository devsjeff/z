import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function submitCareerApplication(input: {
  role: string; fullName: string; email: string; phone: string; city: string; education: string;
  age: number | null; gender: string; experience: string; resumeUrl: string; ipHash: string | null;
}) {
  return createAdminClient().rpc("submit_career_application", {
    p_role: input.role, p_full_name: input.fullName, p_email: input.email, p_phone: input.phone,
    p_city: input.city, p_education: input.education, p_age: input.age, p_gender: input.gender,
    p_experience: input.experience, p_resume_url: input.resumeUrl, p_consent: true, p_ip_hash: input.ipHash,
  });
}
