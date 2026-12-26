import { io } from "next/cache";
import { Suspense } from "react";

import { SidebarUserCard } from "@/features/auth";
import { getCurrentUserSession } from "@/features/auth/server";
import { ChatWorkspace } from "@/features/chat";

async function SidebarUserSlot() {
  await io();
  const session = await getCurrentUserSession();

  return (
    <SidebarUserCard
      user={
        session
          ? {
              email: session.email,
              role: session.role,
              department: session.department,
            }
          : null
      }
    />
  );
}

export default function HomePage() {
  return (
    <ChatWorkspace
      userSlot={
        <Suspense
          fallback={
            <div className="px-gutter-xs py-gutter-xs font-body text-body-sm text-light-on-surface-variant">
              계정 정보 확인 중...
            </div>
          }
        >
          <SidebarUserSlot />
        </Suspense>
      }
    />
  );
}
