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


def clean_markdown(text):
    text = re.sub(r"^---\n.*?\n---\n", "", text, count=1, flags=re.S)
    def link(match):
        body = match.group(1)
        label = body.split("|")[-1]
        return label.split("/")[-1].replace("-", " ")
    text = re.sub(r"\[\[([^\]]+)\]\]", link, text)
    return text.strip()


def to_html(text):
    return markdown.markdown(clean_markdown(text), extensions=["tables", "fenced_code", "sane_lists"])


def build_knowledge():
    intro = """
<p>AWS Certified AI Business Strategist（AIB-C01）考的是业务判断：怎么选 AI 方案、怎么证明价值、怎么治理风险、怎么从试点扩到全公司。不考写代码，也不考亲手部署。</p>
<ul>
<li>考试指南：<a href="https://docs.aws.amazon.com/aws-certification/latest/ai-business-strategist-01/ai-business-strategist-01.html">AIB-C01 Exam Guide</a>。标准场次 85 题、130 分钟，通过分是缩放分 700。</li>
<li>当前 Beta 场次在认证页写的是 85 题、170 分钟。预约后以 Pearson VUE 的场次说明为准。</li>
<li>官方备考目录：<a href="https://skillbuilder.aws/category/exam-prep/ai-business-strategist-business-AIB-C01">Skill Builder · AIB-C01</a>。官方练习题集约 20 题，官方预考约 45 题、90 分钟，另有分领域练习。这些要登录后在 Skill Builder 里做，这里不收录原文。</li>
<li>下面的笔记来自你整理的知识库，按四大领域和技能点折叠。练习题在「刷题」和「模拟考试」里。</li>
</ul>
""".strip()
    blocks = [intro]
    folders = [item for item in SRC.iterdir() if item.is_dir()]
    for folder in folders:
        files = []
        for path in sorted(folder.rglob("*")):
            if path.suffix.lower() != ".md" or path.name in SKIP_NAMES:
                continue
            files.append(path)
        if not files:
            continue
        inner = []
        for path in files:
            title = path.stem
            body = to_html(path.read_text(encoding="utf-8"))
            inner.append(
                f'<details open><summary>{title}</summary><div class="section-body">{body}</div></details>'
            )
        blocks.append(
            f"<details><summary>{folder.name}</summary><div class=\"section-body\">{''.join(inner)}</div></details>"
        )
    return "\n".join(blocks)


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
