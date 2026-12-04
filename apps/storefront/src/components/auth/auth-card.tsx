export function AuthCard({ title, children, intro }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="container-page flex justify-center py-12 sm:py-20">
      <div className="card w-full max-w-md p-7 sm:p-9">
        <h1 className="text-2xl font-bold">{title}</h1>
        {intro ? <p className="mt-2 text-sm leading-6 text-muted">{intro}</p> : null}
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}
