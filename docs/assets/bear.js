(() => {
    "use strict";

    function decodePath(path) {
        try {
            return decodeURIComponent(path).replace(/^\/+/, "");
        } catch (_) {
            return String(path || "").replace(/^\/+/, "");
        }
    }

    function buildBearHeader(header, options) {
        const { siteTitle, themeBtn, activePath, issueUrl } = options;

        const topRow = document.createElement("div");
        topRow.className = "bear-header-top";

        const titleLink = document.createElement("a");
        titleLink.className = "bear-site-title";
        titleLink.href = "/";
        titleLink.textContent = siteTitle;
        topRow.appendChild(titleLink);

        if (themeBtn) {
            themeBtn.classList.add("bear-theme-btn");
            topRow.appendChild(themeBtn);
        }

        const nav = document.createElement("nav");
        nav.className = "bear-nav";
        nav.setAttribute("aria-label", "Site navigation");

        const links = [
            { label: "Home", href: "/", current: activePath === "home" },
            { label: "Tags", href: "/tag.html", current: activePath === "tag" },
            { label: "RSS", href: "/rss.xml", external: true }
        ];

        if (issueUrl) {
            links.push({ label: "GitHub", href: issueUrl, external: true });
        }

        links.forEach((item) => {
            const a = document.createElement("a");
            a.href = item.href;
            a.textContent = item.label;
            if (item.current) {
                a.setAttribute("aria-current", "page");
            }
            if (item.external) {
                a.target = "_blank";
                a.rel = "noopener noreferrer";
            }
            nav.appendChild(a);
        });

        header.innerHTML = "";
        header.appendChild(topRow);
        header.appendChild(nav);
    }

    function enhancePostMeta(postHeader, postBody) {
        const currentPath = decodePath(window.location.pathname);
        if (!currentPath) {
            return;
        }

        fetch("/postList.json")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data || typeof data !== "object") {
                    return;
                }

                let matched = null;
                for (const key of Object.keys(data)) {
                    if (key === "labelColorDict") {
                        continue;
                    }
                    const entry = data[key];
                    if (entry && entry.postUrl && decodePath(entry.postUrl) === currentPath) {
                        matched = entry;
                        break;
                    }
                }

                if (!matched) {
                    return;
                }

                if (matched.createdDate) {
                    const meta = document.createElement("p");
                    meta.className = "bear-post-meta";
                    const timeEl = document.createElement("time");
                    timeEl.dateTime = matched.createdDate;
                    timeEl.textContent = matched.createdDate;
                    meta.appendChild(timeEl);
                    postHeader.appendChild(meta);
                }

                if (Array.isArray(matched.labels) && matched.labels.length > 0 && postBody) {
                    const tagsWrap = document.createElement("div");
                    tagsWrap.className = "bear-post-tags";
                    matched.labels.forEach((label) => {
                        const a = document.createElement("a");
                        a.href = `/tag.html#${encodeURIComponent(label)}`;
                        a.textContent = `#${label}`;
                        tagsWrap.appendChild(a);
                    });
                    postBody.insertAdjacentElement("afterend", tagsWrap);
                }
            })
            .catch(() => {
                // Progressive enhancement only; ignore fetch errors.
            });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const header = document.getElementById("header");
        const content = document.getElementById("content");
        if (!header || !content) {
            return;
        }

        const themeSwitchPath = document.getElementById("themeSwitch");
        const themeBtn = themeSwitchPath ? themeSwitchPath.closest("a") : null;
        const footerSiteLink = document.querySelector("#footer1 a");
        const blogTitleEl = header.querySelector(".blogTitle");
        const postTitleEl = header.querySelector("h1.postTitle");
        const tagTitleEl = header.querySelector(".tagTitle");

        const siteTitle =
            (blogTitleEl && blogTitleEl.textContent.trim()) ||
            (footerSiteLink && footerSiteLink.textContent.trim()) ||
            "Pig Blog";

        if (postTitleEl) {
            const issuePath = document.getElementById("pathIssue");
            const issueLink = issuePath ? issuePath.closest("a") : null;
            const issueUrl = issueLink ? issueLink.getAttribute("href") : "";

            const postBody = document.getElementById("postBody");
            const postHeader = document.createElement("div");
            postHeader.className = "bear-post-header";
            postHeader.appendChild(postTitleEl);
            content.insertBefore(postHeader, content.firstChild);

            buildBearHeader(header, {
                siteTitle,
                themeBtn,
                activePath: "post",
                issueUrl
            });

            enhancePostMeta(postHeader, postBody);
            return;
        }

        if (tagTitleEl) {
            const searchBox = header.querySelector(".subnav-search");
            const tagBar = document.createElement("div");
            tagBar.className = "bear-tag-bar";
            tagBar.appendChild(tagTitleEl);
            if (searchBox) {
                const searchInput = searchBox.querySelector(".subnav-search-input");
                if (searchInput) {
                    searchInput.addEventListener("keydown", (event) => {
                        if (event.key === "Enter" && typeof window.searchShow === "function") {
                            event.preventDefault();
                            window.searchShow();
                        }
                    });
                }
                tagBar.appendChild(searchBox);
            }
            content.insertBefore(tagBar, content.firstChild);

            buildBearHeader(header, {
                siteTitle,
                themeBtn,
                activePath: "tag"
            });
            return;
        }

        buildBearHeader(header, {
            siteTitle,
            themeBtn,
            activePath: "home"
        });
    });
})();
