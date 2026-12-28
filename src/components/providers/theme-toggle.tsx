"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const choices = [
    { value: "light", label: "Claro", icon: Sun },
    { value: "dark", label: "Oscuro", icon: Moon },
    { value: "system", label: "Sistema", icon: Monitor },
] as const;
type Theme = typeof choices[number]["value"];
type DesktopApi = { mdlDesktop?: { theme?: { save: (theme: Theme) => Promise<boolean> } } };
const subscribe = () => () => {};

export function ThemeToggle() {
    const { theme, setTheme } = useTheme();
    const mounted = useSyncExternalStore(subscribe, () => true, () => false);
    const selected = choices.find(choice => mounted && choice.value === theme) ?? choices[2];
    const Icon = selected.icon;

    function changeTheme(value: string) {
        const next = choices.find(choice => choice.value === value);
        if (!next) return;
        setTheme(next.value);
        const bridge = (window as unknown as DesktopApi).mdlDesktop?.theme;
        if (bridge) void bridge.save(next.value).then(saved => {
            if (!saved) toast.error("No se pudo guardar la preferencia de tema para el próximo inicio.");
        }).catch(() => toast.error("No se pudo guardar la preferencia de tema para el próximo inicio."));
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="rounded-xl" aria-label={`Cambiar tema. Tema actual: ${selected.label}`} title={`Tema: ${selected.label}`}>
                    <Icon className="size-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup value={selected.value} onValueChange={changeTheme}>
                    {choices.map(choice => (
                        <DropdownMenuRadioItem key={choice.value} value={choice.value}>
                            <choice.icon className="size-4" />{choice.label}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
