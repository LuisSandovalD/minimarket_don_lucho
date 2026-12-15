import * as React from "react"
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

const Pagination = ({
  className,
  ...props
}: React.ComponentProps<"nav">) => (
  <nav
    role="navigation"
    aria-label="Paginación"
    className={cn("mx-auto flex w-full justify-center", className)}
    {...props}
  />
)

Pagination.displayName = "Pagination"

const PaginationContent = React.forwardRef<
  HTMLUListElement,
  React.ComponentProps<"ul">
>(({ className, ...props }, ref) => (
  <ul
    ref={ref}
    className={cn("flex flex-row flex-wrap items-center gap-1", className)}
    {...props}
  />
))

PaginationContent.displayName = "PaginationContent"

const PaginationItem = React.forwardRef<
  HTMLLIElement,
  React.ComponentProps<"li">
>(({ className, ...props }, ref) => (
  <li ref={ref} className={cn(className)} {...props} />
))

PaginationItem.displayName = "PaginationItem"

type PaginationLinkProps = {
  isActive?: boolean
  size?: "default" | "sm" | "lg" | "icon"
} & React.ComponentProps<"a">

const PaginationLink = ({
  className,
  isActive,
  size = "icon",
  ...props
}: PaginationLinkProps) => (
  <a
    aria-current={isActive ? "page" : undefined}
    className={cn(
      buttonVariants({
        variant: isActive ? "outline" : "ghost",
        size,
      }),
      className
    )}
    {...props}
  />
)

PaginationLink.displayName = "PaginationLink"

const PaginationPrevious = ({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PaginationLink>, "size">) => (
  <PaginationLink
    {...props}
    aria-label="Ir a la página anterior"
    size="default"
    className={cn("gap-1 pl-2.5", className)}
  >
    <ChevronLeft className="h-4 w-4" />
    <span>Anterior</span>
  </PaginationLink>
)

PaginationPrevious.displayName = "PaginationPrevious"

const PaginationNext = ({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PaginationLink>, "size">) => (
  <PaginationLink
    {...props}
    aria-label="Ir a la página siguiente"
    size="default"
    className={cn("gap-1 pr-2.5", className)}
  >
    <span>Siguiente</span>
    <ChevronRight className="h-4 w-4" />
  </PaginationLink>
)

PaginationNext.displayName = "PaginationNext"

const PaginationEllipsis = ({
  className,
  ...props
}: React.ComponentProps<"span">) => (
  <span
    aria-hidden
    className={cn(
      "flex h-9 w-9 items-center justify-center",
      className
    )}
    {...props}
  >
    <MoreHorizontal className="h-4 w-4" />
    <span className="sr-only">Más páginas</span>
  </span>
)

PaginationEllipsis.displayName = "PaginationEllipsis"

export {
  Pagination,
  PaginationContent,
  PaginationLink,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
}

// Shared pagination for server-rendered catalogs and client-side admin screens.
export function PanelPagination({ page, total, pageSize, href }: { page: number; total: number; pageSize: number; href: (page: number) => string }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pages = [...new Set([1, page-1, page, page+1, totalPages])].filter(p=>p>=1&&p<=totalPages).sort((a,b)=>a-b);
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
    <p className="text-xs text-muted-foreground">Mostrando {total ? (page-1)*pageSize+1 : 0}–{Math.min(page*pageSize,total)} de {total} registros · Página {page} de {totalPages}</p>
    {totalPages>1&&<Pagination className="mx-0 w-auto"><PaginationContent className="flex-wrap">
      {page>1&&<PaginationItem><PaginationPrevious href={href(page-1)}/></PaginationItem>}
      {pages.map((p,i)=><PaginationItem key={p} className="flex items-center">{i>0&&p-pages[i-1]>1&&<PaginationEllipsis/>}<PaginationLink href={href(p)} isActive={p===page} aria-label={`Página ${p}`}>{p}</PaginationLink></PaginationItem>)}
      {page<totalPages&&<PaginationItem><PaginationNext href={href(page+1)}/></PaginationItem>}
    </PaginationContent></Pagination>}
  </div>;
}
