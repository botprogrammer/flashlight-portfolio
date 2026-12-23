/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** Address of the relay, for example https://flashlight-relay.onrender.com. Empty means mouse and touch only. */
  readonly VITE_RELAY_URL?: string;
}
/** True when public/resume.pdf existed at build time. */
declare const __HAS_RESUME_PDF__: boolean;
/** True in the build made for a claude.ai artifact. */
declare const __ARTIFACT__: boolean;
