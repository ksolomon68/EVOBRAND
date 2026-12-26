const BRAND_CYAN = '#22C8E5';
const BRAND_BLUE = '#003258';
const BRAND_BLACK = '#04080f';

const SEVERITY_BADGE = {
  Critical: 'background:#fee2e2;color:#dc2626',
  Serious: 'background:#ffedd5;color:#ea580c',
  Moderate: 'background:#fef9c3;color:#ca8a04',
  Minor: 'background:#f1f5f9;color:#64748b',
};

const RISK_BADGE = {
  Low: 'background:#dcfce7;color:#16a34a',
  Moderate: 'background:#fef9c3;color:#ca8a04',
  High: 'background:#ffedd5;color:#ea580c',
  Critical: 'background:#fee2e2;color:#dc2626',
};

// Report text includes page markup (Lighthouse titles like "`<td>` elements…"
// and element snippets), so every value is escaped before it goes in the HTML.
const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Same rules as AccessibilityResults: a missing score stays missing rather
// than being replaced with a made-up one.
function normalizePDFReport(report) {
  const score = report.overall_score === null || report.overall_score === undefined || !Number.isFinite(Number(report.overall_score))
    ? null
    : Number(report.overall_score);
  const pourEntries = report.pour && typeof report.pour === 'object' ? Object.values(report.pour) : [];
  return {
    ...report,
    overall_score: score,
    grade: score === null ? null : report.grade || null,
    remediation_priority: report.remediation_priority || null,
    headline: report.headline || '',
    pour: pourEntries,
    critical_issues: Array.isArray(report.critical_issues) ? report.critical_issues : [],
    quick_wins: Array.isArray(report.quick_wins) ? report.quick_wins : [],
    roadmap: Array.isArray(report.roadmap) ? report.roadmap : [],
    evobrand_support: Array.isArray(report.evobrand_support) ? report.evobrand_support.filter((item) => typeof item === 'string') : [],
    disclaimer: report.disclaimer || 'This report is based on an automated scan and is not a substitute for a full manual WCAG audit or legal advice.',
    cta: report.cta || 'Ready to make your site accessible to everyone?',
    scan_meta: report.scan_meta || null,
  };
}

