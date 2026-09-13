import type { Metadata } from "next";
import { Logo } from "@/components/common/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Acceder" };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/hoy";
  const linkError = sp.error === "link";

  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center gap-3 text-center">
            <Logo className="size-20" />
            <div>
              <h1 className="font-heading text-xl font-semibold tracking-tight">Accede a tu agenda</h1>
              <p className="mt-1 text-sm text-muted-foreground">Gestiona citas, clientes y recordatorios.</p>
            </div>
          </div>
          <LoginForm next={next} linkError={linkError} />
        </div>
      </div>
      <p className="pb-6 text-center text-xs text-muted-foreground">Acceso restringido al equipo del negocio.</p>
    </main>
  );
}
