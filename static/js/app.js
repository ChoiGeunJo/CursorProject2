const charts = {};
let employees = [];
let useApi = false;

function getAssetBase() {
  const script = document.querySelector('script[src*="app.js"]');
  if (!script) return "static/";
  const src = script.getAttribute("src") || "";
  if (src.includes("static/")) return "static/";
  return "";
}

function getDataUrl() {
  return `${getAssetBase()}data/employees.json`;
}

const GRADE_COLORS = { S: "#8b5cf6", A: "#22c55e", B: "#3b82f6", C: "#f59e0b" };
const DEPT_COLORS = ["#2563eb", "#8b5cf6", "#06b6d4", "#22c55e", "#f59e0b", "#ec4899"];

function destroyChart(id) {
  if (charts[id]) {
    charts[id].destroy();
    delete charts[id];
  }
}

function formatSalary(n) {
  return new Intl.NumberFormat("ko-KR").format(n) + "원";
}

function gradeBadge(grade) {
  return `<span class="grade-badge grade-${grade}">${grade}</span>`;
}

function avg(list, key) {
  if (!list.length) return 0;
  return Math.round((list.reduce((s, e) => s + e[key], 0) / list.length) * 100) / 100;
}

function buildSummary(data) {
  const gradeMap = {};
  const deptMap = {};
  data.forEach((e) => {
    gradeMap[e.등급] = (gradeMap[e.등급] || 0) + 1;
    deptMap[e.부서] = deptMap[e.부서] || [];
    deptMap[e.부서].push(e);
  });

  const deptAvgKpi = Object.keys(deptMap)
    .sort()
    .map((dept) => ({
      부서: dept,
      kpi: avg(deptMap[dept], "kpi"),
      프로젝트완수율: avg(deptMap[dept], "프로젝트완수율"),
      mbo: avg(deptMap[dept], "mbo"),
    }));

  return {
    total: data.length,
    avg_kpi: avg(data, "kpi"),
    avg_project: avg(data, "프로젝트완수율"),
    avg_mbo: avg(data, "mbo"),
    avg_competency: avg(data, "역량점수"),
    grade_distribution: Object.keys(gradeMap)
      .sort()
      .map((g) => ({ 등급: g, 인원: gradeMap[g] })),
    dept_distribution: Object.keys(deptMap)
      .sort()
      .map((d) => ({ 부서: d, 인원: deptMap[d].length })),
    dept_avg_kpi: deptAvgKpi,
  };
}

function findEmployeeLocal(q) {
  const query = q.trim();
  let match = employees.find((e) => e.사원번호.toUpperCase() === query.toUpperCase());
  if (!match) match = employees.find((e) => e.이름 === query);
  if (!match) return null;

  const deptList = employees.filter((e) => e.부서 === match.부서);
  const sorted = [...deptList].sort((a, b) => b.kpi - a.kpi);
  const deptRank = sorted.findIndex((e) => e.사원번호 === match.사원번호) + 1;

  return {
    employee: match,
    dept_avg: {
      kpi: avg(deptList, "kpi"),
      프로젝트완수율: avg(deptList, "프로젝트완수율"),
      mbo: avg(deptList, "mbo"),
      역량점수: avg(deptList, "역량점수"),
    },
    company_avg: {
      kpi: avg(employees, "kpi"),
      프로젝트완수율: avg(employees, "프로젝트완수율"),
      mbo: avg(employees, "mbo"),
      역량점수: avg(employees, "역량점수"),
    },
    dept_rank: deptRank,
    dept_total: deptList.length,
  };
}

function filterEmployeesLocal(q, dept) {
  let list = [...employees];
  if (dept) list = list.filter((e) => e.부서 === dept);
  if (q) {
    const query = q.trim().toLowerCase();
    list = list.filter(
      (e) =>
        e.사원번호.toLowerCase().includes(query) ||
        e.이름.toLowerCase().includes(query)
    );
  }
  return list;
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "요청 실패");
  }
  return res.json();
}

async function loadEmployeesData() {
  try {
    const res = await fetch("/api/employees");
    if (res.ok) {
      employees = await res.json();
      useApi = true;
      return;
    }
  } catch {
    /* Live Server 등 정적 환경 */
  }

  const res = await fetch(getDataUrl());
  if (!res.ok) throw new Error("데이터 파일을 불러올 수 없습니다.");
  employees = await res.json();
  useApi = false;
}

async function getSummary() {
  if (useApi) return fetchJSON("/api/summary");
  return buildSummary(employees);
}

async function getEmployee(q) {
  if (useApi) return fetchJSON(`/api/employee/${encodeURIComponent(q)}`);
  const data = findEmployeeLocal(q);
  if (!data) throw new Error("사원을 찾을 수 없습니다.");
  return data;
}

async function getDepartments() {
  if (useApi) return fetchJSON("/api/departments");
  return [...new Set(employees.map((e) => e.부서))].sort();
}

