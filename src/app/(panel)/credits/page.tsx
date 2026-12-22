import { Wallet } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { ModuleHeader } from "@/components/panel/module-header";
import { PanelPagination } from "@/components/ui/pagination";
import { CreditSummary } from "@/components/credits/credit-summary";
import { CreditFilters } from "@/components/credits/credit-filters";
import { CreditAccountTable } from "@/components/credits/credit-account-table";
import { CreditCashNotice } from "@/components/credits/credit-cash-notice";
import { collectionStatuses, frequencies, type CollectionFrequency, type CollectionStatus } from "@/modules/credits/collection";
import { filterAccounts, loadAccounts, summarizeAccounts, type AccountFilters } from "@/modules/credits/data";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;
type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => typeof v === "string" ? v : "";

export default async function CreditsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requirePermission("credits.view");
  const raw = await searchParams;
  const status = collectionStatuses.includes(first(raw.status) as CollectionStatus) ? first(raw.status) as CollectionStatus : "pending";
  const frequency = frequencies.includes(first(raw.frequency) as CollectionFrequency) ? first(raw.frequency) as CollectionFrequency : "all";
  const sort = first(raw.sort) === "name" ? "name" : first(raw.sort) === "due" ? "due" : "debt";
  const filters: AccountFilters = { q: first(raw.q).trim().slice(0, 120), status, frequency, sort };
  const canPay = actor.permissions.includes("credits.receive_payment");
  const [accounts, cash] = await Promise.all([
    loadAccounts(),
    canPay ? db.cashSession.findFirst({ where: { userId: actor.id, status: "OPEN" }, select: { id: true } }) : null
  ]);
  const summary = summarizeAccounts(accounts);
  const filtered = filterAccounts(accounts, filters);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const requested = Number(first(raw.page));
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (n: number) => "/credits?" + new URLSearchParams({ ...filters, page: String(n) }).toString();

  return (
    <div className="module-page">
      <ModuleHeader title="Fiados y créditos" description="Controla las cuentas de clientes, los abonos y las fechas de cobro." icon={Wallet}/>
      <CreditSummary summary={summary}/>
      {canPay && !cash && <CreditCashNotice canViewCash={actor.permissions.includes("cash.view")}/>}
      <CreditFilters filters={filters}/>
      <CreditAccountTable rows={rows} canPay={canPay} cashOpen={!!cash}/>
      <PanelPagination page={page} total={filtered.length} pageSize={PAGE_SIZE} href={pageHref}/>
    </div>
  );
}
