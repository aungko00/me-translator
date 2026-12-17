import type {NextConfig} from 'next';

process.env.WS_NO_BUFFER_UTIL = '1';
process.env.WS_NO_UTF_8_VALIDATE = '1';

const isDev = process.env.NODE_ENV !== 'production';
const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true';

const nextConfig: NextConfig = {
  distDir: isDev ? '.next-dev' : '.next',
  output: isCapacitorBuild ? 'export' : isDev ? undefined : 'standalone',
  trailingSlash: isCapacitorBuild ? true : false,
  reactStrictMode: false,
  devIndicators: false,
  serverExternalPackages: ['@google/genai', 'ws', 'bufferutil', 'utf-8-validate'],
  allowedDevOrigins: [
    '*.asia-east1.run.app',
    '*.run.app',
    'ais-dev-wwc3pj42cbvngycmanbtvf-403281914828.asia-east1.run.app',
    'ais-pre-wwc3pj42cbvngycmanbtvf-403281914828.asia-east1.run.app',
    '127.0.0.1',
  ],
  experimental: {
    devtoolSegmentExplorer: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Allow access to remote image placeholder.
  images: {
    unoptimized: isCapacitorBuild ? true : false,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
    ],
  },

  webpack: (config, {dev}) => {
    if (!dev) {
      config.cache = false;
    }
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
