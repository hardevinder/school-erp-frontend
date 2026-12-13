import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Container,
  Row,
  Col,
  Table,
  Button,
  Form,
  Alert,
  Spinner,
  InputGroup,
} from "react-bootstrap";
import api from "../../api";
import { sortReportClasses, summarizeClassRows } from "../../utils/casteGenderSummary";
import "../../pages/CasteGenderReport.css";
import { pdf, Page, Text, View, Document, StyleSheet } from "@react-pdf/renderer";

// ✅ Charts (Recharts)
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  LabelList,
} from "recharts";

const toINR = (n) => (Number(n || 0)).toLocaleString("en-IN");

/* ------------------ CSV DOWNLOAD ------------------ */
const downloadCSV = (filename, rows) => {
  const esc = (v) => {
    if (v == null) return "";
    const s = String(v).replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ------------------------- PDF STYLES ------------------------- */
const styles = StyleSheet.create({
  page: { padding: 10, flexDirection: "column" },
  title: { fontSize: 14, textAlign: "center", marginBottom: 6, fontWeight: "bold" },
  table: { display: "table", width: "auto", borderStyle: "solid", borderWidth: 1 },
  row: { flexDirection: "row" },
  headerCell: { flex: 1, borderWidth: 1, padding: 2, fontSize: 8, textAlign: "center", fontWeight: "bold" },
  cell: { flex: 1, borderWidth: 1, padding: 2, fontSize: 8, textAlign: "center" },
});

/* --------------------- PDF COMPONENT --------------------- */
const PdfDemographicReport = ({ categories, matrix, grandTotal, totalLabel, title }) => (
  <Document>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <Text style={styles.title}>{title}</Text>

      <View style={styles.table}>
        {/* Header Row 1 */}
        <View style={styles.row}>
          <Text style={{ ...styles.headerCell, flex: 2 }}>Classes</Text>
          {categories.map((cat) => (
            <Text key={cat} style={{ ...styles.headerCell, flex: 3 }}>
              {cat} Students
            </Text>
          ))}
          <Text style={{ ...styles.headerCell, flex: 3 }}>Total</Text>
        </View>

        {/* Header Row 2 */}
        <View style={styles.row}>
          <Text style={{ ...styles.headerCell, flex: 2 }}>Class</Text>
          {categories.map((cat) => (
            <React.Fragment key={`${cat}-sub`}>
              <Text style={styles.headerCell}>Boys</Text>
              <Text style={styles.headerCell}>Girls</Text>
              <Text style={styles.headerCell}>Total</Text>
            </React.Fragment>
          ))}
          <Text style={styles.headerCell}>Boys</Text>
          <Text style={styles.headerCell}>Girls</Text>
          <Text style={styles.headerCell}>Total</Text>
        </View>

        {/* Body rows */}
        {matrix.map((r, idx) => (
          <View style={styles.row} key={idx}>
            <Text style={{ ...styles.cell, flex: 2 }}>{r.class_name}</Text>
            {categories.map((cat) => {
              const c = r[cat] || { Boys: 0, Girls: 0, Total: 0 };
              return (
                <React.Fragment key={`${r.class_name}-${cat}`}>
                  <Text style={styles.cell}>{c.Boys}</Text>
                  <Text style={styles.cell}>{c.Girls}</Text>
                  <Text style={styles.cell}>{c.Total}</Text>
                </React.Fragment>
              );
            })}
            <Text style={styles.cell}>{r.Total?.Boys || 0}</Text>
            <Text style={styles.cell}>{r.Total?.Girls || 0}</Text>
            <Text style={styles.cell}>{r.Total?.Total || 0}</Text>
          </View>
        ))}

        {/* Grand Total */}
        {grandTotal && (
          <View style={styles.row}>
            <Text style={{ ...styles.cell, flex: 2, fontWeight: "bold" }}>
              {totalLabel}
            </Text>
            {categories.map((cat) => {
              const c = grandTotal[cat] || { Boys: 0, Girls: 0, Total: 0 };
              return (
                <React.Fragment key={`grand-${cat}`}>
                  <Text style={styles.cell}>{c.Boys}</Text>
                  <Text style={styles.cell}>{c.Girls}</Text>
                  <Text style={styles.cell}>{c.Total}</Text>
                </React.Fragment>
              );
            })}
            <Text style={styles.cell}>{grandTotal.Total?.Boys || 0}</Text>
            <Text style={styles.cell}>{grandTotal.Total?.Girls || 0}</Text>
            <Text style={styles.cell}>{grandTotal.Total?.Total || 0}</Text>
          </View>
        )}
      </View>
    </Page>
  </Document>
);

/* ------------------ CHART HELPERS ------------------ */
// label on each bar (only if >0)
const ValueLabel = (props) => {
  const { x, y, width, value } = props;
  if (!value) return null;
  return (
    <text
      x={x + width / 2}
      y={y - 6}
      textAnchor="middle"
      fontSize={11}
      fill="var(--edb-text)"
    >
      {value}
    </text>
  );
};

// tooltip formatting
const tooltipFormatter = (value) => [toINR(value), "Count"];

const DemographicGenderReport = ({ reportType = "caste" }) => {
  const isReligion = reportType === "religion";
  const subject = isReligion ? "Religion" : "Caste";
  const reportTitle = `Class-wise ${subject} & Gender Report`;
  const defaultCategories = useMemo(() => isReligion ? ["Hindu", "Sikh", "Muslim", "Christian", "Other"] : ["SC", "ST", "OBC", "General"], [isReligion]);
  const [loading, setLoading] = useState(true);
  const [matrix, setMatrix] = useState([]);
  const [missingGenderStudents, setMissingGenderStudents] = useState([]);
  const [sessionName, setSessionName] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [categories, setCategories] = useState(defaultCategories);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  // ✅ toggle view
  const [viewMode, setViewMode] = useState("table"); // "table" | "chart"

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/student-caste-report/caste-gender-report");
      const data = res.data || {};
      const reportMatrix = isReligion ? data.religionMatrix : data.matrix;
      const reportCategories = isReligion ? data.religions : data.categories;
      setMatrix(sortReportClasses(Array.isArray(reportMatrix) ? reportMatrix : []));
      setSessionName(data.session?.name || "");
      setUpdatedAt(new Date());
      setMissingGenderStudents(
        Array.isArray(data.missingGenderStudents) ? data.missingGenderStudents : []
      );
      setCategories(
        Array.isArray(reportCategories) && reportCategories.length
          ? reportCategories
          : defaultCategories
      );
    } catch (e) {
      console.error(e);
      setError(e?.response?.data?.message || "Failed to fetch report");
    } finally {
      setLoading(false);
    }
  }, [isReligion, defaultCategories]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return matrix;
    return matrix.filter((r) => (r.class_name || "").toLowerCase().includes(q));
  }, [matrix, search]);

  const grandTotal = useMemo(() => summarizeClassRows(filtered, categories), [filtered, categories]);
  const totalLabel = search.trim() ? "Total (Matching Classes)" : "Total (All Classes)";
  const totals = grandTotal.Total;
  const unrecorded = Math.max(0, totals.Total - totals.Boys - totals.Girls);
  const percent = (value) => totals.Total ? `${(value / totals.Total * 100).toFixed(1)}%` : "0%";

  const filteredMissingGenderStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return missingGenderStudents.filter((student) =>
      (student.class_name || "").toLowerCase().includes(q)
    );
  }, [missingGenderStudents, search]);

  // ✅ class-wise totals for chart (grouped Boys vs Girls)
  const chartDataTotal = useMemo(() => {
    return filtered.map((r) => ({
      class_name: r.class_name || "",
      Boys: Number(r.Total?.Boys || 0),
      Girls: Number(r.Total?.Girls || 0),
      Total: Number(r.Total?.Total || 0),
    }));
  }, [filtered]);

  // ✅ category-wise totals across filtered classes (grouped Boys vs Girls)
  const chartDataByCategory = useMemo(() => {
    return categories.map((cat) => ({
      category: cat,
      Boys: filtered.reduce((sum, r) => sum + Number(r?.[cat]?.Boys || 0), 0),
      Girls: filtered.reduce((sum, r) => sum + Number(r?.[cat]?.Girls || 0), 0),
      Total: filtered.reduce((sum, r) => sum + Number(r?.[cat]?.Total || 0), 0),
    }));
  }, [filtered, categories]);

  const handlePrint = () => window.print();

  const handleExportCSV = () => {
    const header = ["Class"];
    categories.forEach((cat) => header.push(`${cat} Boys`, `${cat} Girls`, `${cat} Total`));
    header.push("Total Boys", "Total Girls", "Overall Total");

    const rows = [header];
    filtered.forEach((r) => {
      const row = [r.class_name];
      categories.forEach((cat) => {
        const cell = r[cat] || { Boys: 0, Girls: 0, Total: 0 };
        row.push(cell.Boys || 0, cell.Girls || 0, cell.Total || 0);
      });
      row.push(r.Total?.Boys || 0, r.Total?.Girls || 0, r.Total?.Total || 0);
      rows.push(row);
    });

    if (grandTotal) {
      const gt = [totalLabel];
      categories.forEach((cat) => {
        const cell = grandTotal[cat] || { Boys: 0, Girls: 0, Total: 0 };
        gt.push(cell.Boys || 0, cell.Girls || 0, cell.Total || 0);
      });
      gt.push(grandTotal.Total?.Boys || 0, grandTotal.Total?.Girls || 0, grandTotal.Total?.Total || 0);
      rows.push([]);
      rows.push(gt);
    }

    downloadCSV(`${reportType}-gender-report.csv`, rows);
  };

  const handleExportPDF = async () => {
    setExporting(true);
    setExportError("");
    try {
    const doc = (
      <PdfDemographicReport
        categories={categories}
        matrix={filtered}
        grandTotal={grandTotal}
        totalLabel={totalLabel}
        title={reportTitle}
      />
    );
    const blob = await pdf(doc).toBlob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${reportType}-gender-report.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { setExportError("PDF export failed. Please try again."); }
    finally { setExporting(false); }
  };

  return (
    <Container fluid className="caste-report">
      <header className="cgr-header">
        <div className="cgr-title"><span className="cgr-eyebrow"><i className="bi bi-people" /> STUDENT DEMOGRAPHICS</span><h1>{subject} & gender overview</h1><p>Class-wise enrolment, {isReligion ? "religion" : "category"} distribution and gender composition.{sessionName && ` · Session ${sessionName}`}</p></div>
        <div className="cgr-actions">
          <Button variant="outline-secondary" onClick={fetchReport} disabled={loading} aria-label="Refresh report"><i className="bi bi-arrow-clockwise" /></Button>
          <Button variant="outline-secondary" disabled={loading || !!error || !filtered.length} onClick={handlePrint}><i className="bi bi-printer" /> Print</Button>
          <Button variant="outline-primary" disabled={loading || !!error || !filtered.length} onClick={handleExportCSV}><i className="bi bi-filetype-csv" /> CSV</Button>
          <Button variant="primary" disabled={loading || !!error || !filtered.length || exporting} onClick={handleExportPDF}><i className="bi bi-download" /> {exporting ? "Preparing…" : "Export PDF"}</Button>
        </div>
      </header>
      <div className="cgr-toolbar">
        <InputGroup className="cgr-search"><InputGroup.Text><i className="bi bi-search" /></InputGroup.Text><Form.Control aria-label="Search classes" placeholder="Find a class, e.g. Nursery or 10th" value={search} onChange={e => setSearch(e.target.value)} />{search && <Button variant="outline-secondary" onClick={() => setSearch("")}>Clear</Button>}</InputGroup>
        <span className="cgr-scope">{filtered.length} of {matrix.length} classes{search.trim() ? " · Filtered view" : " · All classes"}</span>
        <div className="cgr-view" role="group" aria-label="Report view"><button type="button" aria-pressed={viewMode === "table"} onClick={() => setViewMode("table")}><i className="bi bi-table" /> Table</button><button type="button" aria-pressed={viewMode === "chart"} onClick={() => setViewMode("chart")}><i className="bi bi-bar-chart" /> Charts</button></div>
      </div>
      {exportError && <Alert variant="danger" role="alert">{exportError}</Alert>}
      {!loading && !error && <>
        <section className="cgr-stats" aria-label="Student summary">
          {[
            { label: "Total students", value: totals.Total, icon: "people-fill", note: `Across ${filtered.length} ${search.trim() ? "matching" : "reported"} classes`, tone: "total" },
            { label: "Boys", value: totals.Boys, icon: "person", note: `${percent(totals.Boys)} of students`, tone: "boys" },
            { label: "Girls", value: totals.Girls, icon: "person", note: `${percent(totals.Girls)} of students`, tone: "girls" },
            { label: "Classes", value: filtered.length, icon: "buildings", note: `${filtered.length ? (totals.Total / filtered.length).toFixed(1) : 0} students per class on average`, tone: "classes" },
          ].map(item => <article key={item.label} className={`cgr-stat cgr-stat-${item.tone}`}><div><span>{item.label}</span><strong>{toINR(item.value)}</strong><small>{item.note}</small></div><i className={`bi bi-${item.icon}`} /></article>)}
        </section>
        <section className="cgr-insights" aria-label="Distribution summary">
          <div className="cgr-gender"><div className="cgr-panel-heading"><h2>Gender composition</h2><span>{toINR(totals.Total)} students</span></div>
            <div className="cgr-gender-track" aria-hidden="true"><span className="cgr-boys" style={{ width: percent(totals.Boys) }} /><span className="cgr-girls" style={{ width: percent(totals.Girls) }} /><span className="cgr-unrecorded" style={{ width: percent(unrecorded) }} /></div>
            <div className="cgr-legend"><span><i className="cgr-boys" />Boys <b>{percent(totals.Boys)}</b></span><span><i className="cgr-girls" />Girls <b>{percent(totals.Girls)}</b></span>{unrecorded > 0 && <span><i className="cgr-unrecorded" />Unspecified <b>{toINR(unrecorded)}</b></span>}</div>
            <p>{unrecorded ? "Totals include students without a boys/girls classification. Review the records below." : "Summary reflects the classes currently shown."}</p>
          </div>
          <div className="cgr-categories"><div className="cgr-panel-heading"><h2>{isReligion ? "Religion" : "Category"} distribution</h2><span>Share of students shown</span></div><div className="cgr-category-grid">{categories.map((category, index) => <div key={category} className="cgr-category" style={{ "--category-color": ["#277d70", "#b78336", "#6079bd", "#9973aa", "#75848c"][index % 5] }}><div><span>{category}</span><strong>{toINR(grandTotal[category].Total)}</strong></div><div className="cgr-category-track"><span style={{ width: percent(grandTotal[category].Total) }} /></div><small>{percent(grandTotal[category].Total)} of total</small></div>)}</div></div>
        </section>
        <div className="cgr-detail-heading"><div><h2>Class-wise breakdown</h2><p>{isReligion ? "Religion" : "Category"} counts split by boys and girls. Totals include unspecified gender.</p></div><span>{updatedAt ? `Updated ${updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}</span></div>
      </>}

      {loading && (
        <Row className="mt-4">
          <Col className="text-center">
            <Spinner animation="border" role="status" />
            <div className="mt-2">Loading report…</div>
          </Col>
        </Row>
      )}

      {error && !loading && (
        <Row className="mt-3">
          <Col>
            <Alert variant="danger">{error}</Alert>
          </Col>
        </Row>
      )}

      {!loading && !error && (
        <>
          {filteredMissingGenderStudents.length > 0 && (
            <section className="mt-3" aria-labelledby="missing-gender-heading">
              <Alert variant="warning" className="mb-2">
                <h3 id="missing-gender-heading" className="h6 mb-1">
                  Students with missing gender ({filteredMissingGenderStudents.length})
                </h3>
                These students are included in the report totals, but not in the boys or girls counts.
              </Alert>
              <div style={{ maxHeight: 320, overflowY: "auto" }}>
                <Table striped bordered hover responsive className="mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Class</th>
                      <th scope="col">Admission Number</th>
                      <th scope="col">Student Name</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMissingGenderStudents.map((student) => (
                      <tr key={student.id}>
                        <td>{student.class_name || "—"}</td>
                        <td>{student.admission_number || "—"}</td>
                        <td>{student.name || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            </section>
          )}
          {filtered.length === 0 ? (
            <Row className="mt-3">
              <Col>
                <Alert variant="info">No classes match your search.</Alert>
              </Col>
            </Row>
          ) : viewMode === "table" ? (
            // ===================== TABLE VIEW =====================
            <Row className="mt-3">
              <Col>
                <div className="cgr-table-wrap">
                  <Table hover className="cgr-table">
                    <caption className="visually-hidden">Class-wise {subject.toLowerCase()} and gender counts for the classes shown</caption>
                    <thead>
                      <tr>
                        <th rowSpan={2} className="align-middle text-center">
                          Class
                        </th>
                        {categories.map((cat) => (
                          <th key={cat} colSpan={3} className="text-center">
                            {cat}
                          </th>
                        ))}
                        <th colSpan={3} className="text-center">
                          Total
                        </th>
                      </tr>
                      <tr>
                        {categories.map((cat) => (
                          <React.Fragment key={`${cat}-sub`}>
                            <th className="text-center">Boys</th>
                            <th className="text-center">Girls</th>
                            <th className="text-center">Total</th>
                          </React.Fragment>
                        ))}
                        <th className="text-center">Boys</th>
                        <th className="text-center">Girls</th>
                        <th className="text-center">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((r, idx) => (
                        <tr key={`${r.class_name}-${idx}`}>
                          <td>
                            <strong>{r.class_name}</strong>
                          </td>
                          {categories.map((cat) => {
                            const cell = r[cat] || { Boys: 0, Girls: 0, Total: 0 };
                            return (
                              <React.Fragment key={`${r.class_name}-${cat}`}>
                                <td className="text-end">{toINR(cell.Boys)}</td>
                                <td className="text-end">{toINR(cell.Girls)}</td>
                                <td className="text-end">{toINR(cell.Total)}</td>
                              </React.Fragment>
                            );
                          })}
                          <td className="text-end fw-bold">{toINR(r.Total?.Boys || 0)}</td>
                          <td className="text-end fw-bold">{toINR(r.Total?.Girls || 0)}</td>
                          <td className="text-end fw-bold">{toINR(r.Total?.Total || 0)}</td>
                        </tr>
                      ))}
                    </tbody>

                    {grandTotal && (
                      <tfoot>
                        <tr>
                          <td>
                            <strong>{totalLabel}</strong>
                          </td>
                          {categories.map((cat) => {
                            const cell = grandTotal[cat] || { Boys: 0, Girls: 0, Total: 0 };
                            return (
                              <React.Fragment key={`grand-${cat}`}>
                                <td className="text-end fw-bold">{toINR(cell.Boys)}</td>
                                <td className="text-end fw-bold">{toINR(cell.Girls)}</td>
                                <td className="text-end fw-bold">{toINR(cell.Total)}</td>
                              </React.Fragment>
                            );
                          })}
                          <td className="text-end fw-bold">{toINR(grandTotal.Total?.Boys || 0)}</td>
                          <td className="text-end fw-bold">{toINR(grandTotal.Total?.Girls || 0)}</td>
                          <td className="text-end fw-bold">{toINR(grandTotal.Total?.Total || 0)}</td>
                        </tr>
                      </tfoot>
                    )}
                  </Table>
                </div>
              </Col>
            </Row>
          ) : (
            // ===================== CHART VIEW =====================
            <Row className="mt-3 g-3">
              {/* Class-wise Boys vs Girls */}
              <Col md={12}>
                <div className="cgr-chart-panel">
                  <div className="fw-bold">Class-wise Boys vs Girls</div>
                  <div className="text-muted" style={{ fontSize: 12 }}>
                    Side-by-side bars for comparison (counts on bars)
                  </div>

                  <div style={{ width: "100%", height: 380 }}>
                    <ResponsiveContainer>
                      <BarChart
                        data={chartDataTotal}
                        margin={{ top: 24, right: 20, left: 10, bottom: 60 }}
                        barCategoryGap={18}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey="class_name"
                          angle={-30}
                          textAnchor="end"
                          interval={0}
                          height={70}
                        />
                        <YAxis />
                        <Tooltip formatter={tooltipFormatter} />
                        <Legend />

                        <Bar dataKey="Boys" name="Boys" fill="#5084bd">
                          <LabelList content={<ValueLabel />} />
                        </Bar>

                        <Bar dataKey="Girls" name="Girls" fill="#a779aa">
                          <LabelList content={<ValueLabel />} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Col>

              {/* Category-wise Boys vs Girls (Totals across filtered classes) */}
              <Col md={12}>
                <div className="cgr-chart-panel">
                  <div className="fw-bold">{isReligion ? "Religion" : "Category"}-wise Boys vs Girls</div>
                  <div className="text-muted" style={{ fontSize: 12 }}>
                    Totals across filtered classes (counts on bars)
                  </div>

                  <div style={{ width: "100%", height: 340 }}>
                    <ResponsiveContainer>
                      <BarChart
                        data={chartDataByCategory}
                        margin={{ top: 24, right: 20, left: 10, bottom: 20 }}
                        barCategoryGap={26}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="category" />
                        <YAxis />
                        <Tooltip formatter={tooltipFormatter} />
                        <Legend />

                        <Bar dataKey="Boys" name="Boys" fill="#5084bd">
                          <LabelList content={<ValueLabel />} />
                        </Bar>

                        <Bar dataKey="Girls" name="Girls" fill="#a779aa">
                          <LabelList content={<ValueLabel />} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {grandTotal && (
                    <div className="mt-2 text-muted" style={{ fontSize: 12 }}>
                      {totalLabel}: Boys <b>{toINR(grandTotal.Total?.Boys || 0)}</b>, Girls{" "}
                      <b>{toINR(grandTotal.Total?.Girls || 0)}</b>, Overall{" "}
                      <b>{toINR(grandTotal.Total?.Total || 0)}</b>
                    </div>
                  )}
                </div>
              </Col>
            </Row>
          )}
        </>
      )}
    </Container>
  );
};

export default DemographicGenderReport;
