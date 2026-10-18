import { Buffer } from "node:buffer";
import { getSessionState } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { canAccessTemplateSource } from "@/lib/domain/template-source-access";
import { getTemplateBySlug, SITE_TEMPLATES } from "@/lib/site-templates/catalog";

export function generateStaticParams() {
  return SITE_TEMPLATES.map((template) => ({ slug: template.slug }));
}

function crc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; content: string }[]) {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const data = Buffer.from(file.content, "utf8");
    const checksum = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, data);

    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(0, 10);
    directory.writeUInt32LE(checksum, 16);
    directory.writeUInt32LE(data.length, 20);
    directory.writeUInt32LE(data.length, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt32LE(offset, 42);
    central.push(directory, name);
    offset += header.length + name.length + data.length;
  }

  const centralDirectory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralDirectory, end]);
}

export async function GET(_request: Request, { params }: RouteContext<"/api/templates/[slug]/download">) {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  if (!template) return Response.json({ error: "Template not found" }, { status: 404 });

  const session = await getSessionState();
  if (session.kind !== "active") return Response.json({ error: "Sign in to access template source." }, { status: 401 });
  const user = session.user;
  let assigned = false;
  if (user.role === "developer") {
    const supabase = await createClient();
    const { data } = await supabase
      .from("projects")
      .select("id")
      .or(`developer_id.eq.${user.id},co_developer_id.eq.${user.id}`)
      .eq("template_id", template.id)
      .limit(1)
      .maybeSingle();
    assigned = Boolean(data);
  }
  if (!canAccessTemplateSource(user.role, assigned)) return Response.json({ error: "Template source is available only to the founder or a developer assigned this design." }, { status: 403 });

  const source = `import type { SiteTemplate } from "@/lib/site-templates/types";\n\nexport const template: SiteTemplate = ${JSON.stringify(template, null, 2)};\n`;
  const pageDescription = template.pageMode === "multi" ? `Multi-page website (${template.pages.join(", ")})` : "Single-page starter website";
  const readme = `# ${template.name} — editable website template\n\nThis bundle contains the editable template source and its sample content. ${pageDescription}.\n\n## Files\n\n- \`src/template.ts\` — edit colors, typography, navigation, page names, section order, sample copy, and service items.\n- \`template.json\` — the same configuration as plain JSON for other tooling.\n\n## Use in this project\n\n1. Copy \`src/template.ts\` into the app's template catalog.\n2. Import the exported \`template\` into \`src/lib/site-templates/catalog.ts\`.\n3. The shared \`SiteRenderer\` renders the sample design. Multi-page templates navigate between their own page routes.\n4. Replace all fictional sample content before launching for a real business.\n\nThe sample business, reviews, prices, and locations are fictional. Contact controls shown in previews are intentionally not connected.\n`;
  const archive = zip([
    { name: "src/template.ts", content: source },
    { name: "template.json", content: JSON.stringify(template, null, 2) },
    { name: "README.md", content: readme },
  ]);

  return new Response(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${template.slug}-source.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
