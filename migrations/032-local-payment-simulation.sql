-- Explicit isolated local simulation state; no historical row changes.
ALTER TABLE payment_attempts MODIFY COLUMN state ENUM('creating','pending','closing','closed','paid','refunded','review','simulated') NOT NULL;
