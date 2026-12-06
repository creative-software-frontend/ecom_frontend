/**
 * DZKOM homepage configuration.
 *
 * Everything rendered by the public homepage is described here so a future
 * Super Admin settings table (PlatformHomeSettings) can persist this exact
 * JSON-serializable shape and render a different homepage with zero
 * component edits.
 */

export interface HomeLink {
  label: string
  href: string
}

export interface HomeTheme {
  primary: string
  primaryHover: string
  primarySoft: string
  darkBg: string
  darkSurface: string
  surfaceSoft: string
  textPrimary: string
  textMuted: string
  danger: string
  success: string
}

// Mega Menu Specific Types
export interface NavMegaServiceItem {
  icon: string
  title: string
  description: string
  href: string
}

export interface NavMegaProductItem {
  icon: string
  title: string
  badge: string
  badgeColor?: string
  description: string
  statusText?: string
  ctaLabel?: string
  href: string
}

export interface NavMegaIndustryItem {
  name: string
  subtitle: string
  bullets: string[]
  moreLabel: string
  href: string
}

export interface NavMegaResourceItem {
  icon: string
  title: string
  description: string
  href: string
}

export interface HomeNavConfig {
  logoUrl: string
  demoCta: HomeLink
  loginLink: HomeLink
  servicesMega: {
    title: string
    subtitle: string
    footerPrompt: string
    footerLink: HomeLink
    items: NavMegaServiceItem[]
  }
  productsMega: {
    title: string
    subtitle: string
    footerPrompt: string
    footerLink: HomeLink
    items: NavMegaProductItem[]
  }
  industriesMega: {
    title: string
    subtitle: string
    footerPrompt: string
    footerLink: HomeLink
    items: NavMegaIndustryItem[]
  }
  resourcesMega: {
    title: string
    subtitle: string
    items: NavMegaResourceItem[]
    featured: {
      badge: string
      title: string
      description: string
      buttonLabel: string
      downloadUrl: string
    }
  }
}

export interface HomeHeroChip {
  label: string
  icon: string
}

export interface HomeHeroConfig {
  id: string
  badge: string
  title: string
  titleAccent: string
  subtitle: string
  primaryCta: HomeLink
  secondaryCta: HomeLink
  floatingPills: string[]
  chips: HomeHeroChip[]
  emblemLabel: string
  emblemCaption: string
  trustText: string
  avatars: string[]
  integrationCaption: string
  integrations: string[]
}

export interface HomeHighlight {
  value: string
  label: string
  icon: string
}

export interface HomeAboutConfig {
  id: string
  badge: string
  title: string
  description: string
  secondaryDescription: string
  highlights: HomeHighlight[]
  cta: HomeLink
}

export interface HomeServiceKpi {
  label: string
  value: string
  delta: string
}

export interface HomeServicePreview {
  panelTitle: string
  panelSubtitle: string
  kpis: HomeServiceKpi[]
  chartTitle: string
  chartCaption: string
  bars: number[]
  geoTitle: string
  geoValue: string
  geoCaption: string
  statusTitle: string
  statusValue: string
  statusCaption: string
}

export interface HomeServiceItem {
  id: string
  icon: string
  title: string
  description: string
  tags: string[]
  preview: HomeServicePreview
}

export interface HomeServicesConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  previewLiveLabel: string
  previewPeriodLabel: string
  items: HomeServiceItem[]
}

export interface HomeWorkFilter {
  id: string
  label: string
}

export interface HomeWorkItem {
  id: string
  title: string
  description: string
  categories: string[]
  filter: string
  device: string
}

export interface HomeWorksConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  filters: HomeWorkFilter[]
  items: HomeWorkItem[]
  cta: HomeLink
}

export interface HomeProductItem {
  id: string
  name: string
  tagline: string
  description: string
  tags: string[]
  icon: string
  accent: string
  accentSoft: string
  featured: boolean
  href: string
}

export interface HomeProductsConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  dividerColors: string[]
  items: HomeProductItem[]
}

export interface HomeTechItem {
  id: string
  label: string
}

export interface HomeTechConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  items: HomeTechItem[]
}

export interface HomeTestimonialItem {
  id: string
  quote: string
  name: string
  role: string
  initials: string
  company: string
  accent: string
  accentSoft: string
  rating: number
}

export interface HomeTestimonialsConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  items: HomeTestimonialItem[]
}

export interface HomeClientItem {
  id: string
  name: string
  caption: string
  shape: string
}

export interface HomeClientsConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  items: HomeClientItem[]
}

export interface HomeFaqItem {
  id: string
  question: string
  answer: string
}

export interface HomeFaqConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  contactPrompt: string
  contactLink: HomeLink
  items: HomeFaqItem[]
}

export interface HomeContactAppointment {
  title: string
  name: string
  role: string
  availability: string
  initials: string
  cta: HomeLink
  note: string
}

