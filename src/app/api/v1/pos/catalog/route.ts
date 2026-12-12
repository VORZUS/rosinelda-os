import { jsonResponse } from "@/server/auth/http";
import { authorizePosUser, catalogHttpError } from "@/server/catalog/http";
import { listSellableProducts } from "@/server/catalog/management";
import { createServerDatabaseClient } from "@/server/db/client";
import { localReadFault } from "@/server/qa/read-fault";

export async function GET(request: Request) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  const fault = await localReadFault("pos");
  if (fault) return fault;
  try {
    const client = await createServerDatabaseClient();
    const products = await listSellableProducts(client);
    const settings = await client.execute(
      "SELECT vat_bps FROM store_settings WHERE id = 1",
    );
    const vatBps = Number(settings.rows[0]?.vat_bps);
    if (!Number.isSafeInteger(vatBps) || vatBps < 0 || vatBps > 10_000) {
      throw new Error("The configured VAT rate is invalid.");
    }
    return jsonResponse({
      data: {
        products,
        vatBps,
        demonstration: products.some(
          (product) => product.commercialStatus === "DEMONSTRATION",
        ),
      },
    });
  } catch (error) {
    return catalogHttpError(error);
  }
}
