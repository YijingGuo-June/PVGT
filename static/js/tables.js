// Per-dataset scores from pvgt/tables/suite.tex in the arXiv Overleaf project.
(function () {
  const DATASETS = ["7 Scenes", "NRGBD", "ETH3D", "DyCheck", "Sintel", "TUM-Dyn."];
  const METRICS = {
    pose: { label: "AUC@3° (%)", decimals: 1, higher: true },
    pose30: { label: "AUC@30° (%)", decimals: 1, higher: true },
    delta: { label: "δ1.25 (%)", decimals: 1, higher: true },
    depth: { label: "AbsRel", decimals: 3, higher: false },
  };
  const ROWS = [
    {
      name: "MapAnything V1.1",
      pose: [14.1, 35.9, 20.4, 2.5, 4.4, 5.8],
      pose30: [78.7, 87.2, 60.9, 60.1, 41.7, 45.5],
      delta: [94.0, 99.2, 98.5, 96.9, 83.4, 94.4],
      depth: [0.059, 0.017, 0.039, 0.052, 0.140, 0.104],
    },
    {
      name: "VGGT-1B",
      pose: [21.0, 76.1, 30.1, 13.1, 20.4, 18.7],
      pose30: [80.9, 96.2, 75.5, 69.9, 55.7, 69.0],
      delta: [92.8, 99.3, 98.7, 92.2, 83.5, 93.2],
      depth: [0.061, 0.011, 0.024, 0.070, 0.143, 0.090],
    },
    {
      name: "π³",
      pose: [23.2, 76.0, 36.8, 26.2, 20.4, 18.8],
      pose30: [83.2, 96.9, 79.2, 78.9, 54.2, 65.3],
      delta: [93.8, 99.3, 99.7, 96.7, 89.1, 96.8],
      depth: [0.056, 0.010, 0.015, 0.046, 0.103, 0.049],
    },
    {
      name: "π⁴",
      pose: [22.4, 74.4, 52.8, 37.6, 21.1, 11.2],
      pose30: [83.6, 96.0, 90.2, 87.1, 60.8, 67.6],
      delta: [93.9, 99.3, 99.8, 97.7, 89.2, 96.5],
      depth: [0.055, 0.012, 0.014, 0.035, 0.110, 0.048],
    },
    {
      name: "DA3-Giant-1.1",
      pose: [28.1, 95.8, 53.7, 54.3, 21.5, 21.9],
      pose30: [84.1, 99.5, 80.9, 90.5, 62.5, 72.2],
      delta: [93.9, 99.4, 99.7, 96.7, 87.8, 94.9],
      depth: [0.056, 0.009, 0.016, 0.050, 0.109, 0.086],
    },
    {
      name: "DAGE",
      pose: [17.9, 65.0, 39.3, 23.4, 21.7, 26.9],
      pose30: [80.4, 95.8, 83.7, 81.3, 62.7, 69.9],
      delta: [93.9, 99.3, 99.8, 97.1, 89.0, 96.4],
      depth: [0.054, 0.012, 0.015, 0.040, 0.105, 0.049],
    },
    {
      name: "VGGT-Ω-416",
      pose: [31.6, 89.5, 53.3, 48.1, 32.8, 23.4],
      pose30: [83.9, 98.7, 90.9, 89.7, 69.8, 72.1],
      delta: [93.3, 99.3, 99.8, 97.5, 90.0, 91.4],
      depth: [0.060, 0.012, 0.014, 0.036, 0.092, 0.165],
    },
    {
      name: "VGGT-Ω-FT",
      pose: [31.5, 87.9, 49.2, 42.8, 31.4, 22.3],
      pose30: [83.8, 98.4, 89.6, 88.5, 66.5, 70.8],
      delta: [93.6, 99.2, 99.7, 96.9, 87.8, 94.0],
      depth: [0.057, 0.011, 0.015, 0.039, 0.115, 0.121],
    },
    {
      name: "PVGT (ours)",
      pose: [34.0, 92.9, 64.1, 55.1, 37.5, 25.5],
      pose30: [84.4, 99.2, 93.9, 91.7, 70.7, 76.1],
      delta: [94.9, 99.5, 99.8, 98.4, 93.3, 97.0],
      depth: [0.048, 0.009, 0.013, 0.031, 0.072, 0.048],
    },
  ];

  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const table = document.getElementById("res-table");
  const tabs = [...document.querySelectorAll("#table-tabs .tab")];

  function marks(values, higher) {
    // Tied displayed values share the same rank.
    const ranked = [...new Set(values)].sort((a, b) => higher ? b - a : a - b);
    return values.map(value => value === ranked[0] ? "b" : value === ranked[1] ? "u" : "");
  }

  function render(kind) {
    const { label, decimals, higher } = METRICS[kind];
    const scale = 10 ** decimals;
    const format = value => (Math.round(value * scale + 1e-6) / scale).toFixed(decimals);
    const grid = ROWS.map(row => {
      const scores = row[kind];
      return [...scores, mean(scores)].map(format);
    });
    const columns = DATASETS.length + 1;
    const colMarks = grid[0].map((_, col) => marks(grid.map(row => row[col]), higher));

    let html = "<thead><tr><th></th><th colspan='3' scope='colgroup' class='grp'>Static</th><th colspan='3' scope='colgroup' class='grp'>Dynamic</th><th></th></tr><tr><th scope='col'>Method</th>";
    html += DATASETS.map(dataset => `<th scope="col">${dataset}</th>`).join("");
    html += "<th scope='col' class='mean'>Mean</th></tr></thead><tbody>";

    ROWS.forEach(({ name }, row) => {
      const ours = name === "PVGT (ours)";
      html += `<tr class="${ours ? "ours" : ""}"><td>${name}</td>`;
      grid[row].forEach((value, col) => {
        const mark = colMarks[col][row];
        const content = mark ? `<${mark}>${value}</${mark}>` : value;
        html += `<td class="${col === columns - 1 ? "mean" : ""}">${content}</td>`;
      });
      html += "</tr>";
    });

    table.setAttribute("aria-label", `VGGT-Ω benchmark suite · ${label}`);
    table.innerHTML = html + "</tbody>";
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const button of tabs) {
        const selected = button === tab;
        button.classList.toggle("active", selected);
        button.setAttribute("aria-pressed", String(selected));
      }
      render(tab.dataset.t);
    });
  }
  render("pose");

  document.getElementById("copy-bib").addEventListener("click", (e) => {
    navigator.clipboard.writeText(document.getElementById("bibtex").textContent);
    e.target.textContent = "Copied";
    setTimeout(() => (e.target.textContent = "Copy"), 1400);
  });
})();