export interface HomeContactFields {
  firstNameLabel: string
  firstNamePlaceholder: string
  lastNameLabel: string
  lastNamePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  companyLabel: string
  companyPlaceholder: string
  companySizeLabel: string
  companySizeOptions: string[]
  serviceLabel: string
  serviceOptions: string[]
  messageLabel: string
  messagePlaceholder: string
}

export interface HomeContactConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  appointment: HomeContactAppointment
  form: {
    title: string
    subtitle: string
    fields: HomeContactFields
    humanCheckLabel: string
    humanCheckCaption: string
    privacyNote: string
    submitLabel: string
    successTitle: string
    successMessage: string
    requiredMessage: string
    emailMessage: string
    humanCheckMessage: string
  }
}

export interface HomeBlogPost {
  id: string
  category: string
  date: string
  readTime: string
  title: string
  excerpt: string
  coverFrom: string
  coverTo: string
  href: string
}

export interface HomeBlogConfig {
  id: string
  badge: string
  title: string
  subtitle: string
  cta: HomeLink
  posts: HomeBlogPost[]
}

export interface HomeFooterContact {
  phone: string
  email: string
  address: string
}

export interface HomeSocial {
  id: string
  label: string
  href: string
}

export interface HomeFooterConfig {
  description: string
  contact: HomeFooterContact
  socials: HomeSocial[]
  servicesTitle: string
  services: string[]
  productsTitle: string
  products: string[]
  linksTitle: string
  links: HomeLink[]
  ctaBanner: {
    badge: string
    title: string
    subtitle: string
    primaryCta: HomeLink
    secondaryCta: HomeLink
  }
  copyright: string
  whatsapp: HomeLink
  backToTopLabel: string
}

export interface HomeConfig {
  brand: string
  brandTagline: string
  theme: HomeTheme
  nav: HomeNavConfig
  hero: HomeHeroConfig
  about: HomeAboutConfig
  services: HomeServicesConfig
  works: HomeWorksConfig
  products: HomeProductsConfig
  tech: HomeTechConfig
  testimonials: HomeTestimonialsConfig
  clients: HomeClientsConfig
  faq: HomeFaqConfig
  contact: HomeContactConfig
  blog: HomeBlogConfig
  footer: HomeFooterConfig
}

