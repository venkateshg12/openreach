/// <reference types="vite/client" />

declare module "@fontsource/lato" {
  const content: string;
  export default content;
}

declare module "@fontsource/*" {
  const content: string;
  export default content;
}
