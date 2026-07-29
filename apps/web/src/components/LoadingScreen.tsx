import { productConfig } from "@nizamhq/config";

export function LoadingScreen() {
  return (
    <main className="loading-screen" aria-live="polite" aria-busy="true">
      <span className="brand-mark brand-mark--large" aria-hidden="true">
        N
      </span>
      <p>{productConfig.name}</p>
      <div className="loading-line" />
    </main>
  );
}
