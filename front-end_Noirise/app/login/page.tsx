import { Suspense } from "react";
import { Login } from "../../src/screens/Login";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <Login />
    </Suspense>
  );
}
