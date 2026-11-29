#!/usr/bin/env python3
"""Додає в <head> кожної сторінки canonical і Open Graph (з title та description сторінки)
і створює sitemap.xml. Запускати з кореня проєкту: python3 tools/gen_seo.py. Повторний запуск безпечний."""
import re, glob, os
SITE = "https://yuprotsyk.github.io/interactive/"
START, END = "<!-- seo:start -->", "<!-- seo:end -->"
urls = []
for f in sorted(g for g in glob.glob("*.html") if not g.startswith("google")):  # google*.html: файл підтвердження власності
    s = open(f, encoding="utf-8").read()
    title = re.search(r"<title>([^<]*)</title>", s).group(1)
    desc = re.search(r'name="description" content="([^"]*)"', s).group(1)
    url = SITE if f == "index.html" else SITE + f
    urls.append(url)
    block = (START + "\n"
             f'<link rel="canonical" href="{url}">\n'
             f'<meta property="og:type" content="{"website" if f == "index.html" else "article"}">\n'
             '<meta property="og:locale" content="uk_UA">\n'
             f'<meta property="og:site_name" content="Ймовірність і статистика">\n'
             f'<meta property="og:title" content="{title}">\n'
             f'<meta property="og:description" content="{desc}">\n'
             f'<meta property="og:url" content="{url}">\n' + END)
    s = re.sub(re.escape(START) + r".*?" + re.escape(END), "", s, flags=re.S).replace("\n\n<", "\n<") if START in s else s
    m = re.search(r'<meta name="description" content="[^"]*">', s)
    s = s[:m.end()] + "\n" + block + s[m.end():]
    open(f, "w", encoding="utf-8").write(s)
with open("sitemap.xml", "w", encoding="utf-8") as o:
    o.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls: o.write(f"  <url><loc>{u}</loc></url>\n")
    o.write("</urlset>\n")
print(len(urls), "сторінок")
