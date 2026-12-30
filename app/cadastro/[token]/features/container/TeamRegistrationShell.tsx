import Image from "next/image"

/** Moldura simples, pensada para o celular: marca no topo e um bloco só. */
export function TeamRegistrationShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-svh bg-background px-5 py-10 sm:py-16">
      <div className="mx-auto flex w-full max-w-md flex-col gap-8">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Image src="/corretor-studio-icon.svg" alt="" width={32} height={32} className="size-8" priority />
          Corretor Studio
        </div>
        {children}
      </div>
    </main>
  )
}
