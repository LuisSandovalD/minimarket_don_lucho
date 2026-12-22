import { BackToModule } from "@/components/layout/back-to-module";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="space-y-4"><BackToModule href="/products" label="Productos" />{children}</div>;
}
