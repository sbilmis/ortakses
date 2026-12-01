// Adapt sql.js's in-memory SQLite connection to the node:sqlite methods used
// by the real issuer and verifier. Statements are freed after every operation.
export function practiceDatabase(SQL) {
    const db = new SQL.Database()
    return {
        exec: sql => db.run(sql),
        prepare(sql) {
            function rows(args, firstOnly) {
                const statement = db.prepare(sql, args)
                try {
                    if (firstOnly) return statement.step() ? statement.getAsObject() : undefined
                    const results = []
                    while (statement.step()) results.push(statement.getAsObject())
                    return results
                } finally {
                    statement.free()
                }
            }
            return {
                run(...args) {
                    db.run(sql, args)
                    return { changes: db.getRowsModified() }
                },
                get: (...args) => rows(args, true),
                all: (...args) => rows(args, false)
            }
        }
    }
}
