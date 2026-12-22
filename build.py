#!/usr/bin/env python3
"""Pig Blog generator: GitHub Issues -> static HTML in docs/.

Usage: GITHUB_TOKEN=xxx python build.py   (token required to include comments)
"""
import hashlib
import html
import json
import os
import re
import shutil
import tempfile
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "docs")
BACKUP = os.path.join(ROOT, "backup")
TZ = timezone(timedelta(hours=8))

with open(os.path.join(ROOT, "config.json"), encoding="utf-8") as f:
    CONFIG = json.load(f)

REPO = os.environ.get("GITHUB_REPOSITORY") or CONFIG["repo"]
OWNER = REPO.split("/")[0]
TOKEN = os.environ.get("GITHUB_TOKEN")
SITE = CONFIG["homeUrl"].rstrip("/")
YEAR = datetime.now(TZ).year
esc = html.escape
SIGNED_ASSET_RE = re.compile(
    r"https://private-user-images\.githubusercontent\.com/[^\"'\s]*?"
    r"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})[^\"'\s]*"
)


def load_inline_css():
    path = os.path.join(ROOT, "static", "assets", "style.css")
    with open(path, encoding="utf-8") as f:
        css = f.read()
    css = re.sub(r"/\*[\s\S]*?\*/", "", css)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{;,}])\s*", r"\1", css)
    css = re.sub(r":\s+", ":", css)
    return css.replace(";}", "}").strip()


def load_favicon_href():
    fav = CONFIG["favicon"]
    if fav.startswith("/") and fav.endswith(".svg"):
        path = os.path.join(ROOT, "static", fav.lstrip("/"))
        if os.path.isfile(path):
            with open(path, encoding="utf-8") as f:
                svg = re.sub(r"\s+", " ", f.read()).strip()
            return "data:image/svg+xml," + urllib.parse.quote(svg, safe=":/=,()")
    return fav


STYLE = load_inline_css()
FAVICON_HREF = load_favicon_href()


def api(path, payload=None):
    # "full" media type returns raw markdown (body) and GitHub-rendered HTML (body_html)
    req = urllib.request.Request(
        "https://api.github.com" + path,
        data=json.dumps(payload).encode() if payload else None,
        headers={"Accept": "application/vnd.github.full+json", "User-Agent": "pigblog"},
    )
    if payload:
        req.add_header("Content-Type", "application/json")
        req.add_header("Accept", "application/json")
    if TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read().decode("utf-8"))


def fetch_posts():
    posts, page = [], 1
    while True:
        query = urllib.parse.urlencode({"state": "open", "creator": OWNER, "per_page": 100, "page": page})
        batch = api(f"/repos/{REPO}/issues?{query}")
        for issue in batch:
            if "pull_request" in issue or issue["user"]["login"].casefold() != OWNER.casefold():
                continue
            body = issue.get("body") or ""
            created = datetime.fromisoformat(issue["created_at"].replace("Z", "+00:00")).astimezone(TZ)
            html_body = SIGNED_ASSET_RE.sub(
                r"https://github.com/user-attachments/assets/\1",
                issue["body_html"] or "",
            )
            posts.append({
                "number": issue["number"],
                "node_id": issue["node_id"],
                "locked": issue["locked"],
                "comments": [],
                "title": issue["title"],
                "labels": sorted(l["name"] for l in issue["labels"]),
                "created": created,
                "date": created.strftime("%Y-%m-%d"),
                "body": body,
                "text": " ".join((issue.get("body_text") or "").split()),
                "html": html_body,
                "url": f"/post/{issue['number']}.html",
            })
        if len(batch) < 100:
            break
        page += 1
    return sorted(posts, key=lambda p: p["created"], reverse=True)


def fetch_comments(posts):
    # GitHub only exposes moderation status through GraphQL.
    query = """
    query($ids: [ID!]!, $after: String) {
      nodes(ids: $ids) {
        ... on Issue {
          id
          comments(first: 50, after: $after) {
            nodes { author { login } createdAt bodyText isMinimized }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }
    """
    by_id = {p["node_id"]: p for p in posts}
    ids = list(by_id)
    pending = [(ids[i:i + 50], None) for i in range(0, len(ids), 50)]
    while pending:
        batch, cursor = pending.pop()
        result = api("/graphql", {"query": query, "variables": {"ids": batch, "after": cursor}})
        if result.get("errors"):
            raise RuntimeError("Could not load GitHub comments")
        for issue in result["data"]["nodes"]:
            thread = issue["comments"]
            comments = by_id[issue["id"]]["comments"]
            comments.extend(c for c in thread["nodes"] if not c["isMinimized"])
            page = thread["pageInfo"]
            if page["hasNextPage"]:
                pending.append(([issue["id"]], page["endCursor"]))


def tag_file(label):
    # Keep existing slugs. Reserve "~" for labels that need a portable filename.
    safe = re.fullmatch(r"[a-z0-9_-]{1,80}", label)
    reserved = re.fullmatch(r"con|prn|aux|nul|com[1-9]|lpt[1-9]", label)
    slug = label if safe and not reserved else "~" + hashlib.sha256(label.encode()).hexdigest()
    return f"tag/{slug}.html"


def tag_url(label):
    return "/" + urllib.parse.quote(tag_file(label))


