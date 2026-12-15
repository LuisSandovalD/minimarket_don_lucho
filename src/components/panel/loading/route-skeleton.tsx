"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useLoadingAccess } from "./context";
import { LoadingPage, HeaderSkeleton, ActionsSkeleton, TableSkeleton, SearchSkeleton } from "./primitives";
import { ProductsSkeleton, CatalogSkeleton, ProductDetailSkeleton, ProductEditSkeleton, LabelsSkeleton } from "./catalogs";
import { TransactionSkeleton, ProductNewSkeleton, OperationSkeleton, CashSkeleton, PosSkeleton, ImportsSkeleton, SettingsSkeleton } from "./forms";
import { DashboardSkeleton, ProfileSkeleton, ReportsSkeleton } from "./overview";
import { Skeleton } from "@/components/ui/skeleton";

export type LoadingRoute = "dashboard"|"sales"|"sale-new"|"purchases"|"purchase-new"|"products"|"product-new"|"product-detail"|"product-edit"|"labels"|"inventory"|"credits"|"customers"|"users"|"audit"|"reports"|"finance"|"management"|"expenses"|"cash"|"operations"|"imports"|"settings"|"profile"|"pos"|"catalog";
export function MinimalLoading(){return <div className="flex items-center gap-3 py-4 text-sm text-muted-foreground" role="status"><Skeleton className="size-4 rounded-full"/>Cargando contenido…</div>;}
function QuerySkeleton({route}:{route:"dashboard"|"products"|"reports"}){
  const query=useSearchParams();
  if(route==="products")return <ProductsSkeleton view={query.get("view")==="list"?"list":"grid"}/>;
  if(route==="reports")return <ReportsSkeleton type={query.get("type")??"sales"}/>;
  return <DashboardSkeleton custom={query.has("desde")||query.has("hasta")}/>;
}
function Content({route}:{route:LoadingRoute}){
  const {permissions}=useLoadingAccess();
  const params=useParams<{kind?:string}>();
  const has=(key:string)=>permissions.includes(key);
  const count=(keys:string[])=>keys.filter(has).length;
  switch(route){
    case "dashboard":case "products":case "reports":return <Suspense fallback={<HeaderSkeleton/>}><QuerySkeleton route={route}/></Suspense>;
    case "catalog":return <CatalogSkeleton kind={params?.kind??""}/>;
    case "sales":return <><HeaderSkeleton/><ActionsSkeleton count={count(["sales.create","sales.create","customers.view","credits.view"])}/>{has("sales.view")&&<TableSkeleton header columns={["Código","Fecha","Cliente","Cajero","Total","Estado"]}/>}</>;
    case "purchases":return <><HeaderSkeleton/><ActionsSkeleton count={count(["purchases.create","suppliers.view"])}/>{has("purchases.view")&&<TableSkeleton header columns={["Código","Fecha","Proveedor","Total","Estado"]}/>}</>;
    case "sale-new":return <TransactionSkeleton/>;
    case "purchase-new":return <TransactionSkeleton purchase/>;
    case "product-new":return <ProductNewSkeleton/>;
    case "product-detail":return <ProductDetailSkeleton/>;
    case "product-edit":return <ProductEditSkeleton/>;
    case "labels":return <LabelsSkeleton/>;
    case "inventory":return <><HeaderSkeleton actions={1}/><TableSkeleton columns={["Fecha","Producto","Operación","Cantidad","Saldo","Usuario"]}/></>;
    case "customers":return <><HeaderSkeleton actions={1}/><SearchSkeleton/><TableSkeleton columns={["Cliente","Documento","Límite","Deuda"]}/></>;
    case "users":return <><HeaderSkeleton actions={1}/><TableSkeleton columns={["Usuario","Correo","Roles","Estado"]}/></>;
    case "credits":return <><HeaderSkeleton actions={1}/>{has("credits.receive_payment")&&<OperationSkeleton/>}<TableSkeleton header columns={["Cliente","Teléfono","Deuda","Límite","Estado"]}/></>;
    case "expenses":return <><HeaderSkeleton actions={1}/>{has("expenses.create")&&<OperationSkeleton/>}<TableSkeleton header columns={["Fecha","Categoría","Descripción","Método","Monto","Usuario"]}/></>;
    case "audit":return <><HeaderSkeleton actions={1}/><TableSkeleton header avatar pagination columns={["Fecha y hora (Lima)","Usuario","Módulo","Acción","Recurso","IP"]}/></>;
    case "finance":return <><HeaderSkeleton/><ActionsSkeleton count={count(["cash.view","expenses.view"])}/>{!count(["cash.view","expenses.view"])&&<Skeleton className="h-24 w-full rounded-2xl"/>}</>;
    case "management":return <><HeaderSkeleton/><ActionsSkeleton count={count(["imports.view","reports.sales","users.view","roles.view","audit.view","settings.view"])}/>{!count(["imports.view","reports.sales","users.view","roles.view","audit.view","settings.view"])&&<Skeleton className="h-24 w-full rounded-2xl"/>}</>;
    case "cash":return <CashSkeleton/>;
    case "operations":return <><HeaderSkeleton/><OperationSkeleton allowed={count(["purchases.create","credits.receive_payment","expenses.create","cash.withdraw","cash.adjust","inventory.adjust","sales.cancel","sales.refund"])>0}/></>;
    case "imports":return <ImportsSkeleton/>;
    case "settings":return <SettingsSkeleton/>;
    case "profile":return <ProfileSkeleton/>;
    case "pos":return <PosSkeleton/>;
  }
}
export function RouteSkeleton({route}:{route:LoadingRoute}){return <LoadingPage><Content route={route}/></LoadingPage>;}
