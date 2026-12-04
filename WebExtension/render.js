// Replaces Safari's plain-text view of a Markdown file with rendered HTML.
// Injected by background.js after marked, DOMPurify and highlight.js, which
// share this content-script world and are available as globals.
(() => {
    if (window.__markdownViewerRendered) return;
    window.__markdownViewerRendered = true;

    const pre = document.body && document.body.querySelector(":scope > pre");
    if (!pre) return;

    try {
        render(pre);
    } catch (error) {
        console.error("[Markdown Viewer] Rendering failed:", error);
        document.body.classList.remove("mdv-body");
        pre.style.visibility = "";
    }

    function render(pre) {
        const source = pre.textContent;
        const { frontMatter, markdown } = splitFrontMatter(source);

        const html = marked.parse(markdown, { gfm: true, breaks: false });
        const content = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true });

        const article = document.createElement("article");
        article.className = "markdown-body mdv-article";
        if (frontMatter !== null) article.appendChild(frontMatterBlock(frontMatter));
        article.appendChild(content);

        addHeadingAnchors(article);
        highlightCode(article);
        markExternalLinks(article);

        ensureMeta("viewport", "width=device-width, initial-scale=1");
        ensureMeta("color-scheme", "light dark");

        pre.classList.add("mdv-raw");
        pre.style.visibility = "";
        document.body.classList.add("mdv-body");
        document.body.insertBefore(article, pre);
        document.body.insertBefore(toolbar(), article);
        const contents = tableOfContents(article);
        if (contents) document.body.insertBefore(contents, article);

        setTitle(article);
        scrollToHash();
    }

    // YAML front matter ("---" ... "---" at the top of the file) is common in
    // docs sites; show it as a collapsed block instead of a stray <hr> and text.
    function splitFrontMatter(source) {
        const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(source);
        if (!match) return { frontMatter: null, markdown: source };
        return { frontMatter: match[1], markdown: source.slice(match[0].length) };
    }

    function frontMatterBlock(yaml) {
        const details = document.createElement("details");
        details.className = "mdv-front-matter";
        const summary = document.createElement("summary");
        summary.textContent = "Front matter";
        const block = document.createElement("pre");
        const code = document.createElement("code");
        code.className = "language-yaml";
        code.textContent = yaml;
        block.appendChild(code);
        details.append(summary, block);
        return details;
    }

    // GitHub-style heading ids so in-page links like [Install](#install) work.
    function addHeadingAnchors(root) {
        const used = new Set();
        for (const heading of root.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
            const base = slugify(heading.textContent) || "section";
            let id = base;
            for (let count = 1; used.has(id); count++) id = `${base}-${count}`;
            used.add(id);
            heading.id = id;

            const anchor = document.createElement("a");
            anchor.className = "mdv-anchor";
            anchor.href = `#${encodeURIComponent(id)}`;
            anchor.setAttribute("aria-label", `Link to this section: ${heading.textContent}`);
            anchor.textContent = "#";
            heading.prepend(anchor);
        }
    }

    function slugify(text) {
        return text
            .trim()
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s_-]/gu, "")
            .replace(/\s/g, "-");
    }

    function highlightCode(root) {
        hljs.configure({ ignoreUnescapedHTML: true });
        for (const code of root.querySelectorAll("pre > code")) {
            const languageClass = [...code.classList].find((c) => c.startsWith("language-"));
            const language = languageClass && languageClass.slice("language-".length);
            if (language && hljs.getLanguage(language)) {
                hljs.highlightElement(code);
            }
        }
    }

    function markExternalLinks(root) {
        for (const link of root.querySelectorAll("a[href]")) {
            let url;
            try {
                url = new URL(link.getAttribute("href"), location.href);
            } catch {
                continue;
            }
            if (url.origin !== location.origin) link.rel = "noopener noreferrer";
        }
    }

    function ensureMeta(name, content) {
        if (document.head.querySelector(`meta[name="${name}"]`)) return;
        const meta = document.createElement("meta");
        meta.name = name;
        meta.content = content;
        document.head.appendChild(meta);
    }

    // The Raw/Rendered switch is a checkbox styled by render.css (via :has), not a
    // button with a click listener. Pages served with a CSP `sandbox` directive,
    // such as raw.githubusercontent.com, make WebKit drop every event listener,
    // including the extension's, but a checkbox still toggles on its own.
    function toolbar() {
        const bar = document.createElement("div");
        bar.className = "mdv-toolbar";

        const label = document.createElement("label");
        label.title = "Switch between rendered Markdown and source";

        const toggle = document.createElement("input");
        toggle.type = "checkbox";
        toggle.className = "mdv-raw-toggle";
        toggle.setAttribute("role", "switch");
        toggle.setAttribute("aria-label", "Show Markdown source");

        const showRaw = document.createElement("span");
        showRaw.className = "mdv-label-raw";
        showRaw.textContent = "Raw";

        const showRendered = document.createElement("span");
        showRendered.className = "mdv-label-rendered";
        showRendered.textContent = "Rendered";

        label.append(toggle, showRaw, showRendered);
        bar.appendChild(label);
        return bar;
    }

    // A drawer of heading links, opened by a checkbox for the same reason as the
    // Raw/Rendered switch: event listeners don't run on sandboxed pages.
    function tableOfContents(article) {
        const entries = [...article.querySelectorAll("h1, h2, h3, h4, h5, h6")]
            .map((heading) => ({
                id: heading.id,
                level: Number(heading.tagName[1]),
                text: headingText(heading),
            }))
            .filter((entry) => entry.text);
        if (entries.length < 2) return null;

        const bar = document.createElement("div");
        bar.className = "mdv-toolbar mdv-toc-bar";
        const label = document.createElement("label");
        label.title = "Table of contents";
        const toggle = document.createElement("input");
        toggle.type = "checkbox";
        toggle.id = "mdv-toc-toggle";
        toggle.className = "mdv-toc-toggle";
        toggle.setAttribute("aria-label", "Table of contents");
        const icon = document.createElement("span");
        icon.className = "mdv-toc-icon";
        label.append(toggle, icon);
        bar.appendChild(label);

        const nav = document.createElement("nav");
        nav.className = "mdv-toc";
        nav.setAttribute("aria-label", "Table of contents");
        const topLevel = Math.min(...entries.map((entry) => entry.level));
        for (const { id, level, text } of entries) {
            const link = document.createElement("a");
            link.className = `mdv-toc-level-${level - topLevel + 1}`;
            link.href = `#${encodeURIComponent(id)}`;
            link.textContent = text;
            nav.appendChild(link);
        }

        // Clicking outside the drawer closes it when it covers the page.
        const backdrop = document.createElement("label");
        backdrop.className = "mdv-toc-backdrop";
        backdrop.htmlFor = toggle.id;

        // Where listeners do run, also close it after jumping to a section.
        nav.addEventListener("click", (event) => {
            if (event.target.closest("a") && matchMedia("(max-width: 1259px)").matches) {
                toggle.checked = false;
            }
        });

        const fragment = document.createDocumentFragment();
        fragment.append(bar, nav, backdrop);
        return fragment;
    }

    function headingText(heading) {
        const copy = heading.cloneNode(true);
        copy.querySelector(".mdv-anchor")?.remove();
        for (const image of copy.querySelectorAll("img")) image.replaceWith(image.alt);
        return copy.textContent.replace(/\s+/g, " ").trim();
    }

    function setTitle(article) {
        const h1 = article.querySelector("h1");
        const fileName = decodeSafely(location.pathname.split("/").pop() || "");
        const heading = h1 ? h1.textContent.replace(/^#/, "").trim() : "";
        if (heading) document.title = fileName ? `${heading} \u2013 ${fileName}` : heading;
        else if (fileName) document.title = fileName;
    }

    function scrollToHash() {
        if (!location.hash) return;
        const id = decodeSafely(location.hash.slice(1));
        const target = document.getElementById(id);
        if (target) target.scrollIntoView();
    }

    function decodeSafely(value) {
        try {
            return decodeURIComponent(value);
        } catch {
            return value;
        }
    }
})();