# Cloudflare injects either the plain beacon URL or a version under beacon.min.js/.
BEACON = "https://static.cloudflareinsights.com/beacon.min.js"
CSP = (
    "script-src 'none'; "
    f"script-src-elem {BEACON} {BEACON}/; "
    "connect-src 'self' https://cloudflareinsights.com; "
    "object-src 'none'; base-uri 'none'; form-action 'none'"
)


def layout(title, body, description=CONFIG["subTitle"]):
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="icon" href="{esc(FAVICON_HREF)}">
<link rel="alternate" type="application/rss+xml" title="{esc(CONFIG['title'])}" href="/rss.xml">
<style>{STYLE}</style>
</head>
<body>
<header>
<a class="title" href="/">{esc(CONFIG['title'])}</a>
<nav><a href="/">Home</a> <a href="/rss.xml">RSS</a></nav>
</header>
<main>
{body}
</main>
<footer>Copyright © {YEAR} <a href="{esc(SITE)}">{esc(CONFIG['title'])}</a></footer>
</body>
</html>
"""


def post_list(posts):
    items = "\n".join(
        f'<li><time datetime="{p["date"]}">{p["date"]}</time><a href="{p["url"]}">{esc(p["title"])}</a></li>'
        for p in posts
    )
    return f'<ul class="posts">\n{items}\n</ul>'


def tag_links(labels, active=None):
    links = " ".join(
        f'<a href="{tag_url(l)}"{" class=\"active\"" if l == active else ""}>#{esc(l)}</a>' for l in labels
    )
    return f'<p class="tags">{links}</p>' if labels else ""


def list_page(posts, all_labels, active=None):
    shown = [p for p in posts if active in p["labels"]] if active else posts
    body = f'<p class="intro">{esc(CONFIG["subTitle"])}</p>\n{post_list(shown)}\n{tag_links(all_labels, active)}'
    title = f"#{active} - {CONFIG['title']}" if active else CONFIG["title"]
    return layout(title, body)


def comment_section(post):
    url = f"https://github.com/{REPO}/issues/{post['number']}"
    action = "在 GitHub 查看讨论" if post["locked"] else "去 GitHub 发表评论"
    heading = f"评论 ({len(post['comments'])})" if TOKEN else "评论"
    items = []
    for comment in post["comments"]:
        author = (comment["author"] or {}).get("login") or "已注销用户"
        created = datetime.fromisoformat(comment["createdAt"]).astimezone(TZ)
        text = comment["bodyText"].strip() or "请在 GitHub 查看原评论"
        items.append(f"""<div class="comment">
<strong>{esc(author)}</strong> <time datetime="{created.isoformat()}">{created:%Y-%m-%d %H:%M}</time>
<p dir="auto">{esc(text)}</p>
</div>""")
    return f"""<section class="comments" aria-labelledby="comments-title">
<div class="comments-heading">
<h2 id="comments-title">{heading}</h2>
<a href="{esc(url)}" target="_blank" rel="noopener noreferrer">{action} ↗</a>
</div>
{''.join(items)}
</section>"""


def post_page(p):
    body = f"""<article>
<h1>{esc(p['title'])}</h1>
<p class="meta"><time datetime="{p['date']}">{p['date']}</time></p>
<div class="content">
{p['html']}
</div>
{tag_links(p['labels'])}
</article>
{comment_section(p)}"""
    summary = p["text"][:120]
    return layout(f"{p['title']} - {CONFIG['title']}", body, summary or CONFIG["subTitle"])


def rss(posts):
    items = "\n".join(f"""<item>
<title>{esc(p['title'])}</title>
<link>{esc(SITE)}{p['url']}</link>
<guid>{esc(SITE)}{p['url']}</guid>
<pubDate>{format_datetime(p['created'])}</pubDate>
<description>{esc(p['html'])}</description>
</item>""" for p in posts)
    return f"""<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
<channel>
<title>{esc(CONFIG['title'])}</title>
<link>{esc(SITE)}</link>
<description>{esc(CONFIG['subTitle'])}</description>
{items}
</channel>
</rss>
"""


def write(path, text):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def sync_backup(posts):
    # Finish writing the new snapshot before retiring older filenames.
    os.makedirs(BACKUP, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT) as staging:
        names = set()
        for post in posts:
            title = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "-", post["title"])
            title = title.encode("utf-8")[:160].decode("utf-8", "ignore").strip(" .")
            name = f"{post['number']}-{title or 'post'}.md"
            with open(os.path.join(staging, name), "x", encoding="utf-8", newline="\n") as f:
                f.write(post["body"])
            names.add(name)
        for name in names:
            os.replace(os.path.join(staging, name), os.path.join(BACKUP, name))
        for entry in os.scandir(BACKUP):
            if entry.is_file() and entry.name.endswith(".md") and entry.name not in names:
                os.remove(entry.path)


def main():
    posts = fetch_posts()
    if TOKEN:
        fetch_comments(posts)
    all_labels = sorted({l for p in posts for l in p["labels"]})

    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(os.path.join(ROOT, "static"), OUT)
    write("index.html", list_page(posts, all_labels))
    for label in all_labels:
        write(tag_file(label), list_page(posts, all_labels, label))
    for p in posts:
        write(p["url"].lstrip("/"), post_page(p))
    write("rss.xml", rss(posts))

    sync_backup(posts)

    count = sum(len(p["comments"]) for p in posts)
    print(f"Built {len(posts)} posts, {len(all_labels)} tags, {count} visible comments -> {OUT}")


if __name__ == "__main__":
    main()
