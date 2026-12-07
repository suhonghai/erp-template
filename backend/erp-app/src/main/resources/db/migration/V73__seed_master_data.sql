-- Seed baseline master data so a freshly cloned template already has usable catalogs.

-- Units of measure
INSERT INTO sys_md_unit (unit_code, unit_name, status) VALUES
    ('PCS', '个',  '1'),
    ('KG',  '千克', '1'),
    ('M',   '米',  '1'),
    ('CTN', '箱',  '1')
ON CONFLICT (unit_code) DO NOTHING;

-- Currencies
INSERT INTO sys_md_currency (currency_code, currency_name, symbol, exchange_rate, status) VALUES
    ('CNY', '人民币', '¥', 1,    '1'),
    ('USD', '美元',   '$', 7.1,  '1')
ON CONFLICT (currency_code) DO NOTHING;

-- Warehouses
INSERT INTO sys_md_warehouse (warehouse_code, warehouse_name, address, manager, phone, status, remark) VALUES
    ('MAIN', '主仓库', NULL, NULL, NULL, '1', '示例数据')
ON CONFLICT (warehouse_code) DO NOTHING;

-- Items / materials (sample data only)
INSERT INTO sys_md_item (item_code, item_name, category, unit, spec, price, tax_rate, barcode, status, remark) VALUES
    ('ITEM-0001', '示例商品A', '示例分类', 'PCS', '标准装', 99.00,  0.1300, '6900000000001', '1', '示例数据'),
    ('ITEM-0002', '示例商品B', '示例分类', 'KG',  '散装',   25.50,  0.1300, '6900000000002', '1', '示例数据'),
    ('ITEM-0003', '示例商品C', '其他分类', 'CTN', '整箱',   120.00, 0.0600, '6900000000003', '1', '示例数据')
ON CONFLICT (item_code) DO NOTHING;

-- Partners: customers and suppliers (sample data only)
INSERT INTO sys_md_partner (partner_code, partner_name, partner_type, contact, phone, email, address, tax_no, credit_limit, status, remark) VALUES
    ('CUST-0001', '示例客户甲', 'C', '张三', '021-00000001', 'customer1@example.com', '示例地址 1 号', '91310000MA1EXAMPLE01', 100000.00, '1', '示例数据'),
    ('SUPP-0001', '示例供应商乙', 'S', '李四', '021-00000002', 'supplier1@example.com', '示例地址 2 号', '91310000MA1EXAMPLE02', 50000.00,  '1', '示例数据')
ON CONFLICT (partner_code) DO NOTHING;
