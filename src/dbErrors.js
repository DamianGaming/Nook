// True only when the database API says a function, table or column is missing (an update file was not run, or the API cache is stale).
// Errors a function raises on purpose ("That option does not exist") are not matches, so they are shown as written.
export const isMissingDb = (msg) => /could not find the (function|table)|schema cache|relation "[^"]+" does not exist|column [\w."]+ does not exist|function [\w.]+\([^)]*\) does not exist/i.test(String(msg || ''))
