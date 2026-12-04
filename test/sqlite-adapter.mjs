// node:sqlite adapter for the domain Db interface (see the contract comment at the top of src/domain/runtime.ts).
import { DatabaseSync } from "node:sqlite";

export function memoryDb() {
  const db = new DatabaseSync(":memory:");
  const lastIdStmt = db.prepare("SELECT last_insert_rowid() AS id");
  return {
    raw: db,
    all(sql, ...params) {
      return db.prepare(sql).all(...params).map((r) => ({ ...r }));
    },
    run(sql, ...params) {
      const r = db.prepare(sql).run(...params);
      return { lastId: Number(lastIdStmt.get().id), changes: Number(r.changes) };
    },
  };
}
