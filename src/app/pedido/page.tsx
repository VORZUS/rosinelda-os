import { ExpressOrder } from "@/components/public/express-order";
import { PublicFrame } from "@/components/public/public-frame";

export const metadata = { title: "Seguimiento de pedido", robots: { index: false, follow: false } };

export default function TrackingPage() {
  return <PublicFrame><div className="mx-auto max-w-lg px-4 py-10"><ExpressOrder products={[]} trackingOnly /></div></PublicFrame>;
}
