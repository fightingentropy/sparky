/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Asset URLs of the finished exams, keyed by exam id (scripts/exam-assets.ts). */
declare module "virtual:exam-assets" {
  const urls: Readonly<Record<string, string>>;
  export default urls;
}
