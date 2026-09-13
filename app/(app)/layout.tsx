import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentProfile, getServices, getSettings } from "@/lib/data";
import { Sidebar } from "@/components/shell/sidebar";
import { SIDEBAR_COOKIE } from "@/components/shell/nav-items";
import { BottomNav } from "@/components/shell/bottom-nav";
import { MobileHeader } from "@/components/shell/mobile-header";
import { AppointmentSheetProvider } from "@/components/agenda/appointment-sheet-provider";
import { RealtimeRefresh } from "@/components/common/realtime-refresh";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const [profile, settings, services, cookieStore] = await Promise.all([getCurrentProfile(), getSettings(), getServices(), cookies()]);
  if (!profile) redirect("/login");
  const sidebarCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed";

  const user = { name: profile.full_name || profile.email || "Usuario", email: profile.email, role: profile.role };

  return (
    <AppointmentSheetProvider services={services} timezone={settings.timezone} businessName={settings.business_name}>
      <RealtimeRefresh timezone={settings.timezone} />
      <div className="flex min-h-dvh">
        <Sidebar businessName={settings.business_name} user={user} defaultCollapsed={sidebarCollapsed} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader businessName={settings.business_name} user={user} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-24 md:px-8 md:pt-8 md:pb-10">{children}</main>
        </div>
        <BottomNav />
      </div>
    </AppointmentSheetProvider>
  );
}
