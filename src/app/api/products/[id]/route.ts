import { NextResponse } from "next/server";
import { parseProductInput, updateProducts } from "@/lib/catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PUT(request: Request, { params }: RouteContext) {
  const product = parseProductInput(await request.json());
  if (!product) {
    return NextResponse.json(
      { error: "category and html are required." },
      { status: 400 },
    );
  }

  const { id } = await params;

  const updated = await updateProducts((products) => {
    const existingProduct = products.find((currentProduct) => currentProduct.id === id);
    if (!existingProduct) {
      return false;
    }

    existingProduct.category = product.category as string;
  existingProduct.searchTerms = (product.searchTerms as string | undefined) ?? "";
    existingProduct.html = product.html as string;
    return true;
  });

  if (!updated) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  const deleted = await updateProducts((products) => {
    const productIndex = products.findIndex((currentProduct) => currentProduct.id === id);
    if (productIndex === -1) {
      return false;
    }

    products.splice(productIndex, 1);
    return true;
  });

  if (!deleted) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}