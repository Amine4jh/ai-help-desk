-- Up Migration
CREATE UNIQUE INDEX categories_name_lower_unique ON categories (lower(name));

-- Down Migration
DROP INDEX categories_name_lower_unique;