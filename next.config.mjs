/** @type {import('next').NextConfig} */

const securityHeaders = [
  // Prevent MIME-type sniffing
  { key: "X-Content-Type-Options",    value: "nosniff" },
  // Block clickjacking
  { key: "X-Frame-Options",           value: "SAMEORIGIN" },
  // Basic XSS protection for older browsers
  { key: "X-XSS-Protection",          value: "1; mode=block" },
  // Don't send referrer to cross-origin destinations
  { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
  // Enforce HTTPS for 1 year (production only — set in headers fn below)
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
  // Permissions policy — disable unused browser APIs
  {
    key: "Permissions-Policy",
    value: [
      "camera=()",
      "microphone=(self)",   // voice coach uses mic
      "geolocation=()",
      "payment=()",
      "usb=()",
    ].join(", "),
  },
  // Content Security Policy
  // — script-src: self + inline scripts Next.js needs + trusted CDNs
  // — connect-src: self + all external APIs the client calls
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Scripts: Next.js uses inline scripts for hydration
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      // Styles: Tailwind/shadcn use inline styles
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      // Fonts
      "font-src 'self' https://fonts.gstatic.com",
      // Images: self + data URIs (resumes stored as data-URIs) + external avatars
      "img-src 'self' data: blob: https:",
      // Connect: self + AI APIs + analytics
      "connect-src 'self' https://api.groq.com https://api.openai.com https://generativelanguage.googleapis.com https://api.resend.com",
      // Media: voice coach
      "media-src 'self' blob:",
      // Workers: Next.js uses them for image optimisation
      "worker-src 'self' blob:",
      // Frames: block everything
      "frame-src 'none'",
      // Object: block Flash etc.
      "object-src 'none'",
      // Base URI locked to self
      "base-uri 'self'",
      // Form action locked to self
      "form-action 'self'",
    ].join("; "),
  },
]

const nextConfig = {
  poweredByHeader: false,
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
  env: {
    NEXTAUTH_URL:
      process.env.NEXTAUTH_URL ||
      (process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000"),
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL
    if (!backendUrl) return []
    const base = backendUrl.replace(/\/+$/, "")
    return [
      {
        source: "/api/:path*",
        destination: `${base}/api/:path*`,
      },
    ]
  },
  async headers() {
    const noStoreHeaders = [
      { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
      { key: "Pragma", value: "no-cache" },
    ]
    const privateApiPaths = [
      "/api/auth/:path*",
      "/api/student/:path*",
      "/api/college/:path*",
      "/api/recruiter/:path*",
      "/api/admin/:path*",
      "/api/drives/:path*",
      "/api/ecosystem/:path*",
      "/api/notifications/:path*",
      "/api/notifications",
      "/api/analytics/:path*",
      "/api/analytics",
      "/api/platforms/:path*",
      "/api/platforms",
    ]
    return [
      {
        // Apply baseline security headers to all routes
        source: "/:path*",
        headers: securityHeaders,
      },
      // Prevent public/proxy caching on all private API responses
      ...privateApiPaths.map((source) => ({
        source,
        headers: noStoreHeaders,
      })),
    ]
  },
}

export default nextConfig
