import { IncomingMessage } from "http";
import { ipArray, ipCanonical, ipPrivate, ipRangeMatch } from "@degreesign/utils";
import { ClientIPInput, IPProxyInput } from "./types";
import { X_FORWARDED_FOR } from "./constants";

const
    /** Whether address is proxy */
    ipProxy = ({
        ip,
        trustedProxies,
    }: IPProxyInput): boolean =>
        ipPrivate(ip)
        || !!trustedProxies?.some(range => ipRangeMatch({ ip, range })),
    /** Resolve the client address */
    getClientIP = ({
        req,
        trustedProxies,
    }: ClientIPInput): string => {
        try {
            const
                socket = ipCanonical(`${req?.socket?.remoteAddress || ``}`),
                raw = `${req?.headers?.[X_FORWARDED_FOR] || ``}`.trim(),
                chain = raw ? ipArray(raw).filter(hop => !ipPrivate(hop)) : [],
                trusted = !!trustedProxies?.length;

            // no config, first hop
            if (!trusted) return chain[0] || socket;

            // direct peer only
            if (!ipProxy({ ip: socket, trustedProxies }))
                return !chain.length || chain[chain.length - 1] == socket
                    ? socket : ``;

            // walk past trusted proxies
            for (let i = chain.length - 1; i >= 0; i--)
                if (!ipProxy({ ip: chain[i], trustedProxies })) return chain[i];

            // every hop trusted
            return chain[0] || socket;
        } catch { };
        return ``;
    };

export {
    getClientIP,
}