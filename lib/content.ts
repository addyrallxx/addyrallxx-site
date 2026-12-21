/**
 * Every user facing word on the site, in one file. Components import from
 * here and hold no strings of their own.
 *
 * Level 4 rules (2026-10-09): say what a thing is and what it does. No
 * paragraph over 45 words, no section over 80. No line counts, no
 * confession blocks, no em or en dashes. Facts only from Adnan or the
 * repos; confidentiality per PLAN.md section 7 (dealerships never named,
 * no TotalTex financials, nothing from totaltex-ops/samples).
 */

export type Link = { label: string; href: string };

export const SITE = {
  name: "Adnan Shakib",
  email: "adnanshakib.business@gmail.com",
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/adnanshakib/" },
    { label: "GitHub", href: "https://github.com/addyrallxx" },
    { label: "WhatsApp", href: "https://wa.me/15878941429" },
  ] satisfies Link[],
  description:
    "Adnan Shakib's portfolio: computer science at UCalgary, co-founder of Puzzled, next in line at TotalTex. Projects, resume and contact. Open to summer 2027 internships.",
};

export const NAV = [
  { label: "Work", href: "/#work" },
  { label: "School", href: "/school" },
  { label: "Info", href: "/#info" },
  { label: "Contact", href: "/#contact" },
] satisfies Link[];

export const CHROME = {
  clocks: [
    { city: "Calgary", zone: "America/Edmonton" },
    { city: "Dhaka", zone: "Asia/Dhaka" },
  ],
  availability: "Open to summer 2027 internships",
  toggleToNight: "Switch to night sky",
  toggleToDay: "Switch to day sky",
  menu: "Menu",
  close: "Close",
  skip: "Skip to content",
};

export const HERO = {
  lines: ["Hi, I'm Adnan.", "Here's my work."],
  lead: "I study computer science at the University of Calgary and co-run Puzzled, a listings business for car dealerships in Alberta and BC. I'm also next in line to run TotalTex, my family's garment trims factory in Dhaka.",
  // The resume line. A recruiter gets who, where, when and what next
  // before scrolling, so the display line never has to carry it.
  facts: [
    { label: "Studying", value: "Computer Science, University of Calgary" },
    { label: "Running", value: "Puzzled and Handled" },
    { label: "Taking over", value: "Named successor, TotalTex, Dhaka" },
    { label: "Looking for", value: "Summer internships" },
  ],
};

// The sphere returns from the previous design, restyled to Level 4 tokens.
// Every slug has a file at public/icons/<slug>.svg. The globe shows brand
// colour logos only (Adnan, 2026-10-10); null slugs appear in the list only.
export const SKILLS = {
  label: "Tools",
  hint: "Drag it",
  groups: [
    { title: "Languages", items: [
      { name: "Python", slug: "python" }, { name: "TypeScript", slug: "typescript" }, { name: "JavaScript", slug: "javascript" },
      { name: "Java", slug: "openjdk" }, { name: "Kotlin", slug: "kotlin" }, { name: "SQL", slug: null },
    ] },
    { title: "Web, mobile and motion", items: [
      { name: "Next.js", slug: "nextdotjs" }, { name: "React", slug: "react" }, { name: "Tailwind CSS", slug: "tailwindcss" },
      { name: "Node.js", slug: "nodedotjs" }, { name: "GSAP", slug: "greensock" }, { name: "Three.js", slug: "threedotjs" },
      { name: "Expo", slug: "expo" }, { name: "React Native", slug: null },
    ] },
    { title: "Data and infrastructure", items: [
      { name: "PostgreSQL", slug: "postgresql" }, { name: "Drizzle", slug: "drizzle" }, { name: "Docker", slug: "docker" },
      { name: "Vercel", slug: "vercel" }, { name: "Git", slug: "git" },
      { name: "Cloudflare", slug: "cloudflare" }, { name: "Supabase", slug: "supabase" }, { name: "Playwright", slug: null },
    ] },
    { title: "AI and automation", items: [
      { name: "Claude Code", slug: "claude" }, { name: "Codex", slug: "openai" }, { name: "Gemini", slug: "googlegemini" },
      { name: "MCP", slug: "modelcontextprotocol" }, { name: "LangChain", slug: "langchain" }, { name: "Hugging Face", slug: "huggingface" },
      { name: "n8n", slug: "n8n" }, { name: "Zapier", slug: "zapier" },
      { name: "JEV", slug: null }, { name: "Fish Audio", slug: null },
    ] },
    { title: "Media and 3D", items: [
      { name: "ElevenLabs", slug: "elevenlabs" }, { name: "Higgsfield", slug: null }, { name: "Remotion", slug: null },
      { name: "HyperFrames", slug: null }, { name: "Blender", slug: "blender" }, { name: "FFmpeg", slug: "ffmpeg" }, { name: "Kokoro", slug: null },
    ] },
    { title: "ML and research", items: [
      { name: "PyTorch", slug: "pytorch" }, { name: "CUDA", slug: "nvidia" }, { name: "LaTeX", slug: "latex" },
    ] },
  ],
};

