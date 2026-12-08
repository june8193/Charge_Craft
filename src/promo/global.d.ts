declare const __PROMO_APP_VERSION__: string | undefined;

declare module '*.md?raw' {
  const content: string;
  export default content;
}
