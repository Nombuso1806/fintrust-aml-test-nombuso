-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "registration_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'ZAR',
    "transaction_date" TIMESTAMP(3) NOT NULL,
    "destination_suburb" TEXT,
    "destination_city" TEXT,
    "description" TEXT,
    "is_suspicious" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "transaction_id" INTEGER NOT NULL,
    "triggeredRules" TEXT[],
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "high_risk_suburbs" (
    "id" SERIAL NOT NULL,
    "suburb_name" TEXT NOT NULL,
    "city" TEXT,
    "risk_level" TEXT NOT NULL DEFAULT 'high',
    "added_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "high_risk_suburbs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE INDEX "idx_customer_name" ON "customers"("first_name", "last_name");

-- CreateIndex
CREATE INDEX "idx_customer_email" ON "customers"("email");

-- CreateIndex
CREATE INDEX "idx_transaction_customer" ON "transactions"("customer_id");

-- CreateIndex
CREATE INDEX "idx_transaction_date" ON "transactions"("transaction_date");

-- CreateIndex
CREATE INDEX "idx_transaction_amount" ON "transactions"("amount");

-- CreateIndex
CREATE INDEX "idx_customer_transaction" ON "transactions"("customer_id", "transaction_date");

-- CreateIndex
CREATE INDEX "idx_alert_customer" ON "alerts"("customer_id");

-- CreateIndex
CREATE INDEX "idx_alert_status" ON "alerts"("status");

-- CreateIndex
CREATE INDEX "idx_alert_created" ON "alerts"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "high_risk_suburbs_suburb_name_key" ON "high_risk_suburbs"("suburb_name");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
