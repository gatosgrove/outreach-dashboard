/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow importing from parent directory (for shared db)
  experimental: {
    serverComponentsExternalPackages: ['better-sqlite3']
  }
}

module.exports = nextConfig