export const SERVICES = {
  label: "Services",
  lines: ["What I'll", "build you"],
  items: [
    { name: "Websites", line: "Fast sites that look designed. I do the design, the build, the motion and the launch." },
    { name: "Internal tools", line: "The spreadsheet you've outgrown, rebuilt as software your team will actually use. Order systems and dashboards included." },
    { name: "Automation", line: "Scrapers, pipelines and AI agents that take the repetitive part of a job off someone's desk." },
    { name: "Dealership operations", line: "Through Puzzled: I run the online side of your dealership, from inventory to the leads it brings in." },
  ],
  cta: "Tell me what you need",
};

// What runs alongside the degree. Ordered by hours, not prestige.
// Rewritten 2026-12-21 from Adnan's words: he is Handled's founder and CEO, team of four.
export const SIDE = {
  label: "Alongside school",
  items: [
    { id: "puzzled", name: "Puzzled", role: "Car dealerships, online", line: "I run it with my roommate. We take a dealership's inventory, turn every car into a clean listing and handle the leads that come back. Seven dealerships across Alberta and BC at the peak, four active now.", image: "/puzzled/poster.webp", href: "/work/puzzled" },
    { id: "totaltex", name: "TotalTex", role: "The family factory", line: "My father's factory in Dhaka makes the thread, trims and packaging that go into clothes. About 250 people work there. I built the system its orders run on, and I'm the named successor.", image: "/totaltex/homepage-hero.webp", href: "/work/totaltex-ops" },
    { id: "handled", name: "Handled AI", role: "My startup. Founder and CEO", line: "Something breaks at home. You send a photo, see a price range and book a licensed pro. I built it from scratch, and I still do the research, product, engineering, marketing, outreach and the books. There are four of us now.", image: "/handled/handled-home.webp", href: "/work/handled" },
    { id: "studio", name: "The studio", role: "My orchestration centre", line: "One system that runs my whole workflow and every automation tool I use. Claude, Codex and Gemini plan, build and check each other's work. Every job leaves a lesson behind, so the next one starts better.", image: "/studio/composite.webp", href: "/work/meridian" },
  ],
};

// Written last, per Adnan (2026-10-10). Placeholder until the copy pass.
export const FAQ = {
  label: "Questions",
  items: [] as { q: string; a: string }[],
};

export type Project = {
  slug: string;
  name: string;
  /** One short line shown in the home carousel (Adnan 2026-12-20: name plus one line, nothing else). */
  hook?: string;
  /** Label shown over the carousel player when it differs from name (Adnan 2026-12-20: "Portfolios" for Sadman). */
  shortName?: string;
  kind: string;
  year: string;
  line: string;
  lead: string;
  does: string[];
  stack: string[];
  status: string;
  link?: Link;
  images: { src: string; alt: string; width: number; height: number }[];
  video?: { mp4: string; webm?: string; poster: string };
};

export const WORK_LABEL = "Selected work";

// Cursor follower and card link on the Work cards.
export const WORK_CTA = { view: "View", open: "View project" };

// Labels on /work/[slug]. Values come from each WORK item.
export const WORK_META = {
  kind: "Kind",
  year: "Year",
  stack: "Stack",
  status: "Status",
  does: "What it does",
};

