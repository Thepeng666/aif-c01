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


def top_pieces(text):
    pieces = []
    i = 0
    while True:
        start = text.find("<details", i)
        if start == -1:
            if text[i:].strip():
                pieces.append(("md", text[i:]))
            break
        if text[i:start].strip():
            pieces.append(("md", text[i:start]))
        gt = text.find(">", start)
        end = matching_close(text, gt + 1) + len("</details>")
        pieces.append(("details", text[start:end]))
        i = end
    return pieces


def summary_text(block):
    match = re.search(r"<summary>(.*?)</summary>", block, re.S)
    return re.sub(r"<[^>]+>", "", match.group(1)).strip()


def retitle(block, title):
    return re.sub(
        r"<summary>.*?</summary>",
        f"<summary><strong>{title}</strong></summary>",
        block,
        count=1,
        flags=re.S,
    )


def wrap(title, blurb, blocks):
    inner = "\n\n".join(blocks)
    return (
        f"<details>\n<summary><strong>{title}</strong></summary>\n\n"
        f"{blurb}\n\n{inner}\n</details>\n"
    )


def consolidate(text):
    text = text.replace(
        "下面每个大点默认收起，点击标题即可展开；看完再点一次可收起。目录始终展开，方便跳转。",
        "下面按考试说明、五个领域、服务和易错收成几块。大节默认收起，点开后里面的内容全部直接显示。",
    )
    intro = []
    toc = None
    sections = []
    for kind, content in top_pieces(text):
        if kind == "md":
            if toc is None and not sections:
                intro.append(content)
            continue
        label = summary_text(content)
        if "目录" in label and toc is None:
            toc = content
        else:
            sections.append((label, content))

    def take(prefixes):
        chosen = []
        rest = []
        for label, content in sections:
            if label.startswith(prefixes):
                chosen.append(content)
            else:
                rest.append((label, content))
        return chosen, rest

    exam, sections = take(("0. ", "1. ", "2. ", "14. "))
    tools, sections = take(("9. ", "10. ", "11. ", "12. ", "13. "))
    kept = [retitle(content, re.sub(r"^\d+\.\s*", "", label)) for label, content in sections]
    grouped = "\n".join([
        wrap(
            "考试与复习",
            "官方学习路径、考试形式、考什么不考什么，以及复习顺序。",
            exam,
        ),
        *kept,
        wrap(
            "服务词典、对照和易错",
            "范围内服务、不要当成答案的服务、决策对照、指标公式，以及练习里错过的点。",
            tools,
        ),
    ])
    return "\n".join(intro) + "\n" + toc + "\n" + grouped


html = render(consolidate(SRC.read_text(encoding="utf-8")))
toc_items = "".join(f'<li><a href="#{sid}">{label}</a></li>' for sid, label in SECTIONS)
html = html.replace("<!--TOC-->", f'<ol class="toc">{toc_items}</ol>')
out = ROOT / "knowledge.js"
out.write_text("window.AIF_KNOWLEDGE_HTML = " + json.dumps(html, ensure_ascii=False) + ";\n", encoding="utf-8")
print("bytes", out.stat().st_size)
print("sections", len(SECTIONS))
for sid, label in SECTIONS:
    print(sid, label)
