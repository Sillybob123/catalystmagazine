// GET /magazine: the link to share for the Winter 2027 flip-through magazine.
//
// Serves the team-preview page (edition-winter-mockup.html), whose script
// opens the magazine at once on this address (js/edition-flipbook.js), and
// gives it its own title and link preview, so whoever opens a shared link
// lands straight in the magazine. ?p=N opens it at page N (the reader's
// Share button adds it).

const SITE = "https://www.catalyst-magazine.com";
const TITLE = "Flip through The Catalyst: Winter 2027";
const DESC = "The future of health is ______. Sixteen stories in four sections, from the labs, clinics and offices of Washington, set as a magazine you can page through. Out December 15.";
const IMAGE = `${SITE}/edition-art/winter/og-magazine.jpg?v=1`;
const ALT = "The Catalyst's Winter 2027 magazine, its cover beside the words: Flip through the magazine. The future of health is ___.";

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/edition-winter-mockup", url), { headers: request.headers }));
  const type = page.headers.get("content-type") || "";
  if (!page.ok || !type.includes("text/html")) return page;

  const set = (attr, value) => ({ element: (el) => el.setAttribute(attr, value) });
  const out = new HTMLRewriter()
    .on("title", { element: (el) => el.setInnerContent(`${TITLE} | The Catalyst`) })
    .on('meta[name="description"]', set("content", DESC))
    .on('meta[property="og:title"]', set("content", TITLE))
    .on('meta[property="og:description"]', set("content", DESC))
    .on('meta[property="og:image"]', set("content", IMAGE))
    .on('meta[property="og:image:alt"]', set("content", ALT))
    .on('meta[property="og:url"]', set("content", `${SITE}/magazine`))
    .on('meta[name="twitter:title"]', set("content", TITLE))
    .on('meta[name="twitter:description"]', set("content", DESC))
    .on('meta[name="twitter:image"]', set("content", IMAGE))
    .on('meta[name="twitter:image:alt"]', set("content", ALT))
    .on("html", set("data-magazine", ""))
    .transform(page);

  const headers = new Headers(out.headers);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  headers.set("X-Robots-Tag", "noindex");
  return new Response(out.body, { status: 200, headers });
}
