import { useEffect, useState } from "react";
import { api, type Series } from "./api";

/** Optional series of a project: "Aucune" is always a choice. */
export function SeriesPicker(props: { value: string | undefined; onChange: (id: string | null) => void; disabled?: boolean }) {
  const [series, setSeries] = useState<Series[] | null>(null);

  useEffect(() => {
    api.series().then(setSeries, () => setSeries([]));
  }, []);

  // No series yet: nothing to pick, the Signature page is where they are made.
  if (!series?.length && !props.value) return null;
  return (
    <label className="series-picker">
      <span className="muted">Série</span>
      <select value={props.value ?? ""} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value || null)}>
        <option value="">Aucune</option>
        {series?.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
