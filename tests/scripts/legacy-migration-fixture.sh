# Migration fixtures load the required input-schema SQL from a pinned Git revision.
legacy_schema_revision=617e4eefc48ad5c85cc0a53ad084442348d3bf40

legacy_migration() {
  git show "${legacy_schema_revision}:migrations/$1"
}
