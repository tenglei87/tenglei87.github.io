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

    function buildHeader(header, { siteTitle, themeBtn, active, extraLinks = [] }) {
        const top = el("div", { class: "bear-header-top" });
        top.appendChild(el("a", { class: "bear-site-title", href: "/" }, siteTitle));
        if (themeBtn) {
            themeBtn.classList.add("bear-theme-btn");
            top.appendChild(themeBtn);
        }

        const nav = el("nav", { class: "bear-nav", "aria-label": "Site navigation" });
        const links = [
            { label: "Home", href: "/", current: active === "home" },
            { label: "Tags", href: "/tag.html#All", current: active === "tag" },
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

        header.replaceChildren(top, nav);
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
                        tags.appendChild(el("a", { href: `/tag.html#${encodeURIComponent(label)}` }, `#${label}`));
                    }
                    postBody.after(tags);
                }
            })
            .catch(() => {});
    }

    document.addEventListener("DOMContentLoaded", () => {
        const header = document.getElementById("header");
        const content = document.getElementById("content");
        if (!header || !content) return;

        const themeBtn = document.getElementById("themeSwitch")?.closest("a") || null;
        const siteTitle =
            header.querySelector(".blogTitle")?.textContent.trim() ||
            document.querySelector("#footer1 a")?.textContent.trim() ||
            "Pig Blog";

        // Post page
        const postTitle = header.querySelector("h1.postTitle");
        if (postTitle) {
            const issueUrl = document.getElementById("pathIssue")?.closest("a")?.getAttribute("href");
            const postHeader = el("div", { class: "bear-post-header" });
            postHeader.appendChild(postTitle);
            content.prepend(postHeader);

            buildHeader(header, {
                siteTitle,
                themeBtn,
                active: "post",
                extraLinks: issueUrl ? [{ label: "GitHub", href: issueUrl, external: true }] : []
            });
            addPostMeta(postHeader, document.getElementById("postBody"));
            return;
        }

        // Tag / search page
        const tagTitle = header.querySelector(".tagTitle");
        if (tagTitle) {
            const bar = el("div", { class: "bear-tag-bar" });
            bar.appendChild(tagTitle);
            const search = header.querySelector(".subnav-search");
            if (search) {
                search.querySelector(".subnav-search-input")?.addEventListener("keydown", (e) => {
                    if (e.key === "Enter" && typeof window.searchShow === "function") {
                        e.preventDefault();
                        window.searchShow();
                    }
                });
                bar.appendChild(search);
            }
            content.prepend(bar);
            buildHeader(header, { siteTitle, themeBtn, active: "tag" });
            return;
        }

        // Homepage: keep any custom Gmeek exlink / singlePage links
        const extraLinks = Array.from(header.querySelectorAll(".title-right > a"))
            .filter((a) => a !== themeBtn && a.id !== "buttonSearch" && a.id !== "buttonRSS" && a.getAttribute("href"))
            .map((a) => ({
                label: a.getAttribute("title") || a.textContent.trim() || "Link",
                href: a.getAttribute("href"),
                external: a.getAttribute("target") === "_blank"
            }));

        buildHeader(header, { siteTitle, themeBtn, active: "home", extraLinks });
    });
})();
