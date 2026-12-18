import { Suspense } from "react";
import { ResetPasswordView } from "@/components/ResetPasswordView";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center p-4 text-xs text-muted-foreground">
          正在加载密码重置页面...
        </main>
      }
    >
      <ResetPasswordView />
    </Suspense>
  );
}
