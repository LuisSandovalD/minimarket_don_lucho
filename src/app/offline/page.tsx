import Image from "next/image";

export default function OfflinePage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-6 text-center">
      <div className="max-w-md">
        <div className="relative mx-auto mb-6 size-24"><Image src="/images/logo.png" alt="Minimarket Don Lucho" fill sizes="96px" className="object-contain" /></div>
        <h1 className="text-2xl font-semibold">Sin conexión</h1>
        <p className="mt-3 text-sm text-muted-foreground">No hay acceso a Internet o al servidor central. Las funciones locales disponibles seguirán funcionando cuando hayan sido cargadas y autorizadas previamente.</p>
      </div>
    </main>
  );
}
