/** Shared transport ceiling; the archive reader still verifies every ZIP entry and digest. */
export const maxDesignArchiveMiB = 100;
export const maxDesignArchiveBytes = maxDesignArchiveMiB * 1024 * 1024;
