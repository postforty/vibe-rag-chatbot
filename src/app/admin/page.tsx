import { io } from "next/cache";
import { Suspense } from "react";

import { AdminDocumentsWorkspace } from "@/features/admin-documents";
import { SidebarUserCard } from "@/features/auth";
import { requireAdminSession } from "@/features/auth/server";

async function AdminGate() {
  await io();
  const session = await requireAdminSession();

  return (
    <AdminDocumentsWorkspace
      userSlot={
        <SidebarUserCard
          user={{
            email: session.email,
            role: session.role,
            department: session.department,
          }}
        />
      }
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-neutral-500">
          권한을 확인하고 있습니다...
        </div>
      }
    >
      <AdminGate />
    </Suspense>
  );
}
