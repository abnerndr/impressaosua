-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('google', 'apple');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('ADMIN', 'COMMERCIAL');

-- CreateEnum
CREATE TYPE "ArtStyle" AS ENUM ('toy_box', 'vinyl_chibi', 'realistic_miniature');

-- CreateEnum
CREATE TYPE "ArtProjectStatus" AS ENUM ('draft', 'generating_2d', 'awaiting_image_approval', 'generating_3d', 'awaiting_model_approval', 'checkout', 'quoted', 'cancelled');

-- CreateEnum
CREATE TYPE "QuoteItemType" AS ENUM ('catalog', 'custom_art');

-- CreateEnum
CREATE TYPE "QuoteOrderStatus" AS ENUM ('pending_review', 'approved_awaiting_payment', 'paid', 'printing', 'shipped');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('asaas', 'abacatepay');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('credit_card', 'pix');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('pending', 'paid', 'failed', 'cancelled', 'expired');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('backoffice', 'whatsapp');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('pending', 'sent', 'failed');

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT,
    "auth_provider" "AuthProvider" NOT NULL,
    "provider_user_id" TEXT NOT NULL,
    "has_purchased" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "whatsapp" TEXT,
    "role" "AdminRole" NOT NULL DEFAULT 'COMMERCIAL',
    "receive_quote_alerts" BOOLEAN NOT NULL DEFAULT true,
    "totp_secret_enc" TEXT,
    "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anonymous_sessions" (
    "id" TEXT NOT NULL,
    "session_token_hash" TEXT NOT NULL,
    "ip_hash" TEXT,
    "generations_count" INTEGER NOT NULL DEFAULT 0,
    "migrated_customer_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anonymous_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_items" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "base_price" DECIMAL(10,2) NOT NULL,
    "estimated_filament_g" DECIMAL(10,2) NOT NULL,
    "estimated_print_hours" DECIMAL(10,2) NOT NULL,
    "images_json" JSONB NOT NULL DEFAULT '[]',
    "preview_glb_url" TEXT,
    "stl_file_url" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "art_projects" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT,
    "anonymous_session_id" TEXT,
    "style" "ArtStyle" NOT NULL,
    "source_photo_url" TEXT NOT NULL,
    "optional_prompt" TEXT,
    "status" "ArtProjectStatus" NOT NULL DEFAULT 'draft',
    "approved_image_id" TEXT,
    "approved_model_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "art_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "art_images" (
    "id" TEXT NOT NULL,
    "art_project_id" TEXT NOT NULL,
    "variation_index" INTEGER NOT NULL,
    "image_url" TEXT NOT NULL,
    "prompt_used" TEXT NOT NULL,
    "is_approved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "art_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "art_models" (
    "id" TEXT NOT NULL,
    "art_project_id" TEXT NOT NULL,
    "variation_index" INTEGER NOT NULL,
    "provider_3d" TEXT NOT NULL,
    "glb_url" TEXT NOT NULL,
    "stl_url" TEXT,
    "volume_cm3_est" DECIMAL(12,4),
    "is_approved" BOOLEAN NOT NULL DEFAULT false,
    "cost_usd_est" DECIMAL(10,4),

    CONSTRAINT "art_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "filament_cost_per_gram" DECIMAL(10,4) NOT NULL,
    "printer_hour_cost" DECIMAL(10,2) NOT NULL,
    "energy_and_wear_factor" DECIMAL(10,4) NOT NULL,
    "profit_margin_pct" DECIMAL(5,2) NOT NULL,
    "free_logged_generations_limit" INTEGER NOT NULL DEFAULT 5,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes_orders" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "item_type" "QuoteItemType" NOT NULL,
    "catalog_item_id" TEXT,
    "art_project_id" TEXT,
    "size_cm" DECIMAL(8,2) NOT NULL,
    "estimated_filament_g" DECIMAL(10,2) NOT NULL,
    "estimated_print_hours" DECIMAL(10,2) NOT NULL,
    "calculated_price" DECIMAL(10,2) NOT NULL,
    "final_price" DECIMAL(10,2),
    "status" "QuoteOrderStatus" NOT NULL DEFAULT 'pending_review',
    "payment_token" TEXT,
    "approved_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotes_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "quote_order_id" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "external_id" TEXT,
    "payment_url" TEXT,
    "pix_qr_code" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "target_admin_id" TEXT NOT NULL,
    "quote_order_id" TEXT,
    "channel" "NotificationChannel" NOT NULL,
    "message" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "delivery_status" "DeliveryStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_auth_provider_provider_user_id_key" ON "customers"("auth_provider", "provider_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "anonymous_sessions_session_token_hash_key" ON "anonymous_sessions"("session_token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_items_slug_key" ON "catalog_items"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "art_images_art_project_id_variation_index_key" ON "art_images"("art_project_id", "variation_index");

-- CreateIndex
CREATE UNIQUE INDEX "art_models_art_project_id_variation_index_key" ON "art_models"("art_project_id", "variation_index");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_orders_payment_token_key" ON "quotes_orders"("payment_token");

-- AddForeignKey
ALTER TABLE "anonymous_sessions" ADD CONSTRAINT "anonymous_sessions_migrated_customer_id_fkey" FOREIGN KEY ("migrated_customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "art_projects" ADD CONSTRAINT "art_projects_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "art_projects" ADD CONSTRAINT "art_projects_anonymous_session_id_fkey" FOREIGN KEY ("anonymous_session_id") REFERENCES "anonymous_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "art_images" ADD CONSTRAINT "art_images_art_project_id_fkey" FOREIGN KEY ("art_project_id") REFERENCES "art_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "art_models" ADD CONSTRAINT "art_models_art_project_id_fkey" FOREIGN KEY ("art_project_id") REFERENCES "art_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes_orders" ADD CONSTRAINT "quotes_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes_orders" ADD CONSTRAINT "quotes_orders_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes_orders" ADD CONSTRAINT "quotes_orders_art_project_id_fkey" FOREIGN KEY ("art_project_id") REFERENCES "art_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes_orders" ADD CONSTRAINT "quotes_orders_approved_by_admin_id_fkey" FOREIGN KEY ("approved_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_quote_order_id_fkey" FOREIGN KEY ("quote_order_id") REFERENCES "quotes_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_target_admin_id_fkey" FOREIGN KEY ("target_admin_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_quote_order_id_fkey" FOREIGN KEY ("quote_order_id") REFERENCES "quotes_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

