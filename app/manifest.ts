import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Nvoice — GST Invoicing",
    short_name: "Nvoice",
    description: "GST invoices, customer payments and vendor bills for Indian small businesses.",
    lang: "en-IN",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#EEF2F8",
    theme_color: "#012F64",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New invoice", short_name: "Invoice", url: "/invoices/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Record payment", short_name: "Payment", url: "/payments/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Purchase bill", short_name: "Bill", url: "/bills/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
