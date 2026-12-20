/*
 * Footer copy (reviewed by Claude, 2026-12-20). New footer strings live here; SITE, NAV,
 * CHROME and FOOTER still come from lib/content.ts. Imported by components/chrome/footer.tsx.
 */

export type CreditEntry = {
  asset: string;
  author: string;
  licence: string;
  licenceUrl?: string;
  sourceUrl?: string;
  note: string;
};

export const FOOTER_DRAFT = {
  eyebrowNote: "A personal site. Nothing here is for sale.",
  navHeading: "Navigate",
  connectHeading: "Connect",
  timeHeading: "Local time",
  creditsTrigger: "Credits and licences",
  privacyTrigger: "Privacy",
  termsTrigger: "Terms",
  creditsIntro:
    "The room was built from my own work plus a few generous artists. Every model and photo below keeps its original licence.",
  credits: [
    {
      asset: "BMW M3 E92 (base shell)",
      author: "fvrenbld",
      licence: "CC BY 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      sourceUrl:
        "https://sketchfab.com/3d-models/bmw-m3-e92-6bfdc66c8ea4498fb229c86ac4578c76",
      note: "Modified base shell, doors, mirrors, glass, grilles, lighting, and intercooler.",
    },
    {
      asset: "2010 BMW M3 (E92) body panels",
      author: "Ddiaz Design",
      licence: "CC BY-NC-SA 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
      sourceUrl:
        "https://sketchfab.com/3d-models/2010-bmw-m3-e92-14f97cec80fe4ecd9bd48f3b47bceaad",
      note: "Modified front bumper, front fenders, skirts, liners, and trim. Non-commercial, share alike.",
    },
    {
      asset: "BMW 335i E92 donor parts",
      author: "890244234",
      licence: "CC BY 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      sourceUrl:
        "https://sketchfab.com/3d-models/bmw-335i-e92-2cbf99f6020a431cafd840facd451dca",
      note: "Modified hood, rear bumper, diffuser, exhaust tips, spoiler, and underbody.",
    },
    {
      asset: "2008 BMW M3 E92 cabin",
      author: "amirbuilds2000",
      licence: "Sketchfab Standard",
      licenceUrl: "https://sketchfab.com/licenses",
      sourceUrl:
        "https://sketchfab.com/3d-models/2008-bmw-m3-e92-1ebd587b3ed945008fe7d4bff2b98679",
      note: "Modified cabin, door cards, and interior atlas under its separate licence.",
    },
    {
      asset: "Downtown Calgary blue-hour skyline",
      author: "Unsplash contributor (photo 1629477810810, attribution pending verification)",
      licence: "Unsplash License",
      licenceUrl: "https://unsplash.com/license",
      note: "Used for the window city backdrop layer and lit window mask.",
    },
    {
      asset: "Canadian Rockies dusk peaks",
      author: "Pexels contributor (photo 17928444, attribution pending verification)",
      licence: "Pexels License",
      licenceUrl: "https://www.pexels.com/license/",
      sourceUrl:
        "https://www.pexels.com/photo/road-in-a-mountain-valley-during-sunset-17928444/",
      note: "Used for the far mountain parallax layer.",
    },
    {
      asset: "Vermilion Lakes and Banff dusk peaks",
      author: "Unsplash contributor (photo 1678748513331, attribution pending verification)",
      licence: "Unsplash License",
      licenceUrl: "https://unsplash.com/license",
      note: "Used for the near mountain parallax layer.",
    },
    {
      asset: "The room, desk, PC, thread cones and everything else",
      author: "Adnan Shakib",
      licence: "Original work",
      note: "Modelled in Blender and rendered live with Three.js. The site runs on Next.js, React, GSAP and Lenis.",
    },
  ] satisfies CreditEntry[],
  privacyBody:
    "No analytics, no ad trackers, no cookies, no personal data. Your browser keeps one flag for this tab (intro-seen) so the opening does not replay every time you scroll back up.",
  termsBody:
    "Look around, enjoy it, share the link. The code, design and writing are mine (2026, Adnan Shakib); third-party models and photos stay under the licences in Credits. Car and part names describe my car only and imply no endorsement.",
} as const;
