"use client";

import { useActionState, useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { signInWithMagicLink, signInWithPassword } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [pwState, pwAction, pwPending] = useActionState(signInWithPassword, undefined);
  const [mlState, mlAction, mlPending] = useActionState(signInWithMagicLink, undefined);

  const state = mode === "password" ? pwState : mlState;
  const pending = mode === "password" ? pwPending : mlPending;

  return (
    <Card className="shadow-sm">
      <CardContent className="pt-1">
        <form action={mode === "password" ? pwAction : mlAction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="tu@negocio.com" className="h-10" />
          </div>
          {mode === "password" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-10" />
            </div>
          )}

          {(state?.error || linkError) && (
            <Alert variant="destructive">
              <AlertDescription>{state?.error ?? "El enlace no es válido o ha caducado. Pide uno nuevo."}</AlertDescription>
            </Alert>
          )}
          {state?.message && (
            <Alert>
              <Mail />
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {mode === "password" ? "Entrar" : "Enviar enlace de acceso"}
          </Button>

          <button
            type="button"
            onClick={() => setMode(mode === "password" ? "magic" : "password")}
            className="text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {mode === "password" ? "Prefiero recibir un enlace por email" : "Prefiero usar mi contraseña"}
          </button>
        </form>
      </CardContent>
    </Card>
  );
}