export const WORK: Project[] = [
  {
    slug: "puzzled",
    name: "Puzzled",
    kind: "Dealership listings pipeline",
    year: "Since 2024",
    line: "Reads dealer inventory three times a day and writes a compliant listing for every car.",
    lead: "Puzzled runs the online side of car dealerships in Alberta and BC: inventory, listings, ads and the leads they bring in. Seven dealerships at the peak, four active now. I built the software underneath.",
    does: [
      "Pulls each client's live inventory from three dealer platforms, three times a day.",
      "Writes listing copy from the record only, inside the provincial advertising rules.",
      "Catches sold cars and price changes so nothing stale stays up.",
      "Stops at the platform. A person posts every listing, on purpose.",
    ],
    stack: ["Python", "curl_cffi", "Scheduled jobs"],
    status: "Private, client data",
    images: [{ src: "/puzzled/poster.webp", alt: "A Puzzled listing generated from a dealer inventory record", width: 1024, height: 576 }],
    video: { mp4: "/puzzled/showcase.mp4", webm: "/puzzled/showcase.webm", poster: "/puzzled/poster.webp" },
  },
  {
    slug: "handled",
    name: "Handled AI",
    hook: "Snap a photo, see a price, book a licensed pro.",
    kind: "Home services app",
    year: "2026",
    line: "A photo in, a price range out, then a licensed Calgary plumber or heating pro booked.",
    lead: "My startup. I'm the founder and CEO, and there are four of us. A homeowner sends a photo and a line of text, sees a price range, and picks one of three licensed pros. I built it from scratch, from the research and the engineering to the marketing and the books.",
    does: [
      "Names the likely job and shows a price band. If the photo is not enough, it says so and offers a visit instead of guessing.",
      "Shows three licensed pros who can come, with the reason each was picked, then books one with a server-issued booking ID.",
      "Safety checks stop emergencies from being booked like routine jobs. Tested against 120 emergency scenarios.",
      "Says it is an AI, every time. A pro inbox and a text-only phone assistant demo are working.",
    ],
    stack: ["Expo", "React Native", "Cloudflare Workers", "Supabase"],
    status: "Student prototype",
    link: { label: "handled-ai.pages.dev", href: "https://handled-ai.pages.dev" },
    images: [{ src: "/handled/handled-home.webp", alt: "Handled AI home with fictional demo jobs", width: 1290, height: 2796 }, { src: "/handled/handled-feature.webp", alt: "Handled AI booking confirmation with fictional demo data", width: 1290, height: 2796 }],
  },
  {
    slug: "totaltex-web",
    name: "TotalTex Web",
    hook: "A Dhaka factory, open to the world.",
    kind: "Factory website",
    year: "2026",
    line: "The public face of a Dhaka trims factory, built on its real production photography.",
    lead: "The public site for TotalTex, on its own domain. Built around the factory's real production photography, because buyers judge a trims supplier by what it makes.",
    does: [
      "Moved to its own domain with no downtime and no break in mail.",
      "A page for each of eleven product lines, with an inquiry form that knows which line you came from.",
      "Structured data that search engines can actually read.",
      "Mobile Lighthouse scores of 90 to 94.",
    ],
    stack: ["Next.js", "React Three Fiber", "GSAP"],
    status: "Live",
    link: { label: "totaltex-bd.com", href: "https://totaltex-bd.com" },
    images: [
      { src: "/totaltex/homepage-hero.webp", alt: "The TotalTex homepage hero", width: 2880, height: 2200 },
      { src: "/totaltex/homepage-products.webp", alt: "The TotalTex homepage product lines", width: 2880, height: 1800 },
    ],
  },
  {
    slug: "totaltex-ops",
    name: "TotalTex Ops",
    hook: "One order in. Every document out.",
    kind: "Factory order system",
    year: "2026",
    line: "Takes a garment trims order from first quote to final bill, every document from one record.",
    lead: "An order system for a garment trims factory in Dhaka. One order record produces the job card, proforma invoice, delivery challan and bill, and replaces a paper chain.",
    does: [
      "One typed spec per product line drives both the entry form and the printed invoice.",
      "Money and quantities are exact decimals. A shipped document never changes after the fact.",
      "The database refuses the kind of edit that could erase recorded production.",
    ],
    stack: ["Next.js", "TypeScript", "PostgreSQL", "Drizzle"],
    status: "In use at the factory",
    images: [{ src: "/totaltex-ops/dashboard.webp", alt: "TotalTex Ops dashboard with fictional demo orders", width: 2880, height: 2200 }],
  },
  {
    slug: "sadman",
    name: "Sadman Shakib",
    shortName: "Portfolios",
    hook: "My brother's photography and film, framed by Kuala Lumpur.",
    kind: "Photography and film portfolio",
    year: "2026",
    line: "A portfolio for my brother, a photographer and filmmaker in Kuala Lumpur.",
    lead: "My brother's photography and film portfolio, with a procedural Kuala Lumpur skyline and a motion-led gallery.",
    does: ["A Kuala Lumpur skyline opens the homepage.", "Photography series and individual frames have their own views.", "Keyboard navigation reaches the gallery and frame viewer."],
    stack: ["Next.js", "TypeScript", "Three.js", "GSAP"],
    status: "Live",
    link: { label: "sadman-shakib.vercel.app", href: "https://sadman-shakib.vercel.app" },
    images: [{ src: "/sadman/homepage.webp", alt: "Sadman Shakib portfolio with its illustrated Kuala Lumpur skyline", width: 2850, height: 2200 }],
  },
  {
    slug: "meridian",
    name: "Meridian",
    hook: "My AI operating system. It runs my day.",
    kind: "AI operating system",
    year: "2026",
    line: "My AI operating system. Claude, Codex, Gemini and a local model do the work; it tells me what needs me now.",
    lead: "Meridian is the desktop app that runs my day. It shows what needs my attention across the businesses, school, inbox and calendar, takes a spoken or typed brain dump, and hands the work to Claude, Codex, Gemini or a local model, then shows each job moving.",
    does: [
      "One screen for what needs me now: businesses, school, inbox, calendar and tasks.",
      "Hands each job to the right model at the right cost, and stops cleanly when a quota runs out.",
      "The model that did not build the work reviews it in a fresh session.",
      "Talks back through a local voice pipeline.",
    ],
    stack: ["Tauri 2", "React", "TypeScript", "Python"],
    status: "Private, in daily use",
    // TODO(media): replace with the Meridian capture from the recordings lane (public/work-media/meridian-*).
    images: [{ src: "/studio/composite.webp", alt: "Meridian, Adnan's AI operating system", width: 1585, height: 992 }],
  },
  {
    slug: "fittrack",
    name: "FitTrack",
    hook: "Built for my own training. Then I kept going.",
    kind: "Offline fitness app",
    year: "2026",
    line: "Workouts, food and weight in one installable app that works with no signal.",
    lead: "A workout, food and weight tracker that installs to your phone and keeps working with no signal. The whole app is one HTML file with no build step.",
    does: [
      "Logs a set or a meal in two taps, with undo.",
      "Food data from Open Food Facts, and weight trends you can scrub through.",
      "Runs offline through a service worker. Version 1.2 is live.",
    ],
    stack: ["Vanilla JS", "Service Worker", "Chart.js"],
    status: "Live",
    link: { label: "Open FitTrack", href: "https://addyrallxx.github.io/fittrack/fittrack.html" },
    images: [
      { src: "/fittrack/fittrack-home-v2.webp", alt: "FitTrack home screen", width: 1290, height: 2796 },
      { src: "/fittrack/fittrack-home-dashboard.webp", alt: "FitTrack home dashboard", width: 780, height: 1688 },
      { src: "/fittrack/fittrack-workout-session.webp", alt: "A FitTrack workout session", width: 780, height: 1688 },
      { src: "/fittrack/fittrack-progress-weight-trend.webp", alt: "FitTrack weight trend chart", width: 780, height: 1688 },
    ],
  },
];

