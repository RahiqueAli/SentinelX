// Tokenize once per query, never interpret user text as a regular expression.
export function compileSearch(query) {
  const terms = (query.match(/(?:[^\s"]+|"[^"]*")+/g) || []).map((raw) => {
    const token = raw.replaceAll('"', "").toLowerCase();
    const field =
      /^(-?)(ip|host|actor|kind|origin|id|severity|status|title):(.+)$/.exec(
        token,
      );
    if (!field)
      return (e) =>
        [e.title, e.ip, e.actor, e.host, e.id, e.kind, e.origin].some((v) =>
          String(v).toLowerCase().includes(token),
        );
    const [, exclude, key, value] = field;
    return (e) =>
      (String(e[key] ?? "").toLowerCase() === value) !== Boolean(exclude);
  });
  return (e) => terms.every((test) => test(e));
}
