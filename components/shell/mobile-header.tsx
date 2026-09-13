import { Logo } from "@/components/common/logo";
import { UserMenu, type UserMenuProps } from "./user-menu";

export function MobileHeader({ businessName, user }: { businessName: string; user: UserMenuProps["user"] }) {
  return (
    <header className="sticky top-0 z-30 flex h-13 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-md md:hidden">
      <div className="flex items-center gap-2">
        <Logo className="size-8" title={businessName} />
        <span className="text-sm font-semibold">{businessName}</span>
      </div>
      <div className="w-10">
        <UserMenu user={user} compact />
      </div>
    </header>
  );
}
