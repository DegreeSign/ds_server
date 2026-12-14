import { ClientIPInput } from "./types";
declare const 
/** Resolve the client address */
getClientIP: ({ req, trustedProxies, }: ClientIPInput) => string;
export { getClientIP, };
