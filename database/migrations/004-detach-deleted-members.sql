-- Apply to an existing TT Academias database before deploying permanent deletion.
-- Discover constraint names since MySQL and MariaDB generate different names.

SET @member_fk = (
  SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
  WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users'
    AND TABLE_NAME='classes' AND COLUMN_NAME='teacher_id'
);
SET @member_ddl = IF(@member_fk <=> 'fk_class_teacher', 'SELECT 1', CONCAT('ALTER TABLE classes ',
  IF(@member_fk IS NULL,'',CONCAT('DROP FOREIGN KEY `',REPLACE(@member_fk,'`','``'),'`, ')),
  'MODIFY teacher_id CHAR(36) NULL, ADD CONSTRAINT fk_class_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL'));
PREPARE member_stmt FROM @member_ddl;
EXECUTE member_stmt;
DEALLOCATE PREPARE member_stmt;

SET @member_fk = (
  SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
  WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users'
    AND TABLE_NAME='announcements' AND COLUMN_NAME='author_id'
);
SET @member_ddl = IF(@member_fk <=> 'fk_announcement_author', 'SELECT 1', CONCAT('ALTER TABLE announcements ',
  IF(@member_fk IS NULL,'',CONCAT('DROP FOREIGN KEY `',REPLACE(@member_fk,'`','``'),'`, ')),
  'MODIFY author_id CHAR(36) NULL, ADD CONSTRAINT fk_announcement_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL'));
PREPARE member_stmt FROM @member_ddl;
EXECUTE member_stmt;
DEALLOCATE PREPARE member_stmt;

SET @member_fk = (
  SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
  WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='users'
    AND TABLE_NAME='payments' AND COLUMN_NAME='student_id'
);
SET @member_ddl = IF(@member_fk <=> 'fk_payment_student', 'SELECT 1', CONCAT('ALTER TABLE payments ',
  IF(@member_fk IS NULL,'',CONCAT('DROP FOREIGN KEY `',REPLACE(@member_fk,'`','``'),'`, ')),
  'MODIFY student_id CHAR(36) NULL, ADD CONSTRAINT fk_payment_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE SET NULL'));
PREPARE member_stmt FROM @member_ddl;
EXECUTE member_stmt;
DEALLOCATE PREPARE member_stmt;

ALTER TABLE ranking_entries MODIFY dni CHAR(8) NULL;
