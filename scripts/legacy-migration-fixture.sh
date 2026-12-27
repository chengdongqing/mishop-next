# Only the fixtures that exercise historical transitions use the original SQL.
legacy_schema_revision=617e4eefc48ad5c85cc0a53ad084442348d3bf40

legacy_migration() {
  git show "${legacy_schema_revision}:migrations/$1"
}
