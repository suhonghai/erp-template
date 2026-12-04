-- Generic document engine: sample numbering rules
INSERT INTO sys_document_sequence (doc_type, prefix, date_format, seq_length, reset_cycle, current_seq)
VALUES ('PURCHASE_ORDER', 'PO', 'yyyyMMdd', 4, 'DAY', 0),
       ('SALES_ORDER', 'SO', 'yyyyMMdd', 4, 'DAY', 0)
ON CONFLICT (doc_type) DO NOTHING;
