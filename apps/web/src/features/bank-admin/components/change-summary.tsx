import type { BankChanges } from "@esg/shared";

const CHANGE_LABELS = [
  ["added", "Thêm mới"],
  ["changed", "Có sửa"],
  ["removed", "Đã bỏ"],
] as const;

export function ChangeSummary({
  title,
  changes,
  onSelect,
}: {
  title: string;
  changes: BankChanges;
  onSelect?: (code: string) => void;
}) {
  if (changes.comparedTo === null) {
    return null;
  }
  const empty = CHANGE_LABELS.every(([key]) => changes[key].length === 0);
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {empty ? (
        <p className="text-sm text-muted">Không có câu nào thay đổi.</p>
      ) : (
        <dl className="max-h-40 space-y-1.5 overflow-y-auto text-sm">
          {CHANGE_LABELS.map(([key, label]) =>
            changes[key].length === 0 ? null : (
              <div key={key}>
                <dt className="inline font-medium">
                  {label} ({changes[key].length}):{" "}
                </dt>
                <dd className="inline">
                  {changes[key].map((code) =>
                    onSelect === undefined || key === "removed" ? (
                      <span key={code} className="mr-2">
                        {code}
                      </span>
                    ) : (
                      <button
                        key={code}
                        type="button"
                        className="mr-2 text-primary-700 underline"
                        onClick={() => onSelect(code)}
                      >
                        {code}
                      </button>
                    ),
                  )}
                </dd>
              </div>
            ),
          )}
        </dl>
      )}
    </section>
  );
}
