"""엑셀 데이터를 static/data/employees.json 으로보냅니다."""
import json
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent
df = pd.read_excel(BASE / "성과급데이터.xlsx")

rows = []
for _, row in df.iterrows():
    rows.append(
        {
            "사원번호": row["사원번호"],
            "이름": row["이름"],
            "직함": row["직함"],
            "부서": row["부서"],
            "연봉": int(row["연봉(원)"]),
            "kpi": round(float(row["KPI 달성도(%)"]), 2),
            "프로젝트완수율": round(float(row["프로젝트 완수율(%)"]), 2),
            "mbo": round(float(row["MBO 목표 달성도(%)"]), 2),
            "역량점수": round(float(row["역량 평가 점수"]), 2),
            "등급": row["성과 평가 등급"],
        }
    )

out = BASE / "static" / "data" / "employees.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"저장 완료: {out} ({len(rows)}명)")
