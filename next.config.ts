// Image optimizer settings used by the site's Next Image components.
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/webp", "image/avif"],
    // Cover small fan cards, mobile screens, and DPR 2 desktop project media.
    imageSizes: [32, 48, 64, 96, 128, 148, 232, 256, 296],
    deviceSizes: [360, 480, 640, 750, 828, 960, 1080, 1200, 1440, 1920, 2048, 2560, 3840],
    qualities: [90],
  },
};

export default nextConfig;
