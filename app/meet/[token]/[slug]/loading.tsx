export default function PublicMeetingLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Carregando informações da reunião"
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10"
    >
      <div aria-hidden="true" className="h-5 w-28 rounded-md bg-muted" />
      <div aria-hidden="true" className="h-9 w-72 max-w-full rounded-md bg-muted" />
      <div aria-hidden="true" className="h-5 w-56 max-w-full rounded-md bg-muted" />
      <div aria-hidden="true" className="h-12 w-full max-w-xl rounded-md bg-muted" />
    </main>
  );
}
