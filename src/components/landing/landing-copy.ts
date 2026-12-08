export const navLinks = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Benefits", href: "#benefits" },
  { label: "Testimonials", href: "#testimonials" },
  { label: "Pricing", href: "#pricing" },
] as const;

export const hero = {
  kicker: "Next generation information retrieval",
  coverTitle: ["We have reinvented", "team intelligence."] as [string, string],
  revealTitle: ["One connected layer", "for every decision."] as [string, string],
  caption:
    "AI-native technology that turns scattered knowledge into connected workflows. From documents to decisions, Klever AI makes your team smarter.",
  primaryCta: { label: "Get started", href: "/signup" },
  secondaryCta: { label: "Sign in", href: "/signin" },
  beats: [
    { label: "Scan", title: "Find it fast", body: "Search across every connected source" },
    { label: "See", title: "See the solution", body: "Get clarity every time" },
    { label: "Make", title: "Make the decision", body: "With your magnified knowledge" },
  ],
} as const;

export const integrations = [
  "Google Drive",
  "Microsoft 365",
  "OneDrive",
  "Slack",
  "Notion",
  "Confluence",
  "SharePoint",
  "Dropbox",
] as const;

export const features = [
  {
    num: "01",
    title: "Agentic workflows",
    text: "Autonomous, agentic AI-driven workflows from upload to insight",
  },
  {
    num: "02",
    title: "Single pane of glass",
    text: "Single pane of glass visibility across all team knowledge",
  },
  {
    num: "03",
    title: "Unified search",
    text: "Managed by a unified platform with AI-powered search",
  },
  {
    num: "04",
    title: "Configurable by team",
    text: "Highly configurable to every team in your organization",
  },
  {
    num: "05",
    title: "Documents, unlocked",
    text: "Unlocked value from your existing documents and data",
  },
  {
    num: "06",
    title: "Predictive operations",
    text: "Digitally transformed, data rich, and predictive",
  },
] as const;

export const stats = [
  { value: 99, suffix: "%", label: "Uptime SLA" },
  { value: 50, suffix: "x", label: "Faster search" },
  { value: 10, suffix: "k+", label: "Docs processed" },
  { value: 85, suffix: "%", label: "Time saved" },
] as const;

export const steps = [
  {
    num: "01",
    title: "Connect Your Data",
    description:
      "Link your Google Drive, OneDrive, or upload files directly. Klever AI ingests and indexes everything securely.",
  },
  {
    num: "02",
    title: "AI Processes & Learns",
    description:
      "Our RAG pipeline extracts knowledge, builds vector embeddings, and creates a searchable intelligence layer for your team.",
  },
  {
    num: "03",
    title: "Ask Anything",
    description:
      "Chat with your data using natural language. Get instant, accurate answers grounded in your team's actual documents.",
  },
  {
    num: "04",
    title: "Generate & Act",
    description:
      "Create documents, reports, and guidelines from your knowledge base. Turn insights into action with AI-powered generation.",
  },
] as const;

export const benefits = [
  {
    num: "01",
    title: "A single solution for\nmaximum, automated throughput",
    description:
      "Deep integrations anticipate incoming requests, enabling our AI technology to automate document processing and all critical team operations: from assigning categories and maintaining real-time visibility to coordinating workflows for efficient knowledge flow. It then closes the loop by validating outputs before delivery, providing comprehensive performance oversight across your entire organization.",
  },
  {
    num: "02",
    title: "Easy, scalable\noperation",
    description:
      "Klever AI was designed from the ground up for disruption-free operations. Easy to deploy and support, the system has a low IT lift with no third-party devices to manage, and a modern UI/UX that's intuitive for operators from day one. Configurable to your team, Klever AI integrates seamlessly with most document management and communication systems.",
  },
  {
    num: "03",
    title: "Rapid, repeatable\nROI",
    description:
      "We know that teams run on lean budgets, which is why we price our all-inclusive solution as a service with terms that scale with you. Ready to deploy right away, and rapid to grow over time. From onboarding to full production, Klever AI delivers measurable returns in weeks, not months.",
  },
] as const;

export const testimonials = [
  {
    quote:
      "We have not seen this kind of accuracy with AI-powered document intelligence. This is a significant milestone in the race to modernize team knowledge.",
    author: "Sarah Chen",
    role: "VP of Engineering",
    company: "Acme Corp",
  },
  {
    quote:
      "Klever AI transformed how our distributed team accesses and shares institutional knowledge. The ROI was visible within the first month.",
    author: "Marcus Webb",
    role: "Head of Operations",
    company: "NovaTech",
  },
  {
    quote:
      "The integration was seamless and the AI accuracy is remarkable. Our support team now resolves queries in half the time.",
    author: "Elena Frost",
    role: "Director of Customer Success",
    company: "CloudScale",
  },
] as const;

export const sharedPlanFeatures = [
  "RAG-powered AI chat across your documents",
  "Smart ingestion (uploads, cloud drives)",
  "AI-generated docs & audio overviews",
  "Usage analytics & knowledge insights",
  "Unlimited documents (fair use)",
] as const;

export const faqs = [
  {
    question: "What is Klever AI?",
    answer:
      "Klever AI turns scattered documents into a searchable knowledge layer. Teams ask questions in natural language and get answers grounded in their own files.",
  },
  {
    question: "How do we connect our documents?",
    answer:
      "Link Google Drive or OneDrive, or upload files directly. Klever AI ingests and indexes them so search, chat, and generated documents stay tied to your sources.",
  },
  {
    question: "Is there a trial?",
    answer:
      "Paid plans include a 14-day trial when you subscribe from your workspace. A one-time platform setup fee applies at checkout.",
  },
  {
    question: "What is included in every plan?",
    answer:
      "Every tier includes RAG-powered chat, smart ingestion, AI-generated docs and audio overviews, usage analytics, and unlimited documents under fair use. Plans differ by included tokens, storage, and published client pages.",
  },
  {
    question: "Can customers chat with our documents?",
    answer:
      "Yes. Client pages publish a branded AI chat grounded in the documents you choose to share.",
  },
  {
    question: "Which tools can we connect?",
    answer:
      "Google Drive, Microsoft 365, OneDrive, Slack, Notion, Confluence, SharePoint, and Dropbox, plus direct file uploads.",
  },
] as const;

export const footerLinks = {
  Product: [
    { label: "Features", href: "#features" },
    { label: "Benefits", href: "#benefits" },
    { label: "How it works", href: "#how-it-works" },
    { label: "Documentation", href: "/docs" },
  ],
  Company: [
    { label: "Pricing", href: "#pricing" },
    { label: "FAQ", href: "#faq" },
    { label: "Sign in", href: "/signin" },
  ],
} as const;