function scanSummary(meta) {
  if (!meta) return '';
  const basis = meta.basis === 'lighthouse'
    ? `Google Lighthouse${meta.lighthouse_version ? ` ${meta.lighthouse_version}` : ''} · ${meta.device || 'mobile'}`
    : meta.basis === 'html' ? 'Basic HTML checks only' : 'Scan did not complete';
  const when = meta.scanned_at ? new Date(meta.scanned_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  return [`Page scanned: ${meta.scanned_url || meta.requested_url}`, basis, when].filter(Boolean).join(' · ');
}

function buildPourBars(pour) {
  return pour.map((cat) => {
    const measured = typeof cat.score === 'number';
    const pct = measured ? Math.min(100, Math.max(0, cat.score)) : 0;
    const barColor = pct >= 75 ? '#22d3a0' : pct >= 50 ? BRAND_CYAN : '#f59e0b';
    const counts = measured && cat.total ? `<span style="font-size:11px;color:#64748b;font-weight:500;margin-left:8px;">${cat.passed} of ${cat.total} checks passed</span>` : '';
    return `
      <div style="margin-bottom:20px;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
          <span style="font-size:13px;font-weight:600;color:#1e293b;">${esc(cat.label)}${counts}</span>
          <span style="font-size:18px;font-weight:800;color:${BRAND_BLUE};">${measured ? pct : '—'}</span>
        </div>
        <div style="height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
          <div style="height:8px;background:${barColor};border-radius:99px;width:${pct}%;"></div>
        </div>
        <p style="font-size:11px;color:#64748b;margin-top:4px;">${esc(cat.insight)}</p>
      </div>
    `;
  }).join('');
}

function buildPrintHTML(rawReport, businessName, date) {
  const report = normalizePDFReport(rawReport);
  const gradeColor = report.grade === 'A' ? '#22d3a0'
    : report.grade === 'B' ? '#4ade80'
    : report.grade === 'C' ? '#facc15'
    : report.grade === 'D' ? '#fb923c'
    : '#f87171';
  const gradeLabel = { A: 'Excellent', B: 'Good', C: 'Average', D: 'Needs Work', F: 'Critical' }[report.grade] || '';
  const riskStyle = RISK_BADGE[report.remediation_priority] || RISK_BADGE.Moderate;

  const issueCards = report.critical_issues.map((issue) => {
    const sevStyle = SEVERITY_BADGE[issue.severity] || SEVERITY_BADGE.Moderate;
    return `
      <div style="background:white;border-radius:12px;padding:20px 24px;margin-bottom:16px;border:1px solid #e2e8f0;border-left:4px solid ${BRAND_CYAN};break-inside:avoid;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:8px;">
          <div style="font-size:15px;font-weight:700;color:${BRAND_BLUE};">${esc(issue.title)}</div>
          <span style="font-size:10px;font-weight:700;${sevStyle};padding:3px 10px;border-radius:99px;white-space:nowrap;">${esc(issue.severity)}</span>
        </div>
        ${issue.wcag ? `<div style="font-size:11px;color:${BRAND_CYAN};font-family:monospace;margin-bottom:8px;">${issue.wcag_failure === false ? '' : 'WCAG '}${esc(issue.wcag)}</div>` : ''}
        ${issue.verification_required ? '<p style="font-size:11px;color:#92400e;margin-bottom:8px;">Potential issue from raw HTML — verify on the rendered page.</p>' : ''}
        <div style="font-size:12px;color:#4b5563;line-height:1.7;margin-bottom:8px;">${esc(issue.detail)}</div>
        <div style="font-size:12px;color:#374151;line-height:1.7;"><strong>Fix:</strong> ${esc(issue.fix)}</div>
        ${(issue.examples || []).length ? `<div style="margin-top:10px;font-size:10px;color:#64748b;">Example${issue.examples.length > 1 ? 's' : ''} from the page:</div>
        ${issue.examples.map((ex) => `<div style="font-family:monospace;font-size:10px;color:#334155;background:#f1f5f9;border-radius:6px;padding:6px 8px;margin-top:4px;word-break:break-all;">${esc(ex)}</div>`).join('')}` : ''}
      </div>
    `;
  }).join('');

  const quickWinsList = report.quick_wins.map((w) => `
    <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:12px;">
      <div style="flex-shrink:0;width:20px;height:20px;border-radius:50%;background:#dcfce7;display:flex;align-items:center;justify-content:center;margin-top:1px;">
        <span style="color:#16a34a;font-size:11px;font-weight:700;">✓</span>
      </div>
      <span style="font-size:13px;color:#374151;line-height:1.6;">${esc(w)}</span>
    </div>
  `).join('');

  const roadmapCards = report.roadmap.map((phase) => `
    <div style="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin-bottom:14px;break-inside:avoid;">
      <div style="font-size:10px;font-weight:700;color:${BRAND_CYAN};text-transform:uppercase;letter-spacing:1.5px;margin-bottom:4px;">${esc(phase.phase)}</div>
      <div style="font-size:15px;font-weight:700;color:${BRAND_BLUE};margin-bottom:10px;">${esc(phase.focus)}</div>
      <ul>${(phase.actions || []).map((a) => `<li style="font-size:12px;color:#4b5563;line-height:1.9;">• ${esc(a)}</li>`).join('')}</ul>
    </div>
  `).join('');

  const pourBars = buildPourBars(report.pour);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>EVOBRAND Accessibility Report: ${esc(businessName)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@600;700&family=Inter:wght@400;500;600;700;900&display=swap');
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Inter', Arial, sans-serif; color: #111827; background: white; }
    .cover { background: ${BRAND_BLACK}; color: white; min-height: 100vh; display: flex; flex-direction: column; page-break-after: always; position: relative; overflow: hidden; }
    .cover-accent { position: absolute; top: -120px; right: -120px; width: 500px; height: 500px; border-radius: 50%; background: radial-gradient(circle, rgba(34,200,229,0.12) 0%, transparent 70%); pointer-events: none; }
    .cover-inner { padding: 56px 56px 40px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; position: relative; z-index: 1; }
    .cover-logo-img { height: 40px; margin-bottom: 60px; display: block; }
    .cover-eyebrow { font-size: 10px; color: ${BRAND_CYAN}; letter-spacing: 3px; text-transform: uppercase; font-weight: 600; margin-bottom: 12px; }
    .cover-business { font-family: 'Rajdhani', sans-serif; font-size: 44px; color: white; font-weight: 700; line-height: 1.05; max-width: 520px; }
    .cover-date { font-size: 12px; color: rgba(255,255,255,0.35); margin-top: 10px; }
    .cover-score-row { display: flex; align-items: stretch; gap: 16px; margin-top: 48px; flex-wrap: wrap; }
    .score-card { background: ${BRAND_BLUE}; border-radius: 16px; padding: 28px 32px; flex: 1; min-width: 200px; display: flex; flex-direction: column; justify-content: center; }
    .score-card-label { font-size: 9px; color: rgba(255,255,255,0.4); letter-spacing: 2.5px; text-transform: uppercase; margin-bottom: 8px; }
    .big-score { font-family: 'Rajdhani', sans-serif; font-size: 72px; color: ${BRAND_CYAN}; font-weight: 700; line-height: 1; }
    .grade-card { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 28px 32px; display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 120px; }
    .grade-ring { width: 70px; height: 70px; border-radius: 50%; border: 3px solid ${gradeColor}; display: flex; align-items: center; justify-content: center; margin-bottom: 8px; }
    .grade-letter { font-family: 'Rajdhani', sans-serif; font-size: 34px; color: ${gradeColor}; font-weight: 700; line-height: 1; }
    .grade-sub { font-size: 10px; color: rgba(255,255,255,0.35); letter-spacing: 1px; text-transform: uppercase; }
    .risk-card { border-radius: 16px; padding: 28px 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 140px; ${riskStyle}; }
    .risk-label { font-size: 10px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.7; margin-bottom: 6px; }
    .risk-value { font-family: 'Rajdhani', sans-serif; font-size: 24px; font-weight: 700; }
    .cover-headline { font-size: 14px; color: rgba(255,255,255,0.6); margin-top: 24px; line-height: 1.7; max-width: 540px; font-style: italic; }
    .cover-footer { font-size: 10px; color: rgba(255,255,255,0.2); border-top: 1px solid rgba(255,255,255,0.07); padding-top: 16px; }
    .page { padding: 52px 56px; page-break-before: always; }
    .page-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 36px; padding-bottom: 16px; border-bottom: 2px solid #f1f5f9; }
    .page-logo { height: 40px; padding: 7px 12px; border-radius: 6px; background: ${BRAND_BLACK}; }
    .page-title { font-family: 'Rajdhani', sans-serif; font-size: 24px; font-weight: 700; color: ${BRAND_BLUE}; }
    .section-label { font-size: 9px; font-weight: 700; color: ${BRAND_CYAN}; letter-spacing: 2.5px; text-transform: uppercase; margin-bottom: 6px; }
    .section-heading { font-family: 'Rajdhani', sans-serif; font-size: 20px; font-weight: 700; color: ${BRAND_BLUE}; margin-bottom: 20px; }
    ul { list-style: none; }
    .disclaimer { margin-top: 24px; padding: 16px 20px; background: #f8fafc; border-radius: 10px; font-size: 11px; color: #64748b; line-height: 1.6; }
    .cta-page { background: linear-gradient(135deg, ${BRAND_BLACK} 0%, ${BRAND_BLUE} 100%); color: white; padding: 80px 60px; text-align: center; min-height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; page-break-before: always; }
    .cta-eyebrow { font-size: 10px; color: ${BRAND_CYAN}; letter-spacing: 3px; text-transform: uppercase; font-weight: 600; margin-bottom: 16px; }
    .cta-title { font-family: 'Rajdhani', sans-serif; font-size: 36px; color: white; margin-bottom: 20px; line-height: 1.2; }
    .cta-text { font-size: 15px; color: rgba(255,255,255,0.7); line-height: 1.8; max-width: 480px; margin-bottom: 36px; }
    .cta-pill { display: inline-block; background: ${BRAND_CYAN}; color: ${BRAND_BLUE}; font-family: 'Rajdhani', sans-serif; font-size: 18px; font-weight: 700; padding: 12px 32px; border-radius: 99px; margin-bottom: 36px; }
    .cta-contact { font-size: 11px; color: rgba(255,255,255,0.3); line-height: 1.8; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .page { page-break-before: always; } }
  </style>
</head>
<body>

  <div class="cover">
    <div class="cover-accent"></div>
    <div class="cover-inner">
      <div>
        <img class="cover-logo-img" src="${window.location.origin}/logo.png?v=2027" alt="EVOBRAND" onerror="this.style.display='none'" />
        <div class="cover-eyebrow">Accessibility Report · Confidential</div>
        <div class="cover-business">${esc(businessName)}</div>
        <div class="cover-date">Generated ${esc(date)}</div>
        <div class="cover-date">${esc(scanSummary(report.scan_meta))}</div>
        ${report.overall_score !== null ? `<div class="cover-score-row">
          <div class="score-card">
            <div class="score-card-label">Lighthouse Automated Score</div>
            <div class="big-score">${report.overall_score}<span style="font-size:28px;color:rgba(34,200,229,0.5)">/100</span></div>
          </div>
          ${report.grade ? `<div class="grade-card">
            <div class="grade-ring"><span class="grade-letter">${esc(report.grade)}</span></div>
            <div class="grade-sub">${gradeLabel}</div>
          </div>` : ''}
          ${report.remediation_priority ? `<div class="risk-card">
            <div class="risk-label">Remediation Priority</div>
            <div class="risk-value">${esc(report.remediation_priority)}</div>
          </div>` : ''}
        </div>` : `<div class="cover-score-row"><div class="score-card"><div class="score-card-label">Accessibility Score</div><div style="font-size:18px;color:white;font-weight:600;">Not scored</div></div></div>`}
        ${report.headline ? `<div class="cover-headline">${esc(report.headline)}</div>` : ''}
      </div>
      <div class="cover-footer">Confidential · EVOBRAND Concepts · evobrand.net</div>
    </div>
  </div>

  <div class="page">
    <div class="page-header">
      <div class="page-title">Automated Checks by Principle</div>
      <img class="page-logo" src="${window.location.origin}/logo.png?v=2027" alt="EVOBRAND" onerror="this.style.display='none'" />
    </div>
    <div class="section-label">Score by POUR Principle</div>
    <div class="disclaimer">${esc(report.disclaimer)}${report.scan_meta?.checks_not_completed?.length ? `<p>Checks that could not complete: ${esc(report.scan_meta.checks_not_completed.join('; '))}. These require review.</p>` : ''}</div>
    <div style="margin-top:8px;">${pourBars || '<p style="font-size:12px;color:#64748b;">Not measured for this scan.</p>'}</div>
  </div>

  ${issueCards ? `
  <div class="page">
    <div class="page-header">
      <div class="page-title">Issues Found</div>
      <img class="page-logo" src="${window.location.origin}/logo.png?v=2027" alt="EVOBRAND" onerror="this.style.display='none'" />
    </div>
    <div class="section-label">Evidence-Based Findings</div>
    <div style="margin-top:16px;">${issueCards}</div>
  </div>` : ''}

  <div class="page">
    <div class="page-header">
      <div class="page-title">Quick Wins &amp; Roadmap</div>
      <img class="page-logo" src="${window.location.origin}/logo.png?v=2027" alt="EVOBRAND" onerror="this.style.display='none'" />
    </div>
    ${quickWinsList ? `<div class="section-label">Quick Wins</div><div style="margin-bottom:28px;">${quickWinsList}</div>` : ''}
    ${roadmapCards ? `<div class="section-label">Suggested Remediation Plan</div><div style="margin-top:12px;">${roadmapCards}</div>` : ''}
    <div class="disclaimer">${esc(report.disclaimer)}</div>
  </div>

  ${report.evobrand_support.length ? `<div class="page"><div class="page-header"><div class="page-title">How EVOBRAND Can Help</div></div><p style="font-size:13px;line-height:1.7;margin-bottom:16px;">Bring your report to a strategy call to review the evidence, agree on scope, and discuss practical website improvements.</p><ul>${report.evobrand_support.map((item) => `<li style="font-size:13px;line-height:1.8;margin-bottom:12px;">• ${esc(item)}</li>`).join('')}</ul><a href="https://evobrandconcepts.com/book-consultation">Discuss your website improvements</a></div>` : ''}
  <div class="cta-page">
    <div class="cta-eyebrow">Next Steps</div>
    <div class="cta-title">Make Your Site<br/>Accessible to Everyone</div>
    <div class="cta-text">${esc(report.cta)}</div>
    <a class="cta-pill" href="https://evobrandconcepts.com/book-consultation">Book a Free Strategy Call</a>
    <div class="cta-contact">
      Keisha Solomon · CEO, EVOBRAND Concepts<br/>
      info@evobrand.net
    </div>
  </div>

</body>
</html>`;
}

export const downloadAccessibilityPDF = (report, businessName) => {
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const html = buildPrintHTML(report, businessName, date);
  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (!printWindow) {
    alert('Please allow popups to download the PDF report.');
    return;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.onload = () => {
    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 500);
  };
};

export default null;
