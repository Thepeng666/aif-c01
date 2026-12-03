# -*- coding: utf-8 -*-
import json
import re
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent
SRC = Path(r"C:\Users\23388\Desktop\AIF-C01-知识点-含官方路径.md")


def md_to_html(text):
    return markdown.markdown(
        text.strip(),
        extensions=["tables", "fenced_code", "sane_lists"],
    )


def matching_close(text, start):
    depth = 1
    i = start
    while i < len(text):
        next_open = text.find("<details", i)
        next_close = text.find("</details>", i)
        if next_close == -1:
            raise ValueError("unclosed details")
        if next_open != -1 and next_open < next_close:
            depth += 1
            i = next_open + len("<details")
        else:
            depth -= 1
            if depth == 0:
                return next_close
            i = next_close + len("</details>")
    raise ValueError("unclosed details")


SECTIONS = []


def render(text, depth=0):
    parts = []
    i = 0
    while i < len(text):
        start = text.find("<details", i)
        if start == -1:
            chunk = text[i:]
            if chunk.strip():
                parts.append(md_to_html(chunk))
            break
        before = text[i:start]
        if before.strip():
            parts.append(md_to_html(before))
        gt = text.find(">", start)
        open_tag = text[start:gt + 1]
        close = matching_close(text, gt + 1)
        inner = text[gt + 1:close]
        summary_match = re.match(r"\s*<summary>(.*?)</summary>", inner, re.S)
        summary = summary_match.group(1).strip()
        body = inner[summary_match.end():]
        body = re.sub(r"^\s*#{1,3}[^\n]*\n", "", body, count=1)
        if "目录" in summary and depth == 0:
            body_html = "<!--TOC-->"
            section_id = "toc"
        else:
            body_html = render(body, depth + 1)
            if depth == 0:
                section_id = f"s{len(SECTIONS)}"
                plain = re.sub(r"<[^>]+>", "", summary)
                SECTIONS.append((section_id, plain))
            else:
                section_id = f"n{depth}-{close}"
        source_open = re.search(r"\sopen(\s|>)", open_tag)
        opened = " open" if depth > 0 or source_open else ""
        parts.append(
            f'<details id="{section_id}"{opened}><summary>{summary}</summary>'
            f'<div class="section-body">{body_html}</div></details>'
        )
        i = close + len("</details>")
    return "\n".join(parts)


html = render(SRC.read_text(encoding="utf-8"))
toc_items = "".join(f'<li><a href="#{sid}">{label}</a></li>' for sid, label in SECTIONS)
html = html.replace("<!--TOC-->", f'<ol class="toc">{toc_items}</ol>')
out = ROOT / "knowledge.js"
out.write_text("window.AIF_KNOWLEDGE_HTML = " + json.dumps(html, ensure_ascii=False) + ";\n", encoding="utf-8")
print("bytes", out.stat().st_size)
