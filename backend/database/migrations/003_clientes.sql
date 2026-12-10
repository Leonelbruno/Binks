CREATE TABLE customer (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES business (id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  address_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT customer_business_id_id_key UNIQUE (business_id, id),
  CONSTRAINT customer_business_id_phone_key UNIQUE (business_id, phone),
  CONSTRAINT customer_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT customer_phone_format CHECK (phone ~ '^[0-9]{6,15}$'),
  CONSTRAINT customer_address_not_blank CHECK (address IS NULL OR btrim(address) <> '')
);

CREATE TRIGGER customer_set_updated_at
  BEFORE UPDATE ON customer
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

ALTER TABLE orders
  ADD COLUMN fulfillment_type TEXT NOT NULL DEFAULT 'PICKUP',
  ADD COLUMN customer_id INTEGER,
  ADD COLUMN customer_name TEXT,
  ADD COLUMN customer_phone TEXT,
  ADD COLUMN delivery_address TEXT,
  ADD COLUMN delivery_notes TEXT,
  ADD CONSTRAINT orders_fulfillment_type_check
    CHECK (fulfillment_type IN ('PICKUP', 'DELIVERY')),
  ADD CONSTRAINT orders_customer_fkey
    FOREIGN KEY (business_id, customer_id) REFERENCES customer (business_id, id),
  ADD CONSTRAINT orders_customer_phone_format
    CHECK (customer_phone IS NULL OR customer_phone ~ '^[0-9]{6,15}$'),
  ADD CONSTRAINT orders_delivery_data_check
    CHECK (
      fulfillment_type <> 'DELIVERY'
      OR (
        customer_name IS NOT NULL AND btrim(customer_name) <> ''
        AND customer_phone IS NOT NULL
        AND delivery_address IS NOT NULL AND btrim(delivery_address) <> ''
      )
    );

CREATE INDEX orders_business_id_customer_id_idx
  ON orders (business_id, customer_id)
  WHERE customer_id IS NOT NULL;
