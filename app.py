from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "성과급데이터.xlsx"
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="성과급 포털")
app.mount("/css", StaticFiles(directory=STATIC_DIR / "css"), name="css")
app.mount("/js", StaticFiles(directory=STATIC_DIR / "js"), name="js")
app.mount("/data", StaticFiles(directory=STATIC_DIR / "data"), name="data")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

_df: pd.DataFrame | None = None


def load_data() -> pd.DataFrame:
    global _df
    if _df is None:
        _df = pd.read_excel(DATA_FILE)
    return _df


def row_to_dict(row: pd.Series) -> dict:
    return {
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


@app.get("/")
async def index():
    return FileResponse(BASE_DIR / "index.html")


@app.get("/api/summary")
async def summary():
    df = load_data()
    grade_counts = df["성과 평가 등급"].value_counts().sort_index()
    dept_counts = df["부서"].value_counts().sort_index()
    return {
        "total": len(df),
        "avg_kpi": round(df["KPI 달성도(%)"].mean(), 2),
        "avg_project": round(df["프로젝트 완수율(%)"].mean(), 2),
        "avg_mbo": round(df["MBO 목표 달성도(%)"].mean(), 2),
        "avg_competency": round(df["역량 평가 점수"].mean(), 2),
        "grade_distribution": [
            {"등급": g, "인원": int(c)} for g, c in grade_counts.items()
        ],
        "dept_distribution": [
            {"부서": d, "인원": int(c)} for d, c in dept_counts.items()
        ],
        "dept_avg_kpi": [
            {
                "부서": dept,
                "kpi": round(g["KPI 달성도(%)"].mean(), 2),
                "프로젝트완수율": round(g["프로젝트 완수율(%)"].mean(), 2),
                "mbo": round(g["MBO 목표 달성도(%)"].mean(), 2),
            }
            for dept, g in df.groupby("부서")
        ],
    }


@app.get("/api/employees")
async def employees(
    q: str | None = Query(None, description="사원번호 또는 이름 검색"),
    dept: str | None = Query(None, description="부서 필터"),
):
    df = load_data()
    if dept:
        df = df[df["부서"] == dept]
    if q:
        q = q.strip()
        mask = df["사원번호"].str.contains(q, case=False, na=False) | df[
            "이름"
        ].str.contains(q, case=False, na=False)
        df = df[mask]
    return [row_to_dict(row) for _, row in df.iterrows()]


@app.get("/api/employee/{emp_id}")
async def employee(emp_id: str):
    df = load_data()
    match = df[df["사원번호"] == emp_id.upper()]
    if match.empty:
        match = df[df["이름"] == emp_id]
    if match.empty:
        raise HTTPException(status_code=404, detail="사원을 찾을 수 없습니다.")

    row = match.iloc[0]
    dept = row["부서"]
    dept_df = df[df["부서"] == dept]

    return {
        "employee": row_to_dict(row),
        "dept_avg": {
            "kpi": round(dept_df["KPI 달성도(%)"].mean(), 2),
            "프로젝트완수율": round(dept_df["프로젝트 완수율(%)"].mean(), 2),
            "mbo": round(dept_df["MBO 목표 달성도(%)"].mean(), 2),
            "역량점수": round(dept_df["역량 평가 점수"].mean(), 2),
        },
        "company_avg": {
            "kpi": round(df["KPI 달성도(%)"].mean(), 2),
            "프로젝트완수율": round(df["프로젝트 완수율(%)"].mean(), 2),
            "mbo": round(df["MBO 목표 달성도(%)"].mean(), 2),
            "역량점수": round(df["역량 평가 점수"].mean(), 2),
        },
        "dept_rank": int(
            dept_df["KPI 달성도(%)"].rank(ascending=False, method="min")[
                dept_df["사원번호"] == row["사원번호"]
            ].iloc[0]
        ),
        "dept_total": len(dept_df),
    }


@app.get("/api/departments")
async def departments():
    df = load_data()
    return sorted(df["부서"].unique().tolist())


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
