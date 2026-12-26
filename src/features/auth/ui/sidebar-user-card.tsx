"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { UserRole } from "@/entities/auth";
import { createSupabaseBrowserClient } from "@/shared/supabase/client";
import { MaterialIcon } from "@/shared/ui";

export interface SidebarUserCardProps {
  user: {
    email: string;
    role: UserRole;
    department: string | null;
  } | null;
}

export function SidebarUserCard({ user }: SidebarUserCardProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (!user) {
    return (
      <div className="flex items-center justify-between gap-gutter-sm px-gutter-xs py-gutter-xs">
        <div className="flex items-center gap-gutter-md min-w-0">
          <div className="w-9 h-9 rounded-full bg-light-surface-container text-light-on-surface-variant flex items-center justify-center shrink-0">
            <MaterialIcon name="person" className="text-[18px]" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-lg text-light-on-surface truncate">
              로그인 필요
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant truncate">
              사내 계정으로 로그인
            </span>
          </div>
        </div>
        <Link
          href="/login"
          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:border-light-primary hover:text-light-primary transition-colors duration-state-change shrink-0"
        >
          로그인
        </Link>
      </div>
    );
  }

  const roleLabel = user.role === "admin" ? "관리자" : "임직원";
  const subtitle = user.department ? `${user.department} · ${roleLabel}` : roleLabel;

  return (
    <div className="flex items-center justify-between gap-gutter-sm px-gutter-xs py-gutter-xs">
      <div className="flex items-center gap-gutter-md min-w-0">
        <div
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
            user.role === "admin"
              ? "bg-light-primary-tint text-light-on-primary-tint"
              : "bg-light-surface-container text-light-on-surface-variant"
          }`}
        >
          <MaterialIcon
            name={user.role === "admin" ? "admin_panel_settings" : "person"}
            className="text-[18px]"
          />
        </div>
        <div className="flex flex-col min-w-0">
          <span
            title={user.email}
            className="font-label text-label-lg text-light-on-surface truncate"
          >
            {user.email}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant truncate">
            {subtitle}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        aria-label="로그아웃"
        title="로그아웃"
        className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-light-primary hover:text-light-primary disabled:opacity-50 transition-colors duration-state-change shrink-0"
      >
        <MaterialIcon name="logout" className="text-[16px]" />
      </button>
    </div>
  );
}
