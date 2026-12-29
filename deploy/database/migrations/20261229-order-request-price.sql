SET SESSION lock_wait_timeout = 5;
SET @order_request_ddl = IF(
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'bladex'
        AND table_name = 'trade_orders' AND column_name = 'request_price'),
    'DO 0',
    'ALTER TABLE `bladex`.`trade_orders` ADD COLUMN `request_price` decimal(26,10) DEFAULT NULL COMMENT ''市价单提交时客户端报价，仅供展示'', ALGORITHM=INSTANT'
);
PREPARE order_request_stmt FROM @order_request_ddl;
EXECUTE order_request_stmt;
DEALLOCATE PREPARE order_request_stmt;
