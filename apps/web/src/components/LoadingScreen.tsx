import { productConfig } from "@nizamhq/config";
import { BrandMark } from "./BrandMark";

export function LoadingScreen() {
  return (
    <main className="loading-screen" aria-live="polite" aria-busy="true">
      <BrandMark large />
      <p>{productConfig.name}</p>
      <div className="loading-line" />
    </main>
  );
}
