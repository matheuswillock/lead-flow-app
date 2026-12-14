import { Loader2 } from "lucide-react"

export default function RootLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando o Corretor Studio"
      className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground"
      role="status"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <Loader2
          aria-hidden="true"
          className="size-10 animate-spin motion-reduce:animate-none text-primary"
        />
        <p className="text-sm text-muted-foreground">Carregando o Corretor Studio</p>
      </div>
    </main>
  )
}
