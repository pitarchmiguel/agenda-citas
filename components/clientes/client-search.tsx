"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export function ClientSearch() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");

  useEffect(() => {
    const t = setTimeout(() => {
      const current = sp.get("q") ?? "";
      if (q !== current) router.replace(q ? `/clientes?q=${encodeURIComponent(q)}` : "/clientes");
    }, 250);
    return () => clearTimeout(t);
  }, [q, router, sp]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o teléfono" className="h-10 pl-9" autoComplete="off" />
    </div>
  );
}
