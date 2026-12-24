CREATE TABLE admin_readers (
  user_id INT PRIMARY KEY,
  CONSTRAINT admin_reader_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
