import type { NextConfig } from "next";
import { ALLOWED_IMAGE_HOSTS, BLOB_IMAGE_HOST_PATTERN } from "./src/lib/imageHosts";

const nextConfig: NextConfig = {
  images: {
    qualities: [85],
    remotePatterns: [
      ...ALLOWED_IMAGE_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
      // Staff uploads. The leading `**` matches the store id subdomain, which
      // isn't known until the blob store is provisioned. `search: ""` blocks
      // query strings, so only the plain object URL can be optimized.
      { protocol: "https" as const, hostname: BLOB_IMAGE_HOST_PATTERN, search: "" },
    ],
  },
  experimental: {
    // Lead import uploads a spreadsheet through a Server Action (the page limits it to 3 MB).
    serverActions: { bodySizeLimit: "4mb" },
    optimizePackageImports: ["framer-motion"],
  },
  // Both packages ship or locate native/binary files at runtime - the bundled
  // Chromium build and puppeteer's own launcher. Bundling them rewrites the
  // paths they use to find those files, so the itinerary PDF route fails at
  // runtime on the server while working perfectly in dev. Keeping them
  // external leaves them as plain node_modules requires.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // The quotation PDF reads its logo, watermarks and Lexend font from
  // /public at runtime (src/lib/pdf/customItineraryHtml.ts) to inline them.
  // /public is served from the CDN, not shipped inside server functions, so
  // without this they'd be missing on the deployed server and the PDF would
  // quietly lose its watermarks and font.
  outputFileTracingIncludes: {
    "/api/admin/custom-packages/[id]/pdf": [
      "./public/snapingo-wordmark-horizontal.png",
      "./public/snapingo-icon.png",
      "./public/snapingo-mountain-hills.png",
      "./public/fonts/Lexend-Variable.ttf",
    ],
  },
  // The site has no legitimate reason to ever render inside someone else's
  // page - blocking all framing is what stops a third party from iframing
  // snapingo.com behind their own URL and having it look like the site
  // "opened" from their domain. X-Frame-Options is the legacy header for
  // browsers that don't honor CSP's frame-ancestors yet.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          // Force HTTPS on every future visit for a year, including subdomains -
          // safe here since the site has no legitimate plain-HTTP use.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          // Stops a browser from guessing a response's MIME type from its
          // content (e.g. treating an uploaded "image" as executable script).
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Never leak the full referring URL (which can carry lead IDs/query
          // params) to third-party links; still allow it same-origin.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Explicitly deny browser features this site never uses. Location is
          // allowed for this site only: attendance check-in reads the device position.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