async function getEmployeeList(q, dept) {
  if (useApi) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (dept) params.set("dept", dept);
    return fetchJSON(`/api/employees?${params}`);
  }
  return filterEmployeesLocal(q, dept);
}

// --- Tab navigation ---
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// --- Dashboard ---
async function loadDashboard() {
  const data = await getSummary();

  document.getElementById("summary-stats").innerHTML = `
    <div class="stat-card">
      <div class="label">전체 사원</div>
      <div class="value">${data.total}<span class="unit">명</span></div>
    </div>
    <div class="stat-card">
      <div class="label">평균 KPI 달성도</div>
      <div class="value">${data.avg_kpi}<span class="unit">%</span></div>
    </div>
    <div class="stat-card">
      <div class="label">평균 프로젝트 완수율</div>
      <div class="value">${data.avg_project}<span class="unit">%</span></div>
    </div>
    <div class="stat-card">
      <div class="label">평균 MBO 달성도</div>
      <div class="value">${data.avg_mbo}<span class="unit">%</span></div>
    </div>
    <div class="stat-card">
      <div class="label">평균 역량 점수</div>
      <div class="value">${data.avg_competency}<span class="unit">점</span></div>
    </div>
  `;

  destroyChart("dept-count");
  charts["dept-count"] = new Chart(document.getElementById("chart-dept-count"), {
    type: "bar",
    data: {
      labels: data.dept_distribution.map((d) => d.부서),
      datasets: [{
        label: "인원",
        data: data.dept_distribution.map((d) => d.인원),
        backgroundColor: DEPT_COLORS,
        borderRadius: 6,
      }],
    },
    options: chartOptions("명"),
  });

  destroyChart("grade");
  charts["grade"] = new Chart(document.getElementById("chart-grade"), {
    type: "doughnut",
    data: {
      labels: data.grade_distribution.map((g) => `${g.등급}등급`),
      datasets: [{
        data: data.grade_distribution.map((g) => g.인원),
        backgroundColor: data.grade_distribution.map((g) => GRADE_COLORS[g.등급]),
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "bottom" } },
    },
  });

  destroyChart("dept-kpi");
  charts["dept-kpi"] = new Chart(document.getElementById("chart-dept-kpi"), {
    type: "bar",
    data: {
      labels: data.dept_avg_kpi.map((d) => d.부서),
      datasets: [
        {
          label: "KPI 달성도(%)",
          data: data.dept_avg_kpi.map((d) => d.kpi),
          backgroundColor: "#2563eb",
          borderRadius: 4,
        },
        {
          label: "프로젝트 완수율(%)",
          data: data.dept_avg_kpi.map((d) => d.프로젝트완수율),
          backgroundColor: "#8b5cf6",
          borderRadius: 4,
        },
        {
          label: "MBO 달성도(%)",
          data: data.dept_avg_kpi.map((d) => d.mbo),
          backgroundColor: "#06b6d4",
          borderRadius: 4,
        },
      ],
    },
    options: chartOptions("%"),
  });
}

function chartOptions(unit) {
  return {
    responsive: true,
    plugins: { legend: { position: "top" } },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { callback: (v) => v + unit },
      },
    },
  };
}

// --- My performance ---
async function searchEmployee() {
  const q = document.getElementById("search-input").value.trim();
  if (!q) return;

  const resultEl = document.getElementById("my-result");
  const emptyEl = document.getElementById("my-empty");
  const errorEl = document.getElementById("my-error");

  emptyEl.classList.add("hidden");
  errorEl.classList.add("hidden");

  try {
    const data = await getEmployee(q);
    const e = data.employee;

    resultEl.classList.remove("hidden");

    document.getElementById("profile-card").innerHTML = `
      <div class="profile-info">
        <h2>${e.이름}</h2>
        <div class="profile-meta">${e.사원번호} · ${e.직함} · ${e.부서}</div>
        <div class="profile-meta" style="margin-top:0.5rem">연봉 ${formatSalary(e.연봉)}</div>
        <div class="profile-meta">부서 KPI 순위 ${data.dept_rank}위 / ${data.dept_total}명</div>
      </div>
      <div class="profile-grade">
        <div class="grade-label">성과 평가 등급</div>
        <div class="grade-value">${e.등급}</div>
      </div>
      <div class="profile-stats">
        <div class="profile-stat">
          <div class="ps-label">KPI 달성도</div>
          <div class="ps-value">${e.kpi}%</div>
        </div>
        <div class="profile-stat">
          <div class="ps-label">프로젝트 완수율</div>
          <div class="ps-value">${e.프로젝트완수율}%</div>
        </div>
        <div class="profile-stat">
          <div class="ps-label">MBO 달성도</div>
          <div class="ps-value">${e.mbo}%</div>
        </div>
        <div class="profile-stat">
          <div class="ps-label">역량 평가</div>
          <div class="ps-value">${e.역량점수}점</div>
        </div>
      </div>
    `;

    renderRadar("chart-compare-dept", "나", e, data.dept_avg, "부서 평균");
    renderRadar("chart-compare-company", "나", e, data.company_avg, "전사 평균");

    const metrics = [
      { key: "kpi", label: "KPI 달성도", cls: "kpi", max: 100 },
      { key: "프로젝트완수율", label: "프로젝트 완수율", cls: "project", max: 100 },
      { key: "mbo", label: "MBO 달성도", cls: "mbo", max: 100 },
      { key: "역량점수", label: "역량 평가", cls: "competency", max: 5 },
    ];

    document.getElementById("metric-bars").innerHTML = `
      <h3>성과 지표 상세</h3>
      ${metrics
        .map((m) => {
          const val = e[m.key];
          const pct = m.max === 100 ? val : (val / m.max) * 100;
          const unit = m.max === 100 ? "%" : "점";
          return `
          <div class="bar-item">
            <div class="bar-header">
              <span>${m.label}</span>
              <span><strong>${val}${unit}</strong> (부서 평균 ${data.dept_avg[m.key]}${unit})</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${m.cls}" style="width:${pct}%"></div>
            </div>
          </div>
        `;
        })
        .join("")}
    `;
  } catch {
    resultEl.classList.add("hidden");
    errorEl.classList.remove("hidden");
    document.getElementById("error-msg").textContent =
      `"${q}"에 해당하는 사원을 찾을 수 없습니다.`;
  }
}

