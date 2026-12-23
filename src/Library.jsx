import React, { useState } from "react";
import { Bookmark, Download, Search, Trash2 } from "lucide-react";

export function BookmarkForm({ save, event }) {
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="hunt-note">
      <label>
        Shared bookmark note
        <input
          maxLength={240}
          value={note}
          placeholder="Why is this event important?"
          onChange={(e) => {
            setNote(e.target.value);
            setMessage("");
          }}
        />
      </label>
      <button
        className="link"
        disabled={!note.trim() || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await save({ event: event.id, name: note.trim() });
            setNote("");
            setMessage("Saved in Event logs and Incidents.");
          } catch (e) {
            setMessage(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Bookmark size={15} /> Bookmark event
      </button>
      <span role="status">{message}</span>
    </div>
  );
}
function download(items) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(items, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "sentinelx-events-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Library({
  entries,
  save,
  remove,
  apply,
  open,
  edit,
  criteria,
  items,
  reset,
  portable,
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(null);
  async function run(fn) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="hunt">
      <div className="hunt-row">
        <details className="grow">
          <summary>Search syntax</summary>
          <p>
            Combine exact field matches with spaces. Use quotes for phrases and
            a minus sign to exclude a field. Example:{" "}
            <code>kind:failure -host:lab</code>
          </p>
          <p>
            Fields: ip, host, actor, kind, origin, id, severity, status, title.
          </p>
        </details>
        <button className="link" onClick={reset}>
          Clear filters
        </button>
        <button
          className="link"
          disabled={!items.length}
          onClick={() => download(items)}
        >
          <Download size={14} /> Export {items.length} JSON
        </button>
      </div>
      {!portable && (
        <details className="shelf">
          <summary>Saved searches &amp; bookmarks ({entries.length})</summary>
          <p>
            Shared with the workspace.{" "}
            {edit
              ? "Bookmark an event from its details."
              : "Only analysts can save or remove entries."}
          </p>
          {edit && (
            <form
              className="hunt-row"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await save({ name: name.trim(), criteria });
                  setName("");
                  setMessage("Search saved.");
                });
              }}
            >
              <input
                aria-label="Search name"
                placeholder="Name this search"
                value={name}
                maxLength={70}
                onChange={(e) => setName(e.target.value)}
              />
              <button className="btn" disabled={!name.trim() || busy}>
                Save current search
              </button>
            </form>
          )}
          <span role="status">{message}</span>
          <div className="hunt-entries">
            {entries.map((x) => (
              <div key={x.id} className="hunt-row">
                <button
                  className="hunt-entry"
                  onClick={() =>
                    x.criteria ? apply(x.criteria) : open(x.event)
                  }
                >
                  {x.criteria ? <Search size={16} /> : <Bookmark size={16} />}
                  <span>
                    {x.name}
                    <small>
                      {x.criteria
                        ? [
                            x.criteria.page === 2 ? "Incidents" : "Event logs",
                            x.criteria.q,
                            x.criteria.severity,
                            x.criteria.status,
                            "Last " + x.criteria.hours + "h",
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : "#" +
                          x.event.id +
                          " · " +
                          x.event.title +
                          " · " +
                          new Date(+x.event.ts).toLocaleString()}
                    </small>
                  </span>
                </button>
                {edit &&
                  (confirm === x.id ? (
                    <>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await remove(x.id);
                            setConfirm(null);
                          })
                        }
                      >
                        Confirm removal
                      </button>
                      <button onClick={() => setConfirm(null)}>Cancel</button>
                    </>
                  ) : (
                    <button
                      aria-label={"Remove " + x.name}
                      onClick={() => setConfirm(x.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
