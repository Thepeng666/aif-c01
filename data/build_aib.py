# -*- coding: utf-8 -*-
import json
import re
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent
SRC = Path(r"C:\Users\23388\Desktop\AWS_AIB-C01_知识库新版")
QUESTION_FILES = [
    SRC / "05-考试练习" / "英中双语模拟题库" / "领域1-英中双语练习题.md",
    SRC / "05-考试练习" / "英中双语模拟题库" / "领域2-英中双语练习题.md",
    SRC / "05-考试练习" / "英中双语模拟题库" / "领域3-英中双语练习题.md",
    SRC / "05-考试练习" / "英中双语模拟题库" / "领域4-英中双语练习题.md",
]
SKIP_NAMES = {
    "领域1-练习题.md",
    "领域2-练习题.md",
    "领域3-练习题.md",
    "领域4-练习题.md",
    "领域1-英中双语练习题.md",
    "领域2-英中双语练习题.md",
    "领域3-英中双语练习题.md",
    "领域4-英中双语练习题.md",
    "AIB-C01-85题全卷答题纸.md",
    "AIB-C01-85题答案速查.md",
    "可选-微软雅黑阅读样式.css",
}


def parse_questions():
    rows = []
    for path in QUESTION_FILES:
        text = path.read_text(encoding="utf-8")
        domain = int(re.search(r"^domain:\s*(\d+)", text, re.M).group(1))
        for part in re.split(r"\n(?=## Q\d+)", text):
            if not part.startswith("## Q"):
                continue
            header = part.splitlines()[0]
            skill = re.search(r"Skill ([\d.]+)", header)
            skill_id = skill.group(1) if skill else ""
            task = ".".join(skill_id.split(".")[:2])
            kind = "multi" if "Multiple response" in header else "single"
            stem = re.search(r"\*\*English:\*\*\s*(.+)", part).group(1).strip()
            stem_zh = re.search(r"\*\*中文：\*\*\s*(.+)", part).group(1).strip()
            choices = []
            choices_zh = []
            for match in re.finditer(r"^- \*\*([A-E])\.\*\* (.+)\n  (.+)$", part, re.M):
                choices.append(match.group(2).strip())
                choices_zh.append(match.group(3).strip())
            letters = re.search(r"正确答案：([A-E](?:, [A-E])*)", part).group(1)
            answer = ["ABCDE".index(item.strip()) for item in letters.split(",")]
            explain = re.search(r"\*\*Explanation:\*\*\s*(.+)", part).group(1).strip()
            explain_zh = re.search(r"\*\*解析：\*\*\s*(.+)", part).group(1).strip()
            rows.append({
                "domain": domain,
                "task": task,
                "skill": skill_id,
                "type": kind,
                "stem": stem,
                "stemZh": stem_zh,
                "choices": choices,
                "choicesZh": choices_zh,
                "answer": answer,
                "explain": explain_zh,
                "explainEn": explain,
            })
    return rows


NOTES = ROOT / "aib-notes.md"
NOTE_SECTIONS = []
NOTE_SEQUENCE = 0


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


def render_notes(text, depth=0):
    global NOTE_SEQUENCE
    parts = []
    i = 0
    while i < len(text):
        start = text.find("<details", i)
        if start == -1:
            chunk = text[i:]
            if chunk.strip():
                parts.append(markdown.markdown(chunk.strip(), extensions=["tables", "fenced_code", "sane_lists"]))
            break
        before = text[i:start]
        if before.strip():
            parts.append(markdown.markdown(before.strip(), extensions=["tables", "fenced_code", "sane_lists"]))
        gt = text.find(">", start)
        open_tag = text[start:gt + 1]
        close = matching_close(text, gt + 1)
        inner = text[gt + 1:close]
        summary_match = re.match(r"\s*<summary>(.*?)</summary>", inner, re.S)
        summary = summary_match.group(1).strip()
        body = re.sub(r"^\s*#{1,3}[^\n]*\n", "", inner[summary_match.end():], count=1)
        if "目录" in summary and depth == 0:
            body_html = "<!--TOC-->"
            section_id = "toc"
        else:
            body_html = render_notes(body, depth + 1)
            if depth == 0:
                section_id = f"s{len(NOTE_SECTIONS)}"
                plain = re.sub(r"<[^>]+>", "", summary)
                NOTE_SECTIONS.append((section_id, plain))
            else:
                NOTE_SEQUENCE += 1
                section_id = f"n{NOTE_SEQUENCE}"
        source_open = re.search(r"\sopen(\s|>)", open_tag)
        opened = " open" if depth > 0 or source_open else ""
        parts.append(
            f'<details id="{section_id}"{opened}><summary>{summary}</summary>'
            f'<div class="section-body">{body_html}</div></details>'
        )
        i = close + len("</details>")
    return "\n".join(parts)


def build_knowledge():
    global NOTE_SEQUENCE
    NOTE_SECTIONS.clear()
    NOTE_SEQUENCE = 0
    html = render_notes(NOTES.read_text(encoding="utf-8"))
    toc = "".join(f'<li><a href="#{sid}">{label}</a></li>' for sid, label in NOTE_SECTIONS)
    return html.replace("<!--TOC-->", f'<ol class="toc">{toc}</ol>')


def main():
    from aib_extra import extra_questions
    rows = parse_questions() + extra_questions()
    stems = [row["stem"] for row in rows]
    duplicate_stems = len(stems) - len(set(stems))
    bad = [row for row in rows if not row["choices"] or not row["answer"] or len(row["choices"]) != len(row["choicesZh"]) or any(index >= len(row["choices"]) or index < 0 for index in row["answer"])]
    counts = {domain: sum(row["domain"] == domain for row in rows) for domain in (1, 2, 3, 4)}
    print("questions", len(rows), "bad", len(bad), "multi", sum(row["type"] == "multi" for row in rows), "dupes", duplicate_stems, "counts", counts)
    if bad or duplicate_stems or len(rows) != 300:
        raise SystemExit("question bank failed validation")
    (ROOT / "aib-questions.js").write_text(
        "window.AIB_QUESTIONS = " + json.dumps(rows, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    html = build_knowledge()
    (ROOT / "aib-knowledge.js").write_text(
        "window.AIB_KNOWLEDGE_HTML = " + json.dumps(html, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    print("knowledge bytes", (ROOT / "aib-knowledge.js").stat().st_size)


if __name__ == "__main__":
    main()
