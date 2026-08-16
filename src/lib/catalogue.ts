import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { regenerateCataloguePdfs } from "@/lib/catalogue-pdf";

export type ProductInput = {
  category?: unknown;
  searchTerms?: unknown;
  html?: unknown;
  id?: unknown;
};

export type CatalogueProduct = {
  id: string;
  category: string;
  searchTerms: string;
  html: string;
  sortOrder: number;
};

const cataloguePath = path.join(process.cwd(), "data", "catalogue.json");
let pendingMutation = Promise.resolve();

export function parseProductInput(value: unknown): ProductInput | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const product = value as ProductInput;
  if (typeof product.category !== "string" || typeof product.html !== "string") {
    return null;
  }

  if (product.searchTerms !== undefined && typeof product.searchTerms !== "string") {
    return null;
  }

  if (product.id !== undefined && typeof product.id !== "string") {
    return null;
  }

  return product;
}

export async function getProducts(): Promise<CatalogueProduct[]> {
  const products = await readProducts();
  return products.sort((first, second) => first.sortOrder - second.sortOrder);
}

export function updateProducts<Result>(
  update: (products: CatalogueProduct[]) => Result | Promise<Result>,
): Promise<Result> {
  const result = pendingMutation.then(async () => {
    const products = await readProducts();
    const updateResult = await update(products);
    if (updateResult === false) {
      return updateResult;
    }

    await saveProducts(products);
    await regenerateCataloguePdfs(products);
    return updateResult;
  });

  pendingMutation = result.then(
    () => undefined,
    () => undefined,
  );

  return result;
}

async function readProducts(): Promise<CatalogueProduct[]> {
  try {
    const contents = await readFile(cataloguePath, "utf8");
    const products: unknown = JSON.parse(contents);
    return Array.isArray(products) ? products as CatalogueProduct[] : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function saveProducts(products: CatalogueProduct[]): Promise<void> {
  await mkdir(path.dirname(cataloguePath), { recursive: true });
  const temporaryPath = `${cataloguePath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(products, null, 2)}\n`);
  await rename(temporaryPath, cataloguePath);
}