export const CAR = {
  card: { name: "The E92", line: "335xi, six speed manual, BMW Individual Bernina Grey. Mostly built by me." },
  label: "Off the clock",
  // Display L lines for the section heading.
  lines: ["The", "E92"],
  title: "2008 BMW 335xi",
  lead: "An all wheel drive, three pedal N54 coupe. BMW left a lot of power on the table, so I've been collecting it.",
  specs: [
    { label: "Engine", value: "Original N54 twin turbo six, RB Twos+ turbos" },
    { label: "Fuel", value: "Walbro 450 lift pump, upgraded high pressure pump, Index 12 injectors" },
    { label: "Air", value: "VRSF 7.5 inch intercooler and charge pipe, HKS blow off valve" },
    { label: "Tune", value: "MHD flash, four maps. About 535 wheel horsepower on 93 pump gas, about 610 on E40 (tune estimates)" },
    { label: "Drive", value: "Six speed manual, SPEC Stage 2+ clutch, xDrive with xDelete" },
    { label: "Chassis", value: "ST XTA coilovers, M3 control arms, Hawk HP+ pads" },
    { label: "Wheels", value: "BBS, 18 inch, Hankook Ventus RS4" },
    { label: "Body", value: "M3 style bumper and skirts, carbon lip, grilles, mirror caps, diffuser, spoiler, skirt extensions and rear spats" },
    { label: "Inside", value: "M3 wheel, M Performance shift knob, Logic 7" },
  ],
  signOff: "Bernina Grey. RB twins. Bad intentions.",
};

