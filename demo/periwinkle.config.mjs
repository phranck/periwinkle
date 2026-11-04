/**
 * Config for the public periwinkle demo at periwinkle.layered.work.
 *
 * Uses the neutral bookstore fixture spec as a dummy API contract; the
 * publish workflow builds this on every push to main.
 *
 * @type {import("../src/config/config.js").PeriwinkleConfig}
 */
export default {
  spec: "tests/fixtures/bookstore.openapi.json",
  site: {
    // The demo has a host of its own, so it is served from the root.
    basePath: "/",
    // The URL the demo is served from. It carries the canonical link, the
    // social card, the JSON-LD graph, sitemap.xml, and robots.txt.
    url: "https://periwinkle.layered.work",
    serverUrl: "https://api.bookstore.example",
    language: "en-GB",
    description:
      "Live demo of periwinkle, the static API documentation generator for OpenAPI 3.x. A fictional bookstore contract rendered as a themable, self-contained site.",
    socialImage: "assets/Logo_Banner/social-card.png",
    socialImageAlt:
      "The periwinkle wordmark beside an illustrated periwinkle flower, above the line OpenAPI documentation generator.",
    favicon: "assets/Logo_Banner/logo.png",
    // The publish workflow copies the icon picker next to the generated pages,
    // so periwinkle does not know about it and it is listed here by hand.
    extraSitemapPaths: ["icon-picker.html"],
  },
  navigation: {
    logo: "assets/Logo_Banner/logo.png",
    // The "Config builder" nav link is added automatically by periwinkle
    // when the builder page is generated, so there is no need to configure it here.
  },
  features: {
    // The demo is where people come to try periwinkle out, so it ships the
    // interactive config builder. Ordinary API references leave this off.
    configBuilder: true,
  },
  guide: {
    rateLimits: "This is a demo deployment of a fictional API, so there are no real rate limits.",
  },
  customSections: [
    {
      id: "about-this-demo",
      title: "About this demo",
      markdown:
        "This site is the living demo of **periwinkle**, a static API documentation generator for OpenAPI 3.x. It is built from a fictional bookstore contract on every push to `main`.\n\nGet the source and usage instructions at [git.layered.work/phranck/periwinkle](https://git.layered.work/phranck/periwinkle).",
      position: "before-guide",
    },
  ],
  footer: {
    links: [
      { label: "Source", href: "https://git.layered.work/phranck/periwinkle" },
      { label: "OpenAPI contract", href: "/openapi.json" },
    ],
    text: "Built with periwinkle",
  },
};
