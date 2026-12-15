import type { LearningIssue } from "../types";

export function IssueList({ issues }: { issues: readonly LearningIssue[] }) {
  if (issues.length === 0) {
    return null;
  }
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  return (
    <div className="space-y-3">
      {errors.length > 0 ? (
        <section
          role="alert"
          className="rounded-card border border-[#f0c3bd] bg-danger-50 p-3 text-sm"
        >
          <h3 className="font-semibold">Lỗi cần sửa ({errors.length})</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {errors.slice(0, 50).map((issue, index) => (
              <li key={index}>
                {issue.tab !== "" ? <strong>{issue.tab}</strong> : null}
                {issue.row !== null ? ` dòng ${issue.row}` : ""}
                {issue.tab !== "" ? ": " : ""}
                {issue.message}
              </li>
            ))}
          </ul>
          {errors.length > 50 ? (
            <p className="mt-1 text-xs text-muted">
              Còn {errors.length - 50} lỗi khác, sửa các lỗi trên rồi nhập lại.
            </p>
          ) : null}
        </section>
      ) : null}
      {warnings.length > 0 ? (
        <section className="rounded-card border border-[#ecd9ac] bg-warning-50 p-3 text-sm">
          <h3 className="font-semibold">Lưu ý ({warnings.length})</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {warnings.slice(0, 20).map((issue, index) => (
              <li key={index}>
                {issue.tab !== "" ? <strong>{issue.tab}: </strong> : null}
                {issue.message}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