export const VIDEO_CONTROL = { play: "Play video", pause: "Pause video" };

export const OTHER = {
  left: "Other",
  right: "Things",
  // Three equal cards, no numbers (Adnan 2026-12-20: three fans out best; numbers without context make no sense).
  // Images are finished, high-resolution portrait crops made for 232x304 cards at 2x and up.
  items: [
    { name: "Handled AI", line: "Our home services app. A photo in, a licensed pro booked.", image: "/other/card-handled.webp", width: 928, height: 1216, href: "/work/handled" },
    { name: "TotalTex", line: "The family factory in Dhaka I'm next in line to run.", image: "/other/card-totaltex.webp", width: 928, height: 1216, href: "/work/totaltex-ops" },
    { name: "The E92", line: "Bernina Grey, BBS, mostly built by me.", image: "/other/card-e92.webp", width: 928, height: 1216, href: "/#e92" },
  ],
};

export const TASTE = {
  label: "Taste",
  measureLabel: "2px",
  lines: ["I can taste", "a bad margin."],
  body: "Spacing, type and motion are where software shows whether anyone cared. I check them the way I check a database schema: closely, and before it ships.",
};

export const METHOD = {
  label: "How I work",
  items: [
    { title: "Business first", body: "I've sold the cars and run the office. I know what the software needs to fix." },
    { title: "Built to be used", body: "The factory team runs on my software every day. Seven dealerships have run on my inventory pipeline at once." },
    { title: "Accountable end to end", body: "I own the product and the operation behind it, from the first decision to the fix after launch." },
  ],
};

export const INFO = {
  label: "Info",
  bio: "I grew up in Dhaka and came to Calgary to study computer science. I started building companies on the way. I graduate in April 2028, and I'm looking for a summer 2027 internship before then.",
  year: "2028",
  yearLabel: "University of Calgary / April",
  // One scene per chapter, in the order they happened (2026-12-21). No numbers, no bullet lists.
  chapters: [
    { id: "before", label: "Before", title: "I sold the cars first.", body: "Prime Autos in 2022, then a dealership's finance desk in 2024. I'm still an AMVIC-registered salesperson.", image: "/puzzled/poster.webp" },
    { id: "school", label: "School", title: "Dhaka to the University of Calgary.", body: "A Levels at Mastermind in 2022, then a computer science degree. I also run operations for the Bangladeshi Students' Society.", image: "/journey-ashform/zip-1920/239.webp" },
    { id: "now", label: "Now", title: "Two companies and a factory.", body: "Founder and CEO of Handled AI. Co-founder of Puzzled. Named successor at TotalTex.", image: "/studio/composite.webp" },
    { id: "off", label: "Off the clock", title: "A 2008 BMW 335xi.", body: "Six speed manual, Bernina Grey, mostly built by me.", image: "/e92/profile.jpg" },
  ],
};

