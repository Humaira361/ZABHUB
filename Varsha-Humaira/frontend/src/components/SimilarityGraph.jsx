export default function SimilarityGraph({ items }) {
  if (!items.length) return null;

  return (
    <div style={{ margin: "20px 0", overflowX: "auto" }}>
      <h2 className="ideac-sub">Similarity graph</h2>
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        {items.map((m, i) => {
          const value = Math.min(100, Math.max(0, m.similarity));
          return (
            <div key={i} style={{ flex: 1, minWidth: 80, textAlign: "center" }}>
              <b>{m.similarity}%</b>
              <div style={{ height: 200, display: "flex", alignItems: "flex-end", justifyContent: "center",
                            borderBottom: "1px solid gray", marginTop: 6 }}>
                <div style={{ width: "60%", maxWidth: 60, height: value + "%",
                              background: "#e5533d", borderRadius: "6px 6px 0 0" }} />
              </div>
              <div style={{ fontSize: 12, marginTop: 8, overflowWrap: "anywhere" }}>{m.project_name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}