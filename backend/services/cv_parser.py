"""
Lightweight structured CV parsing.

Deterministic gazetteer + regex extraction of skills, years-of-experience, and
seniority from CV text. This is intentionally rule-based: for skills/years/titles
it's more reliable and far lighter than a generic NER model (which would need a
skills gazetteer anyway). The interface (`parse_cv`) is model-agnostic, so a
spaCy/transformer extractor can be swapped in later without touching callers.
"""

import re
from functools import lru_cache

from services.cv_extractor import extract_text_from_cv

# Canonical skill names (display casing preserved). Matched case-insensitively.
SKILLS = [
    # languages / backend
    "Python",
    "JavaScript",
    "TypeScript",
    "Go",
    "Rust",
    "Java",
    "C++",
    "C#",
    ".NET",
    "Ruby",
    "Rails",
    "PHP",
    "Laravel",
    "Swift",
    "Kotlin",
    "Scala",
    # web / frontend
    "React",
    "React Native",
    "Vue",
    "Svelte",
    "Angular",
    "Node.js",
    "Next.js",
    "HTML",
    "CSS",
    "Tailwind",
    "Sass",
    "GraphQL",
    "REST",
    # backend frameworks / data
    "FastAPI",
    "Django",
    "Flask",
    "Express",
    "Spring",
    "PostgreSQL",
    "MySQL",
    "MongoDB",
    "Redis",
    "SQL",
    "Elasticsearch",
    # infra / devops
    "Docker",
    "Kubernetes",
    "AWS",
    "GCP",
    "Azure",
    "Terraform",
    "CI/CD",
    "Git",
    "Linux",
    "Kafka",
    "Spark",
    "Hadoop",
    "Airflow",
    # data / ML
    "Pandas",
    "NumPy",
    "TensorFlow",
    "PyTorch",
    "scikit-learn",
    "Machine Learning",
    "Deep Learning",
    "NLP",
    "Data Science",
    # design
    "Figma",
    "Sketch",
    "Adobe XD",
    "Photoshop",
    "Illustrator",
    "Design Systems",
    "Prototyping",
    "User Research",
    "Accessibility",
    "UX",
    "UI",
    "Product Design",
    "Wireframing",
    # sales / ops / analytics
    "Salesforce",
    "HubSpot",
    "SEO",
    "Outbound",
    "Negotiation",
    "Forecasting",
    "Excel",
    "Tableau",
    "Power BI",
    "Jira",
    "Agile",
    "Scrum",
]

# Seniority keywords ranked low -> high; we report the highest present.
SENIORITY = [
    ("intern", "Intern"),
    ("junior", "Junior"),
    ("mid-level", "Mid"),
    ("senior", "Senior"),
    ("staff", "Staff"),
    ("lead", "Lead"),
    ("principal", "Principal"),
    ("manager", "Manager"),
    ("head of", "Head"),
    ("director", "Director"),
    ("vp", "VP"),
    ("chief", "C-level"),
]

_YEARS_RE = re.compile(r"(\d{1,2})\s*\+?\s*(?:years?|yrs?)", re.I)


def _has_skill(text_lower: str, skill_lower: str) -> bool:
    # \w-boundary works for normal words AND special tokens (c++, .net, node.js)
    return re.search(r"(?<!\w)" + re.escape(skill_lower) + r"(?!\w)", text_lower) is not None


def parse_text(text: str) -> dict:
    low = text.lower()
    skills = [s for s in SKILLS if _has_skill(low, s.lower())]

    yrs = [int(m) for m in _YEARS_RE.findall(low) if int(m) <= 50]
    years_experience = max(yrs) if yrs else None

    seniority = None
    for kw, label in SENIORITY:  # last match wins -> highest rank
        if kw in low:
            seniority = label

    return {
        "skills": skills,
        "years_experience": years_experience,
        "seniority": seniority,
    }


@lru_cache(maxsize=512)
def parse_cv(cv_url: str) -> dict:
    """Parse a CV by URL. Cached per URL (CV content is immutable)."""
    if not cv_url:
        return {"skills": [], "years_experience": None, "seniority": None}
    text = extract_text_from_cv(cv_url)
    return parse_text(text or "")