// The /school page. Facts only from the vault: degree, graduation date,
// CPSC 598 and Handled AI, the steward bot. No grades or course list until
// Adnan supplies them.
export const SCHOOL = {
  label: "School",
  lines: ["University", "of Calgary"],
  lead: "The degree runs alongside the work, not instead of it.",
  facts: [
    { label: "Degree", value: "BSc Computer Science" },
    { label: "Capstone", value: "Handled AI, CPSC 598" },
    { label: "Graduating", value: "April 2028" },
    { label: "Looking for", value: "Summer 2027 internships" },
  ],
  sections: [
    {
      label: "Now",
      title: "CPSC 598, the entrepreneurship capstone",
      body: "An eight month venture course, September 2026 to April 2027, graded on evidence over opinion. Interviews, a lean canvas, milestones and a funding pitch, all built as a team.",
    },
    {
      label: "The venture",
      title: "Handled AI",
      body: "Our capstone venture for Calgary homeowners. Send a photo and a line of text, get a scoped price band, get booked with a licensed local pro. Plumbing and heating first.",
    },
    {
      label: "Built for the class",
      title: "Class steward",
      body: "A Discord bot that mirrors every instructor post into one channel and checks the server's permissions, after it found three settings locking the professor out.",
    },
    {
      label: "Outside class",
      title: "Bangladeshi Students' Society",
      body: "I'm Vice President of Operations for the society at the University of Calgary this term.",
    },
  ],
  // Course names only, from Adnan's transcript (2026-10-10). Never grades,
  // GPA, term results, student ID or birthdate.
  courses: [
    {
      label: "Done",
      items: [
        "CPSC 331 Data Structures, Algorithms and Analysis",
        "CPSC 355 Computing Machinery",
        "CPSC 441 Computer Networks",
        "CPSC 471 Database Management Systems",
        "SENG 300 Software Engineering",
        "CPSC 329 Information Security and Privacy",
        "CPSC 409 History of Computation",
        "PHIL 314 Information Technology Ethics",
      ],
    },
    {
      label: "This term",
      items: [
        "CPSC 383 Artificial Intelligence and Machine Learning",
        "CPSC 481 Human Computer Interaction",
        "CPSC 598 Software Entrepreneur Capstone",
      ],
    },
    {
      label: "Next term",
      items: [
        "CPSC 457 Operating Systems",
        "CPSC 449 Programming Paradigms",
        "CPSC 365 C++ Programming",
      ],
    },
  ],
  coursesLabel: "Coursework",
  back: "Back to home",
};

export const CONTACT = {
  lines: ["Let's build", "something"],
  body: "Email is fastest. I answer everything.",
  copy: "Copy email",
  copied: "Copied",
  mail: "Open in mail app",
  availability: "Open to summer 2027 internships and freelance builds.",
};

export const FOOTER = {
  copyright: "© 2026 Adnan Shakib",
  made: "Made in Calgary",
  top: "Back to top",
  next: "Next project",
};

export const INTRO = { label: "Loading" };

// Room hero (docs/ROOM.md). Cards for work projects reuse WORK[slug].line; only new lines live here.
export const ROOM = {
  label: "Adnan's room. Click an object to look closer.",
  hint: "Click anything, or scroll",
  enter: "Go into the computer",
  back: "Back to the room",
  close: "Close",
  open: "Open",
  view: "View project",
  cards: {
    monitor: { kicker: "Meridian", title: "My AI operating system", body: "A desktop app that runs my day: the businesses, school, inbox and tasks. Claude, Codex, Gemini and a local model do the work. Step inside and try it." },
    pc: { kicker: "The rig", title: "Where the agents work", body: "Three AI coding agents, a local model and a voice pipeline, all directed from one desk. I set the plan. They build, review and test each other's work." },
    notebook: { kicker: "TotalTex", title: "The 2027 notebook", body: "The company notebook, page by page: the products, the range and the brands we supply." },
    totaltex: { kicker: "TotalTex, Dhaka", title: "Thread, trims and packaging", body: "My family's garment trims factory in Dhaka. Its team runs on software I built, and I'm next in line to run it." },
    window: { kicker: "Outside", title: "Calgary, by way of Dhaka", body: "I grew up in Dhaka and came to Calgary to study. The rest of the story is further down." },
  },
  // The PC's lighting panel (components/room/pc-menu.tsx).
  rgb: {
    title: "Lighting", power: "Lights", presets: "Scene", mode: "Motion", colours: "Colours", speed: "Speed", brightness: "Brightness", fans: "Fan speed", parts: "Parts", reset: "Reset",
    modes: { flow: "Flow", breathe: "Breathe", comet: "Comet", pulse: "Pulse", solid: "Solid" },
    zones: { fans: "Fans", gpu: "Graphics card", ram: "Memory", strips: "Cables and strips", case: "Case edge" },
  },
  // Which WORK slug each project object opens.
  work: { puzzled: "puzzled", handled: "handled", fittrack: "fittrack", totaltex: "totaltex-ops" },
} as const;