function renderRadar(canvasId, myLabel, employee, avg, avgLabel) {
  destroyChart(canvasId);
  const labels = ["KPI", "프로젝트", "MBO", "역량"];
  const myData = [employee.kpi, employee.프로젝트완수율, employee.mbo, employee.역량점수 * 20];
  const avgData = [avg.kpi, avg.프로젝트완수율, avg.mbo, avg.역량점수 * 20];

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "radar",
    data: {
      labels,
      datasets: [
        {
          label: myLabel,
          data: myData,
          backgroundColor: "rgba(37, 99, 235, 0.2)",
          borderColor: "#2563eb",
          pointBackgroundColor: "#2563eb",
        },
        {
          label: avgLabel,
          data: avgData,
          backgroundColor: "rgba(148, 163, 184, 0.15)",
          borderColor: "#94a3b8",
          pointBackgroundColor: "#94a3b8",
        },
      ],
    },
    options: {
      responsive: true,
      scales: {
        r: {
          beginAtZero: true,
          max: 100,
          ticks: { stepSize: 20 },
        },
      },
    },
  });
}

document.getElementById("search-btn").addEventListener("click", searchEmployee);
document.getElementById("search-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") searchEmployee();
});

// --- Employee list ---
async function loadDepartments() {
  const depts = await getDepartments();
  const select = document.getElementById("list-dept");
  depts.forEach((d) => {
    const opt = document.createElement("option");
    opt.value = d;
    opt.textContent = d;
    select.appendChild(opt);
  });
}

async function loadEmployeeList() {
  const q = document.getElementById("list-search").value.trim();
  const dept = document.getElementById("list-dept").value;
  const list = await getEmployeeList(q, dept);
  const tbody = document.getElementById("employee-table");

  tbody.innerHTML = list
    .map(
      (e) => `
    <tr>
      <td>${e.사원번호}</td>
      <td><strong>${e.이름}</strong></td>
      <td>${e.직함}</td>
      <td>${e.부서}</td>
      <td>${e.kpi}%</td>
      <td>${e.프로젝트완수율}%</td>
      <td>${e.mbo}%</td>
      <td>${e.역량점수}</td>
      <td>${gradeBadge(e.등급)}</td>
      <td><button class="btn-sm" data-id="${e.사원번호}">상세</button></td>
    </tr>
  `
    )
    .join("");

  tbody.querySelectorAll(".btn-sm").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelector('[data-tab="my"]').click();
      document.getElementById("search-input").value = btn.dataset.id;
      searchEmployee();
    });
  });
}

document.getElementById("list-search").addEventListener("input", loadEmployeeList);
document.getElementById("list-dept").addEventListener("change", loadEmployeeList);

// --- Init ---
async function init() {
  try {
    await loadEmployeesData();
    await loadDashboard();
    await loadDepartments();
    await loadEmployeeList();
  } catch (err) {
    document.querySelector(".main").innerHTML = `
      <div class="error-state" style="padding:4rem">
        <span class="empty-icon">⚠️</span>
        <p>데이터를 불러오지 못했습니다.</p>
        <p style="margin-top:0.5rem;font-size:0.9rem">${err.message}</p>
        <p style="margin-top:1rem;font-size:0.85rem;color:#64748b">
          Live Server 사용 시 <strong>static/index.html</strong> 파일을 열어주세요.
        </p>
      </div>
    `;
  }
}

init();
