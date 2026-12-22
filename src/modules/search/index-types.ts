import type { ProductVisualRow } from "@/components/products/product-visual";
import type { CustomerOption } from "@/components/customers/customer-picker";
export type SearchIndex<T> = { rows:T[]; complete:boolean };
export type IndexedProduct = ProductVisualRow & {shortName?:string|null;barcodes:{code:string}[]};
export type CommercialSearchIndex = {products?:SearchIndex<IndexedProduct>;customers?:SearchIndex<CustomerOption>};
