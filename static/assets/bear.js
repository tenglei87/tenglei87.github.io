(() => {
    "use strict";

    const el = (tag, attrs = {}, text) => {
        const node = document.createElement(tag);
        for (const [key, val] of Object.entries(attrs)) {
            if (val != null) node.setAttribute(key, val);
        }
        if (text !== undefined) node.textContent = text;
        return node;
    };

    const decodePath = (path) => {
        try {
            return decodeURIComponent(path).replace(/^\/+/, "");
        } catch (_) {
            return String(path || "").replace(/^\/+/, "");
        }
    };

    const tagHref = (label) => `/?tag=${encodeURIComponent(label)}`;

    // Homepage: tag list under the posts; ?tag=xxx filters the list
    function addHomeTags(content) {
        const list = content.querySelector("nav.SideNav");
        if (!list) return;
        const activeTag = new URLSearchParams(location.search).get("tag");

        fetch("/postList.json")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data) return;
                const posts = Object.entries(data)
                    .filter(([key, p]) => /^P\d+$/.test(key) && p && p.postUrl)
                    .map(([, p]) => p);

                if (activeTag) {
                    const items = posts
                        .filter((p) => Array.isArray(p.labels) && p.labels.includes(activeTag))
                        .map((p) => {
                            const item = el("a", { class: "SideNav-item", href: "/" + p.postUrl.replace(/^\/+/, "") });
                            const titleBox = el("div");
                            titleBox.appendChild(el("span", { class: "listTitle" }, p.postTitle));
                            const labels = el("div", { class: "listLabels" });
                            labels.appendChild(el("span", { class: "Label LabelTime" }, p.createdDate || ""));
                            item.append(titleBox, labels);
                            return item;
                        });
                    list.replaceChildren(...items);
                    content.querySelector(".paginate-container")?.remove();
                }

                const labels = [...new Set(posts.flatMap((p) => p.labels || []))].sort();
                if (!labels.length) return;
                const tags = el("div", { class: "bear-home-tags" });
                for (const label of labels) {
                    tags.appendChild(el("a", {
                        href: tagHref(label),
                        "aria-current": label === activeTag ? "page" : null
                    }, `#${label}`));
                }
                content.appendChild(tags);
            })
            .catch(() => {});
    }

    function buildHeader(header, siteTitle, active, extraLinks = []) {
        const nav = el("nav", { class: "bear-nav" });
        const links = [
            { label: "Home", href: "/", current: active === "home" },
            ...extraLinks,
            { label: "RSS", href: "/rss.xml", external: true }
        ];
        for (const { label, href, current, external } of links) {
            nav.appendChild(el("a", {
                href,
                "aria-current": current ? "page" : null,
                target: external ? "_blank" : null,
                rel: external ? "noopener noreferrer" : null
            }, label));
        }
        header.replaceChildren(el("a", { class: "bear-site-title", href: "/" }, siteTitle), nav);
    }

    function addPostMeta(postHeader, postBody) {
        const current = decodePath(location.pathname);
        fetch("/postList.json")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                const post = data && Object.values(data).find(
                    (p) => p && p.postUrl && decodePath(p.postUrl) === current
                );
                if (!post) return;

                if (post.createdDate) {
                    const meta = el("p", { class: "bear-post-meta" });
                    meta.appendChild(el("time", { datetime: post.createdDate }, post.createdDate));
                    postHeader.appendChild(meta);
                }

                if (postBody && Array.isArray(post.labels) && post.labels.length) {
                    const tags = el("div", { class: "bear-post-tags" });
                    for (const label of post.labels) {
                        tags.appendChild(el("a", { href: tagHref(label) }, `#${label}`));
                    }
                    postBody.after(tags);
                }
            })
            .catch(() => {});
    }

    // Gmeek still generates tag.html; send visitors to the homepage instead
    if (/\/tag\.html$/.test(location.pathname)) {
        let tag = "";
        try { tag = decodeURIComponent(location.hash.slice(1)); } catch (_) {}
        location.replace(tag && tag !== "All" ? tagHref(tag) : "/");
        return;
    }

    document.addEventListener("DOMContentLoaded", () => {
        const header = document.getElementById("header");
        const content = document.getElementById("content");
        if (!header || !content) return;

        const siteTitle =
            header.querySelector(".blogTitle")?.textContent.trim() ||
            document.querySelector("#footer1 a")?.textContent.trim() ||
            "Pig Blog";

        // Post page
        const postTitle = header.querySelector("h1.postTitle");
        if (postTitle) {
            const postHeader = el("div", { class: "bear-post-header" });
            postHeader.appendChild(postTitle);
            content.prepend(postHeader);
            buildHeader(header, siteTitle, "post");
            addPostMeta(postHeader, document.getElementById("postBody"));
            return;
        }

        // Homepage: keep any custom Gmeek exlink / singlePage links
        const extraLinks = Array.from(header.querySelectorAll(".title-right > a[href]"))
            .filter((a) => a.id !== "buttonSearch" && a.id !== "buttonRSS")
            .map((a) => ({
                label: a.getAttribute("title") || a.textContent.trim() || "Link",
                href: a.getAttribute("href"),
                external: a.getAttribute("target") === "_blank"
            }));
        buildHeader(header, siteTitle, "home", extraLinks);
        addHomeTags(content);
    });
})();
