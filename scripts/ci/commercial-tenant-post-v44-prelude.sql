-- ONLY the single-writer, freshly bootstrapped disposable CI database.
-- Preserve the complete legacy fixture and all FK checks. Remove the newer
-- EMPTY child and parent before the fixture removes their referenced index.
CREATE TEMPORARY TABLE C0301LegacyPreludeGuard (
    Id INT NOT NULL PRIMARY KEY,
    N BIGINT NOT NULL CHECK (N=0)
);
INSERT INTO C0301LegacyPreludeGuard VALUES
    (1, CASE WHEN DATABASE()='solqaryn_tenant_expand' THEN 0 ELSE 1 END),
    (2, (SELECT COUNT(*) FROM V5CaseFileVersions)),
    (3, (SELECT COUNT(*) FROM V5CaseFileOwnerships));
DROP TABLE V5CaseFileVersions;
DROP TABLE V5CaseFileOwnerships;
DELETE FROM __EFMigrationsHistory
WHERE MigrationId='20261126165100_V44CaseFileOwnershipStore';
DROP TEMPORARY TABLE C0301LegacyPreludeGuard;
-- The real Oracle migrator must recreate both tables and the composite FK.
