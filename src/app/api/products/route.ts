import { NextResponse } from "next/server";
import { getProducts, parseProductInput, updateProducts } from "@/lib/catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getProducts());
}

export async function POST(request: Request) {
  const product = parseProductInput(await request.json());
  if (!product?.id) {
    return NextResponse.json(
      { error: "id, category, and html are required." },
      { status: 400 },
    );
  }

  const created = await updateProducts((products) => {
    const productId = product.id as string;
    if (products.some((existingProduct) => existingProduct.id === productId)) {
      return false;
    }

    const nextOrder = Math.max(-1, ...products.map(({ sortOrder }) => sortOrder)) + 1;
    products.push({
      id: productId,
      category: product.category as string,
      searchTerms: (product.searchTerms as string | undefined) ?? "",
      html: product.html as string,
      sortOrder: nextOrder,
    });
    return true;
  });

  if (!created) {
    return NextResponse.json({ error: "A product with this ID already exists." }, { status: 409 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}