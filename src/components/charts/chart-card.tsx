import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type ChartCardLabels = { title: string; description: string; empty: string };

export function ChartCard({ title, description, empty, isEmpty, children }: ChartCardLabels & {
  isEmpty: boolean; children: ReactNode;
}) {
  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isEmpty ? <p className="rounded-xl bg-muted/55 px-4 py-7 text-sm text-muted-foreground">{empty}</p> : children}
      </CardContent>
    </Card>
  );
}
