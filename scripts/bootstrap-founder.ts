/**
 * Create the FIRST founder account. Refuses to run if any founder already exists
 * (the database enforces this too). No password is ever stored in code or printed:
 * the founder sets their own password through a one-time link.
 *
 * Usage:
 *   npm run bootstrap:founder -- --email you@agency.com --name "Your Name"
 *       Sends an invitation email (requires working Supabase email/SMTP).
 *   npm run bootstrap:founder -- --email you@agency.com --name "Your Name" --print-link
 *       Prints a one-time "set your password" link instead of emailing it
 *       (useful locally or before SMTP is configured). Treat it like a password.
 *   npm run bootstrap:founder -- --email you@agency.com --name "Your Name" --existing
 *       Use an auth user you already created in the Supabase Dashboard.
 */
import { adminClient, arg, findAuthUserByEmail, flag, requireEnv } from "./_shared";

async function main() {
  const email = (arg("email") ?? "").trim().toLowerCase();
  const name = (arg("name") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) {
    console.error('Usage: npm run bootstrap:founder -- --email you@agency.com --name "Your Name" [--print-link | --existing]');
    process.exit(1);
  }
  const appUrl = requireEnv("NEXT_PUBLIC_APP_URL").replace(/\/+$/, "");
  const admin = adminClient();

  const { count, error: countError } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "founder");
  if (countError) {
    console.error("✖ Could not read profiles. Have the migrations been applied? (npx supabase db push)", countError.message);
    process.exit(1);
  }
  if ((count ?? 0) > 0) {
    console.error("✖ A founder already exists. Invite additional staff from the Team page in the app.");
    process.exit(1);
  }

  let userId: string;
  let created = false;
  if (flag("existing")) {
    const user = await findAuthUserByEmail(admin, email);
    if (!user) {
      console.error(`✖ No Supabase Auth user with email ${email}. Create it in Dashboard > Authentication > Users first.`);
      process.exit(1);
    }
    userId = user.id;
  } else if (flag("print-link")) {
    const { data, error } = await admin.auth.admin.generateLink({ type: "invite", email });
    if (error || !data.user) {
      console.error("✖ Could not create the invitation:", error?.message);
      process.exit(1);
    }
    userId = data.user.id;
    created = true;
    const link = `${appUrl}/auth/confirm?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=invite&next=/update-password`;
    console.log("\nOne-time link to set the founder password (expires in about 1 hour; do not share it):\n");
    console.log(`  ${link}\n`);
  } else {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appUrl}/auth/confirm?next=/update-password`,
      data: { full_name: name },
    });
    if (error || !data.user) {
      console.error("✖ Could not send the invitation email:", error?.message, "\n  Tip: use --print-link if email (SMTP) is not configured yet.");
      process.exit(1);
    }
    userId = data.user.id;
    created = true;
    console.log(`\n✔ Invitation email sent to ${email}.`);
  }

  const { error: profileError } = await admin.rpc("bootstrap_founder", { p_user_id: userId, p_email: email, p_full_name: name });
  if (profileError) {
    if (created) await admin.auth.admin.deleteUser(userId);
    console.error("✖ Could not create the founder profile:", profileError.message);
    process.exit(1);
  }
  console.log(`✔ Founder profile created for ${name} <${email}>.`);
  console.log("  Next: open the link, choose a password, then sign in at", `${appUrl}/login\n`);
}

main().catch((err) => {
  console.error("✖ Unexpected error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