export const DEFAULT_HOME_CONFIG: HomeConfig = {
  brand: "DZKOM",
  brandTagline: "Smart Order Management",
  theme: {
    primary: "#4F28FF",
    primaryHover: "#401CE6",
    primarySoft: "#EEF0FF",
    darkBg: "#050828",
    darkSurface: "#0B103B",
    surfaceSoft: "#F4F6FB",
    textPrimary: "#0F172A",
    textMuted: "#475569",
    danger: "#DC2626",
    success: "#059669",
  },
  nav: {
    logoUrl: "/logo.png", // শপ ওনার পরে ইচ্ছামতো লোগো বসাতে পারবেন
    demoCta: { label: "Book A Demo", href: "#contact" },
    loginLink: { label: "Login", href: "/login" },

    // 1. Service Mega Menu (from Screenshot 1)
    servicesMega: {
      title: "Our Services",
      subtitle: "Software, automation and support for growing businesses.",
      footerPrompt: "Not sure which service fits your project?",
      footerLink: { label: "Talk to our team", href: "#contact" },
      items: [
        {
          icon: "CodeXml",
          title: "Software Development",
          description:
            "Custom software built for performance, scale and reliability.",
          href: "#services",
        },
        {
          icon: "Briefcase",
          title: "Business Automation",
          description: "Automate workflows and systems to save time and cost.",
          href: "#services",
        },
        {
          icon: "Globe",
          title: "Website Development",
          description: "Fast, responsive and SEO-friendly websites.",
          href: "#services",
        },
        {
          icon: "ShoppingBag",
          title: "E-commerce Solutions",
          description: "Online stores with secure payments and inventory.",
          href: "#services",
        },
        {
          icon: "Cloud",
          title: "SaaS Development",
          description: "End-to-end SaaS platforms with subscriptions.",
          href: "#services",
        },
        {
          icon: "Headphones",
          title: "Cloud & IT Support",
          description:
            "Hosting, maintenance and support that keeps you running.",
          href: "#services",
        },
        {
          icon: "Sparkles",
          title: "AI/ML Integration",
          description: "Add AI features and smart automation to your systems.",
          href: "#services",
        },
        {
          icon: "Smartphone",
          title: "Mobile App Development",
          description: "Android and iOS apps for your customers and teams.",
          href: "#services",
        },
      ],
    },

    // 2. Products Mega Menu (from Screenshot 2)
    productsMega: {
      title: "Our Products",
      subtitle: "Ready-to-use software built and supported by DZKOM.",
      footerPrompt: "See Sellix and Clicko working with your own data.",
      footerLink: { label: "Book a demo", href: "#contact" },
      items: [
        {
          icon: "ShoppingBag",
          title: "Sellix",
          badge: "Retail POS",
          badgeColor: "bg-blue-50 text-blue-600 border-blue-200",
          description:
            "All-in-one POS and business management for multi-branch retail.",
          ctaLabel: "Explore Sellix",
          href: "#products",
        },
        {
          icon: "Store",
          title: "Clicko",
          badge: "E-commerce",
          badgeColor: "bg-indigo-50 text-indigo-600 border-indigo-200",
          description:
            "All-in-one e-commerce management for online and F-commerce.",
          ctaLabel: "Explore Clicko",
          href: "#products",
        },
        {
          icon: "GraduationCap",
          title: "Education Management",
          badge: "Coming soon",
          badgeColor: "bg-slate-50 text-slate-500 border-slate-200",
          description:
            "Students, courses, admissions and academics in one platform.",
          statusText: "In development",
          href: "#products",
        },
        {
          icon: "LayoutDashboard",
          title: "Workspace Automation",
          badge: "Coming soon",
          badgeColor: "bg-slate-50 text-slate-500 border-slate-200",
          description: "Create, manage, and publish website content with ease.",
          statusText: "In development",
          href: "#products",
        },
      ],
    },

    // 3. Industries Mega Menu (from Screenshot 3)
    industriesMega: {
      title: "Industries We Serve",
      subtitle:
        "Products and custom software shaped around how your business works.",
      footerPrompt: "Don't see your industry? We build for it too.",
      footerLink: { label: "Contact us", href: "#contact" },
      items: [
        {
          name: "Sellix",
          subtitle: "Retail POS & management",
          bullets: [
            "Grocery & Supermarkets",
            "Restaurants & Cafés",
            "Fashion & Lifestyle",
            "Electronics & Mobile",
          ],
          moreLabel: "+4 more industries",
          href: "#works",
        },
        {
          name: "Clicko",
          subtitle: "E-commerce management",
          bullets: [
            "F-commerce Sellers",
            "Online Retail Brands",
            "Fashion & Lifestyle",
            "Electronics & Gadgets",
          ],
          moreLabel: "+3 more industries",
          href: "#works",
        },
        {
          name: "Custom Software",
          subtitle: "DZKOM services by industry",
          bullets: [
            "Education & Consultancy",
            "Retail & POS",
            "Wholesale & Distribution",
            "E-commerce",
            "Restaurants & Food Service",
            "Electronics & Industrial Supply",
          ],
          moreLabel: "+5 more industries",
          href: "#works",
        },
      ],
    },

    // 4. Resources Mega Menu (from Screenshot 4)
    resourcesMega: {
      title: "Resources",
      subtitle: "Our work, product documents and the latest from DZKOM.",
      items: [
        {
          icon: "Briefcase",
          title: "Portfolio",
          description:
            "Websites, ERPs, CRMs and stores we have built for clients.",
          href: "#works",
        },
        {
          icon: "Workflow",
          title: "Case Studies",
          description:
            "The challenge, the solution and the results, project by project.",
          href: "#works",
        },
        {
          icon: "CodeXml",
          title: "Blog",
          description: "Tips and insights on technology and business growth.",
          href: "#blog",
        },
        {
          icon: "Sparkles",
          title: "News & Insights",
          description:
            "Company news, product launches and events we take part in.",
          href: "#blog",
        },
        {
          icon: "ChartColumn",
          title: "Datasheets",
          description: "Product features and specifications at a glance.",
          href: "#products",
        },
        {
          icon: "SquareCode",
          title: "Brochures",
          description:
            "Downloadable brochures for Sellix, Clicko and DZKOM services.",
          href: "#products",
        },
      ],
      featured: {
        badge: "FEATURED DOWNLOAD",
        title: "DZKOM Company Profile",
        description:
          "Who we are, what we build and the clients we work with, in one PDF.",
        buttonLabel: "Download PDF",
        downloadUrl: "#contact",
      },
    },
  },

  hero: {
    id: "home",
    badge: "We build, You scale",
    title: "Powering Businesses with",
    titleAccent: "Smart Technologies",
    subtitle:
      "From planning to execution and ongoing support, we help businesses operate smarter, scale faster, and stay secure.",
    primaryCta: { label: "Schedule a Call", href: "#contact" },
    secondaryCta: { label: "Our Portfolio", href: "#works" },
    floatingPills: [
      "Track and sell",
      "Web Development",
      "E-commerce Solution",
      "SaaS Development",
      "AI/ML Integration",
    ],
    chips: [
      { label: "Live orders", icon: "ShoppingBag" },
      { label: "Automation", icon: "Workflow" },
      { label: "Analytics", icon: "ChartColumn" },
    ],
    emblemLabel: "DZKOM",
    emblemCaption: "Smart Order Management",
    trustText: "Trusted by 240+ growing teams",
    avatars: ["AR", "SK", "MH", "NN"],
    integrationCaption: "Plays nicely with the tools you already use",
    integrations: [
      "react",
      "typescript",
      "node",
      "postgresql",
      "firebase",
      "tailwindcss",
    ],
  },
  about: {
    id: "about",
    badge: "About Us",
    title: "One partner for every digital layer of your business",
    description:
      "DZKOM is a product studio for ambitious businesses. From the first line of code to daily operations, we replace scattered tools with one connected, intelligent platform that your team actually enjoys using.",
    secondaryDescription:
      "We combine strategy, engineering and design in a single team — so launches stay on schedule, data stays in one place and every release compounds instead of restarting.",
    highlights: [
      { value: "240+", label: "Businesses launched", icon: "Rocket" },
      { value: "12+", label: "Industries served", icon: "Briefcase" },
      { value: "98%", label: "Client retention", icon: "ShieldCheck" },
      { value: "24/7", label: "Support coverage", icon: "Headphones" },
    ],
    cta: { label: "Work with our team", href: "#contact" },
  },
  services: {
    id: "services",
    badge: "Our Services",
    title: "We offer comprehensive IT Services to any businesses",
    subtitle:
      "Pick a service to preview the operating dashboard we build around it. Every engagement ships with measurable numbers, not just screenshots.",
    previewLiveLabel: "Live",
    previewPeriodLabel: "This month",
    items: [
      {
        id: "software-development",
        icon: "SquareCode",
        title: "Software Development",
        description:
          "Custom platforms engineered around the way your business actually works — secure, fast and built to last.",
        tags: ["Custom platforms", "API integrations", "Cloud ready"],
        preview: {
          panelTitle: "Engineering overview",
          panelSubtitle: "Delivery and reliability across active projects",
          kpis: [
            { label: "Active projects", value: "18", delta: "+4 this quarter" },
            { label: "Deployments", value: "312", delta: "+21% vs last month" },
            { label: "Uptime", value: "99.98%", delta: "30-day average" },
          ],
          chartTitle: "Release velocity",
          chartCaption: "Deploys per week",
          bars: [42, 58, 51, 74, 66, 88, 79, 94],
          geoTitle: "API regions",
          geoValue: "6 clusters",
          geoCaption: "Docker + Kubernetes",
          statusTitle: "Build health",
          statusValue: "All green",
          statusCaption: "0 failed pipelines",
        },
      },
      {
        id: "business-automation",
        icon: "Workflow",
        title: "Business Automation",
        description:
          "Connect your orders, inventory, accounts and people with workflows that remove manual busywork.",
        tags: ["Workflow design", "Approvals", "ERP sync"],
        preview: {
          panelTitle: "Automation control room",
          panelSubtitle: "Manual tasks removed across connected tools",
          kpis: [
            {
              label: "Tasks automated",
              value: "14,820",
              delta: "+32% this month",
            },
            { label: "Hours saved", value: "612h", delta: "per month" },
            { label: "Error rate", value: "0.4%", delta: "-76% since launch" },
          ],
          chartTitle: "Automated runs",
          chartCaption: "Workflow executions per day",
          bars: [34, 48, 62, 55, 71, 83, 78, 96],
          geoTitle: "Connected apps",
          geoValue: "24 tools",
          geoCaption: "2-way sync enabled",
          statusTitle: "Queue status",
          statusValue: "Healthy",
          statusCaption: "0 blocked approvals",
        },
      },
      {
        id: "website-development",
        icon: "Globe",
        title: "Website Development",
        description:
          "High-converting marketing sites and content platforms with performance and SEO built in from day one.",
        tags: ["Marketing sites", "CMS", "Core Web Vitals"],
        preview: {
          panelTitle: "Site performance",
          panelSubtitle: "Organic growth and page experience",
          kpis: [
            {
              label: "Monthly visitors",
              value: "284K",
              delta: "+18% this month",
            },
            { label: "Conversions", value: "4.7%", delta: "+0.9 points" },
            { label: "LCP", value: "1.1s", delta: "Good on mobile" },
          ],
          chartTitle: "Organic sessions",
          chartCaption: "Sessions per week",
          bars: [38, 44, 52, 61, 58, 72, 86, 91],
          geoTitle: "Top markets",
          geoValue: "18 countries",
          geoCaption: "Bangladesh · UK · UAE",
          statusTitle: "Core Web Vitals",
          statusValue: "Passed",
          statusCaption: "LCP, CLS, INP",
        },
      },
      {
        id: "ecommerce-solutions",
        icon: "ShoppingBag",
        title: "E-commerce Solutions",
        description:
          "Storefronts, checkout, payments and fulfilment in one future-proof commerce stack that never fights your ops.",
        tags: ["Storefronts", "Payments", "Courier sync"],
        preview: {
          panelTitle: "Commerce pulse",
          panelSubtitle: "Revenue, orders and fulfilment in one view",
          kpis: [
            {
              label: "Revenue today",
              value: "৳482K",
              delta: "+12.4% vs yesterday",
            },
            { label: "Orders", value: "1,284", delta: "96.2% fulfilled" },
            { label: "Avg. order", value: "৳3,750", delta: "+5.1% this week" },
          ],
          chartTitle: "Sales trend",
          chartCaption: "Orders per day",
          bars: [46, 62, 55, 78, 64, 82, 90, 74],
          geoTitle: "Fulfilment",
          geoValue: "8 hubs",
          geoCaption: "Same-day in Dhaka",
          statusTitle: "Payment health",
          statusValue: "Stable",
          statusCaption: "0 failed settlements",
        },
      },
      {
        id: "saas-development",
        icon: "Cloud",
        title: "SaaS Development",
        description:
          "Multi-tenant SaaS products from architecture and billing to onboarding and analytics — ready for your first thousand tenants.",
        tags: ["Multi-tenant", "Billing", "Usage analytics"],
        preview: {
          panelTitle: "SaaS growth board",
          panelSubtitle: "Tenants, retention and recurring revenue",
          kpis: [
            { label: "MRR", value: "৳2.4M", delta: "+9.8% this month" },
            { label: "Active tenants", value: "486", delta: "+38 this month" },
            { label: "Churn", value: "1.2%", delta: "-0.4 points" },
          ],
          chartTitle: "Recurring revenue",
          chartCaption: "MRR per month",
          bars: [32, 41, 47, 56, 61, 74, 82, 89],
          geoTitle: "Tenant mix",
          geoValue: "3 plans",
          geoCaption: "Starter · Growth · Scale",
          statusTitle: "Plan upgrades",
          statusValue: "62",
          statusCaption: "This billing cycle",
        },
      },
      {
        id: "mobile-app-development",
        icon: "Smartphone",
        title: "Mobile App Development",
        description:
          "Native-quality iOS and Android apps for customers, drivers and field teams — offline-first and analytics-ready.",
        tags: ["iOS & Android", "Offline first", "Push alerts"],
        preview: {
          panelTitle: "Mobile operations",
          panelSubtitle: "Live activity across customer and staff apps",
          kpis: [
            { label: "Active users", value: "38.4K", delta: "+22% this month" },
            { label: "Sessions", value: "412K", delta: "+11.6% this week" },
            { label: "Crash-free", value: "99.7%", delta: "Last 7 days" },
          ],
          chartTitle: "App engagement",
          chartCaption: "Sessions per day",
          bars: [58, 49, 66, 72, 63, 84, 78, 92],
          geoTitle: "Device split",
          geoValue: "58% iOS",
          geoCaption: "42% Android",
          statusTitle: "Push delivery",
          statusValue: "96.4%",
          statusCaption: "Last campaign",
        },
      },
    ],
  },
  works: {
    id: "works",
    badge: "Our Works",
    title: "Work Across Industries",
    subtitle:
      "A selection of platforms we have shipped for retail, commerce, logistics and education teams.",
    filters: [
      { id: "all", label: "All" },
      { id: "website", label: "Website" },
      { id: "automation", label: "Automation" },
      { id: "ecommerce", label: "Ecommerce" },
      { id: "software", label: "Software" },
    ],
    items: [
      {
        id: "sellix-commerce-suite",
        title: "Sellix Commerce Suite",
        description:
          "A complete storefront and checkout experience with courier sync, QR payments and a live order pipeline.",
        categories: ["Ecommerce", "Web", "Payments"],
        filter: "ecommerce",
        device: "commerce",
      },
      {
        id: "nexa-retail-pos",
        title: "Nexa Retail POS",
        description:
          "Multi-branch point-of-sale and inventory control for a growing retail chain across 12 outlets.",
        categories: ["Software", "POS", "Inventory"],
        filter: "software",
        device: "dashboard",
      },
      {
        id: "greencart-delivery",
        title: "GreenCart Delivery App",
        description:
          "A field app for riders with live routing, batch picking and instant delivery status for customers.",
        categories: ["Mobile", "Logistics", "Automation"],
        filter: "automation",
        device: "mobile",
      },
      {
        id: "lumina-learning-portal",
        title: "Lumina Learning Portal",
        description:
          "An admissions-to-results learning platform with class schedules, payments and parent notifications.",
        categories: ["Website", "Education", "CMS"],
        filter: "website",
        device: "education",
      },
      {
        id: "orbitpay-dashboard",
        title: "OrbitPay Dashboard",
        description:
          "A fintech operations dashboard that reconciles settlements and flags anomalies in real time.",
        categories: ["Software", "Fintech", "SaaS"],
        filter: "software",
        device: "crm",
      },
      {
        id: "vertex-workflow-cloud",
        title: "Vertex Workflow Cloud",
        description:
          "An automation cloud that routes approvals, purchase requests and reports across departments.",
        categories: ["Automation", "SaaS", "Ops"],
        filter: "automation",
        device: "automation",
      },
    ],
    cta: { label: "View All Works", href: "#contact" },
  },
  products: {
    id: "products",
    badge: "Our Products",
    title: "Complete Business Solutions Under One Roof",
    subtitle:
      "Four focused products that share one data layer — start with what you need and switch on the rest as you grow.",
    dividerColors: ["#4F28FF", "#F59E0B", "#10B981"],
    items: [
      {
        id: "clicko",
        name: "Clicko",
        tagline: "Retail POS",
        description:
          "A modern point-of-sale and order management workspace for retail counters and multi-branch shops.",
        tags: ["POS", "Inventory", "QR orders"],
        icon: "Store",
        accent: "#4F28FF",
        accentSoft: "#EEF0FF",
        featured: false,
        href: "#contact",
      },
      {
        id: "sellix",
        name: "Sellix",
        tagline: "E-commerce",
        description:
          "Launch a complete online store with payments, courier sync and growth analytics out of the box.",
        tags: ["Storefront", "Courier", "Billing"],
        icon: "ShoppingBag",
        accent: "#F59E0B",
        accentSoft: "#FEF3C7",
        featured: false,
        href: "#contact",
      },
      {
        id: "education-management",
        name: "Education Management",
        tagline: "EdTech",
        description:
          "Admissions, attendance, results and fees in one calm workspace for schools and academies.",
        tags: ["Admissions", "Attendance", "Fees"],
        icon: "GraduationCap",
        accent: "#10B981",
        accentSoft: "#D1FAE5",
        featured: false,
        href: "#contact",
      },
      {
        id: "workspace-automation",
        name: "Workspace Automation",
        tagline: "Operations",
        description:
          "Give every team a shared operating system for tasks, approvals and reporting — without the meetings.",
        tags: ["Tasks", "Approvals", "Reports"],
        icon: "LayoutDashboard",
        accent: "#0EA5E9",
        accentSoft: "#E0F2FE",
        featured: true,
        href: "#contact",
      },
    ],
  },
  tech: {
    id: "technology",
    badge: "Technology",
    title: "Driving Business Success Through Technology",
    subtitle:
      "A pragmatic stack we have shipped with for years — chosen for speed, stability and the ability to hire for it.",
    items: [
      { id: "vuejs", label: "Vue.js" },
      { id: "react", label: "React" },
      { id: "jquery", label: "jQuery" },
      { id: "bootstrap", label: "Bootstrap" },
      { id: "tailwindcss", label: "tailwindcss" },
      { id: "laravel", label: "Laravel" },
      { id: "php", label: "php" },
      { id: "adobe", label: "Adobe" },
      { id: "fastapi", label: "FastAPI" },
      { id: "node", label: "node" },
      { id: "go", label: "GO" },
      { id: "postgresql", label: "PostgreSQL" },
      { id: "mysql", label: "MySQL" },
      { id: "mongodb", label: "mongoDB" },
      { id: "firebase", label: "Firebase" },
      { id: "wordpress", label: "WordPress" },
      { id: "webflow", label: "webflow" },
      { id: "framer", label: "Framer" },
      { id: "figma", label: "Figma" },
      { id: "typescript", label: "TypeScript" },
    ],
  },
  testimonials: {
    id: "testimonials",
    badge: "Testimonial",
    title: "Our Clients Love to Recommend us",
    subtitle:
      "Long-term partnerships, measurable outcomes and a support team that answers. Here is how it sounds from the other side.",
    items: [
      {
        id: "testimonial-1",
        quote:
          "DZKOM replaced four disconnected tools with one order platform. Our counter staff learned it in a day and reconciliation that took two hours now takes eight minutes.",
        name: "Ayesha Rahman",
        role: "Operations Director",
        initials: "AR",
        company: "Nexa Retail",
        accent: "#4F28FF",
        accentSoft: "#EEF0FF",
        rating: 5,
      },
      {
        id: "testimonial-2",
        quote:
          "The team understood our fulfilment bottlenecks before we finished explaining them. Six weeks after launch, our failed deliveries dropped by 38%.",
        name: "Sabbir Khan",
        role: "Founder & CEO",
        initials: "SK",
        company: "GreenCart",
        accent: "#10B981",
        accentSoft: "#D1FAE5",
        rating: 5,
      },
      {
        id: "testimonial-3",
        quote:
          "We asked for a portal and got an operating system. Admissions, fees and parent updates finally live in one place — and the dashboard is genuinely beautiful.",
        name: "Mehnaz Huda",
        role: "Principal",
        initials: "MH",
        company: "Lumina Academy",
        accent: "#F59E0B",
        accentSoft: "#FEF3C7",
        rating: 5,
      },
      {
        id: "testimonial-4",
        quote:
          "DZKOM shipped our SaaS MVP in ten weeks and stayed for the next two years. Retention improved every quarter because the product kept getting sharper.",
        name: "Nafis Noor",
        role: "Head of Product",
        initials: "NN",
        company: "OrbitPay",
        accent: "#0EA5E9",
        accentSoft: "#E0F2FE",
        rating: 5,
      },
    ],
  },
  clients: {
    id: "clients",
    badge: "Our Clients",
    title: "Our Global Clients",
    subtitle:
      "From neighbourhood retail chains to funded SaaS teams — 240+ businesses run their day on DZKOM.",
    items: [
      {
        id: "nexa",
        name: "Nexa Retail",
        caption: "Retail",
        shape: "orbit",
      },
      {
        id: "orbitpay",
        name: "OrbitPay",
        caption: "Fintech",
        shape: "hexagon",
      },
      {
        id: "lumina",
        name: "Lumina",
        caption: "Education",
        shape: "layers",
      },
      {
        id: "greencart",
        name: "GreenCart",
        caption: "Commerce",
        shape: "leaf",
      },
      {
        id: "vertex",
        name: "Vertex Labs",
        caption: "SaaS",
        shape: "prism",
      },
    ],
  },
  faq: {
    id: "faq",
    badge: "FAQ",
    title: "Frequently asked questions",
    subtitle:
      "Everything we get asked before a project starts. If your question is not here, our team replies within one business day.",
    contactPrompt: "Still have a question?",
    contactLink: { label: "Contact our team", href: "#contact" },
    items: [
      {
        id: "faq-1",
        question: "What does DZKOM actually build?",
        answer:
          "We build order management platforms, e-commerce storefronts, SaaS products and the automation that connects them. Most clients start with one product and expand into a connected suite as they grow.",
      },
      {
        id: "faq-2",
        question: "How long does a typical project take?",
        answer:
          "A focused storefront or POS rollout usually takes 4–6 weeks. A custom order platform or SaaS MVP typically runs 8–14 weeks, depending on integrations. We share a milestone plan before kickoff.",
      },
      {
        id: "faq-3",
        question: "Can DZKOM work with our existing tools?",
        answer:
          "Yes. We regularly integrate with existing ERPs, courier APIs, payment gateways, accounting software and spreadsheets. If it has an API — or even a CSV — we can usually connect it.",
      },
      {
        id: "faq-4",
        question: "Do you provide support after launch?",
        answer:
          "Every project includes a warranty period, and most clients continue on a monthly support plan with monitoring, small improvements and a guaranteed response window.",
      },
      {
        id: "faq-5",
        question: "Who owns the code and the data?",
        answer:
          "You do. Source code, infrastructure access and production data are handed over to your organisation. We document the architecture so your team is never locked in.",
      },
      {
        id: "faq-6",
        question: "Can we start small and scale later?",
        answer:
          "That is the recommended path. We architect for the next stage without over-building day one — so a single-branch launch can grow into multi-tenant operations without a rewrite.",
      },
      {
        id: "faq-7",
        question: "How does pricing work?",
        answer:
          "Fixed-scope projects are quoted per milestone. Ongoing product work and support run on a simple monthly retainer. After a short discovery call you receive a written estimate with no hidden line items.",
      },
      {
        id: "faq-8",
        question: "Do you build mobile apps too?",
        answer:
          "Yes. We ship iOS and Android apps for customers, riders and field teams, typically paired with the web platform so operations and reporting stay in one place.",
      },
      {
        id: "faq-9",
        question: "Is there a trial or demo environment?",
        answer:
          "We host a guided demo environment for each product. Book a demo and we will walk you through it with realistic sample data for your industry.",
      },
      {
        id: "faq-10",
        question: "How do we get started?",
        answer:
          "Send a request through the form below or call our team. We schedule a 30-minute discovery call, map the goals and follow up with a scoped proposal within two business days.",
      },
    ],
  },
  contact: {
    id: "contact",
    badge: "Contact Us",
    title: "Ready to Transform Your Online Presence?",
    subtitle:
      "Tell us what you are building. We will come back with a clear plan, a realistic timeline and a fixed quote — not a sales deck.",
    appointment: {
      title: "Prefer to talk first?",
      name: "Rafid Hasan",
      role: "Solutions Consultant",
      availability: "Available today · 10:00 – 18:00",
      initials: "RH",
      cta: { label: "Book an Appointment", href: "#demo-form" },
      note: "30-minute discovery call. No commitment, no pressure.",
    },
    form: {
      title: "Request your demo",
      subtitle:
        "Share a few details and we will tailor the walkthrough to your business.",
      fields: {
        firstNameLabel: "First name",
        firstNamePlaceholder: "Ayesha",
        lastNameLabel: "Last name",
        lastNamePlaceholder: "Rahman",
        emailLabel: "Work email",
        emailPlaceholder: "you@company.com",
        phoneLabel: "Phone",
        phonePlaceholder: "+880 1XXX XXXXXX",
        companyLabel: "Company",
        companyPlaceholder: "Company name",
        companySizeLabel: "Company size",
        companySizeOptions: [
          "1 – 10 people",
          "11 – 50 people",
          "51 – 200 people",
          "200+ people",
        ],
        serviceLabel: "Interested in",
        serviceOptions: [
          "Smart Order Management",
          "E-commerce Solutions",
          "Software Development",
          "Business Automation",
          "SaaS Development",
          "Mobile App Development",
        ],
        messageLabel: "Project details",
        messagePlaceholder:
          "What are you trying to improve? Current tools, team size, timeline…",
      },
      humanCheckLabel: "I am human",
      humanCheckCaption: "Quick check to keep the bots out.",
      privacyNote:
        "By submitting this form you agree to be contacted about your request. We never sell your data.",
      submitLabel: "Book demo",
      successTitle: "Request received",
      successMessage:
        "Thanks for reaching out. A DZKOM consultant will get back to you within one business day.",
      requiredMessage: "This field is required.",
      emailMessage: "Enter a valid email address.",
      humanCheckMessage: "Please confirm you are human.",
    },
  },
  blog: {
    id: "blog",
    badge: "Our Blog",
    title: "Read Our Recent Articles",
    subtitle:
      "Practical notes on order operations, automation and building products that survive scale.",
    cta: { label: "View all Blogs", href: "#blog" },
    posts: [
      {
        id: "blog-1",
        category: "Operations",
        date: "12 Nov 2026",
        readTime: "6 min read",
        title: "The hidden cost of manual order reconciliation",
        excerpt:
          "Why spreadsheets break at 200 orders a day, and the three metrics that tell you it is time to automate your order flow.",
        coverFrom: "#0B103B",
        coverTo: "#4F28FF",
        href: "#contact",
      },
      {
        id: "blog-2",
        category: "Automation",
        date: "28 Oct 2026",
        readTime: "8 min read",
        title: "A practical map for automating retail back office",
        excerpt:
          "Start with approvals, then inventory, then reporting. A step-by-step sequence that keeps teams confident instead of overwhelmed.",
        coverFrom: "#050828",
        coverTo: "#0EA5E9",
        href: "#contact",
      },
      {
        id: "blog-3",
        category: "Product",
        date: "09 Oct 2026",
        readTime: "5 min read",
        title: "Shipping a SaaS MVP without painting yourself into a corner",
        excerpt:
          "The architecture decisions we make in week one so a first release can grow into a multi-tenant platform without a rewrite.",
        coverFrom: "#140A3D",
        coverTo: "#7C3AED",
        href: "#contact",
      },
    ],
  },
  footer: {
    description:
      "DZKOM builds smart order management, commerce and automation platforms for businesses that intend to grow.",
    contact: {
      phone: "+880 1700 000000",
      email: "hello@dzkom.com",
      address: "Level 5, Gulshan Avenue, Dhaka 1212, Bangladesh",
    },
    socials: [
      { id: "facebook", label: "Facebook", href: "#contact" },
      { id: "x", label: "X", href: "#contact" },
      { id: "linkedin", label: "LinkedIn", href: "#contact" },
      { id: "instagram", label: "Instagram", href: "#contact" },
      { id: "youtube", label: "YouTube", href: "#contact" },
    ],
    servicesTitle: "Services",
    services: [
      "Software Development",
      "Business Automation",
      "Website Development",
      "E-commerce Solutions",
      "SaaS Development",
      "Mobile App Development",
    ],
    productsTitle: "Products",
    products: [
      "Clicko",
      "Sellix",
      "Education Management",
      "Workspace Automation",
    ],
    linksTitle: "Useful Links",
    links: [
      { label: "About Us", href: "#about" },
      { label: "Our Works", href: "#works" },
      { label: "Testimonials", href: "#testimonials" },
      { label: "FAQs", href: "#faq" },
      { label: "Shop Login", href: "/login" },
      { label: "Shop Register", href: "/shop/register" },
    ],
    ctaBanner: {
      badge: "Let's talk",
      title: "Ready to build with DZKOM?",
      subtitle:
        "Bring us the messy process. We will turn it into a platform your team is proud to use.",
      primaryCta: { label: "Book A Demo", href: "#contact" },
      secondaryCta: { label: "Schedule a Call", href: "#contact" },
    },
    copyright: "© 2026 DZKOM. All rights reserved.",
    whatsapp: {
      label: "Chat on WhatsApp",
      href: "https://wa.me/8801700000000",
    },
    backToTopLabel: "Back to top",
  },
}
