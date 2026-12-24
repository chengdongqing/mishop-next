ALTER TABLE product_reviews ADD COLUMN visible BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE admin_readers ADD COLUMN can_manage_reviews BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE review_moderation_events (
 id SERIAL PRIMARY KEY, review_id INT NOT NULL, actor_id INT NOT NULL, visible BOOLEAN NOT NULL,
 reason VARCHAR(240) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX moderation_review(review_id,id)
) ENGINE=InnoDB;
