// Static checks on motion.html before anything is rendered (see studio/MOTION.md, "Page").
// Each message says what is wrong, where (line), and what to do instead, so it can go straight back to Claude.

const RULES = [
  { re: /(^|[;{\s"'])transition(-[a-z-]+)?\s*:/gim, msg: "CSS transition: every style must be computed inside seek(t); remove the transition and animate it with M.track / M.spring." },
  { re: /\.transition\w*\s*=|setProperty\(\s*["']transition/gi, msg: "a transition set from script: compute the value in seek(t) instead." },
  { re: /(^|[;{\s"'])animation(-[a-z-]+)?\s*:/gim, msg: "CSS animation: not allowed; drive it from seek(t)." },
  { re: /\.animation\w*\s*=|\.animate\s*\(/gi, msg: "a Web Animation / animation property from script: not allowed; drive it from seek(t)." },
  { re: /@keyframes/gi, msg: "@keyframes: not allowed; drive the motion from seek(t)." },
  { re: /\bsetTimeout\s*\(|\bsetInterval\s*\(/g, msg: "a timer (setTimeout/setInterval): nothing may run on its own; compute everything in seek(t)." },
  { re: /\brequestAnimationFrame\s*\(|\brequestIdleCallback\s*\(/g, msg: "requestAnimationFrame: the renderer calls seek(t) for every frame; remove the loop." },
  { re: /\bDate\.now\s*\(|\bnew\s+Date\s*\(|\bperformance\.now\s*\(/g, msg: "the clock (Date / performance.now): use the t given to seek(t)." },
  { re: /\bMath\.random\s*\(/g, msg: "Math.random: frames must be repeatable; use M.rand(seed)." },
  { re: /will-change|willChange/g, msg: "will-change: the camera scales everything, so text would render blurry; remove it." },
  { re: /<(audio|video|iframe)\b/gi, msg: "<audio>/<video>/<iframe>: sound and media are mixed by the studio; remove it." },
  { re: /\bfetch\s*\(|XMLHttpRequest|import\s*\(/g, msg: "network loading: the page must be self-contained." },
  { re: /(src|href)\s*=\s*["']\s*(https?:)?\/\//gi, msg: "a file from the internet: everything must be inline (SVG icons, the injected Geist font)." },
  { re: /@import\s+url|url\(\s*["']?\s*(https?:)?\/\//gi, msg: "a stylesheet/font/image from the internet: everything must be inline." },
  { re: /\.addEventListener\s*\(|\bon(click|mousemove|scroll|load)\s*=/gi, msg: "event listeners: nothing is interactive; the cursor is drawn and driven by seek(t)." },
];
const WARN = [
  { re: /(linear|radial|conic)-gradient\s*\(/gi, msg: "a gradient: the guide bans gradients on UI chrome (fine only for a chart fill); check it is not on a component." },
  { re: /drop-shadow|text-shadow/gi, msg: "a drop/text shadow: make sure it is not a glow (glows are banned)." },
  { re: /\bbounce|elastic|cubic-bezier\([^)]*-\d/gi, msg: "bouncy easing: the guide wants springs with a tiny overshoot at most." },
];

const lineOf = (src, i) => src.slice(0, i).split("\n").length;

/** Returns { errors, warnings } for an HTML string. */
export function checkMotionHtml(html) {
  const errors = [];
  const warnings = [];
  if (typeof html !== "string" || !/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) return { errors: ["The reply is not a complete HTML document (<!DOCTYPE html> ... </html>)."], warnings };
  // comments may mention banned words ("no transitions here"); check code only
  const code = html.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " ")).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m, p) => p + " ".repeat(m.length - p.length));
  for (const { re, msg } of RULES) for (const m of code.matchAll(re)) errors.push(`line ${lineOf(code, m.index)}: ${msg}`);
  for (const { re, msg } of WARN) for (const m of code.matchAll(re)) warnings.push(`line ${lineOf(code, m.index)}: ${msg}`);
  if (!/window\.seek\s*=|function\s+seek\s*\(/.test(code)) errors.push("No seek function: define window.seek = function (t) { ... } that sets every style from t.");
  if (!/id\s*=\s*["']stage["']/.test(code)) errors.push('No #stage element: the root must be <div id="stage"> the size of the video.');
  if (!/id\s*=\s*["']camera["']/.test(code)) errors.push('No #camera element: put the shape and its content inside <div id="camera"> and zoom that.');
  if (/<script[^>]+src\s*=/i.test(code)) errors.push("An external <script src>: the runtime M is injected for you; keep all code inline.");
  if (html.length > 400_000) errors.push(`The page is ${Math.round(html.length / 1000)} KB; keep it under 400 KB (no embedded images).`);
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

/** Pulls the HTML document out of a reply (tolerates a code fence or a sentence around it). */
export function extractHtml(text) {
  const a = text.search(/<!DOCTYPE html|<html[\s>]/i);
  const b = text.toLowerCase().lastIndexOf("</html>");
  if (a < 0 || b < a) throw new Error("Claude did not return an HTML page. Try again.");
  return text.slice(a, b + 7);
}
