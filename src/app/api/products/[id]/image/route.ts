import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const extensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  const formData = await request.formData();
  const image = formData.get("image");

  if (!(image instanceof File) || !extensions.has(image.type)) {
    return NextResponse.json(
      { error: "Upload a JPEG, PNG, or WebP image." },
      { status: 400 },
    );
  }

  if (image.size > MAX_IMAGE_SIZE) {
    return NextResponse.json(
      { error: "Images must be 10 MB or smaller." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "-");
  const extension = extensions.get(image.type);
  const filename = `${safeId}-${Date.now()}.${extension}`;
  const uploadDirectory = path.join(
    process.cwd(),
    "public",
    "services",
    "banners",
    "uploads",
  );

  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(path.join(uploadDirectory, filename), Buffer.from(await image.arrayBuffer()));

  return NextResponse.json({ url: `/services/banners/uploads/${filename}` });
}