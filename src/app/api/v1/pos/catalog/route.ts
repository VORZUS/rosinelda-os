import { jsonResponse } from "@/server/auth/http";
import { authorizePosUser, catalogHttpError } from "@/server/catalog/http";
import { listSellableProducts } from "@/server/catalog/management";
import { createServerDatabaseClient } from "@/server/db/client";

export async function GET(request: Request) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const products = await listSellableProducts(client);
    return jsonResponse({
      data: {
        products,
        demonstration: products.some(
          (product) => product.commercialStatus === "DEMONSTRATION",
        ),
      },
    });
  } catch (error) {
    return catalogHttpError(error);
  }
}
