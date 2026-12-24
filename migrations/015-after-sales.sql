CREATE TABLE after_sale_requests (
 id SERIAL PRIMARY KEY, order_id INT NOT NULL, user_id INT NOT NULL,
 kind ENUM('refund','return_refund') NOT NULL, state ENUM('requested','return_required','return_sent','refund_pending','rejected','withdrawn') NOT NULL,
 reason VARCHAR(500) NOT NULL, amount DECIMAL(19,2) NOT NULL,
 response VARCHAR(500), express_company VARCHAR(100), express_number VARCHAR(100),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX after_sale_order(order_id,id), INDEX after_sale_state(state,id)
) ENGINE=InnoDB;
CREATE TABLE after_sale_events (
 id SERIAL PRIMARY KEY,request_id INT NOT NULL,actor_id INT NOT NULL,actor_type ENUM('customer','admin') NOT NULL,
 previous VARCHAR(32),next VARCHAR(32) NOT NULL,note VARCHAR(500),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX after_sale_events_request(request_id,id)
) ENGINE=InnoDB;
